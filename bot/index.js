const { Bot, InlineKeyboard, InputFile, GrammyError } = require('grammy');
const path = require('path');
const core = require('./core');
const ui = require('./ui');
const emojiPack = require('./emoji-pack');
const { createStore } = require('./db');
const { createAdmin, isAdmin, notifyNewUser, announceEmoji, ADMIN_IDS } = require('./admin');
const { createPremium } = require('./premium');
const { createStudioApi } = require('./studio-api');
const { createReferral } = require('./referral');
const { createInline } = require('./inline');
const photoEmoji = require('./photo-emoji');
const { createSubscription } = require('./subscription');
const { createServer } = require('./webapp');
const { e, escapeHtml } = ui;

const token = process.env.BOT_TOKEN;
if (!token) {
  console.error('BOT_TOKEN topilmadi. bot/.env faylini yarating (namuna: bot/.env.example).');
  process.exit(1);
}
// Telegram API so'rovi 60 soniyada javob bermasa — xato (standart ~8 daqiqa kutardi va bot "qotib" qolardi).
const bot = new Bot(token, { client: { timeoutSeconds: 60 } });
const store = createStore(); // MongoDB (MONGODB_URI) yoki xotira
// Premium emoji rad etilsa, xabar oddiy emojilar bilan qayta yuboriladi.
bot.api.config.use(ui.premiumFallback());

// Har bir chat uchun holat. Xotirada keshlanadi va bazaga yoziladi — bot qayta ishga tushsa ham saqlanadi.
// { templateId, step, draft, flow: [joriy amal xabarlari id], menuMsg, stickerMsg, admin, kind: 'emoji' | 'sticker' }
const sessions = new Map();
const freshSession = () => ({ templateId: null, step: null, draft: {}, flow: [], menuMsg: null, stickerMsg: null, admin: null, kind: 'emoji' });
function session(chatId) {
  if (!sessions.has(chatId)) sessions.set(chatId, freshSession());
  return sessions.get(chatId);
}

// 0) Bir xil update ikki marta ishlanmasin (Telegram qayta yuborsa ham).
const seenUpdates = new Set();
bot.use((ctx, next) => {
  const id = ctx.update.update_id;
  if (seenUpdates.has(id)) return;
  seenUpdates.add(id);
  if (seenUpdates.size > 5000) seenUpdates.delete(seenUpdates.values().next().value);
  return next();
});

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

// Premium (sozlamalar, to'lov) va referal. /start ref_… majburiy obunadan OLDIN yozib olinadi —
// aks holda obuna bo'lmagan yangi foydalanuvchining taklif havolasi yo'qolardi.
const premium = createPremium({ store, isAdmin, adminIds: [...ADMIN_IDS], token, api: bot.api });
const referral = createReferral({ store, premium });
bot.use(referral.capture);

// Pastki doimiy menyu (oddiy tugmalar). Tugma bosilsa — matn mos buyruqqa aylantiriladi,
// shuning uchun barcha tekshiruvlar (obuna, premium) buyruqlardagidek ishlaydi.
// [matn, buyruq, rang] — rang: 'primary' (ko'k), 'success' (yashil), 'danger' (qizil).
const MENU = [
  [['🎨 Shablonlar', 'shablonlar', 'primary'], ['📦 Mening paketim', 'paket', 'success']],
  [['🎁 Hammasi bitta matndan', 'hammasi', 'danger'], ['📸 Rasm/video → emoji', 'rasm', 'primary']],
  [['💎 Premium', 'premium', 'success'], ['👥 Do‘stlar', 'referal', 'danger']],
  [['🌗 Adaptiv emoji', 'adaptiv', 'primary'], ['🖼 Stiker yasash', 'stiker', 'success']],
  [['❓ Yordam', 'help', 'danger']]
];
const MENU_COMMANDS = new Map(MENU.flat().map(([text, command]) => [text, command]));
function mainKeyboard(userId) {
  const rows = MENU.map((row) => row.map(([text, , style]) => ({ text, style })));
  if (isAdmin(userId)) rows.at(-1).push({ text: '🛠 Admin panel', style: 'primary' });
  return { keyboard: rows, resize_keyboard: true, is_persistent: true, input_field_placeholder: 'Matn yozing yoki menyudan tanlang' };
}
MENU_COMMANDS.set('🛠 Admin panel', 'admin');
MENU_COMMANDS.set('📸 Rasmdan emoji', 'rasm'); // eski menyu tugmasi
bot.use((ctx, next) => {
  const message = ctx.message;
  const command = message?.text && ctx.chat.type === 'private' ? MENU_COMMANDS.get(message.text.trim()) : null;
  if (command) {
    const s = session(ctx.chat.id);
    if (s.step === 'bulk') s.step = null; // boshqa tugma bosildi — kutilayotgan matn bekor
    message.text = '/' + command;
    message.entities = [{ type: 'bot_command', offset: 0, length: command.length + 1 }];
  }
  return next();
});

// 3) Majburiy obuna (adminlar tekshirilmaydi). Obuna tasdiqlangach — salomlashuv va pastki menyu.
const subscription = createSubscription({ store, isAdmin, onPassed: (ctx) => showWelcome(ctx) });
bot.use(subscription.middleware);

// 4) Admin panel (/admin, /id, /ban, /unban, majburiy obuna kanallari, premium sozlamalari).
bot.use(createAdmin({ store, session, subscription, premium }));

// 5) Premium: /premium, to'lov, "📥 TGS fayl" tugmasi, custom emoji / stiker yuborilsa — fayli.
bot.use(premium.composer);

// 6) Referal (/referal) va inline rejim (istalgan chatda "@bot Salom").
bot.use(referral.composer);
bot.use(createInline({
  core, store, isAdmin, watermarkFor,
  storageChat: () => Number(process.env.INLINE_STORAGE_CHAT_ID) || [...ADMIN_IDS][0] || null
}).composer);

/** Watermark matni (bot nomi) — bepul foydalanuvchilar uchun; premium, admin yoki o'chirilgan bo'lsa — null. */
async function watermarkFor(userId) {
  const s = await premium.settings();
  if (!s.watermark || await premium.isPremium(userId)) return null;
  return bot.botInfo?.username || null;
}

// ---------------------------------------------------------------- Bepul limit
const KIND_WORD = { emoji: 'emoji', sticker: 'stiker' };
/** Bepul tarifda qolgan son: Infinity — cheklovsiz (premium, admin yoki limit 0). kind: 'emoji' | 'sticker' (adaptiv — emoji). */
async function freeLeft(userId, kind = 'emoji') {
  const { freeLimit } = await premium.settings();
  if (!freeLimit || await premium.isPremium(userId)) return { left: Infinity, limit: 0 };
  const user = await store.getUser(userId).catch(() => null);
  const used = (kind === 'sticker' ? user?.stickerCount : user?.emojiCount) || 0;
  return { left: Math.max(0, freeLimit - used), limit: freeLimit, used };
}
const limitText = (kind, limit) => `🔢 Bepul tarifda ko‘pi bilan <b>${limit} ta ${KIND_WORD[kind]}</b> yasash mumkin — limitingiz tugadi.\n\n💎 <b>Premium</b> bilan — cheksiz ${KIND_WORD[kind]}lar (do‘stlarni taklif qilib bepul ham olishingiz mumkin).`;
/** Limit tugagan bo'lsa — taklif ko'rsatiladi va false qaytadi. */
async function withinFreeLimit(ctx, kind) {
  const { left, limit } = await freeLeft(ctx.from.id, kind);
  if (left > 0) return true;
  await ctx.reply(limitText(kind, limit), { parse_mode: 'HTML', reply_markup: premium.offerKeyboard() }).catch(() => {});
  return false;
}
/** Paket turi: adaptiv shablon — har doim adaptiv emoji; aks holda tanlangan rejim (emoji yoki stiker). */
const packKind = (s, template) => (template?.adaptive ? 'adaptive' : s.kind === 'sticker' ? 'sticker' : 'emoji');
const limitKind = (kind) => (kind === 'sticker' ? 'sticker' : 'emoji');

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
function templatesKeyboard(s = {}) {
  const rows = [];
  const sticker = s.kind === 'sticker';
  rows.push([
    { text: `${sticker ? '' : '✅ '}✨ Emoji`, callback_data: 'mode:emoji', style: sticker ? undefined : 'success' },
    { text: `${sticker ? '✅ ' : ''}🖼 Stiker`, callback_data: 'mode:sticker', style: sticker ? 'success' : undefined }
  ]);
  // Adaptiv shablonlar raqamlangan ro'yxatda emas — alohida menyuda (pastdagi "🌗 Adaptiv emojilar").
  core.TEMPLATES.filter((template) => !template.adaptive).forEach((template, index) => {
    if (index % 4 === 0) rows.push([]); // har qatorda 4 ta tugma
    const look = ui.TEMPLATE_BUTTONS[template.id] || {};
    rows.at(-1).push(ui.button(`${index + 1}${template.premium ? ' 💎' : ''}`, `tpl:${template.id}`, look));
  });
  // Mini App: ko'proq sozlama (rang, qalinlik, jonli ko'rinish) bilan yaratish.
  // Premium: bitta matndan barcha shablonlar va rasmdan emoji.
  rows.push([{ text: '🌗 Adaptiv emojilar', callback_data: 'adaptive', style: 'success' }]);
  rows.push([
    { text: '🎁 Hammasi bitta matndan', callback_data: 'bulk', style: 'primary' },
    { text: sticker ? '📸 Rasm/GIF/video → stiker' : '📸 Rasm/GIF/video → emoji', callback_data: 'photo:help', style: 'primary' }
  ]);
  if (WEBAPP_URL) rows.push([{ text: '🎨 Studio’da ochish', web_app: { url: WEBAPP_URL }, style: 'success' }]);
  return InlineKeyboard.from(rows);
}
const TEMPLATES_IMAGE = path.join(__dirname, 'assets', 'templates.png');
let templatesImageId = null; // birinchi yuklashdan keyin Telegram file_id si qayta ishlatiladi
async function showTemplates(ctx, text = `${e('palette')} Shablonni tanlang:`) {
  const s = session(ctx.chat.id);
  s.step = null;
  // Eski menyu, eski amal xabarlari va eski stiker tugmalari olib tashlanadi.
  await Promise.all([dropMenu(ctx, s), startNewAction(ctx, s)]);
  const mode = s.kind === 'sticker'
    ? '🖼 Rejim: <b>Stiker</b> — natija stiker paketingizga qo‘shiladi.'
    : '✨ Rejim: <b>Emoji</b> — natija emoji paketingizga qo‘shiladi.';
  const caption = `${text}\n\n${mode}\nRasmdagi raqamga qarab, pastdagi tugmani bosing ${e('down')}`;
  const reply_markup = templatesKeyboard(s);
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
function resultKeyboard(pack) {
  return InlineKeyboard.from([
    [ui.urlButton(pack.kind === 'sticker' ? 'Stiker paketni ochish' : 'Emoji paketni ochish', pack.link, ui.RESULT_BUTTONS.open)],
    // Premium: shu emojining .tgs fayli (premium bo'lmasa — taklif ko'rsatiladi).
    ...(pack.customEmojiId ? [[ui.button('TGS fayl', `tgs:${pack.customEmojiId}`, ui.RESULT_BUTTONS.tgs)]] : []),
    [
      ui.button('Boshqa matn', 'again', ui.RESULT_BUTTONS.again),
      ui.button('Boshqa shablon', 'list', ui.RESULT_BUTTONS.list)
    ]
  ]);
}

// Matn kiritish bosqichlaridagi "Bekor qilish" tugmasi.
const cancelKeyboard = () => InlineKeyboard.from([[ui.button('Bekor qilish', 'cancel', { style: 'danger', icon: { emoji: '✖️', id: '' } })]]);
const ask = (ctx, text) => say(ctx, text, { reply_markup: cancelKeyboard() });

function textPrompt(template) {
  if (template.wrappedTextTarget) {
    return `${e('write')} Matnni yuboring (<b>${core.textLengthLimit(template)}</b> belgigacha, ko‘pi bilan 2 qator).`;
  }
  if (template.adaptive) {
    return `🌗 Matnni yuboring (<b>${core.textLengthLimit(template)}</b> belgigacha). Iloji boricha katta yoziladi; ikki so‘z bo‘lsa — ikki qatorga.\n\n` +
      '<i>Adaptiv emoji rangsiz: Telegram uni har joyda matn rangiga bo‘yaydi (kunduzgi/tungi rejimda ham).</i>';
  }
  return `${e('write')} Emoji ichidagi matnni yuboring (<b>${core.textLengthLimit(template)}</b> belgigacha).`;
}

// ---------------------------------------------------------------- Adaptiv emojilar menyusi
async function showAdaptive(ctx) {
  const s = session(ctx.chat.id);
  await startNewAction(ctx, s);
  const pack = await emojiPack.findPack(ctx.api, { userId: ctx.from.id, botUsername: ctx.me.username, adaptive: true, from: ctx.from }).catch(() => null);
  const rows = core.TEMPLATES.filter((t) => t.adaptive).map((t) => [{ text: `🌗 ${t.name}`, callback_data: `tpl:${t.id}`, style: 'success' }]);
  if (pack) rows.push([ui.urlButton(`Adaptiv paket (${pack.count})`, pack.link, ui.RESULT_BUTTONS.open)]);
  rows.push([{ text: '⬅️ Shablonlar', callback_data: 'list' }]);
  return say(ctx, '🌗 <b>Adaptiv emojilar</b>\n\n' +
    'Rangsiz emojilar — Telegram ularni <b>matn rangiga</b> bo‘yaydi: oq fonda qora, tungi rejimda oq, statusda — profil rangida.\n' +
    'Ular alohida <b>adaptiv paketingizga</b> qo‘shiladi.\n\nShablonni tanlang:', { reply_markup: InlineKeyboard.from(rows) });
}

function resetSteps(s) {
  const template = core.getTemplate(s.templateId);
  s.draft = {};
  s.step = template.bankCardTarget ? 'firstName' : 'text';
  return template;
}
async function askFirstStep(ctx, s) {
  const template = resetSteps(s);
  if (template.bankCardTarget) return ask(ctx, `${e('card')} Karta egasining ismini yuboring (<b>20</b> belgigacha).`);
  return ask(ctx, textPrompt(template));
}
const warn = (text) => `${e('warn')} ${text}`;

// Harf kattaligi (textSizes: true shablonlar — Bayroq, Tugma).
const SIZE_LABELS = { 1: 'Odatiy', 1.2: 'Katta', 1.4: 'Juda katta', 1.6: 'Eng katta' };
function sizeKeyboard() {
  const buttons = core.TEXT_SIZES.map((size, i) => ({ text: SIZE_LABELS[size], callback_data: `size:${i}`, style: i === core.TEXT_SIZES.length - 1 ? 'success' : undefined }));
  return InlineKeyboard.from([buttons.slice(0, 2), buttons.slice(2), [{ text: '✖️ Bekor qilish', callback_data: 'cancel', style: 'danger' }]]);
}
/** Premium shablon — obunasi yo'qlarga taklif ko'rsatiladi. true — davom etish mumkin. */
async function premiumTemplateAllowed(ctx, template) {
  if (!template?.premium || (await premium.isPremium(ctx.from.id))) return true;
  await ctx.reply(`💎 <b>${escapeHtml(template.name)}</b> shabloni — faqat <b>Premium</b> obunachilar uchun.\nPremium bilan harf kattaligini ham o‘zingiz tanlaysiz.`,
    { parse_mode: 'HTML', reply_markup: premium.offerKeyboard() });
  return false;
}

// Tayyor emoji foydalanuvchiga yuborilmaydi — uning shaxsiy emoji pack'iga qo'shiladi.
// Hozir emojisi yaratilayotgan foydalanuvchilar (bir vaqtda faqat bittasi).
const busyUsers = new Set();
async function sendSticker(ctx, s, input) {
  const userId = ctx.from.id;
  const template = core.getTemplate(input.templateId);
  if (!(await premiumTemplateAllowed(ctx, template))) return;
  if (!(await withinFreeLimit(ctx, limitKind(packKind(s, template))))) return;
  if (busyUsers.has(userId)) {
    return say(ctx, `${e('wait')} Oldingi emoji hali yaratilmoqda — biroz kuting.`);
  }
  busyUsers.add(userId);
  try {
    return await createSticker(ctx, s, input);
  } finally {
    busyUsers.delete(userId);
  }
}
async function createSticker(ctx, s, input) {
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
    const watermark = await watermarkFor(ctx.from.id).catch(() => null);
    let data;
    try {
      // Qalinlik har doim eng qalin — 1.2. Bepul foydalanuvchilarda — watermark.
      data = core.generateSticker({ ...input, thickness: core.MAX_THICKNESS, watermark });
    } catch (error) {
      return fail(warn(escapeHtml(error.message)));
    }
    try {
      pack = await emojiPack.addEmoji(ctx.api, { from: ctx.from, botUsername: ctx.me.username, tgs: data, kind: packKind(s, core.getTemplate(input.templateId)) });
    } catch (error) {
      console.error('Emoji pack xatosi:', error instanceof GrammyError ? error.description : error);
      return fail(warn('Emojini paketga qo‘shib bo‘lmadi. Birozdan keyin qayta urinib ko‘ring.'));
    }
  } finally {
    // Emoji tayyor bo'lishi bilan (yoki kutilmagan xatoda) "Yaratilmoqda..." darhol o'chiriladi.
    // Xato matni shu xabarning o'rniga yozilgan bo'lsa — qoldiriladi.
    if (!errorShown) await removeProgress();
  }
  await logEmoji(ctx.from.id, input, pack);
  if (pack.kind !== 'sticker') shareToChannel(input, pack);
  s.step = null;
  await deliverResult(ctx, s, pack);
}

/** Yangi emoji — admin tanlagan emoji kanalga (fonda; foydalanuvchi kutmaydi). */
function shareToChannel(input, pack) {
  announceEmoji(bot.api, store, { pack, input, botUsername: bot.botInfo.username })
    .catch((error) => console.error('Emoji kanalga yuborib bo‘lmadi:', error.description || error.message));
}
/** Statistika uchun bazaga yozish (karta raqami saqlanmaydi). Birinchi emoji bo'lsa — referal hisoblanadi. */
async function logEmoji(userId, input, pack) {
  await store.logEmoji({
    userId,
    templateId: input.templateId,
    text: input.text ?? [input.firstName, input.lastName].filter(Boolean).join(' '),
    packName: pack.name,
    customEmojiId: pack.customEmojiId || null,
    kind: pack.kind === 'sticker' ? 'sticker' : 'emoji'
  }).catch((error) => console.error('Emojini bazaga yozib bo‘lmadi:', error.message));
  referral.onEmoji(bot.api, userId).catch((error) => console.error('Referal xatosi:', error.message));
}
/** Natija xabari: yangi emoji, paket nomi, soni va tugmalar. */
async function deliverResult(ctx, s, pack) {
  const sticker = pack.kind === 'sticker';
  const word = sticker ? 'Stiker' : 'Emoji', words = sticker ? 'stikerlar' : 'emojilar';
  const preview = pack.customEmojiId ? `<tg-emoji emoji-id="${pack.customEmojiId}">✨</tg-emoji> ` : '';
  // Stiker xabar ichida ko'rinmaydi — uni alohida yuboramiz (o'chirilmaydi).
  if (sticker && pack.fileId) {
    await ctx.api.sendSticker(ctx.chat.id, pack.fileId).catch(() => null); // natija sifatida qoladi
  }
  const { left, limit } = await freeLeft(ctx.chat.id, sticker ? 'sticker' : 'emoji').catch(() => ({ left: Infinity }));
  const text =
    `${preview}${e('check')} <b>${pack.created ? `${word} paketingiz yaratildi!` : `${word} paketingizga qo‘shildi!`}</b>\n\n` +
    `${e('palette')} Paket: <b>${escapeHtml(pack.title)}</b>\n` +
    `${e('star')} ${sticker ? 'Stikerlar' : 'Emojilar'} soni: <b>${pack.count}/${pack.max || emojiPack.MAX_PER_PACK}</b>\n` +
    (Number.isFinite(left) ? `🔢 Bepul tarifda yana: <b>${left}/${limit}</b> ta\n` : '') +
    `\n<i>Paketni bir marta qo‘shib oling — keyingi ${words} unga avtomatik tushadi.</i>`;
  // Natija xabari amal xabarlari bilan birga o'chmaydi (keep) — faqat tugmalari olib tashlanadi.
  const options = { keep: true, reply_markup: resultKeyboard(pack), link_preview_options: { is_disabled: true } };
  // Yangi emoji ko'rinishi rad etilsa — usiz yuboramiz (natija baribir yetib borsin).
  const sent = await say(ctx, text, options).catch(() => say(ctx, text.replace(preview, ''), options));
  // Oldingi natijaning tugmalari olib tashlanadi — tugmalar faqat eng oxirgi natijada.
  await dropStickerButtons(ctx, s);
  s.stickerMsg = sent.message_id;
}

// ---------------------------------------------------------------- Mini App
/** Mini App ochilganda: ismi, emoji to'plami va majburiy obuna holati. */
async function getProfileFromApp(user, body) {
  const dbUser = await store.touchUser(user).catch(() => null);
  if (dbUser?.banned && !isAdmin(user.id)) return { status: 403, body: { ok: false, error: 'Siz botdan foydalanishdan bloklangansiz.' } };
  const [pack, missing, watermark] = await Promise.all([
    emojiPack.findPack(bot.api, { userId: user.id, botUsername: bot.botInfo.username, from: user }).catch(() => null),
    subscription.listMissing(bot.api, user.id, Boolean(body?.recheck)),
    watermarkFor(user.id).catch(() => null)
  ]);
  return {
    status: 200,
    body: {
      ok: true,
      name: user.first_name || '',
      bot: bot.botInfo.username,
      pack: pack ? { link: pack.link, title: pack.title, count: pack.count, max: pack.max } : null,
      subscribe: missing,
      watermark // Studio ko'rinishida ham shu yozuv chiziladi (natija bilan bir xil bo'lsin)
    }
  };
}
// Sayt (index.html) Telegram ichida Mini App sifatida ochiladi va emojini shu yerga yuboradi.
const str = (value) => (typeof value === 'string' ? value : '');
/** Mini App so'rovini tekshiradi: { input } yoki { error }. Qoidalar botdagi bilan bir xil. */
function parseAppInput(body) {
  const template = core.getTemplate(str(body.templateId));
  if (!template) return { error: 'Shablon topilmadi.' };
  const thickness = Math.round(Number(body.thickness) * 10) / 10;
  const base = {
    templateId: template.id,
    thickness: thickness >= 0.5 && thickness <= core.MAX_THICKNESS ? thickness : core.MAX_THICKNESS,
    palette: body.palette,
    textSize: core.TEXT_SIZES.includes(Number(body.textSize)) ? Number(body.textSize) : 1,
    colors: template.customColors && core.validColors(body.colors) ? body.colors : undefined
  };
  if (template.bankCardTarget) {
    const firstName = str(body.firstName).trim(), lastName = str(body.lastName).trim(), number = str(body.number).trim();
    if (!firstName || !core.validName(firstName) || !core.validName(lastName)) return { error: 'Ism va familiya 20 belgigacha, harf va tinish belgilaridan iborat bo‘lsin.' };
    if (!/\d/.test(number) || !core.validCardNumber(number)) return { error: 'Karta raqamida faqat raqam (19 tagacha) va bo‘shliq bo‘lsin.' };
    return { input: { ...base, firstName, lastName, number } };
  }
  const text = template.wrappedTextTarget ? core.normalizeText(template, str(body.text)) : str(body.text).trim();
  if (!text.trim() || !core.validText(template, text)) return { error: `Matnda ruxsat etilmagan belgi bor yoki ${core.textLengthLimit(template)} belgidan uzun.` };
  if (template.vectorTextTarget) {
    const letter = str(body.letter).trim();
    if (!letter || !core.validLetter(letter)) return { error: 'Kvadrat uchun bitta harf kiriting.' };
    return { input: { ...base, text, letter } };
  }
  return { input: { ...base, text } };
}
async function loadSession(chatId) {
  if (!sessions.has(chatId)) {
    const saved = await store.loadSession(chatId).catch(() => null);
    sessions.set(chatId, { ...freshSession(), ...saved });
  }
  return sessions.get(chatId);
}
/** webapp.js chaqiradi: user — tekshirilgan Telegram foydalanuvchisi, body — sayt yuborgan ma'lumot. */
async function createEmojiFromApp(user, body) {
  const fail = (status, error, extra = {}) => ({ status, body: { ok: false, error, ...extra } });
  const dbUser = await store.touchUser(user).catch(() => null);
  if (dbUser?.banned && !isAdmin(user.id)) return fail(403, 'Siz botdan foydalanishdan bloklangansiz.');
  const missing = await subscription.listMissing(bot.api, user.id);
  if (missing.length) {
    return fail(403, 'Avval kanallarga obuna bo‘ling.', { reason: 'subscribe', subscribe: missing });
  }
  const { input, error } = parseAppInput(body || {});
  if (error) return fail(400, error);
  if (core.getTemplate(input.templateId).premium && !(await premium.isPremium(user.id))) {
    return fail(402, 'Bu shablon — faqat Premium obunachilar uchun.', { reason: 'premium' });
  }
  const { left, limit } = await freeLeft(user.id, 'emoji');
  if (left <= 0) return fail(402, `Bepul tarifda ko‘pi bilan ${limit} ta emoji yasash mumkin — limit tugadi. Premium bilan cheksiz.`, { reason: 'limit' });
  if (busyUsers.has(user.id)) return fail(429, 'Oldingi emoji hali yaratilmoqda — biroz kuting.');

  let pack;
  busyUsers.add(user.id);
  try {
    const tgs = core.generateSticker({ ...input, watermark: await watermarkFor(user.id).catch(() => null) });
    pack = await emojiPack.addEmoji(bot.api, { from: user, botUsername: bot.botInfo.username, tgs, adaptive: Boolean(core.getTemplate(input.templateId)?.adaptive) });
  } catch (err) {
    console.error('Mini App emoji xatosi:', err instanceof GrammyError ? err.description : err.message);
    return fail(500, err instanceof GrammyError ? 'Emojini paketga qo‘shib bo‘lmadi. Keyinroq urinib ko‘ring.' : err.message);
  } finally {
    busyUsers.delete(user.id);
  }
  await logEmoji(user.id, input, pack);
  shareToChannel(input, pack);

  // Natija botga ham yuboriladi (paket havolasi va tugmalar bilan).
  const s = await loadSession(user.id);
  const ctx = { api: bot.api, chat: { id: user.id }, reply: (text, options) => bot.api.sendMessage(user.id, text, options) };
  const before = JSON.stringify(s);
  await deliverResult(ctx, s, pack).catch((err) => console.error('Mini App natijasini botga yuborib bo‘lmadi:', err.message));
  if (JSON.stringify(s) !== before) await store.saveSession(user.id, s).catch(() => {});

  return {
    status: 200,
    body: {
      ok: true, link: pack.link, title: pack.title, count: pack.count, max: emojiPack.MAX_PER_PACK, created: pack.created,
      packName: pack.name, customEmojiId: pack.customEmojiId || null // "📥 TGS + PNG" uchun
    }
  };
}

/** Studio API: premium va "Emoji yuklab olish" (TGS + PNG) — studio-api.js. */
function studioApi() {
  return createStudioApi({
    api: bot.api, token, store, premium, isAdmin, emojiPack, subscription,
    botUsername: () => bot.botInfo.username
  });
}

// ---------------------------------------------------------------- Bitta matndan hammasi (Premium)
/** Matn mos keladigan barcha shablonlar uchun kirishlar (bank karta — alohida ma'lumot kerak, o'tkazib yuboriladi). */
function bulkInputs(raw) {
  const inputs = [];
  for (const template of core.TEMPLATES) {
    if (template.bankCardTarget || template.adaptive) continue; // adaptiv — alohida pack
    const text = core.normalizeText(template, template.wrappedTextTarget ? raw : raw.trim());
    if (!text.trim() || !core.validText(template, text)) continue;
    const input = { templateId: template.id, text };
    if (template.vectorTextTarget) {
      const letter = [...text.replace(/[^A-Za-zЁёА-Яа-я]/g, '')][0]?.toUpperCase();
      if (!letter || !core.validLetter(letter)) continue;
      input.letter = letter;
    }
    inputs.push(input);
  }
  return inputs;
}
async function askBulk(ctx) {
  const s = session(ctx.chat.id);
  if (!(await premium.isPremium(ctx.from.id))) {
    return ctx.reply('🎁 <b>Bitta matndan hammasi</b> — Premium funksiya.\nBir matn yozasiz — u barcha shablonlarda emoji bo‘lib, to‘plamingizga qo‘shiladi.',
      { parse_mode: 'HTML', reply_markup: premium.offerKeyboard() });
  }
  await startNewAction(ctx, s);
  s.templateId = null;
  s.step = 'bulk';
  return ask(ctx, `🎁 <b>Bitta matndan hammasi</b>\n\nMatnni yuboring (<b>${core.MAX_LENGTH}</b> belgigacha) — u barcha shablonlarda emoji bo‘lib, to‘plamingizga qo‘shiladi.`);
}
async function runBulk(ctx, s, raw) {
  const userId = ctx.from.id;
  if (!(await premium.isPremium(userId))) { s.step = null; return askBulk(ctx); }
  const inputs = bulkInputs(raw);
  if (!inputs.length) return say(ctx, warn(`Matn hech bir shablonga mos kelmadi: lotin/rus harflari va raqamlar, ${core.MAX_LENGTH} belgigacha. Qayta yuboring.`));
  if (busyUsers.has(userId)) return say(ctx, `${e('wait')} Oldingi emoji hali yaratilmoqda — biroz kuting.`);
  busyUsers.add(userId);
  s.step = null;
  await clearFlow(ctx, s);
  const progress = await say(ctx, `${e('wait')} <i>Yaratilmoqda... 0/${inputs.length}</i>`).catch(() => null);
  let pack = null, done = 0;
  try {
    for (const input of inputs) {
      try {
        const tgs = core.generateSticker({ ...input, thickness: core.MAX_THICKNESS });
        pack = await emojiPack.addEmoji(ctx.api, { from: ctx.from, botUsername: ctx.me.username, tgs, kind: packKind(s) });
        done++;
        await logEmoji(userId, input, pack);
      } catch (error) {
        console.error(`Hammasi: ${input.templateId} —`, error instanceof GrammyError ? error.description : error.message);
      }
      if (progress) {
        await ctx.api.editMessageText(ctx.chat.id, progress.message_id, `${e('wait')} <i>Yaratilmoqda... ${done}/${inputs.length}</i>`, { parse_mode: 'HTML' }).catch(() => {});
      }
    }
  } finally {
    busyUsers.delete(userId);
    if (progress) {
      s.flow = s.flow.filter((id) => id !== progress.message_id);
      await ctx.api.deleteMessage(ctx.chat.id, progress.message_id).catch(() => {});
    }
  }
  if (!pack) return say(ctx, warn('Emojilarni yaratib bo‘lmadi. Birozdan keyin qayta urinib ko‘ring.'));
  await say(ctx, `🎁 <b>${done} ta ${pack.kind === 'sticker' ? 'stiker' : 'emoji'}</b> to‘plamingizga qo‘shildi!`, { keep: true });
  await deliverResult(ctx, s, pack);
}
bot.command('hammasi', askBulk);
// Emoji / stiker rejimi: shablonlar, rasm/GIF/video va /hammasi natijasi qaysi paketga tushishi.
async function setMode(ctx, kind) {
  const s = session(ctx.chat.id);
  s.kind = kind;
  await showTemplates(ctx, kind === 'sticker'
    ? '🖼 <b>Stiker rejimi</b>\nShablon tanlang, matn yuboring yoki rasm/GIF/video tashlang — hammasi <b>stiker</b> bo‘lib, stiker paketingizga qo‘shiladi.'
    : '✨ <b>Emoji rejimi</b>\nShablon tanlang, matn yuboring yoki rasm/GIF/video tashlang — hammasi <b>emoji</b> bo‘lib, emoji paketingizga qo‘shiladi.');
}
bot.command(['stiker', 'sticker'], (ctx) => setMode(ctx, 'sticker'));
bot.command('emoji', (ctx) => setMode(ctx, 'emoji'));
bot.callbackQuery(/^mode:(emoji|sticker)$/, async (ctx) => {
  await ctx.answerCallbackQuery({ text: ctx.match[1] === 'sticker' ? '🖼 Stiker rejimi' : '✨ Emoji rejimi' });
  await setMode(ctx, ctx.match[1]);
});
bot.command('rasm', photoHelp); // photoHelp — pastda (rasmdan emoji bo'limi)
bot.callbackQuery('bulk', async (ctx) => { await ctx.answerCallbackQuery(); await askBulk(ctx); });

// /start: faqat salomlashuv va pastki menyu. Shablonlar "🎨 Shablonlar" tugmasi bosilganda yuboriladi.
async function showWelcome(ctx) {
  const s = session(ctx.chat.id);
  s.step = null;
  await Promise.all([dropMenu(ctx, s), startNewAction(ctx, s)]);
  await say(ctx,
    `${e('wave')} <b>Salom!</b> Men matnli animatsion emojilar yasayman ${e('star')}\nHar bir emoji sizning shaxsiy emoji paketingizga qo‘shiladi.\n\nBoshlash uchun pastdagi menyudan tanlang ${e('down')}`,
    { keep: true, reply_markup: mainKeyboard(ctx.from.id) });
}
bot.command('start', showWelcome);
bot.command('shablonlar', (ctx) => showTemplates(ctx));

bot.command('paket', async (ctx) => {
  const find = (kind) => emojiPack.findPack(ctx.api, { userId: ctx.from.id, botUsername: ctx.me.username, kind, from: ctx.from }).catch(() => null);
  const [pack, adaptivePack, stickerPack] = await Promise.all([find('emoji'), find('adaptive'), find('sticker')]);
  if (!pack && !adaptivePack && !stickerPack) return say(ctx, `${e('info')} Sizda hali emoji paket yo‘q. /shablonlar orqali birinchi emojini yarating.`, { keep: true });
  const lines = [], rows = [];
  if (pack) {
    lines.push(`${e('palette')} Paket: <b>${escapeHtml(pack.title)}</b>\n${e('star')} Emojilar soni: <b>${pack.count}/${emojiPack.MAX_PER_PACK}</b>`);
    rows.push([ui.urlButton('Emoji paketni ochish', pack.link, ui.RESULT_BUTTONS.open)]);
  }
  if (adaptivePack) {
    lines.push(`🌗 Adaptiv paket: <b>${escapeHtml(adaptivePack.title)}</b>\n${e('star')} Emojilar soni: <b>${adaptivePack.count}/${emojiPack.MAX_PER_PACK}</b>`);
    rows.push([ui.urlButton('Adaptiv paketni ochish', adaptivePack.link, ui.RESULT_BUTTONS.open)]);
  }
  if (stickerPack) {
    lines.push(`🖼 Stiker paket: <b>${escapeHtml(stickerPack.title)}</b>\n${e('star')} Stikerlar soni: <b>${stickerPack.count}/${stickerPack.max}</b>`);
    rows.push([ui.urlButton('Stiker paketni ochish', stickerPack.link, ui.RESULT_BUTTONS.open)]);
  }
  const [emojiLeft, stickerLeft] = await Promise.all([freeLeft(ctx.from.id, 'emoji'), freeLeft(ctx.from.id, 'sticker')]);
  if (Number.isFinite(emojiLeft.left)) {
    lines.push(`🔢 Bepul tarif: emoji — yana <b>${emojiLeft.left}/${emojiLeft.limit}</b>, stiker — yana <b>${stickerLeft.left}/${stickerLeft.limit}</b>\n💎 Premium bilan — cheksiz (/premium)`);
  }
  return say(ctx, lines.join('\n\n'), { keep: true, reply_markup: InlineKeyboard.from(rows) });
});
bot.command('adaptiv', showAdaptive);
bot.callbackQuery('adaptive', async (ctx) => { await ctx.answerCallbackQuery(); await showAdaptive(ctx); });

bot.command('help', (ctx) => say(ctx,
  `${e('info')} <b>Qanday ishlaydi:</b>\n` +
  '1. /shablonlar — shablonni tanlang\n' +
  '2. Matnni yuboring\n' +
  '3. Emoji shaxsiy emoji paketingizga qo‘shiladi (/paket — paket havolasi).\n\n' +
  '🔢 Bepul tarifda — ma’lum songacha emoji va stiker; 💎 <b>Premium</b> bilan cheksiz.\n' +
  '💎 <b>Premium</b> (/premium): har bir emojining <b>.tgs</b> faylini olish; istalgan custom emoji yoki stikerni yuborsangiz — faylini qaytaraman; suv belgisisiz emojilar.\n' +
  '🎁 /hammasi — bitta matndan hamma shablonlarda emoji (Premium).\n' +
  '📸 Rasm, GIF yoki video yuboring — emojiga aylantiraman (bepul).\n' +
  '🖼 /stiker — stiker rejimi: hammasi oddiy <b>stiker</b> bo‘lib, stiker paketingizga tushadi (/emoji — qaytish).\n' +
  '🌗 /adaptiv — rangsiz emoji, Telegram uni matn rangiga bo‘yaydi (alohida paket).\n' +
  '👥 /referal — do‘stlarni taklif qiling va Premium’ni bepul oling.\n' +
  '⚡ Istalgan chatda <code>@' + (bot.botInfo?.username || 'bot') + ' matn</code> yozing — emoji tayyor.\n\n' +
  '<b>Ruxsat etilgan belgilar:</b> lotin va rus harflari, raqamlar va <code>! ? . , : + \' " ; &amp; ^ % $ # @ ( ) * _ -</code>',
  { keep: true }
));

bot.callbackQuery(/^tpl:(.+)$/, async (ctx) => {
  const template = core.getTemplate(ctx.match[1]);
  await ctx.answerCallbackQuery();
  if (!template) return say(ctx, warn('Shablon topilmadi, /shablonlar ni qayta bosing.'));
  if (!(await premiumTemplateAllowed(ctx, template))) return;
  const s = session(ctx.chat.id);
  if (!(await withinFreeLimit(ctx, limitKind(packKind(s, template))))) return;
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

// Matn kiritishni bekor qilish: tanlov va kiritilganlar tozalanadi, shablonlar menyusi qaytadi.
bot.callbackQuery('cancel', async (ctx) => {
  await ctx.answerCallbackQuery({ text: 'Bekor qilindi' });
  const s = session(ctx.chat.id);
  s.templateId = null;
  s.step = null;
  s.draft = {};
  await showTemplates(ctx);
});

bot.callbackQuery(/^size:(\d)$/, async (ctx) => {
  const s = session(ctx.chat.id);
  const size = core.TEXT_SIZES[Number(ctx.match[1])];
  const template = s.templateId && core.getTemplate(s.templateId);
  if (!size || s.step !== 'size' || !s.draft?.text || !template?.textSizes) return ctx.answerCallbackQuery({ text: 'Bu tugma eskirgan. Shablonni qayta tanlang.' });
  await ctx.answerCallbackQuery({ text: `🔠 ${SIZE_LABELS[size]}` });
  return sendSticker(ctx, s, { templateId: template.id, text: s.draft.text, textSize: size });
});

// Eski xabarlardagi qalinlik tugmalari uchun.
bot.callbackQuery(/^th:/, (ctx) => ctx.answerCallbackQuery({ text: 'Bu tugma eskirgan. Qalinlik endi avtomatik.' }));

bot.on('message:text', async (ctx) => {
  // Admin premium emoji yuborsa — uning ID sini qaytaramiz (ui.js ga qo'yish uchun).
  // (Boshqalar uchun custom emoji premium.js da ishlanadi — .tgs fayli.)
  const customEmojis = ui.customEmojisIn(ctx.message);
  if (customEmojis.length && isAdmin(ctx.from.id)) {
    const lines = customEmojis.map(({ id, emoji }) => `<tg-emoji emoji-id="${id}">${escapeHtml(emoji)}</tg-emoji>  <code>{ emoji: '${escapeHtml(emoji)}', id: '${id}' }</code>`);
    return say(ctx, `${e('info')} <b>Premium emoji ID lari</b> — <code>bot/ui.js</code> ga qo‘ying:\n\n${lines.join('\n')}`, { keep: true });
  }

  const s = session(ctx.chat.id);
  const raw = ctx.message.text;
  if (raw.startsWith('/')) return say(ctx, 'Noma’lum buyruq. /help ni bosing.');
  if (s.step === 'bulk') return runBulk(ctx, s, raw);
  if (!s.templateId) {
    return showTemplates(ctx, `${e('palette')} Avval shablonni tanlang:`);
  }
  const template = core.getTemplate(s.templateId);
  // Agar stiker allaqachon yasalgan bo'lsa, yangi matn — yangi stiker.
  if (!s.step) resetSteps(s);

  switch (s.step) {
    case 'size': // kattalik tanlanmay yangi matn yuborildi — matn yangilanadi
    case 'text': {
      const text = core.normalizeText(template, template.wrappedTextTarget ? raw : raw.trim());
      if (!core.validText(template, text)) {
        return say(ctx, warn(`Matnda qo‘llab-quvvatlanmaydigan belgi bor yoki uzunligi <b>${core.textLengthLimit(template)}</b> belgidan oshdi.` +
          (template.wrappedTextTarget ? ' Ko‘pi bilan 2 qator bo‘lishi mumkin.' : '') + ' Qayta yuboring.'));
      }
      if (template.textSizes) {
        s.draft.text = text;
        s.step = 'size';
        return say(ctx, `🔠 <b>Harf kattaligini</b> tanlang:`, { reply_markup: sizeKeyboard() });
      }
      if (template.vectorTextTarget) {
        s.draft.text = text;
        s.step = 'letter';
        return ask(ctx, `${e('letter')} Kvadrat ichidagi katta harfni yuboring (bitta belgi).`);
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
      return ask(ctx, `${e('write')} Familiyani yuboring (kerak bo‘lmasa <code>-</code> yuboring).`);
    }
    case 'lastName': {
      const lastName = raw.trim() === '-' ? '' : raw.trim();
      if (!core.validName(lastName)) return say(ctx, warn('Familiya 20 belgigacha, faqat harflar va tinish belgilaridan iborat bo‘lsin.'));
      s.draft.lastName = lastName;
      s.step = 'number';
      return ask(ctx, `${e('number')} Karta raqamini yuboring (masalan: <code>8600 1234 5678 9012</code>).\n\n${e('warn')} <i>Haqiqiy karta raqamingizni yozmang — bu faqat bezak uchun.</i>`);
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

// ---------------------------------------------------------------- Rasm / GIF / video → emoji (bepul)
// Rasm → statik emoji (WEBP), GIF va video → video emoji (WEBM, ≤3 s). Foydalanuvchi shaklni tanlaydi.
const MEDIA_IMAGE = /^image\/(jpeg|png|webp)$/;
const MEDIA_VIDEO = /^(image\/gif|video\/(mp4|webm|quicktime|x-matroska|mpeg4?))$/;
/** Xabardagi media: { fileId, video, size } yoki null. */
function mediaOf(message) {
  if (message.animation) return { fileId: message.animation.file_id, video: true, size: message.animation.file_size };
  if (message.video) return { fileId: message.video.file_id, video: true, size: message.video.file_size };
  if (message.video_note) return { fileId: message.video_note.file_id, video: true, size: message.video_note.file_size };
  if (message.photo) { const p = message.photo.at(-1); return { fileId: p.file_id, video: false, size: p.file_size }; }
  const doc = message.document;
  if (doc && MEDIA_IMAGE.test(doc.mime_type || '')) return { fileId: doc.file_id, video: false, size: doc.file_size };
  if (doc && MEDIA_VIDEO.test(doc.mime_type || '')) return { fileId: doc.file_id, video: true, size: doc.file_size };
  return null;
}
bot.on(['message:photo', 'message:animation', 'message:video', 'message:video_note', 'message:document'], async (ctx, next) => {
  if (ctx.chat.type !== 'private') return next();
  const media = mediaOf(ctx.message);
  if (!media) return next();
  if (media.size && media.size > photoEmoji.MAX_INPUT) return say(ctx, warn('Fayl juda katta — <b>20 MB</b> gacha bo‘lsin.'));
  if (media.video && !photoEmoji.videoSupported()) return say(ctx, warn('GIF/video → emoji hozircha mavjud emas. Rasm yuborib ko‘ring.'));
  const s = session(ctx.chat.id);
  const sticker = s.kind === 'sticker';
  if (!(await withinFreeLimit(ctx, sticker ? 'sticker' : 'emoji'))) return;
  await startNewAction(ctx, s);
  s.photo = null;
  s.media = { ...media, kind: sticker ? 'sticker' : 'emoji' };
  const note = (media.video ? '\n<i>Videoning birinchi 3 soniyasi olinadi, ovozsiz.</i>' : '') +
    (sticker ? '\n<i>🖼 Stiker rejimi — natija stiker paketingizga qo‘shiladi (/emoji — emoji rejimi).</i>' : '');
  return say(ctx, `${media.video ? '🎬' : '📸'} ${sticker ? 'Stiker' : 'Emoji'} <b>shaklini</b> tanlang:${note}`, { reply_markup: { inline_keyboard: photoEmoji.shapeButtons({ video: media.video, sticker }) } });
});
async function photoHelp(ctx) {
  return say(ctx, '📸 <b>Rasm, GIF yoki video → emoji</b> (bepul)\n\n' +
    'Menga <b>rasm</b>, <b>GIF</b> yoki <b>video</b> yuboring (asosiy narsa markazda bo‘lsin) — uni doira, yumaloq yoki kvadrat emojiga aylantirib, to‘plamingizga qo‘shaman.\n\n' +
    '• Rasm → oddiy emoji\n• GIF / video → harakatlanuvchi emoji (birinchi 3 soniya, ovozsiz)\n• Hajmi — 20 MB gacha\n\n' +
    '🖼 <b>Stiker</b> kerakmi? /stiker ni bosing — keyin yuborganlaringiz katta stiker bo‘lib, stiker paketingizga qo‘shiladi (asl ko‘rinishda, kesmasdan ham bo‘ladi).');
}
bot.callbackQuery('photo:help', async (ctx) => { await ctx.answerCallbackQuery(); await photoHelp(ctx); });
bot.callbackQuery(/^photo:(circle|round|square|original|cutout|cancel)$/, async (ctx) => {
  const shape = ctx.match[1];
  const s = session(ctx.chat.id);
  // Eski sessiyalar: s.photo (faqat rasm fayl ID si).
  const media = s.media || (s.photo ? { fileId: s.photo, video: false } : null);
  if (shape === 'cancel') { await ctx.answerCallbackQuery({ text: 'Bekor qilindi' }); s.photo = null; s.media = null; return clearFlow(ctx, s); }
  if (!media) return ctx.answerCallbackQuery({ text: 'Fayl topilmadi — qaytadan yuboring.' });
  const sticker = media.kind === 'sticker';
  if (shape === 'cutout' && (media.video || !photoEmoji.removeBgKey())) return ctx.answerCallbackQuery({ text: 'Bu shakl hozir mavjud emas.' });
  if (shape === 'original' && !sticker) return ctx.answerCallbackQuery({ text: 'Bu shakl faqat stikerlar uchun.' });
  if (busyUsers.has(ctx.from.id)) return ctx.answerCallbackQuery({ text: 'Oldingi emoji hali yaratilmoqda — kuting.' });
  const { left, limit } = await freeLeft(ctx.from.id, sticker ? 'sticker' : 'emoji');
  if (left <= 0) {
    await ctx.answerCallbackQuery();
    return ctx.reply(limitText(sticker ? 'sticker' : 'emoji', limit), { parse_mode: 'HTML', reply_markup: premium.offerKeyboard() });
  }
  await ctx.answerCallbackQuery({ text: '⏳ Yaratilmoqda...' });
  s.photo = null;
  s.media = null;
  await clearFlow(ctx, s);
  busyUsers.add(ctx.from.id);
  const progress = await say(ctx, `${e('wait')} <i>${media.video ? 'Video' : 'Rasm'} ${sticker ? 'stikerga' : 'emojiga'} aylantirilmoqda...</i>`).catch(() => null);
  let pack;
  try {
    const source = await photoEmoji.downloadFile(ctx.api, token, media.fileId);
    const options = sticker ? { size: photoEmoji.STICKER_SIZE } : {};
    const file = media.video ? await photoEmoji.makeVideoEmoji(source, shape, options) : await photoEmoji.makePhotoEmoji(source, shape, options);
    pack = await emojiPack.addEmoji(ctx.api, {
      from: ctx.from, botUsername: ctx.me.username, tgs: file, kind: sticker ? 'sticker' : 'emoji',
      format: media.video ? 'video' : 'static', emoji: media.video ? '🎬' : '🖼'
    });
  } catch (error) {
    console.error('Media → emoji xatosi:', error instanceof GrammyError ? error.description : error.message);
    const text = warn(escapeHtml(error instanceof GrammyError ? 'Emojini to‘plamga qo‘shib bo‘lmadi. Keyinroq urinib ko‘ring.' : error.message));
    if (progress) await ctx.api.editMessageText(ctx.chat.id, progress.message_id, text, { parse_mode: 'HTML' }).catch(() => {});
    return;
  } finally {
    busyUsers.delete(ctx.from.id);
  }
  if (progress) {
    s.flow = s.flow.filter((id) => id !== progress.message_id);
    await ctx.api.deleteMessage(ctx.chat.id, progress.message_id).catch(() => {});
  }
  // Foydalanuvchi rasmi/videosi emoji kanalga yuborilmaydi (shaxsiy).
  await logEmoji(ctx.from.id, { templateId: media.video ? 'video' : 'photo', text: '' }, pack);
  await deliverResult(ctx, s, pack);
});

bot.on('message', (ctx) => say(ctx, `${e('write')} Menga matn yuboring yoki /shablonlar ni bosing.`));

bot.catch((err) => {
  const error = err.error;
  console.error(`Xato (update ${err.ctx.update.update_id}):`, error instanceof GrammyError ? error.description : error);
});

bot.api.setMyCommands([
  { command: 'shablonlar', description: 'Shablonni tanlash' },
  { command: 'paket', description: 'Mening emoji paketim' },
  { command: 'premium', description: 'Premium — TGS fayllar' },
  { command: 'hammasi', description: 'Bitta matndan butun paket' },
  { command: 'referal', description: 'Do‘stlar — bepul Premium' },
  { command: 'rasm', description: 'Rasm/GIF/video → emoji' },
  { command: 'adaptiv', description: 'Adaptiv (rangsiz) emojilar' },
  { command: 'stiker', description: 'Stiker rejimi (stiker paket)' },
  { command: 'emoji', description: 'Emoji rejimi' },
  { command: 'help', description: 'Yordam' }
]).catch(() => {});

// Bot tavsifi: description — bo'sh chatda "Start" tugmasi ustida, short description — bot profilida.
// Har ishga tushganda qayta yoziladi (bir xil matn — hech narsa o'zgarmaydi).
bot.api.setMyDescription(
  '✨ Matnli animatsion emojilar yasaydigan bot.\n\n' +
  '1. Shablonni tanlang\n' +
  '2. Matningizni yuboring\n' +
  '3. Tayyor emoji shaxsiy emoji paketingizga qo‘shiladi\n\n' +
  '📸 Rasm, GIF va videodan emoji — bepul. 🖼 Stikerlar ham (/stiker). 🎁 Bitta matndan butun paket, 💎 TGS fayllar — Premium’da.\n' +
  '🎨 Studio’da rang va qalinlikni o‘zingiz sozlashingiz mumkin.'
).catch((error) => console.error('Bot tavsifini o‘rnatib bo‘lmadi:', error.description || error.message));
bot.api.setMyShortDescription('✨ Matnli animatsion emojilar yasayman — matn yuboring, emoji paketingizga qo‘shaman.')
  .catch((error) => console.error('Qisqa tavsifni o‘rnatib bo‘lmadi:', error.description || error.message));

// Render (yoki boshqa hosting) — webhook rejimi; kompyuterda — polling.
// Render RENDER_EXTERNAL_URL ni o'zi beradi; boshqa hostingda WEBHOOK_URL ni qo'lda bering.
const publicUrl = (process.env.WEBHOOK_URL || process.env.RENDER_EXTERNAL_URL || '').replace(/\/$/, '') || null;
// Mini App manzili (HTTPS bo'lishi shart). Render'da avtomatik: <publicUrl>/app/.
// Kompyuterda sinash uchun WEBAPP_URL ga HTTPS tunnel manzilini bering (masalan, ngrok: https://xxxx.ngrok-free.app/app/).
const WEBAPP_URL = process.env.WEBAPP_URL || (publicUrl ? `${publicUrl}/app/` : null);

async function main() {
  await store.connect();
  console.log(`Baza: ${store.kind}`);
  await bot.init(); // bot username Mini App uchun ham kerak
  const port = Number(process.env.PORT) || 3000;
  const crypto = require('crypto');
  const secret = crypto.createHash('sha256').update(token).digest('hex');
  const webhook = publicUrl
    ? {
        path: `/telegram/${secret.slice(0, 32)}`,
        secret,
        // Javob Telegram'ga darhol qaytariladi (webapp.js), update esa shu yerda fonda ishlanadi.
        process: (update) => bot.handleUpdate(update).catch((error) => console.error('Update xatosi:', error.message))
      }
    : null;
  const studio = studioApi();
  createServer({
    token, createEmoji: createEmojiFromApp, getProfile: getProfileFromApp, config: () => ({ bot: bot.botInfo.username }), webhook,
    routes: studio.routes, getThumb: studio.getThumb
  }).listen(port, () => {
    console.log(`HTTP server: port ${port} (Mini App: http://localhost:${port}/app/)`);
  });
  await setupMenuButton();
  premium.start(bot.api); // userbot (@CardXabarBot), to'lovlarni tekshirish va eslatmalar
  if (webhook) {
    await bot.api.setWebhook(publicUrl + webhook.path, { secret_token: secret })
      .then(() => console.log(`Webhook o‘rnatildi: ${publicUrl}`))
      .catch((error) => console.error('Webhookni o‘rnatib bo‘lmadi (BOT_TOKEN to‘g‘rimi?):', error.description || error.message));
  } else {
    bot.start({ onStart: (info) => console.log(`Bot ishga tushdi (polling): @${info.username}`) });
  }
}
/** Chat pastidagi "Menu" tugmasi Mini App'ni ochadi. */
async function setupMenuButton() {
  if (!WEBAPP_URL) {
    console.log('Mini App: WEBAPP_URL yo‘q — Menu tugmasi o‘rnatilmadi (Render’da avtomatik bo‘ladi).');
    return;
  }
  await bot.api.setChatMenuButton({ menu_button: { type: 'web_app', text: 'Studio', web_app: { url: WEBAPP_URL } } })
    .then(() => console.log(`Mini App: ${WEBAPP_URL}`))
    .catch((error) => console.error('Menu tugmasini o‘rnatib bo‘lmadi:', error.description || error.message));
}

if (require.main === module) {
  // Kutilmagan xato botni butunlay o'chirib yubormasin — logga yoziladi, bot ishlashda davom etadi.
  process.on('unhandledRejection', (reason) => console.error('Kutilmagan xato (promise):', reason?.stack || reason));
  process.on('uncaughtException', (error) => console.error('Kutilmagan xato:', error?.stack || error));
  main().catch((error) => {
    console.error('Bot ishga tushmadi:', error.message);
    if (/mongo|ECONNREFUSED|querySrv|authentication|Server selection/i.test(error.message)) {
      console.error('MongoDB ga ulanib bo‘lmadi: MONGODB_URI ni va Atlas → Network Access (IP ruxsati) ni tekshiring.');
    }
    process.exit(1);
  });
}

module.exports = bot; // testlar uchun
module.exports.createEmojiFromApp = createEmojiFromApp;
module.exports.getProfileFromApp = getProfileFromApp;

module.exports.studioApi = studioApi;
module.exports.premium = premium;
