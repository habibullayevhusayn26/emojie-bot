const { Bot, InlineKeyboard, InputFile, GrammyError, webhookCallback } = require('grammy');
const path = require('path');
const core = require('./core');
const ui = require('./ui');
const emojiPack = require('./emoji-pack');
const { createStore } = require('./db');
const { createAdmin, isAdmin, notifyNewUser } = require('./admin');
const { createSubscription } = require('./subscription');
const { e, escapeHtml } = ui;

const token = process.env.BOT_TOKEN;
if (!token) {
  console.error('BOT_TOKEN topilmadi. bot/.env faylini yarating (namuna: bot/.env.example).');
  process.exit(1);
}
const bot = new Bot(token);
const store = createStore(); // MongoDB (MONGODB_URI) yoki xotira
// Premium emoji rad etilsa, xabar oddiy emojilar bilan qayta yuboriladi.
bot.api.config.use(ui.premiumFallback());

// Har bir chat uchun holat. Xotirada keshlanadi va bazaga yoziladi — bot qayta ishga tushsa ham saqlanadi.
// { templateId, step, draft, flow: [joriy amal xabarlari id], menuMsg, stickerMsg, admin }
const sessions = new Map();
const freshSession = () => ({ templateId: null, step: null, draft: {}, flow: [], menuMsg: null, stickerMsg: null, admin: null });
function session(chatId) {
  if (!sessions.has(chatId)) sessions.set(chatId, freshSession());
  return sessions.get(chatId);
}

// 1) Sessiyani bazadan yuklash va o'zgargan bo'lsa saqlash.
bot.use(async (ctx, next) => {
  const chatId = ctx.chat?.id;
  if (chatId === undefined) return next();
  if (!sessions.has(chatId)) {
    const saved = await store.loadSession(chatId).catch((error) => { console.error('Sessiyani o‘qib bo‘lmadi:', error.message); return null; });
    sessions.set(chatId, { ...freshSession(), ...saved });
  }
  const s = sessions.get(chatId);
  const before = JSON.stringify(s);
  try {
    await next();
  } finally {
    if (JSON.stringify(s) !== before) await store.saveSession(chatId, s).catch((error) => console.error('Sessiyani saqlab bo‘lmadi:', error.message));
  }
});

// 2) Foydalanuvchini bazaga yozish va bloklanganlarni to'xtatish.
bot.use(async (ctx, next) => {
  if (!ctx.from || ctx.from.is_bot) return next();
  const user = await store.touchUser(ctx.from).catch((error) => { console.error('Foydalanuvchini saqlab bo‘lmadi:', error.message); return null; });
  // Birinchi marta yozilgan bo'lsa (createdAt === lastSeenAt) — adminlarga xabar (fon rejimida).
  if (user && user.createdAt?.getTime() === user.lastSeenAt?.getTime()) {
    notifyNewUser(ctx.api, store, ctx.from).catch((error) => console.error('Yangi foydalanuvchi xabari:', error.message));
  }
  if (user?.banned && !isAdmin(ctx.from.id)) {
    if (ctx.callbackQuery) return ctx.answerCallbackQuery({ text: '🚫 Siz bloklangansiz.' }).catch(() => {});
    if (ctx.chat?.type === 'private') return ctx.reply('🚫 Siz botdan foydalanishdan bloklangansiz.').catch(() => {});
    return;
  }
  return next();
});

// 3) Majburiy obuna (adminlar tekshirilmaydi). Obuna tasdiqlangach — shablonlar menyusi.
const subscription = createSubscription({ store, isAdmin, onPassed: (ctx) => showTemplates(ctx) });
bot.use(subscription.middleware);

// 4) Admin panel (/admin, /id, /ban, /unban, majburiy obuna kanallari).
bot.use(createAdmin({ store, session, subscription }));

/**
 * Barcha xabarlar HTML rejimida (premium emoji uchun kerak).
 * Xabar joriy amalga yoziladi va yangi amal boshlanganda o'chiriladi; { keep: true } — o'chirilmaydi.
 */
async function say(ctx, text, { keep = false, ...extra } = {}) {
  const message = await ctx.reply(text, { parse_mode: 'HTML', ...extra });
  if (!keep) session(ctx.chat.id).flow.push(message.message_id);
  return message;
}

// --- Eski amal xabarlarini tozalash ---
async function clearFlow(ctx, s) {
  const ids = s.flow.splice(0);
  await Promise.all(ids.map((id) => ctx.api.deleteMessage(ctx.chat.id, id).catch(() => {})));
}
async function dropMenu(ctx, s) {
  if (!s.menuMsg) return;
  const id = s.menuMsg;
  s.menuMsg = null;
  await ctx.api.deleteMessage(ctx.chat.id, id).catch(() => {});
}
async function dropStickerButtons(ctx, s) {
  if (!s.stickerMsg) return;
  const id = s.stickerMsg;
  s.stickerMsg = null;
  // Stiker qoladi, faqat tagidagi tugmalar olib tashlanadi.
  await ctx.api.editMessageReplyMarkup(ctx.chat.id, id, { reply_markup: { inline_keyboard: [] } }).catch(() => {});
}
/** Yangi amal boshlanishidan oldin: eski xabarlar va stiker tugmalari olib tashlanadi. */
async function startNewAction(ctx, s) {
  await Promise.all([clearFlow(ctx, s), dropStickerButtons(ctx, s)]);
}

// Tugmalardagi raqamlar assets/templates.png rasmidagi raqamlarga mos (TEMPLATES tartibi bilan bir xil).
function templatesKeyboard() {
  const rows = [];
  core.TEMPLATES.forEach((template, index) => {
    if (index % 4 === 0) rows.push([]); // har qatorda 4 ta tugma
    const look = ui.TEMPLATE_BUTTONS[template.id] || {};
    rows.at(-1).push(ui.button(`${index + 1}`, `tpl:${template.id}`, look));
  });
  return InlineKeyboard.from(rows);
}
const TEMPLATES_IMAGE = path.join(__dirname, 'assets', 'templates.png');
let templatesImageId = null; // birinchi yuklashdan keyin Telegram file_id si qayta ishlatiladi
async function showTemplates(ctx, text = `${e('palette')} Shablonni tanlang:`) {
  const s = session(ctx.chat.id);
  s.step = null;
  // Eski menyu, eski amal xabarlari va eski stiker tugmalari olib tashlanadi.
  await Promise.all([dropMenu(ctx, s), startNewAction(ctx, s)]);
  const caption = `${text}\n\nRasmdagi raqamga qarab, pastdagi tugmani bosing ${e('down')}`;
  const reply_markup = templatesKeyboard();
  try {
    const message = await ctx.replyWithPhoto(templatesImageId || new InputFile(TEMPLATES_IMAGE), { caption, parse_mode: 'HTML', reply_markup });
    templatesImageId = message.photo.at(-1).file_id;
    s.menuMsg = message.message_id;
  } catch (error) {
    console.error('Shablonlar rasmini yuborib bo‘lmadi:', error.message);
    templatesImageId = null;
    const message = await say(ctx, text, { reply_markup, keep: true });
    s.menuMsg = message.message_id;
  }
}
function resultKeyboard(packUrl) {
  return InlineKeyboard.from([
    [ui.urlButton('Emoji paketni ochish', packUrl, ui.RESULT_BUTTONS.open)],
    [
      ui.button('Boshqa matn', 'again', ui.RESULT_BUTTONS.again),
      ui.button('Boshqa shablon', 'list', ui.RESULT_BUTTONS.list)
    ]
  ]);
}

function textPrompt(template) {
  if (template.wrappedTextTarget) {
    return `${e('write')} Matnni yuboring (<b>${core.textLengthLimit(template)}</b> belgigacha, ko‘pi bilan 2 qator).`;
  }
  return `${e('write')} Emoji ichidagi matnni yuboring (<b>${core.textLengthLimit(template)}</b> belgigacha).`;
}
function resetSteps(s) {
  const template = core.getTemplate(s.templateId);
  s.draft = {};
  s.step = template.bankCardTarget ? 'firstName' : 'text';
  return template;
}
async function askFirstStep(ctx, s) {
  const template = resetSteps(s);
  if (template.bankCardTarget) return say(ctx, `${e('card')} Karta egasining ismini yuboring (<b>20</b> belgigacha).`);
  return say(ctx, textPrompt(template));
}
const warn = (text) => `${e('warn')} ${text}`;

// Tayyor emoji foydalanuvchiga yuborilmaydi — uning shaxsiy emoji pack'iga qo'shiladi.
async function sendSticker(ctx, s, input) {
  // Emoji tayyor bo'lguncha "Yaratilmoqda..." xabari ko'rinib turadi.
  const progress = await say(ctx, `${e('wait')} <i>Yaratilmoqda...</i>`).catch(() => null);
  const removeProgress = () => {
    if (!progress) return;
    s.flow = s.flow.filter((id) => id !== progress.message_id);
    return ctx.api.deleteMessage(progress.chat.id, progress.message_id).catch(() => {});
  };
  const showError = (text) => progress
    ? ctx.api.editMessageText(progress.chat.id, progress.message_id, text, { parse_mode: 'HTML' }).catch(() => say(ctx, text))
    : say(ctx, text);

  let errorShown = false;
  const fail = (text) => { errorShown = true; return showError(text); };
  let pack;
  try {
    await ctx.replyWithChatAction('choose_sticker').catch(() => {});
    let data;
    try {
      // Qalinlik har doim eng qalin — 1.2.
      data = core.generateSticker({ ...input, thickness: core.MAX_THICKNESS });
    } catch (error) {
      return fail(warn(escapeHtml(error.message)));
    }
    try {
      pack = await emojiPack.addEmoji(ctx.api, { from: ctx.from, botUsername: ctx.me.username, tgs: data });
    } catch (error) {
      console.error('Emoji pack xatosi:', error instanceof GrammyError ? error.description : error);
      return fail(warn('Emojini paketga qo‘shib bo‘lmadi. Birozdan keyin qayta urinib ko‘ring.'));
    }
  } finally {
    // Emoji tayyor bo'lishi bilan (yoki kutilmagan xatoda) "Yaratilmoqda..." darhol o'chiriladi.
    // Xato matni shu xabarning o'rniga yozilgan bo'lsa — qoldiriladi.
    if (!errorShown) await removeProgress();
  }
  // Statistika uchun bazaga yozamiz (karta raqami saqlanmaydi).
  await store.logEmoji({
    userId: ctx.from.id,
    templateId: input.templateId,
    text: input.text ?? [input.firstName, input.lastName].filter(Boolean).join(' '),
    packName: pack.name,
    customEmojiId: pack.customEmojiId || null
  }).catch((error) => console.error('Emojini bazaga yozib bo‘lmadi:', error.message));
  s.step = null;
  const preview = pack.customEmojiId ? `<tg-emoji emoji-id="${pack.customEmojiId}">✨</tg-emoji> ` : '';
  const text =
    `${preview}${e('check')} <b>${pack.created ? 'Emoji paketingiz yaratildi!' : 'Emoji paketingizga qo‘shildi!'}</b>\n\n` +
    `${e('palette')} Paket: <b>${escapeHtml(pack.title)}</b>\n` +
    `${e('star')} Emojilar soni: <b>${pack.count}/${emojiPack.MAX_PER_PACK}</b>\n\n` +
    `<i>Paketni bir marta qo‘shib oling — keyingi emojilar unga avtomatik tushadi.</i>`;
  // Natija xabari amal xabarlari bilan birga o'chmaydi (keep) — faqat tugmalari olib tashlanadi.
  const options = { keep: true, reply_markup: resultKeyboard(pack.link), link_preview_options: { is_disabled: true } };
  // Yangi emoji ko'rinishi rad etilsa — usiz yuboramiz (natija baribir yetib borsin).
  const sent = await say(ctx, text, options).catch(() => say(ctx, text.replace(preview, ''), options));
  // Oldingi natijaning tugmalari olib tashlanadi — tugmalar faqat eng oxirgi natijada.
  await dropStickerButtons(ctx, s);
  s.stickerMsg = sent.message_id;
}

bot.command(['start', 'shablonlar'], async (ctx) => {
  await showTemplates(ctx, `${e('wave')} <b>Salom!</b> Men matnli animatsion emojilar yasayman ${e('star')}\nHar bir emoji sizning shaxsiy emoji paketingizga qo‘shiladi.\n\n${e('palette')} Shablonni tanlang:`);
});

bot.command('paket', async (ctx) => {
  const pack = await emojiPack.findPack(ctx.api, { userId: ctx.from.id, botUsername: ctx.me.username }).catch(() => null);
  if (!pack) return say(ctx, `${e('info')} Sizda hali emoji paket yo‘q. /shablonlar orqali birinchi emojini yarating.`, { keep: true });
  return say(ctx, `${e('palette')} Paket: <b>${escapeHtml(pack.title)}</b>\n${e('star')} Emojilar soni: <b>${pack.count}/${emojiPack.MAX_PER_PACK}</b>`, {
    keep: true,
    reply_markup: InlineKeyboard.from([[ui.urlButton('Emoji paketni ochish', pack.link, ui.RESULT_BUTTONS.open)]])
  });
});

bot.command('help', (ctx) => say(ctx,
  `${e('info')} <b>Qanday ishlaydi:</b>\n` +
  '1. /shablonlar — shablonni tanlang\n' +
  '2. Matnni yuboring\n' +
  '3. Emoji shaxsiy emoji paketingizga qo‘shiladi (/paket — paket havolasi).\n\n' +
  '<b>Ruxsat etilgan belgilar:</b> lotin va rus harflari, raqamlar va <code>! ? . , : + \' " ; &amp; ^ % $ # @ ( ) * _ -</code>',
  { keep: true }
));

bot.callbackQuery(/^tpl:(.+)$/, async (ctx) => {
  const template = core.getTemplate(ctx.match[1]);
  await ctx.answerCallbackQuery();
  if (!template) return say(ctx, warn('Shablon topilmadi, /shablonlar ni qayta bosing.'));
  const s = session(ctx.chat.id);
  s.templateId = template.id;
  // Oldingi tanlov xabarlari o'chiriladi; menyu esa qoladi (boshqa shablonni ham tanlash mumkin).
  await startNewAction(ctx, s);
  await say(ctx, `${e('check')} Tanlandi: <b>${escapeHtml(template.name)}</b>`);
  await askFirstStep(ctx, s);
});

bot.callbackQuery('list', async (ctx) => {
  await ctx.answerCallbackQuery();
  await showTemplates(ctx);
});

bot.callbackQuery('again', async (ctx) => {
  await ctx.answerCallbackQuery();
  const s = session(ctx.chat.id);
  if (!s.templateId) return showTemplates(ctx, `${e('palette')} Avval shablonni tanlang:`);
  await startNewAction(ctx, s);
  await askFirstStep(ctx, s);
});

// Eski xabarlardagi qalinlik tugmalari uchun.
bot.callbackQuery(/^th:/, (ctx) => ctx.answerCallbackQuery({ text: 'Bu tugma eskirgan. Qalinlik endi avtomatik.' }));

bot.on('message:text', async (ctx) => {
  // Premium emoji yuborilsa — uning ID sini qaytaramiz (ui.js ga qo'yish uchun).
  const customEmojis = ui.customEmojisIn(ctx.message);
  if (customEmojis.length) {
    const lines = customEmojis.map(({ id, emoji }) => `<tg-emoji emoji-id="${id}">${escapeHtml(emoji)}</tg-emoji>  <code>{ emoji: '${escapeHtml(emoji)}', id: '${id}' }</code>`);
    return say(ctx, `${e('info')} <b>Premium emoji ID lari</b> — <code>bot/ui.js</code> ga qo‘ying:\n\n${lines.join('\n')}`, { keep: true });
  }

  const s = session(ctx.chat.id);
  const raw = ctx.message.text;
  if (raw.startsWith('/')) return say(ctx, 'Noma’lum buyruq. /help ni bosing.');
  if (!s.templateId) {
    return showTemplates(ctx, `${e('palette')} Avval shablonni tanlang:`);
  }
  const template = core.getTemplate(s.templateId);
  // Agar stiker allaqachon yasalgan bo'lsa, yangi matn — yangi stiker.
  if (!s.step) resetSteps(s);

  switch (s.step) {
    case 'text': {
      const text = core.normalizeText(template, template.wrappedTextTarget ? raw : raw.trim());
      if (!core.validText(template, text)) {
        return say(ctx, warn(`Matnda qo‘llab-quvvatlanmaydigan belgi bor yoki uzunligi <b>${core.textLengthLimit(template)}</b> belgidan oshdi.` +
          (template.wrappedTextTarget ? ' Ko‘pi bilan 2 qator bo‘lishi mumkin.' : '') + ' Qayta yuboring.'));
      }
      if (template.vectorTextTarget) {
        s.draft.text = text;
        s.step = 'letter';
        return say(ctx, `${e('letter')} Kvadrat ichidagi katta harfni yuboring (bitta belgi).`);
      }
      return sendSticker(ctx, s, { templateId: template.id, text });
    }
    case 'letter': {
      const letter = raw.trim();
      if (!letter || !core.validLetter(letter)) return say(ctx, warn('Faqat bitta lotin yoki rus harfini yuboring.'));
      return sendSticker(ctx, s, { templateId: template.id, text: s.draft.text, letter });
    }
    case 'firstName': {
      const firstName = raw.trim();
      if (!firstName || !core.validName(firstName)) return say(ctx, warn('Ism 20 belgigacha, faqat harflar va tinish belgilaridan iborat bo‘lsin.'));
      s.draft.firstName = firstName;
      s.step = 'lastName';
      return say(ctx, `${e('write')} Familiyani yuboring (kerak bo‘lmasa <code>-</code> yuboring).`);
    }
    case 'lastName': {
      const lastName = raw.trim() === '-' ? '' : raw.trim();
      if (!core.validName(lastName)) return say(ctx, warn('Familiya 20 belgigacha, faqat harflar va tinish belgilaridan iborat bo‘lsin.'));
      s.draft.lastName = lastName;
      s.step = 'number';
      return say(ctx, `${e('number')} Karta raqamini yuboring (masalan: <code>8600 1234 5678 9012</code>).\n\n${e('warn')} <i>Haqiqiy karta raqamingizni yozmang — bu faqat bezak uchun.</i>`);
    }
    case 'number': {
      const number = raw.trim();
      if (!/\d/.test(number) || !core.validCardNumber(number)) return say(ctx, warn('Faqat raqamlar (19 tagacha) va bo‘shliqdan foydalaning.'));
      return sendSticker(ctx, s, { templateId: template.id, ...s.draft, number });
    }
    default:
      return askFirstStep(ctx, s);
  }
});

bot.on('message', (ctx) => say(ctx, `${e('write')} Menga matn yuboring yoki /shablonlar ni bosing.`));

bot.catch((err) => {
  const error = err.error;
  console.error(`Xato (update ${err.ctx.update.update_id}):`, error instanceof GrammyError ? error.description : error);
});

bot.api.setMyCommands([
  { command: 'shablonlar', description: 'Shablonni tanlash' },
  { command: 'paket', description: 'Mening emoji paketim' },
  { command: 'help', description: 'Yordam' }
]).catch(() => {});

// Render (yoki boshqa hosting) — webhook rejimi; kompyuterda — polling.
// Render RENDER_EXTERNAL_URL ni o'zi beradi; boshqa hostingda WEBHOOK_URL ni qo'lda bering.
const publicUrl = process.env.WEBHOOK_URL || process.env.RENDER_EXTERNAL_URL;
async function main() {
  await store.connect();
  console.log(`Baza: ${store.kind}`);
  if (publicUrl) startWebhook(); else startPolling();
}
function startWebhook() {
  const http = require('http');
  const crypto = require('crypto');
  const secret = crypto.createHash('sha256').update(token).digest('hex');
  const webhookPath = `/telegram/${secret.slice(0, 32)}`;
  const handle = webhookCallback(bot, 'http', { secretToken: secret });
  const port = Number(process.env.PORT) || 3000;
  http.createServer((req, res) => {
    if (req.method === 'POST' && req.url === webhookPath) return handle(req, res);
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Bot ishlayapti');
  }).listen(port, () => {
    console.log(`Webhook rejimi: port ${port}`);
    bot.api.setWebhook(publicUrl.replace(/\/$/, '') + webhookPath, { secret_token: secret })
      .then(() => console.log(`Webhook o‘rnatildi: ${publicUrl}`))
      .catch((error) => console.error('Webhookni o‘rnatib bo‘lmadi (BOT_TOKEN to‘g‘rimi?):', error.description || error.message));
  });
}
function startPolling() {
  bot.start({ onStart: (info) => console.log(`Bot ishga tushdi (polling): @${info.username}`) });
}

if (require.main === module) {
  main().catch((error) => {
    console.error('Bot ishga tushmadi:', error.message);
    if (/mongo|ECONNREFUSED|querySrv|authentication|Server selection/i.test(error.message)) {
      console.error('MongoDB ga ulanib bo‘lmadi: MONGODB_URI ni va Atlas → Network Access (IP ruxsati) ni tekshiring.');
    }
    process.exit(1);
  });
}

module.exports = bot; // testlar uchun
