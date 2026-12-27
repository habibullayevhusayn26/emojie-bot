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
const banner = require('./banner');
const { createSubscription } = require('./subscription');
const { createServer } = require('./webapp');
const { e, escapeHtml } = ui;

const token = process.env.BOT_TOKEN;
if (!token) {
  console.error('BOT_TOKEN topilmadi. bot/.env faylini yarating (namuna: bot/.env.example).');
  process.exit(1);
}
const bot = new Bot(token, { client: { timeoutSeconds: 60 } });
const store = createStore();
bot.api.config.use(ui.premiumFallback());

const sessions = new Map();
const freshSession = () => ({ templateId: null, step: null, draft: {}, flow: [], menuMsg: null, stickerMsg: null, admin: null, kind: 'emoji' });
function session(chatId) {
  if (!sessions.has(chatId)) sessions.set(chatId, freshSession());
  return sessions.get(chatId);
}

const seenUpdates = new Set();
bot.use((ctx, next) => {
  const id = ctx.update.update_id;
  if (seenUpdates.has(id)) return;
  seenUpdates.add(id);
  if (seenUpdates.size > 5000) seenUpdates.delete(seenUpdates.values().next().value);
  return next();
});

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

bot.use(async (ctx, next) => {
  if (!ctx.from || ctx.from.is_bot) return next();
  const user = await store.touchUser(ctx.from).catch((error) => { console.error('Foydalanuvchini saqlab bo‘lmadi:', error.message); return null; });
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

const premium = createPremium({ store, isAdmin, adminIds: [...ADMIN_IDS], token, api: bot.api });
const referral = createReferral({ store, premium });
bot.use(referral.capture);

const MENU = [
  [['✨ Emoji yasash', 'emoji', 'primary'], ['🖼 Stiker yasash', 'stiker', 'primary']],
  [['📸 Rasm va video', 'rasm'], ['🎁 Matndan to‘plam', 'hammasi']],
  [['🏞 Banner emoji', 'banner', 'primary'], ['📦 Mening paketlarim', 'paket', 'success']],
  [['💎 Premium', 'premium'], ['👥 Do‘stlar', 'referal']],
  [['❓ Yordam', 'help']]
];
const ADMIN_BUTTON = '🛠 Admin panel';
const MENU_COMMANDS = new Map(MENU.flat().map(([text, command]) => [text, command]));
function mainKeyboard(userId) {
  const rows = MENU.map((row) => row.map(([text, , style]) => ({ text, style })));
  if (isAdmin(userId)) rows.at(-1).push({ text: ADMIN_BUTTON });
  return { keyboard: rows, resize_keyboard: true, is_persistent: true, input_field_placeholder: 'Matn yozing yoki menyudan tanlang' };
}
MENU_COMMANDS.set(ADMIN_BUTTON, 'admin');
MENU_COMMANDS.set('🎨 Shablonlar', 'shablonlar');
MENU_COMMANDS.set('📦 Mening paketim', 'paket');
MENU_COMMANDS.set('🎁 Hammasi bitta matndan', 'hammasi');
MENU_COMMANDS.set('📸 Rasm/video → emoji', 'rasm');
MENU_COMMANDS.set('📸 Rasmdan emoji', 'rasm');
MENU_COMMANDS.set('🛍 Savdo stikerlari', 'savdo');
MENU_COMMANDS.set('🌗 Adaptiv emoji', 'adaptiv');
bot.use((ctx, next) => {
  const message = ctx.message;
  const command = message?.text && ctx.chat.type === 'private' ? MENU_COMMANDS.get(message.text.trim()) : null;
  if (command) {
    const s = session(ctx.chat.id);
    if (['bulk', 'color', 'banner', 'bannerColor'].includes(s.step)) s.step = null;
    message.text = '/' + command;
    message.entities = [{ type: 'bot_command', offset: 0, length: command.length + 1 }];
  }
  return next();
});

const subscription = createSubscription({ store, isAdmin, onPassed: (ctx) => showWelcome(ctx) });
bot.use(subscription.middleware);

bot.use(createAdmin({ store, session, subscription, premium, mainKeyboard }));

bot.use(premium.composer);

bot.use(referral.composer);
bot.use(createInline({
  core, store, isAdmin, watermarkFor,
  storageChat: () => Number(process.env.INLINE_STORAGE_CHAT_ID) || [...ADMIN_IDS][0] || null
}).composer);

async function watermarkFor(userId) {
  const s = await premium.settings();
  if (!s.watermark || await premium.isPremium(userId)) return null;
  return bot.botInfo?.username || null;
}

const KIND_WORD = { emoji: 'emoji', sticker: 'stiker' };
async function freeLeft(userId, kind = 'emoji') {
  const { freeLimit } = await premium.settings();
  if (!freeLimit || await premium.isPremium(userId)) return { left: Infinity, limit: 0 };
  const user = await store.getUser(userId).catch(() => null);
  const used = (kind === 'sticker' ? user?.stickerCount : user?.emojiCount) || 0;
  return { left: Math.max(0, freeLimit - used), limit: freeLimit, used };
}
const limitText = (kind, limit) => `🔢 Bepul tarifda ko‘pi bilan <b>${limit} ta ${KIND_WORD[kind]}</b> yasash mumkin — limitingiz tugadi.\n\n💎 <b>Premium</b> bilan — cheksiz ${KIND_WORD[kind]}lar (do‘stlarni taklif qilib bepul ham olishingiz mumkin).`;
async function withinFreeLimit(ctx, kind) {
  const { left, limit } = await freeLeft(ctx.from.id, kind);
  if (left > 0) return true;
  await ctx.reply(limitText(kind, limit), { parse_mode: 'HTML', reply_markup: premium.offerKeyboard() }).catch(() => {});
  return false;
}
const { isSticker } = emojiPack;
const packKind = (s, template) => (template?.shop ? template.pack || 'shop' : template?.adaptive ? 'adaptive' : s.kind === 'sticker' ? 'sticker' : 'emoji');
const limitKind = (kind) => (isSticker(kind) ? 'sticker' : 'emoji');

async function say(ctx, text, { keep = false, ...extra } = {}) {
  const message = await ctx.reply(text, { parse_mode: 'HTML', ...extra });
  if (!keep) session(ctx.chat.id).flow.push(message.message_id);
  return message;
}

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
  await ctx.api.editMessageReplyMarkup(ctx.chat.id, id, { reply_markup: { inline_keyboard: [] } }).catch(() => {});
}
async function startNewAction(ctx, s) {
  await Promise.all([clearFlow(ctx, s), dropStickerButtons(ctx, s)]);
}

const SECTIONS = {
  shop: { icon: '🛍', name: 'Savdo stikerlari', templates: core.SHOP_TEMPLATES, style: 'primary' },
  dev: { icon: '👨‍💻', name: 'Dasturchilar uchun 3D', templates: core.DEV_TEMPLATES, style: 'success' }
};
const MODES = [['emoji', '✨ Emoji'], ['sticker', '🖼 Stiker'], ...Object.entries(SECTIONS).map(([kind, { icon, name }]) => [kind, `${icon} ${name}`])];
const modeOf = (s) => (MODES.some(([kind]) => kind === s.kind) ? s.kind : 'emoji');
function templatesKeyboard(s = {}, sectionPack = null) {
  const mode = modeOf(s), section = SECTIONS[mode];
  const tab = section ? 'sticker' : mode;
  const rows = [MODES.slice(0, 2).map(([kind, label]) => ({ text: `${kind === tab ? '✅ ' : ''}${label}`, callback_data: `mode:${kind}`, style: kind === tab ? 'success' : undefined }))];
  if (mode === 'sticker') for (const [kind, { icon, name, templates, style }] of Object.entries(SECTIONS)) rows.push([{ text: `${icon} ${name} (${templates.length} ta)`, callback_data: `mode:${kind}`, style }]);
  const list = section ? section.templates : core.TEMPLATES.filter((template) => !template.adaptive && !template.shop);
  list.forEach((template, index) => {
    if (index % 6 === 0) rows.push([]);
    const look = ui.TEMPLATE_BUTTONS[template.id] || {};
    rows.at(-1).push(ui.button(String(index + 1), `tpl:${template.id}`, look));
  });
  if (section) {
    if (sectionPack) rows.push([ui.urlButton(`Paketimni ochish (${sectionPack.count})`, sectionPack.link, ui.RESULT_BUTTONS.open)]);
    rows.push([{ text: '⬅️ Stiker yasash', callback_data: 'mode:sticker' }]);
  } else {
    if (mode === 'emoji') rows.push([{ text: '🌗 Adaptiv emojilar', callback_data: 'adaptive', style: 'success' }]);
    rows.push([
      { text: '🎁 Hammasi bitta matndan', callback_data: 'bulk', style: 'primary' },
      { text: mode === 'sticker' ? '📸 Rasm/GIF/video → stiker' : '📸 Rasm/GIF/video → emoji', callback_data: 'photo:help', style: 'primary' }
    ]);
  }
  if (WEBAPP_URL) rows.push([{ text: '🎨 Studio’da ochish', web_app: { url: WEBAPP_URL }, style: 'success' }]);
  return InlineKeyboard.from(rows);
}
const MODE_NOTES = {
  emoji: '✨ Rejim: <b>Emoji</b> — natija emoji paketingizga qo‘shiladi.',
  sticker: '🖼 Rejim: <b>Stiker</b> — natija stiker paketingizga qo‘shiladi.',
  shop: '🛍 Bo‘lim: <b>Savdo stikerlari</b> — natija alohida «Savdo stikerlari» paketingizga qo‘shiladi.',
  dev: '👨‍💻 Bo‘lim: <b>Dasturchilar uchun 3D</b> — natija alohida «Dev stikerlar» paketingizga qo‘shiladi.'
};
const TEMPLATE_IMAGES = { emoji: path.join(__dirname, 'assets', 'templates.png'), shop: path.join(__dirname, 'assets', 'stickers.png'), dev: path.join(__dirname, 'assets', 'dev-stickers.png') };
const templateImageIds = {};
async function showTemplates(ctx, text = `${e('palette')} Shablonni tanlang:`) {
  const s = session(ctx.chat.id);
  s.step = null;
  await Promise.all([dropMenu(ctx, s), startNewAction(ctx, s)]);
  const mode = modeOf(s);
  const sectionPack = SECTIONS[mode]
    ? await emojiPack.findPack(ctx.api, { userId: ctx.from.id, botUsername: ctx.me.username, kind: mode, from: ctx.from }).catch(() => null)
    : null;
  const caption = `${text}\n\n${MODE_NOTES[mode]}\nRasmdagi raqamga qarab, pastdagi tugmani bosing ${e('down')}`;
  const reply_markup = templatesKeyboard(s, sectionPack);
  const image = SECTIONS[mode] ? mode : 'emoji';
  try {
    const message = await ctx.replyWithPhoto(templateImageIds[image] || new InputFile(TEMPLATE_IMAGES[image]), { caption, parse_mode: 'HTML', reply_markup });
    templateImageIds[image] = message.photo.at(-1).file_id;
    s.menuMsg = message.message_id;
  } catch (error) {
    console.error('Shablonlar rasmini yuborib bo‘lmadi:', error.message);
    templateImageIds[image] = null;
    const message = await say(ctx, text, { reply_markup, keep: true });
    s.menuMsg = message.message_id;
  }
}
function resultKeyboard(pack) {
  return InlineKeyboard.from([
    [ui.urlButton(SECTIONS[pack.kind] ? `${SECTIONS[pack.kind].name} — ochish` : isSticker(pack.kind) ? 'Stiker paketni ochish' : 'Emoji paketni ochish', pack.link, ui.RESULT_BUTTONS.open)],
    ...(pack.customEmojiId ? [[ui.button('TGS fayl', `tgs:${pack.customEmojiId}`, ui.RESULT_BUTTONS.tgs)]] : []),
    [
      ui.button('Boshqa matn', 'again', ui.RESULT_BUTTONS.again),
      ui.button('Boshqa shablon', 'list', ui.RESULT_BUTTONS.list)
    ]
  ]);
}

const cancelKeyboard = () => InlineKeyboard.from([[ui.button('Bekor qilish', 'cancel', { style: 'danger', icon: { emoji: '✖️', id: '' } })]]);
const ask = (ctx, text) => say(ctx, text, { reply_markup: cancelKeyboard() });

const TITLE_ERROR = `Matn <b>${core.SHOP_TITLE.maxLength}</b> belgigacha va ko‘pi bilan <b>${core.SHOP_TITLE.maxLines}</b> qator bo‘lsin: lotin/rus harflari, raqamlar va tinish belgilari. Qayta yuboring.`;
const askTitle = (ctx, template) => say(ctx, `${e('write')} Stikerning <b>asosiy matnini</b> yuboring (<b>${core.SHOP_TITLE.maxLength}</b> belgigacha). Hozirgisi:\n<code>${escapeHtml(template.title)}</code>\n\n` +
  '🔲 So‘zni oq ramkaga olish uchun yulduzcha ichiga yozing: <code>*UC* bor</code>\n↩️ Yangi qatorni o‘zingiz ham ajratishingiz mumkin.', {
  reply_markup: InlineKeyboard.from([
    [{ text: '✅ Asl matn qolsin', callback_data: 'keep', style: 'success' }],
    [{ text: '✖️ Bekor qilish', callback_data: 'cancel', style: 'danger' }]
  ])
});

function textPrompt(template) {
  if (template.shop) return `${e('write')} Stikerning pastidagi yozuvni yuboring (<b>${core.textLengthLimit(template)}</b> belgigacha). Masalan, do‘koningiz nomi.`;
  if (template.wrappedTextTarget) {
    return `${e('write')} Matnni yuboring (<b>${core.textLengthLimit(template)}</b> belgigacha, ko‘pi bilan 2 qator).`;
  }
  if (template.fitText && !template.adaptive) {
    return `${e('write')} Emoji ichidagi matnni yuboring (<b>${core.textLengthLimit(template)}</b> belgigacha). Ikki so‘z bo‘lsa — o‘zi ikki qatorga joylanadi.`;
  }
  if (template.adaptive) {
    return `🌗 Matnni yuboring (<b>${core.textLengthLimit(template)}</b> belgigacha). Iloji boricha katta yoziladi; ikki so‘z bo‘lsa — ikki qatorga.\n\n` +
      '<i>Adaptiv emoji rangsiz: Telegram uni har joyda matn rangiga bo‘yaydi (kunduzgi/tungi rejimda ham).</i>';
  }
  return `${e('write')} Emoji ichidagi matnni yuboring (<b>${core.textLengthLimit(template)}</b> belgigacha).`;
}

async function showAdaptive(ctx) {
  const s = session(ctx.chat.id);
  s.kind = 'emoji';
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
  s.step = template.bankCardTarget ? 'firstName' : template.title ? 'title' : 'text';
  return template;
}
async function askFirstStep(ctx, s) {
  const template = resetSteps(s);
  if (template.bankCardTarget) return ask(ctx, `${e('card')} Karta egasining ismini yuboring (<b>20</b> belgigacha).`);
  return template.title ? askTitle(ctx, template) : ask(ctx, textPrompt(template));
}
const warn = (text) => `${e('warn')} ${text}`;

const SIZE_LABELS = { 1: 'Odatiy', 1.2: 'Katta', 1.4: 'Juda katta', 1.6: 'Eng katta' };
function sizeKeyboard() {
  const buttons = core.TEXT_SIZES.map((size, i) => ({ text: SIZE_LABELS[size], callback_data: `size:${i}`, style: i === core.TEXT_SIZES.length - 1 ? 'success' : undefined }));
  return InlineKeyboard.from([buttons.slice(0, 2), buttons.slice(2), [{ text: '✖️ Bekor qilish', callback_data: 'cancel', style: 'danger' }]]);
}
async function premiumTemplateAllowed(ctx, template) {
  if (!template?.premium || (await premium.isPremium(ctx.from.id))) return true;
  await ctx.reply(`💎 <b>${escapeHtml(template.name)}</b> shabloni — faqat <b>Premium</b> obunachilar uchun.\nPremium bilan harf kattaligini ham o‘zingiz tanlaysiz.`,
    { parse_mode: 'HTML', reply_markup: premium.offerKeyboard() });
  return false;
}

const PHONE_PROMPT = '📞 Stikerga yoziladigan <b>telefon raqamni</b> yuboring. Masalan: <code>+998 90 123 45 67</code>';
const PHONE_ERROR = 'Telefon raqamni to‘g‘ri yuboring. Masalan: <code>+998 90 123 45 67</code>';
function colorKeyboard() {
  const buttons = ui.SHOP_COLORS.map(({ text, style }, i) => ({ text, callback_data: `col:${i}`, style }));
  return InlineKeyboard.from([buttons.slice(0, 3), buttons.slice(3, 6), buttons.slice(6), [{ text: '✖️ Bekor qilish', callback_data: 'cancel', style: 'danger' }]]);
}
const askColor = (ctx) => say(ctx, `${e('palette')} <b>Rangni tanlang</b>\n\nYoki o‘z rangingiz kodini yuboring, masalan: <code>#FF8800</code>`, { reply_markup: colorKeyboard() });
function shopInput(template, draft, hex) {
  const colors = hex ? core.groupColorMap(template, { main: hex }) : {};
  return { templateId: template.id, title: draft.title, text: draft.text, phone: draft.phone, colors: Object.keys(colors).length ? colors : undefined };
}
const finishShop = (ctx, s, hex) => sendSticker(ctx, s, shopInput(core.getTemplate(s.templateId), s.draft, hex));
const adminDetail = (userId, error) => error && isAdmin(userId) ? `\n\n🛠 Sabab (faqat adminga ko‘rinadi): <code>${escapeHtml(error.description || error.message)}</code>` : '';
const packError = (userId, error, text) => warn(emojiPack.limitNotice(error) || text) + adminDetail(userId, error);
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
      data = core.generateSticker({ ...input, thickness: core.MAX_THICKNESS, watermark });
    } catch (error) {
      return fail(warn(escapeHtml(error.message)));
    }
    try {
      pack = await emojiPack.addEmoji(ctx.api, { from: ctx.from, botUsername: ctx.me.username, tgs: data, kind: packKind(s, core.getTemplate(input.templateId)), onWait: (seconds) => showError(`${e('wait')} <i>Telegram navbatga qo‘ydi, ${emojiPack.waitText(seconds)} kutilmoqda...</i>`) });
    } catch (error) {
      console.error('Emoji pack xatosi:', error instanceof GrammyError ? error.description : error);
      return fail(packError(ctx.from.id, error, `${isSticker(packKind(s, core.getTemplate(input.templateId))) ? 'Stikerni' : 'Emojini'} paketga qo‘shib bo‘lmadi. Birozdan keyin qayta urinib ko‘ring.`));
    }
  } finally {
    if (!errorShown) await removeProgress();
  }
  await logEmoji(ctx.from.id, input, pack);
  shareToChannel(input, pack);
  s.step = null;
  await deliverResult(ctx, s, pack);
}

function shareToChannel(input, pack) {
  if (core.getTemplate(input.templateId)?.phone) return;
  announceEmoji(bot.api, store, { pack, input, botUsername: bot.botInfo.username })
    .catch((error) => console.error('Kanalga yuborib bo‘lmadi:', error.description || error.message));
}
async function logEmoji(userId, input, pack) {
  await store.logEmoji({
    userId,
    templateId: input.templateId,
    text: input.text ?? [input.firstName, input.lastName].filter(Boolean).join(' '),
    packName: pack.name,
    customEmojiId: pack.customEmojiId || null,
    kind: limitKind(pack.kind)
  }).catch((error) => console.error('Emojini bazaga yozib bo‘lmadi:', error.message));
  referral.onEmoji(bot.api, userId).catch((error) => console.error('Referal xatosi:', error.message));
}
async function deliverResult(ctx, s, pack) {
  const sticker = isSticker(pack.kind);
  const word = sticker ? 'Stiker' : 'Emoji', words = sticker ? 'stikerlar' : 'emojilar';
  const preview = pack.customEmojiId ? `<tg-emoji emoji-id="${pack.customEmojiId}">✨</tg-emoji> ` : '';
  if (sticker && pack.fileId) {
    await ctx.api.sendSticker(ctx.chat.id, pack.fileId).catch(() => null);
  }
  const { left, limit } = await freeLeft(ctx.chat.id, sticker ? 'sticker' : 'emoji').catch(() => ({ left: Infinity }));
  const text =
    `${preview}${e('check')} <b>${pack.created ? `${word} paketingiz yaratildi!` : `${word} paketingizga qo‘shildi!`}</b>\n\n` +
    `${e('palette')} Paket: <b>${escapeHtml(pack.title)}</b>\n` +
    `${e('star')} ${sticker ? 'Stikerlar' : 'Emojilar'} soni: <b>${pack.count}/${pack.max || emojiPack.MAX_PER_PACK}</b>\n` +
    (Number.isFinite(left) ? `🔢 Bepul tarifda yana: <b>${left}/${limit}</b> ta\n` : '') +
    `\n<i>Paketni bir marta qo‘shib oling — keyingi ${words} unga avtomatik tushadi.</i>`;
  const options = { keep: true, reply_markup: resultKeyboard(pack), link_preview_options: { is_disabled: true } };
  const sent = await say(ctx, text, options).catch(() => say(ctx, text.replace(preview, ''), options));
  await dropStickerButtons(ctx, s);
  s.stickerMsg = sent.message_id;
}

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
      watermark
    }
  };
}
const str = (value) => (typeof value === 'string' ? value : '');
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
  const phone = str(body.phone).trim();
  const title = template.title ? core.normalizeTitle(str(body.title)) : '';
  if (title && !core.validTitle(title)) return { error: `Asosiy matn ${core.SHOP_TITLE.maxLength} belgigacha, ko‘pi bilan ${core.SHOP_TITLE.maxLines} qator bo‘lsin: lotin/rus harflari, raqamlar va tinish belgilari.` };
  if (template.phone && !core.phoneLines(phone)) return { error: 'Telefon raqamni to‘g‘ri yozing. Masalan: +998 90 123 45 67' };
  if (!text.trim() || !core.validText(template, text)) return { error: `Matnda ruxsat etilmagan belgi bor yoki ${core.textLengthLimit(template)} belgidan uzun.` };
  if (template.vectorTextTarget) {
    const letter = str(body.letter).trim();
    if (!letter || !core.validLetter(letter)) return { error: 'Kvadrat uchun bitta harf kiriting.' };
    return { input: { ...base, text, letter } };
  }
  return { input: { ...base, text, ...(template.phone ? { phone } : {}), ...(title ? { title } : {}) } };
}
async function loadSession(chatId) {
  if (!sessions.has(chatId)) {
    const saved = await store.loadSession(chatId).catch(() => null);
    sessions.set(chatId, { ...freshSession(), ...saved });
  }
  return sessions.get(chatId);
}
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
  const template = core.getTemplate(input.templateId);
  const kind = packKind({}, template);
  if (template.premium && !(await premium.isPremium(user.id))) {
    return fail(402, 'Bu shablon — faqat Premium obunachilar uchun.', { reason: 'premium' });
  }
  const { left, limit } = await freeLeft(user.id, limitKind(kind));
  if (left <= 0) return fail(402, `Bepul tarifda ko‘pi bilan ${limit} ta ${KIND_WORD[limitKind(kind)]} yasash mumkin — limit tugadi. Premium bilan cheksiz.`, { reason: 'limit' });
  if (busyUsers.has(user.id)) return fail(429, 'Oldingi emoji hali yaratilmoqda — biroz kuting.');

  let pack;
  busyUsers.add(user.id);
  try {
    const tgs = core.generateSticker({ ...input, watermark: await watermarkFor(user.id).catch(() => null) });
    pack = await emojiPack.addEmoji(bot.api, { from: user, botUsername: bot.botInfo.username, tgs, kind });
  } catch (err) {
    console.error('Mini App emoji xatosi:', err instanceof GrammyError ? err.description : err.message);
    return fail(500, emojiPack.limitNotice(err) || (err instanceof GrammyError ? 'Paketga qo‘shib bo‘lmadi. Keyinroq urinib ko‘ring.' : err.message));
  } finally {
    busyUsers.delete(user.id);
  }
  await logEmoji(user.id, input, pack);
  shareToChannel(input, pack);

  const s = await loadSession(user.id);
  const ctx = { api: bot.api, chat: { id: user.id }, reply: (text, options) => bot.api.sendMessage(user.id, text, options) };
  const before = JSON.stringify(s);
  await deliverResult(ctx, s, pack).catch((err) => console.error('Mini App natijasini botga yuborib bo‘lmadi:', err.message));
  if (JSON.stringify(s) !== before) await store.saveSession(user.id, s).catch(() => {});

  return {
    status: 200,
    body: {
      ok: true, link: pack.link, title: pack.title, count: pack.count, max: pack.max, created: pack.created,
      packName: pack.name, customEmojiId: pack.customEmojiId || null
    }
  };
}

function studioApi() {
  return createStudioApi({
    api: bot.api, token, store, premium, isAdmin, emojiPack, subscription,
    botUsername: () => bot.botInfo.username
  });
}

function bulkInputs(raw) {
  const inputs = [];
  for (const template of core.TEMPLATES) {
    if (template.bankCardTarget || template.adaptive || template.shop) continue;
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
  const onWait = (seconds) => progress && ctx.api.editMessageText(ctx.chat.id, progress.message_id, `${e('wait')} <i>${done}/${inputs.length} tayyor. Telegram tezlikni chekladi, ${emojiPack.waitText(seconds)}dan keyin o‘zi davom etadi.</i>`, { parse_mode: 'HTML' }).catch(() => {});
  try {
    for (const input of inputs) {
      try {
        const tgs = core.generateSticker({ ...input, thickness: core.MAX_THICKNESS });
        pack = await emojiPack.addEmoji(ctx.api, { from: ctx.from, botUsername: ctx.me.username, tgs, kind: packKind(s), maxWait: emojiPack.LONG_WAIT_S, onWait });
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

const BANNER_IMAGE = path.join(__dirname, 'assets', 'banners.png');
let bannerImageId = null;
async function showBanners(ctx) {
  const s = session(ctx.chat.id);
  s.step = null;
  await Promise.all([dropMenu(ctx, s), startNewAction(ctx, s)]);
  const caption = '🏞 <b>Banner emoji</b>\n\nMatningiz bir nechta animatsion emojiga bo‘linadi. Yonma-yon turganda ular yaxlit <b>banner</b> bo‘ladi — kanal posti yoki xabar boshiga juda mos.\n\n' +
    `Uslubni tanlang ${e('down')}`;
  const buttons = banner.STYLES.map((style, i) => ({ text: `${i + 1}. ${style.name}`, callback_data: `ban:${style.id}`, style: 'primary' }));
  const rows = [];
  for (let i = 0; i < buttons.length; i += 3) rows.push(buttons.slice(i, i + 3));
  rows.push([{ text: '⬅️ Shablonlar', callback_data: 'list' }]);
  const reply_markup = InlineKeyboard.from(rows);
  try {
    const message = await ctx.replyWithPhoto(bannerImageId || new InputFile(BANNER_IMAGE), { caption, parse_mode: 'HTML', reply_markup });
    bannerImageId = message.photo.at(-1).file_id;
    s.menuMsg = message.message_id;
  } catch (error) {
    console.error('Bannerlar rasmini yuborib bo‘lmadi:', error.message);
    bannerImageId = null;
    s.menuMsg = (await say(ctx, caption, { reply_markup, keep: true })).message_id;
  }
}
async function runBanner(ctx, s, hex) {
  if (!banner.getStyle(s.banner.styleId)) return showBanners(ctx);
  const userId = ctx.from.id;
  if (!(await withinFreeLimit(ctx, 'emoji'))) return;
  if (busyUsers.has(userId)) return say(ctx, `${e('wait')} Oldingi emoji hali yaratilmoqda — biroz kuting.`);
  busyUsers.add(userId);
  const { styleId, text } = s.banner;
  const style = banner.getStyle(styleId);
  try {
    const progress = await say(ctx, `${e('wait')} <i>Banner yaratilmoqda...</i>`).catch(() => null);
    const show = (html) => progress
      ? ctx.api.editMessageText(ctx.chat.id, progress.message_id, html, { parse_mode: 'HTML' }).catch(() => {})
      : say(ctx, html);
    let pack;
    try {
      const { tiles } = banner.makeBanner({ styleId, text, color: hex, watermark: await watermarkFor(userId).catch(() => null) });
      pack = await emojiPack.addBanner(ctx.api, {
        from: ctx.from, botUsername: ctx.me.username, tiles, emoji: style.emoji,
        onWait: (seconds) => show(`${e('wait')} <i>Telegram navbatga qo‘ydi, ${emojiPack.waitText(seconds)} kutilmoqda...</i>`)
      });
    } catch (error) {
      console.error('Banner xatosi:', error instanceof GrammyError ? error.description : error);
      return await show(packError(userId, error, 'Bannerni yaratib bo‘lmadi. Birozdan keyin qayta urinib ko‘ring.'));
    }
    s.step = null;
    await clearFlow(ctx, s);
    await logEmoji(userId, { templateId: `banner-${styleId}`, text }, pack);
    await deliverBanner(ctx, s, pack, style);
  } finally {
    busyUsers.delete(userId);
  }
}
async function deliverBanner(ctx, s, pack, style) {
  // Bot egasida Premium bo'lmasa Telegram custom emojini oddiysiga almashtiradi — unda banner xabari ko'rsatilmaydi.
  const row = pack.ids.map((id) => `<tg-emoji emoji-id="${id}">${style.emoji}</tg-emoji>`).join('');
  const sent = row && await ctx.api.sendMessage(ctx.chat.id, row, { parse_mode: 'HTML' }).catch(() => null);
  const visible = Boolean(sent?.entities?.some((entity) => entity.type === 'custom_emoji'));
  if (sent && !visible) await ctx.api.deleteMessage(ctx.chat.id, sent.message_id).catch(() => {});
  await dropStickerButtons(ctx, s);
  const message = await say(ctx, `${e('check')} <b>Banner tayyor!</b> U <b>${pack.size} ta emoji</b>dan iborat.\n📦 Paket: <b>${escapeHtml(pack.title)}</b> — ${pack.count}/${pack.max}\n\n` +
    (visible ? '📋 Yuqoridagi xabarni nusxalab, kerakli joyga qo‘ying.\n' : '📋 Paketni qo‘shib oling.\n') +
    `Qo‘lda yozsangiz — paketdagi <b>oxirgi ${pack.size} ta emojini</b> tartib bilan, orasiga bo‘sh joy qo‘ymasdan tering.\n\n` +
    '<i>Hamma bannerlaringiz shu paketga tushadi.</i>\n' +
    '<i>Custom emoji yuborish uchun Telegram Premium kerak.</i>', {
    keep: true, link_preview_options: { is_disabled: true },
    reply_markup: InlineKeyboard.from([
      [ui.urlButton(`Bannerlar paketi (${pack.count})`, pack.link, ui.RESULT_BUTTONS.open)],
      [{ text: '✏️ Boshqa matn', callback_data: `ban:${style.id}`, style: 'primary' }, { text: '🏞 Boshqa uslub', callback_data: 'banner', style: 'danger' }]
    ])
  });
  s.stickerMsg = message.message_id;
}
bot.command('banner', showBanners);
bot.callbackQuery('banner', async (ctx) => { await ctx.answerCallbackQuery(); await showBanners(ctx); });
bot.callbackQuery(/^ban:([a-z]+)$/, async (ctx) => {
  const style = banner.getStyle(ctx.match[1]);
  await ctx.answerCallbackQuery();
  if (!style) return showBanners(ctx);
  if (!(await withinFreeLimit(ctx, 'emoji'))) return;
  const s = session(ctx.chat.id);
  await startNewAction(ctx, s);
  Object.assign(s, { templateId: null, draft: {}, step: 'banner', banner: { styleId: style.id } });
  return ask(ctx, `${style.emoji} <b>${style.name}</b> banneri\n\n${e('write')} Matnni yuboring (<b>${banner.MAX_TEXT}</b> belgigacha). Masalan: <code>Emojieee Bot</code>\n\n🔁 Ikkita yozuv almashib tursin desangiz, orasiga <code>|</code> qo‘ying:\n<code>Emojieee Bot | Obuna bo‘ling</code>\n\n<i>Banner uzunligi matnga qarab ${banner.MIN_TILES}–${banner.MAX_TILES} ta emoji bo‘ladi.</i>`);
});
const MODE_TEXTS = {
  emoji: '✨ <b>Emoji rejimi</b>\nShablon tanlang, matn yuboring yoki rasm/GIF/video tashlang — hammasi <b>emoji</b> bo‘lib, emoji paketingizga qo‘shiladi.',
  sticker: '🖼 <b>Stiker rejimi</b>\nShablon tanlang, matn yuboring yoki rasm/GIF/video tashlang — hammasi <b>stiker</b> bo‘lib, stiker paketingizga qo‘shiladi.\n🛍 Tayyor <b>savdo</b> va 👨‍💻 <b>3D dasturchi</b> stikerlari ham shu yerda.',
  shop: '🛍 <b>Savdo stikerlari</b>\nStikerni tanlang, asosiy matn, pastki yozuv va rangni o‘zingizniki qiling.',
  dev: '👨‍💻 <b>Dasturchilar uchun 3D stikerlar</b>\nLogotiplar va 3D animatsiyalar. Stikerni tanlang, asosiy matn, pastki yozuv va rangni o‘zingizniki qiling.'
};
async function setMode(ctx, kind) {
  const s = session(ctx.chat.id);
  Object.assign(s, { kind, templateId: null, draft: {} });
  await showTemplates(ctx, MODE_TEXTS[kind]);
}
bot.command(['stiker', 'sticker'], (ctx) => setMode(ctx, 'sticker'));
bot.command('emoji', (ctx) => setMode(ctx, 'emoji'));
bot.command('savdo', (ctx) => setMode(ctx, 'shop'));
bot.command('dev', (ctx) => setMode(ctx, 'dev'));
bot.callbackQuery(/^mode:(emoji|sticker|shop|dev)$/, async (ctx) => {
  await ctx.answerCallbackQuery({ text: MODES.find(([kind]) => kind === ctx.match[1])[1] });
  await setMode(ctx, ctx.match[1]);
});
bot.command('rasm', photoHelp);
bot.callbackQuery('keep', async (ctx) => {
  const s = session(ctx.chat.id);
  const template = s.templateId && core.getTemplate(s.templateId);
  if (!template || s.step !== 'title') return ctx.answerCallbackQuery({ text: 'Bu tugma eskirgan. Shablonni qayta tanlang.' });
  await ctx.answerCallbackQuery({ text: 'Asl matn qoladi' });
  s.step = 'text';
  return ask(ctx, textPrompt(template));
});
bot.callbackQuery('set', (ctx) => ctx.answerCallbackQuery({ text: 'Bu tugma eskirgan. Stikerlarni bittalab yarating.' }));
bot.callbackQuery(/^col:(\d)$/, async (ctx) => {
  const s = session(ctx.chat.id);
  const color = ui.SHOP_COLORS[Number(ctx.match[1])];
  if (color && s.step === 'bannerColor' && s.banner?.text) {
    await ctx.answerCallbackQuery({ text: color.text });
    return runBanner(ctx, s, color.hex);
  }
  if (!color || s.step !== 'color' || !s.draft?.text || !s.templateId) return ctx.answerCallbackQuery({ text: 'Bu tugma eskirgan. Shablonni qayta tanlang.' });
  await ctx.answerCallbackQuery({ text: color.text });
  return finishShop(ctx, s, color.hex);
});
bot.callbackQuery('bulk', async (ctx) => { await ctx.answerCallbackQuery(); await askBulk(ctx); });

async function showWelcome(ctx) {
  const s = session(ctx.chat.id);
  s.step = null;
  await Promise.all([dropMenu(ctx, s), startNewAction(ctx, s)]);
  await say(ctx,
    `${e('wave')} <b>Salom!</b> Men animatsion emoji va stikerlar yasayman.\n\n` +
    '✨ <b>Emoji</b> va 🖼 <b>Stiker</b> — shablon tanlang, matn yozing\n' +
    '📸 <b>Rasm va video</b> — faylingizdan emoji yoki stiker\n' +
    '🎁 <b>Matndan to‘plam</b> — bitta matn barcha shablonlarda\n' +
    '🏞 <b>Banner emoji</b> — matningiz bir nechta emojidan yig‘ilgan banner bo‘ladi\n' +
    '📦 <b>Mening paketlarim</b> — tayyor ishlaringiz\n\n' +
    `Boshlash uchun pastdagi menyudan tanlang ${e('down')}`,
    { keep: true, reply_markup: mainKeyboard(ctx.from.id) });
}
bot.command('start', showWelcome);
bot.command('shablonlar', (ctx) => showTemplates(ctx));

bot.command('paket', async (ctx) => {
  const find = (kind) => emojiPack.findPack(ctx.api, { userId: ctx.from.id, botUsername: ctx.me.username, kind, from: ctx.from }).catch(() => null);
  const [pack, adaptivePack, bannerPack, stickerPack, ...sectionPacks] = await Promise.all([find('emoji'), find('adaptive'), find('banner'), find('sticker'), ...Object.keys(SECTIONS).map(find)]);
  if (!pack && !adaptivePack && !bannerPack && !stickerPack && !sectionPacks.some(Boolean)) return say(ctx, `${e('info')} Sizda hali emoji paket yo‘q. /shablonlar orqali birinchi emojini yarating.`, { keep: true });
  const lines = [], rows = [];
  if (pack) {
    lines.push(`${e('palette')} Paket: <b>${escapeHtml(pack.title)}</b>\n${e('star')} Emojilar soni: <b>${pack.count}/${emojiPack.MAX_PER_PACK}</b>`);
    rows.push([ui.urlButton('Emoji paketni ochish', pack.link, ui.RESULT_BUTTONS.open)]);
  }
  if (adaptivePack) {
    lines.push(`🌗 Adaptiv paket: <b>${escapeHtml(adaptivePack.title)}</b>\n${e('star')} Emojilar soni: <b>${adaptivePack.count}/${emojiPack.MAX_PER_PACK}</b>`);
    rows.push([ui.urlButton('Adaptiv paketni ochish', adaptivePack.link, ui.RESULT_BUTTONS.open)]);
  }
  if (bannerPack) {
    lines.push(`🏞 Bannerlar: <b>${escapeHtml(bannerPack.title)}</b>\n${e('star')} Emojilar soni: <b>${bannerPack.count}/${bannerPack.max}</b>`);
    rows.push([ui.urlButton('Bannerlar paketini ochish', bannerPack.link, ui.RESULT_BUTTONS.open)]);
  }
  if (stickerPack) {
    lines.push(`🖼 Stiker paket: <b>${escapeHtml(stickerPack.title)}</b>\n${e('star')} Stikerlar soni: <b>${stickerPack.count}/${stickerPack.max}</b>`);
    rows.push([ui.urlButton('Stiker paketni ochish', stickerPack.link, ui.RESULT_BUTTONS.open)]);
  }
  for (const sectionPack of sectionPacks.filter(Boolean)) {
    const { icon, name } = SECTIONS[sectionPack.kind];
    lines.push(`${icon} ${name}: <b>${escapeHtml(sectionPack.title)}</b>\n${e('star')} Stikerlar soni: <b>${sectionPack.count}/${sectionPack.max}</b>`);
    rows.push([ui.urlButton(`${name} — ochish`, sectionPack.link, ui.RESULT_BUTTONS.open)]);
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
  '2. Matnni yuboring (yangi shablonlarda rangni ham tanlaysiz)\n' +
  '3. Emoji shaxsiy emoji paketingizga qo‘shiladi (/paket — paket havolasi).\n\n' +
  '🔢 Bepul tarifda — ma’lum songacha emoji va stiker; 💎 <b>Premium</b> bilan cheksiz.\n' +
  '💎 <b>Premium</b> (/premium): har bir emojining <b>.tgs</b> faylini olish; istalgan custom emoji yoki stikerni yuborsangiz — faylini qaytaraman; suv belgisisiz emojilar.\n' +
  '🎁 /hammasi — bitta matndan hamma shablonlarda emoji (Premium).\n' +
  '🏞 /banner — matndan <b>banner emoji</b>: 4–8 ta emoji yonma-yon turib, yaxlit yozuv bo‘ladi.\n' +
  '📸 Rasm, GIF yoki video yuboring — emojiga aylantiraman (bepul).\n' +
  '🖼 /stiker — stiker rejimi: hammasi oddiy <b>stiker</b> bo‘lib, stiker paketingizga tushadi (/emoji — qaytish).\n' +
  '🛍 Stiker rejimi ichida <b>Savdo stikerlari</b> va 👨‍💻 <b>Dasturchilar uchun 3D</b> ham bor: asosiy matn, pastki yozuv va rang sizniki bo‘ladi (har biri alohida paket).\n' +
  '🌗 Emoji rejimi ichida <b>Adaptiv emojilar</b> ham bor: rangsiz emoji, Telegram uni matn rangiga bo‘yaydi (alohida paket).\n' +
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
  if (template.shop) s.kind = packKind(s, template);
  else if (SECTIONS[s.kind]) s.kind = 'emoji';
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

bot.callbackQuery('cancel', async (ctx) => {
  await ctx.answerCallbackQuery({ text: 'Bekor qilindi' });
  const s = session(ctx.chat.id);
  Object.assign(s, { templateId: null, step: null, draft: {} });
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

bot.callbackQuery(/^th:/, (ctx) => ctx.answerCallbackQuery({ text: 'Bu tugma eskirgan. Qalinlik endi avtomatik.' }));

bot.on('message:text', async (ctx) => {
  const customEmojis = ui.customEmojisIn(ctx.message);
  if (customEmojis.length && isAdmin(ctx.from.id)) {
    const lines = customEmojis.map(({ id, emoji }) => `<tg-emoji emoji-id="${id}">${escapeHtml(emoji)}</tg-emoji>  <code>{ emoji: '${escapeHtml(emoji)}', id: '${id}' }</code>`);
    return say(ctx, `${e('info')} <b>Premium emoji ID lari:</b>\n\n${lines.join('\n')}`, { keep: true });
  }

  const s = session(ctx.chat.id);
  const raw = ctx.message.text;
  if (raw.startsWith('/')) return say(ctx, 'Noma’lum buyruq. /help ni bosing.');
  if (s.step === 'bulk') return runBulk(ctx, s, raw);
  if (s.step === 'banner' && s.banner) {
    if (!banner.validText(raw)) return say(ctx, warn(`Banner matni <b>${banner.MAX_TEXT}</b> belgigacha (ikkita bo‘lsa — har biri) bo‘lsin va kamida bitta harf yoki raqam bo‘lsin: lotin/rus harflari, raqamlar va tinish belgilari. Qayta yuboring.`));
    s.banner.text = banner.normalize(raw);
    s.step = 'bannerColor';
    return askColor(ctx);
  }
  const forBanner = s.step === 'bannerColor' && s.banner?.text;
  if (forBanner || (s.step === 'color' && s.draft?.text && s.templateId)) {
    const hex = /^#?([0-9a-f]{6})$/i.exec(raw.trim())?.[1];
    if (!hex) return say(ctx, warn('Tugmalardan rang tanlang yoki rang kodini yuboring. Masalan: <code>#FF8800</code>'));
    return forBanner ? runBanner(ctx, s, `#${hex.toLowerCase()}`) : finishShop(ctx, s, `#${hex.toLowerCase()}`);
  }
  if (!s.templateId) {
    return showTemplates(ctx, `${e('palette')} Avval shablonni tanlang:`);
  }
  const template = core.getTemplate(s.templateId);
  if (!s.step) resetSteps(s);

  switch (s.step) {
    case 'title': {
      if (!core.validTitle(raw)) return say(ctx, warn(TITLE_ERROR));
      s.draft.title = core.normalizeTitle(raw);
      s.step = 'text';
      return ask(ctx, textPrompt(template));
    }
    case 'size':
    case 'text': {
      const text = core.normalizeText(template, template.wrappedTextTarget ? raw : raw.trim());
      if (!core.validText(template, text)) {
        return say(ctx, warn(`Matnda qo‘llab-quvvatlanmaydigan belgi bor yoki uzunligi <b>${core.textLengthLimit(template)}</b> belgidan oshdi.` +
          (template.wrappedTextTarget ? ' Ko‘pi bilan 2 qator bo‘lishi mumkin.' : '') + ' Qayta yuboring.'));
      }
      if (template.shop) {
        if (!text) return say(ctx, warn('Yozuvni yuboring.'));
        s.draft.text = text;
        s.step = template.phone ? 'phone' : 'color';
        return template.phone ? ask(ctx, PHONE_PROMPT) : askColor(ctx);
      }
      if (template.fitText && template.customColors) {
        if (!text) return say(ctx, warn('Matnni yuboring.'));
        s.draft.text = text;
        s.step = 'color';
        return askColor(ctx);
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
    case 'phone': {
      const phone = raw.trim();
      if (!core.phoneLines(phone)) return say(ctx, warn(PHONE_ERROR));
      s.draft.phone = phone;
      s.step = 'color';
      return askColor(ctx);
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

const MEDIA_IMAGE = /^image\/(jpeg|png|webp)$/;
const MEDIA_VIDEO = /^(image\/gif|video\/(mp4|webm|quicktime|x-matroska|mpeg4?))$/;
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
  const sticker = modeOf(s) !== 'emoji';
  if (!(await withinFreeLimit(ctx, sticker ? 'sticker' : 'emoji'))) return;
  await startNewAction(ctx, s);
  s.photo = null;
  s.media = { ...media, kind: sticker ? 'sticker' : 'emoji' };
  const note = (media.video ? '\n<i>Videoning birinchi 3 soniyasi olinadi, ovozsiz.</i>' : '') +
    (sticker ? '\n<i>🖼 Natija stiker paketingizga qo‘shiladi (/emoji — emoji rejimi).</i>' : '');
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
    const text = warn(escapeHtml(emojiPack.limitNotice(error) || (error instanceof GrammyError ? 'To‘plamga qo‘shib bo‘lmadi. Keyinroq urinib ko‘ring.' : error.message)));
    if (progress) await ctx.api.editMessageText(ctx.chat.id, progress.message_id, text, { parse_mode: 'HTML' }).catch(() => {});
    return;
  } finally {
    busyUsers.delete(ctx.from.id);
  }
  if (progress) {
    s.flow = s.flow.filter((id) => id !== progress.message_id);
    await ctx.api.deleteMessage(ctx.chat.id, progress.message_id).catch(() => {});
  }
  await logEmoji(ctx.from.id, { templateId: media.video ? 'video' : 'photo', text: '' }, pack);
  await deliverResult(ctx, s, pack);
});

bot.on('message', (ctx) => say(ctx, `${e('write')} Menga matn yuboring yoki /shablonlar ni bosing.`));

bot.catch((err) => {
  const error = err.error;
  console.error(`Xato (update ${err.ctx.update.update_id}):`, error instanceof GrammyError ? error.description : error);
});

bot.api.setMyCommands([
  { command: 'start', description: 'Asosiy menyu' },
  { command: 'emoji', description: 'Emoji yasash' },
  { command: 'stiker', description: 'Stiker yasash' },
  { command: 'banner', description: 'Banner emoji yasash' },
  { command: 'rasm', description: 'Rasm, GIF yoki videodan yasash' },
  { command: 'hammasi', description: 'Bitta matndan to‘plam' },
  { command: 'paket', description: 'Mening paketlarim' },
  { command: 'premium', description: 'Premium imkoniyatlari' },
  { command: 'referal', description: 'Do‘stlar — bepul Premium' },
  { command: 'help', description: 'Yordam' }
]).catch(() => {});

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

const publicUrl = (process.env.WEBHOOK_URL || process.env.RENDER_EXTERNAL_URL || '').replace(/\/$/, '') || null;
const WEBAPP_URL = process.env.WEBAPP_URL || (publicUrl ? `${publicUrl}/app/` : null);

async function main() {
  await store.connect();
  console.log(`Baza: ${store.kind}`);
  await bot.init();
  const port = Number(process.env.PORT) || 3000;
  const crypto = require('crypto');
  const secret = crypto.createHash('sha256').update(token).digest('hex');
  const webhook = publicUrl
    ? {
        path: `/telegram/${secret.slice(0, 32)}`,
        secret,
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
  premium.start(bot.api);
  if (webhook) {
    await bot.api.setWebhook(publicUrl + webhook.path, { secret_token: secret })
      .then(() => console.log(`Webhook o‘rnatildi: ${publicUrl}`))
      .catch((error) => console.error('Webhookni o‘rnatib bo‘lmadi (BOT_TOKEN to‘g‘rimi?):', error.description || error.message));
  } else {
    bot.start({ onStart: (info) => console.log(`Bot ishga tushdi (polling): @${info.username}`) });
  }
}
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

module.exports = bot;
module.exports.createEmojiFromApp = createEmojiFromApp;
module.exports.getProfileFromApp = getProfileFromApp;

module.exports.studioApi = studioApi;
module.exports.premium = premium;
module.exports.store = store;
