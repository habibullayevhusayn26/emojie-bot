const { Bot, InlineKeyboard, InputFile, GrammyError } = require('grammy');
const path = require('path');
const core = require('./core');
const ui = require('./ui');
const icons = require('./icons');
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
bot.api.config.use(icons.transformer);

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
  [['🏞 Banner yasash', 'banner'], ['📸 Rasmdan yasash', 'rasm']],
  [['📦 Paketlarim', 'paket'], ['💎 Premium', 'premium']],
  [['👥 Do‘stlar', 'referal'], ['❓ Yordam', 'help']]
];
const ADMIN_BUTTON = '🛠 Admin panel';
const MENU_COMMANDS = new Map(MENU.flat().map(([text, command]) => [text, command]));
function mainKeyboard(userId) {
  const rows = MENU.map((row) => row.map(([text, , style]) => ({ text, style })));
  if (isAdmin(userId)) rows.push([{ text: ADMIN_BUTTON }]);
  return { keyboard: rows, resize_keyboard: true, is_persistent: true, input_field_placeholder: 'Matn yozing yoki menyudan tanlang' };
}
MENU_COMMANDS.set(ADMIN_BUTTON, 'admin');
// Eski klaviaturadagi yozuvlar ham ishlayveradi (foydalanuvchida menyu /start gacha yangilanmaydi).
MENU_COMMANDS.set('📸 Rasm va video', 'rasm');
MENU_COMMANDS.set('🎁 Matndan to‘plam', 'hammasi');
MENU_COMMANDS.set('🏞 Banner emoji', 'banner');
MENU_COMMANDS.set('📦 Mening paketlarim', 'paket');
MENU_COMMANDS.set('🎨 Shablonlar', 'shablonlar');
MENU_COMMANDS.set('📦 Mening paketim', 'paket');
MENU_COMMANDS.set('🎁 Hammasi bitta matndan', 'hammasi');
MENU_COMMANDS.set('📸 Rasm/video → emoji', 'rasm');
MENU_COMMANDS.set('📸 Rasmdan emoji', 'rasm');
MENU_COMMANDS.set('🛍 Savdo stikerlari', 'savdo');
MENU_COMMANDS.set('🌗 Adaptiv emoji', 'adaptiv');
icons.registerLabels([...MENU_COMMANDS.keys(), '✖️ Bekor qilish']);
bot.use((ctx, next) => {
  const message = ctx.message;
  // Ikonkali tugma matnni emojisiz yuboradi ("Emoji yasash") — asl yozuviga qaytaramiz.
  if (message?.text && ctx.chat.type === 'private') message.text = icons.fullLabel(message.text.trim()) || message.text;
  const command = message?.text && ctx.chat.type === 'private' ? MENU_COMMANDS.get(message.text.trim()) : null;
  if (command) {
    const s = session(ctx.chat.id);
    if (['bulk', 'color', 'banner', 'bannerColor'].includes(s.step)) s.step = null;
    s.pending = null;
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
const limitText = (kind, limit) => `🔢 <b>Bepul limit tugadi</b>\n\nBepul tarifda ${limit} ta ${KIND_WORD[kind]} yasash mumkin. Premium bilan — cheksiz. Uni do‘stlarni taklif qilib bepul ham olasiz.`;
async function withinFreeLimit(ctx, kind) {
  const { left, limit } = await freeLeft(ctx.from.id, kind);
  if (left > 0) return true;
  await ctx.reply(limitText(kind, limit), { parse_mode: 'HTML', reply_markup: premium.offerKeyboard() }).catch(() => {});
  return false;
}
const { isSticker } = emojiPack;
const packKind = (s, template) => (template?.shop ? template.pack || 'shop' : template?.adaptive ? 'adaptive' : modeOf(s));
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

// ---------------------------------------------------------------- Shablon tanlash oynasi
// Bitta xabar: rasm + toifalar + raqamlar. Toifa bosilsa, o'sha xabarning o'zi yangilanadi.
const TABS = { emoji: ['anim', 'mono', 'label', 'name', 'adaptive'], sticker: ['shop', 'dev', 'anim', 'label', 'name'] };
const modeOf = (s) => (!s.kind || s.kind === 'emoji' ? 'emoji' : 'sticker');
const categoryFor = (s) => core.getCategory(TABS[modeOf(s)].includes(s.cat) ? s.cat : TABS[modeOf(s)][0]);
const pageOf = (s) => {
  const pages = core.categoryPages(categoryFor(s)), index = Math.min(s.page || 0, pages.length - 1);
  return { pages, index, ...pages[index] };
};
const MODE_TITLES = { emoji: '✨ <b>Emoji yasash</b>', sticker: '🖼 <b>Stiker yasash</b>' };
const CATEGORY_NOTES = {
  anim: 'Jonli animatsiyalar. Rangini o‘zingiz tanlaysiz.',
  mono: 'Qora-oq uslubdagi jonli emojilar. Matn va rang o‘zingizniki, natija odatdagi emoji paketingizga tushadi.',
  label: 'Rangli va hajmli belgilar.',
  name: 'Ism, karta yoki ikki qatorli matn uchun.',
  adaptive: 'Rangsiz emoji: Telegram uni matn rangiga bo‘yaydi — kunduzgi va tungi rejimda ham.',
  shop: 'Savdo uchun tayyor stikerlar. Yozuvi va rangini o‘zingiznikiga almashtirasiz.',
  dev: 'Dasturchilar uchun 3D stikerlar. Yozuvi va rangini o‘zingiznikiga almashtirasiz.'
};
function templatesKeyboard(s, sectionPack = null) {
  const mode = modeOf(s), current = categoryFor(s), { pages, index: page, start, templates } = pageOf(s), rows = [];
  const tabs = TABS[mode].map((id) => core.getCategory(id)).map(({ id, icon, name }) => ({
    text: `${id === current.id ? '✅' : icon} ${name}`, callback_data: `cat:${id}`, style: id === current.id ? 'success' : undefined
  }));
  for (let i = 0; i < tabs.length; i += mode === 'sticker' && i >= 2 ? 3 : 2) rows.push(tabs.slice(i, i + (mode === 'sticker' && i >= 2 ? 3 : 2)));
  templates.forEach((template, index) => {
    if (index % 6 === 0) rows.push([]);
    rows.at(-1).push(ui.button(String(start + index + 1), `tpl:${template.id}`, ui.TEMPLATE_BUTTONS[template.id]));
  });
  if (pages.length > 1) rows.push(pages.map((item, index) => ({
    text: `${item.start + 1}–${item.start + item.templates.length}`, callback_data: `cat:${current.id}:${index}`, style: index === page ? 'success' : 'primary'
  })));
  if (sectionPack) rows.push([ui.urlButton(`Paketimni ochish (${sectionPack.count})`, sectionPack.link, { icon: ui.RESULT_BUTTONS.open.icon })]);
  if (!['shop', 'dev', 'adaptive', 'mono'].includes(current.id)) rows.push([{ text: '🎁 Bitta matn — hamma shablonda', callback_data: 'bulk' }]);
  if (WEBAPP_URL) rows.push([{ text: '🎨 Studio’da ochish', web_app: { url: WEBAPP_URL }, style: 'primary' }]);
  return InlineKeyboard.from(rows);
}
const templateImage = (id) => path.join(__dirname, 'assets', `templates-${id}.png`);
const templateImageIds = {};
async function showTemplates(ctx, notice = '') {
  const s = session(ctx.chat.id);
  s.step = null;
  const { id, icon, name, templates } = categoryFor(s);
  const { pages, index: page, image } = pageOf(s);
  const sectionPack = ['shop', 'dev', 'adaptive'].includes(id)
    ? await emojiPack.findPack(ctx.api, { userId: ctx.from.id, botUsername: ctx.me.username, kind: id, from: ctx.from }).catch(() => null)
    : null;
  const head = notice || (s.pending ? `${e('write')} <b>«${escapeHtml(s.pending)}»</b> uchun shablon tanlang` : MODE_TITLES[modeOf(s)]);
  const caption = `${head}\n\n${icon} <b>${name}</b> — ${templates.length} ta shablon${pages.length > 1 ? ` (${page + 1}/${pages.length}-sahifa)` : ''}\n${CATEGORY_NOTES[id]}\n\nRasmdagi raqamni bosing ${e('down')}`;
  const reply_markup = templatesKeyboard(s, sectionPack);
  const media = () => templateImageIds[image] || new InputFile(templateImage(image));
  const remember = (message) => { if (message?.photo) templateImageIds[image] = message.photo.at(-1).file_id; };

  // Toifa tugmasi shu oynaning o'zida bosilgan bo'lsa — yangi xabar yubormaymiz.
  if (s.menuMsg && ctx.callbackQuery?.message?.message_id === s.menuMsg) {
    await startNewAction(ctx, s);
    try {
      remember(await ctx.api.editMessageMedia(ctx.chat.id, s.menuMsg, { type: 'photo', media: media(), caption, parse_mode: 'HTML' }, { reply_markup }));
      return;
    } catch (error) {
      if (/not modified/i.test(error.description || '')) return;
      console.error('Tanlov oynasini yangilab bo‘lmadi:', error.description || error.message);
    }
  }
  await Promise.all([dropMenu(ctx, s), startNewAction(ctx, s)]);
  try {
    const message = await ctx.replyWithPhoto(media(), { caption, parse_mode: 'HTML', reply_markup });
    remember(message);
    s.menuMsg = message.message_id;
  } catch (error) {
    console.error('Shablonlar rasmini yuborib bo‘lmadi:', error.message);
    templateImageIds[image] = null;
    s.menuMsg = (await say(ctx, caption, { reply_markup, keep: true })).message_id;
  }
}
const AGAIN = { text: ['Boshqa matn', 'again', ui.RESULT_BUTTONS.again], media: ['📸 Yana fayl yuborish', 'photo:help'], bulk: ['Boshqa matn', 'bulk', ui.RESULT_BUTTONS.again] };
function resultKeyboard(pack, source = 'text') {
  const next = source === 'app' && WEBAPP_URL
    ? [{ text: '🎨 Studio’da yana yasash', web_app: { url: WEBAPP_URL } }]
    : [ui.button(...(AGAIN[source] || AGAIN.text)), ui.button('Boshqa shablon', 'list', ui.RESULT_BUTTONS.list)];
  return InlineKeyboard.from([
    [ui.urlButton('Paketni ochish', pack.link, ui.RESULT_BUTTONS.open)],
    next,
    ...(pack.customEmojiId ? [[ui.button('TGS faylini olish', `tgs:${pack.customEmojiId}`, ui.RESULT_BUTTONS.tgs)]] : [])
  ]);
}

// ---------------------------------------------------------------- Savol-javob qadamlari
// Chatda bir vaqtda bitta savol turadi: keyingisi chiqishidan oldin avvalgisi o'chiriladi.
const TITLE_ERROR = `Matn <b>${core.SHOP_TITLE.maxLength}</b> belgigacha va ko‘pi bilan <b>${core.SHOP_TITLE.maxLines}</b> qator bo‘lsin: lotin/rus harflari, raqamlar va tinish belgilari. Qayta yuboring.`;
function textPrompt(template) {
  const limit = `<b>${core.textLengthLimit(template)}</b> belgigacha`;
  if (template.shop) return `${e('write')} Stikerning pastidagi yozuvni yuboring (${limit}). Masalan, do‘koningiz nomi.`;
  if (template.wrappedTextTarget) return `${e('write')} Matnni yuboring (${limit}, ko‘pi bilan 2 qator).`;
  return `${e('write')} Matnni yuboring (${limit}).${template.fitText ? '\nIkki so‘z o‘zi ikki qatorga joylanadi.' : ''}`;
}
const STEP_PROMPTS = {
  title: (template) => ({
    text: `${e('write')} Stikerning <b>asosiy matnini</b> yuboring (<b>${core.SHOP_TITLE.maxLength}</b> belgigacha). Hozirgisi:\n<blockquote>${escapeHtml(template.title)}</blockquote>\n` +
      'So‘zni oq ramkaga olish uchun yulduzcha ichiga yozing: <code>*UC* bor</code>',
    rows: [[{ text: '✅ Asl matn qolsin', callback_data: 'keep', style: 'success' }]]
  }),
  text: (template) => ({ text: textPrompt(template) }),
  phone: () => ({ text: '📞 Stikerga yoziladigan <b>telefon raqamni</b> yuboring. Masalan: <code>+998 90 123 45 67</code>' }),
  color: () => ({ text: COLOR_PROMPT, rows: colorRows() }),
  size: () => ({ text: '🔠 <b>Harf kattaligini</b> tanlang', rows: sizeRows() }),
  letter: () => ({ text: `${e('letter')} Kvadrat ichidagi bitta katta harfni yuboring.` }),
  firstName: () => ({ text: `${e('card')} Karta egasining ismini yuboring (<b>20</b> belgigacha).` }),
  lastName: () => ({ text: `${e('write')} Familiyani yuboring.`, rows: [[{ text: 'Familiyasiz davom etish', callback_data: 'nolast' }]] }),
  number: () => ({ text: `${e('number')} Karta raqamini yuboring. Masalan: <code>8600 1234 5678 9012</code>\n\n${e('warn')} <i>Haqiqiy raqamingizni yozmang — bu faqat bezak.</i>` })
};
function stepsOf(template) {
  if (template.bankCardTarget) return ['firstName', 'lastName', 'number'];
  if (template.shop) return [template.title && 'title', 'text', template.phone && 'phone', 'color'].filter(Boolean);
  if (template.fitText && template.customColors) return ['text', 'color'];
  if (template.textSizes) return ['text', 'size'];
  return template.vectorTextTarget ? ['text', 'letter'] : ['text'];
}
const stepHead = (name, index, total) => `<b>${escapeHtml(name)}</b>${total > 1 ? ` — ${index + 1}/${total}-qadam` : ''}\n\n`;
async function askStep(ctx, s, step) {
  const template = core.getTemplate(s.templateId);
  const steps = stepsOf(template), index = steps.indexOf(step);
  s.step = step;
  await clearFlow(ctx, s);
  const { text, rows = [] } = STEP_PROMPTS[step](template);
  return say(ctx, stepHead(template.name, index, steps.length) + text, { reply_markup: InlineKeyboard.from([...rows, index > 0 ? [ui.NAV.back, ui.NAV.cancel] : [ui.NAV.cancel]]) });
}
function askFirstStep(ctx, s) {
  s.draft = {};
  return askStep(ctx, s, stepsOf(core.getTemplate(s.templateId))[0]);
}
const warn = (text) => `${e('warn')} ${text}`;

const SIZE_LABELS = { 1: 'Odatiy', 1.2: 'Katta', 1.4: 'Juda katta', 1.6: 'Eng katta' };
function sizeRows() {
  const buttons = core.TEXT_SIZES.map((size, i) => ({ text: SIZE_LABELS[size], callback_data: `size:${i}` }));
  return [buttons.slice(0, 2), buttons.slice(2)];
}
async function premiumTemplateAllowed(ctx, template) {
  if (!template?.premium || (await premium.isPremium(ctx.from.id))) return true;
  await ctx.reply(`💎 <b>${escapeHtml(template.name)}</b> shabloni — faqat <b>Premium</b> obunachilar uchun.\nPremium bilan harf kattaligini ham o‘zingiz tanlaysiz.`,
    { parse_mode: 'HTML', reply_markup: premium.offerKeyboard() });
  return false;
}

const PHONE_ERROR = 'Telefon raqamni to‘g‘ri yuboring. Masalan: <code>+998 90 123 45 67</code>';
function colorRows() {
  const buttons = ui.SHOP_COLORS.map(({ text }, i) => ({ text, callback_data: `col:${i}` }));
  return [buttons.slice(0, 3), buttons.slice(3, 6), buttons.slice(6)];
}
const COLOR_PROMPT = `${e('palette')} <b>Rangni tanlang</b>\nyoki o‘z rangingiz kodini yuboring: <code>#FF8800</code>`;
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
  const progress = await say(ctx, `${e('wait')} Yaratilmoqda…`).catch(() => null);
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
  await clearFlow(ctx, s);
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
async function deliverResult(ctx, s, pack, source = 'text') {
  const sticker = isSticker(pack.kind);
  const word = sticker ? 'Stiker' : 'Emoji';
  const preview = pack.customEmojiId ? `<tg-emoji emoji-id="${pack.customEmojiId}">✨</tg-emoji> ` : '';
  if (sticker && pack.fileId) {
    await ctx.api.sendSticker(ctx.chat.id, pack.fileId).catch(() => null);
  }
  const { left, limit } = await freeLeft(ctx.chat.id, sticker ? 'sticker' : 'emoji').catch(() => ({ left: Infinity }));
  const text =
    `${preview}${e('check')} <b>${word} tayyor!</b> ${pack.created ? 'Yangi paketingiz yaratildi.' : 'Paketingizga qo‘shildi.'}\n\n` +
    `📦 ${escapeHtml(pack.title)}: <b>${pack.count}/${pack.max || emojiPack.MAX_PER_PACK}</b>` +
    (Number.isFinite(left) ? `\n🔢 Bepul qoldi: <b>${left}/${limit}</b>` : '') +
    (pack.created ? `\n\n<i>Paketni bir marta qo‘shib oling — keyingi ${sticker ? 'stikerlar' : 'emojilar'} unga o‘zi tushadi.</i>` : '');
  const options = { keep: true, reply_markup: resultKeyboard(pack, source), link_preview_options: { is_disabled: true } };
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
  await deliverResult(ctx, s, pack, 'app').catch((err) => console.error('Mini App natijasini botga yuborib bo‘lmadi:', err.message));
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
    if (template.bankCardTarget || template.adaptive || template.shop || template.mono) continue;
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
    return ctx.reply('🎁 <b>Bitta matn — hamma shablonda</b>\n\nMatnni bir marta yozasiz, u barcha shablonlarda yasalib, paketingizga qo‘shiladi. Bu — Premium imkoniyati.',
      { parse_mode: 'HTML', reply_markup: premium.offerKeyboard() });
  }
  await startNewAction(ctx, s);
  s.templateId = null;
  s.step = 'bulk';
  return say(ctx, `🎁 <b>Bitta matn — hamma shablonda</b>\n\n${e('write')} Matnni yuboring (<b>${core.MAX_LENGTH}</b> belgigacha).`, { reply_markup: InlineKeyboard.from([[ui.NAV.cancel]]) });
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
  await say(ctx, `🎁 <b>${done} ta ${pack.kind === 'sticker' ? 'stiker' : 'emoji'}</b> paketingizga qo‘shildi!`, { keep: true });
  await deliverResult(ctx, s, pack, 'bulk');
}
bot.command('hammasi', askBulk);

const BANNER_IMAGE = path.join(__dirname, 'assets', 'banners.png');
let bannerImageId = null;
async function showBanners(ctx) {
  const s = session(ctx.chat.id);
  s.step = null;
  await Promise.all([dropMenu(ctx, s), startNewAction(ctx, s)]);
  const caption = '🏞 <b>Banner yasash</b>\n\nMatningiz bir nechta emojiga bo‘linadi: yonma-yon qo‘ysangiz, yaxlit banner bo‘ladi. Kanal posti boshiga juda mos.\n\n' +
    `Rasmdagi raqamni bosing ${e('down')}`;
  const rows = [];
  banner.STYLES.forEach((style, i) => {
    if (i % 6 === 0) rows.push([]);
    rows.at(-1).push({ text: String(i + 1), callback_data: `ban:${style.id}`, style: 'primary' });
  });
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
  const message = await say(ctx, `${e('check')} <b>Banner tayyor!</b> U ${pack.size} ta emojidan iborat.\n\n` +
    (visible ? 'Yuqoridagi xabarni nusxalab, kerakli joyga qo‘ying.' : `Paketdagi <b>oxirgi ${pack.size} ta emojini</b> ketma-ket, orasini ochmasdan yozing.`) +
    `\n\n📦 ${escapeHtml(pack.title)}: <b>${pack.count}/${pack.max}</b>\n<i>Emojilarni yuborish uchun Telegram Premium kerak.</i>`, {
    keep: true, link_preview_options: { is_disabled: true },
    reply_markup: InlineKeyboard.from([
      [ui.urlButton('Paketni ochish', pack.link, ui.RESULT_BUTTONS.open)],
      [ui.button('Boshqa matn', `ban:${style.id}`, ui.RESULT_BUTTONS.again), ui.button('Boshqa uslub', 'banner', ui.RESULT_BUTTONS.list)]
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
  Object.assign(s, { templateId: null, draft: {}, pending: null, banner: { styleId: style.id } });
  return askBannerText(ctx, s);
});
const bannerName = (s) => `«${banner.getStyle(s.banner.styleId)?.name}» banneri`;
async function askBannerText(ctx, s) {
  s.step = 'banner';
  await clearFlow(ctx, s);
  return say(ctx, stepHead(bannerName(s), 0, 2) + `${e('write')} Matnni yuboring (<b>${banner.MAX_TEXT}</b> belgigacha). Masalan: <code>Emojieee Bot</code>\n\n` +
    'Ikki yozuv almashib tursin desangiz, orasiga <code>|</code> qo‘ying:\n<code>Emojieee Bot | Obuna bo‘ling</code>', { reply_markup: InlineKeyboard.from([[ui.NAV.cancel]]) });
}
async function askBannerColor(ctx, s) {
  s.step = 'bannerColor';
  await clearFlow(ctx, s);
  return say(ctx, stepHead(bannerName(s), 1, 2) + COLOR_PROMPT, { reply_markup: InlineKeyboard.from([...colorRows(), [ui.NAV.back, ui.NAV.cancel]]) });
}
async function openPicker(ctx, kind, cat = null, page = 0) {
  const s = session(ctx.chat.id);
  Object.assign(s, { kind, templateId: null, draft: {}, ...(cat ? { cat, page } : {}) });
  await showTemplates(ctx);
}
bot.command(['stiker', 'sticker'], (ctx) => openPicker(ctx, 'sticker'));
bot.command('emoji', (ctx) => openPicker(ctx, 'emoji'));
bot.command('savdo', (ctx) => openPicker(ctx, 'sticker', 'shop'));
bot.command('dev', (ctx) => openPicker(ctx, 'sticker', 'dev'));
bot.command('adaptiv', (ctx) => openPicker(ctx, 'emoji', 'adaptive'));
bot.callbackQuery(/^cat:(anim|mono|label|name|adaptive|shop|dev)(?::(\d))?$/, async (ctx) => {
  await ctx.answerCallbackQuery();
  const cat = ctx.match[1], mode = modeOf(session(ctx.chat.id));
  await openPicker(ctx, TABS[mode].includes(cat) ? mode : mode === 'emoji' ? 'sticker' : 'emoji', cat, Number(ctx.match[2] || 0));
});
// Eski xabarlardagi tugmalar.
bot.callbackQuery(/^(?:mode:(emoji|sticker|shop|dev)|adaptive)$/, async (ctx) => {
  await ctx.answerCallbackQuery();
  const mode = ctx.match[1] || 'adaptive';
  await openPicker(ctx, ['emoji', 'adaptive'].includes(mode) ? 'emoji' : 'sticker', ['shop', 'dev', 'adaptive'].includes(mode) ? mode : null);
});
bot.command('rasm', photoHelp);
bot.callbackQuery('keep', async (ctx) => {
  const s = session(ctx.chat.id);
  const template = s.templateId && core.getTemplate(s.templateId);
  if (!template || s.step !== 'title') return ctx.answerCallbackQuery({ text: 'Bu tugma eskirgan. Shablonni qayta tanlang.' });
  await ctx.answerCallbackQuery({ text: 'Asl matn qoladi' });
  return askStep(ctx, s, 'text');
});
bot.callbackQuery('nolast', async (ctx) => {
  const s = session(ctx.chat.id);
  if (s.step !== 'lastName' || !s.templateId) return ctx.answerCallbackQuery({ text: 'Bu tugma eskirgan. Shablonni qayta tanlang.' });
  await ctx.answerCallbackQuery();
  s.draft.lastName = '';
  return askStep(ctx, s, 'number');
});
bot.callbackQuery('back', async (ctx) => {
  const s = session(ctx.chat.id);
  await ctx.answerCallbackQuery();
  if (s.step === 'bannerColor' && s.banner) return askBannerText(ctx, s);
  const template = s.templateId && core.getTemplate(s.templateId);
  const steps = template ? stepsOf(template) : [];
  const index = steps.indexOf(s.step);
  return index > 0 ? askStep(ctx, s, steps[index - 1]) : showTemplates(ctx);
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

const WELCOME_IMAGE = path.join(__dirname, 'assets', 'welcome.png');
let welcomeImageId = null;
async function showWelcome(ctx) {
  const s = session(ctx.chat.id);
  Object.assign(s, { step: null, pending: null, templateId: null });
  await Promise.all([dropMenu(ctx, s), startNewAction(ctx, s)]);
  const caption = `${e('wave')} <b>Salom, ${escapeHtml(ctx.from.first_name || 'do‘stim')}!</b>\n\n` +
    'Matningizdan animatsion emoji yoki stiker yasab beraman:\n\n' +
    '1. Matn yozing — masalan, ismingizni\n' +
    '2. Shablon va rang tanlang\n' +
    '3. Tayyor emoji shaxsiy paketingizga tushadi\n\n' +
    `Matningizni hoziroq yozing yoki menyudan tanlang ${e('down')}`;
  const options = { parse_mode: 'HTML', reply_markup: mainKeyboard(ctx.from.id) };
  try {
    const message = await ctx.replyWithPhoto(welcomeImageId || new InputFile(WELCOME_IMAGE), { caption, ...options });
    welcomeImageId = message.photo.at(-1).file_id;
  } catch (error) {
    console.error('Salomlashuv rasmini yuborib bo‘lmadi:', error.message);
    welcomeImageId = null;
    await say(ctx, caption, { keep: true, ...options });
  }
}
bot.command('start', showWelcome);
bot.command('shablonlar', (ctx) => showTemplates(ctx));

bot.command('paket', async (ctx) => {
  const packs = await emojiPack.findPacks(ctx.api, { userId: ctx.from.id, botUsername: ctx.me.username, from: ctx.from });
  if (!packs.length) {
    return say(ctx, '📦 <b>Paketlarim</b>\n\nHali paketingiz yo‘q. Birinchi emojini yasang — paket o‘zi ochiladi.',
      { keep: true, reply_markup: InlineKeyboard.from([[{ text: '✨ Emoji yasash', callback_data: 'mode:emoji', style: 'success' }]]) });
  }
  const label = ({ kind, index }) => `${ui.PACK_LABELS[kind].join(' ')}${index > 1 ? ` ${index}` : ''}`;
  const buttons = packs.map((pack) => ({ text: label(pack), url: pack.link }));
  const rows = [];
  for (let i = 0; i < buttons.length; i += 2) rows.push(buttons.slice(i, i + 2));
  const [emojiLeft, stickerLeft] = await Promise.all([freeLeft(ctx.from.id, 'emoji'), freeLeft(ctx.from.id, 'sticker')]);
  const free = Number.isFinite(emojiLeft.left)
    ? `\n\n🔢 Bepul qoldi: emoji <b>${emojiLeft.left}/${emojiLeft.limit}</b>, stiker <b>${stickerLeft.left}/${stickerLeft.limit}</b>` : '';
  return say(ctx, `📦 <b>Paketlarim</b>\n\n${packs.map((pack) => `${label(pack)}: <b>${pack.count}/${pack.max}</b>`).join('\n')}${free}\n\nOchish uchun tugmani bosing ${e('down')}`,
    { keep: true, reply_markup: InlineKeyboard.from(rows) });
});

bot.command('help', (ctx) => say(ctx,
  '❓ <b>Yordam</b>\n\n' +
  '<b>Emoji yoki stiker yasash</b>\nMatn yozing, shablon va rang tanlang. Natija paketingizga tushadi.\n\n' +
  '<b>Banner</b>\nMatn 4–8 ta emojiga bo‘linadi va yonma-yon turib, yaxlit yozuv bo‘ladi.\n\n' +
  '<b>Rasmdan yasash</b>\nRasm, GIF yoki video yuboring — emoji yoki stiker qilaman.\n\n' +
  '<b>Studio</b>\nYozuv maydoni yonidagi tugma: natijani jonli ko‘rib, rang va harf qalinligini sozlaysiz.\n\n' +
  `<b>Istalgan chatda</b>\n<code>@${bot.botInfo?.username || 'bot'} matn</code> deb yozing.\n\n` +
  '<blockquote expandable><b>Qanday belgilar mumkin?</b>\nLotin va rus harflari, raqamlar va <code>! ? . , : + \' " ; &amp; ^ % $ # @ ( ) * _ -</code>\n\n' +
  '<b>Emoji nega oddiy ko‘rinadi?</b>\nO‘z emojingizni xabarda yuborish uchun Telegram Premium kerak. Stikerlar hammada ishlaydi.\n\n' +
  '<b>Adaptiv emoji nima?</b>\nRangsiz emoji. Telegram uni matn rangiga bo‘yaydi.\n\n' +
  '<b>Botning Premium tarifi nima beradi?</b>\nCheksiz emoji, suv belgisisiz natija va TGS fayllar: /premium. Do‘stlarni taklif qilib bepul olasiz: /referal.</blockquote>',
  { keep: true, reply_markup: InlineKeyboard.from([[{ text: '✨ Emoji yasash', callback_data: 'mode:emoji', style: 'success' }]]) }
));

bot.callbackQuery(/^tpl:(.+)$/, async (ctx) => {
  const template = core.getTemplate(ctx.match[1]);
  await ctx.answerCallbackQuery();
  if (!template) return say(ctx, warn('Shablon topilmadi, /shablonlar ni qayta bosing.'));
  if (!(await premiumTemplateAllowed(ctx, template))) return;
  const s = session(ctx.chat.id);
  if (!(await withinFreeLimit(ctx, limitKind(packKind(s, template))))) return;
  s.templateId = template.id;
  if (template.shop) Object.assign(s, { kind: 'sticker', cat: core.categoryOf(template) });
  await startNewAction(ctx, s);
  const pending = s.pending;
  s.pending = null;
  // Matn oldindan yozilgan va shablonga to'g'ri kelsa — uni qayta so'ramaymiz.
  if (pending && stepsOf(template)[0] === 'text' && core.validText(template, core.normalizeText(template, pending))) {
    Object.assign(s, { draft: {}, step: 'text' });
    return handleInput(ctx, s, pending);
  }
  await askFirstStep(ctx, s);
});

bot.callbackQuery('list', async (ctx) => {
  await ctx.answerCallbackQuery();
  session(ctx.chat.id).templateId = null; // endi yozilgan matn yangi tanlanadigan shablonga ketadi
  await showTemplates(ctx);
});

bot.callbackQuery('again', async (ctx) => {
  await ctx.answerCallbackQuery();
  const s = session(ctx.chat.id);
  if (!s.templateId) return showTemplates(ctx);
  await startNewAction(ctx, s);
  await askFirstStep(ctx, s);
});

bot.callbackQuery('cancel', async (ctx) => {
  await ctx.answerCallbackQuery({ text: 'Bekor qilindi' });
  const s = session(ctx.chat.id);
  const banners = ['banner', 'bannerColor'].includes(s.step);
  Object.assign(s, { templateId: null, step: null, draft: {}, pending: null });
  await (banners ? showBanners(ctx) : showTemplates(ctx));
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
  if (raw.startsWith('/')) return say(ctx, 'Bunday buyruq yo‘q. Hamma imkoniyatlar: /help');
  if (s.step === 'bulk') return runBulk(ctx, s, raw);
  if (s.step === 'banner' && s.banner) {
    if (!banner.validText(raw)) return say(ctx, warn(`Banner matni <b>${banner.MAX_TEXT}</b> belgigacha (ikkita bo‘lsa — har biri) bo‘lsin va kamida bitta harf yoki raqam bo‘lsin: lotin/rus harflari, raqamlar va tinish belgilari. Qayta yuboring.`));
    s.banner.text = banner.normalize(raw);
    return askBannerColor(ctx, s);
  }
  const forBanner = s.step === 'bannerColor' && s.banner?.text;
  if (forBanner || (s.step === 'color' && s.draft?.text && s.templateId)) {
    const hex = /^#?([0-9a-f]{6})$/i.exec(raw.trim())?.[1];
    if (!hex) return say(ctx, warn('Tugmalardan rang tanlang yoki rang kodini yuboring. Masalan: <code>#FF8800</code>'));
    return forBanner ? runBanner(ctx, s, `#${hex.toLowerCase()}`) : finishShop(ctx, s, `#${hex.toLowerCase()}`);
  }
  if (!s.templateId) {
    s.pending = [...raw.trim()].slice(0, 60).join('');
    return showTemplates(ctx);
  }
  return handleInput(ctx, s, raw);
});
async function handleInput(ctx, s, raw) {
  const template = core.getTemplate(s.templateId);
  if (!s.step) Object.assign(s, { draft: {}, step: stepsOf(template)[0] });

  switch (s.step) {
    case 'title': {
      if (!core.validTitle(raw)) return say(ctx, warn(TITLE_ERROR));
      s.draft.title = core.normalizeTitle(raw);
      return askStep(ctx, s, 'text');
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
        return askStep(ctx, s, template.phone ? 'phone' : 'color');
      }
      if (template.fitText && template.customColors) {
        if (!text) return say(ctx, warn('Matnni yuboring.'));
        s.draft.text = text;
        return askStep(ctx, s, 'color');
      }
      if (template.textSizes) {
        s.draft.text = text;
        return askStep(ctx, s, 'size');
      }
      if (template.vectorTextTarget) {
        s.draft.text = text;
        return askStep(ctx, s, 'letter');
      }
      return sendSticker(ctx, s, { templateId: template.id, text });
    }
    case 'phone': {
      const phone = raw.trim();
      if (!core.phoneLines(phone)) return say(ctx, warn(PHONE_ERROR));
      s.draft.phone = phone;
      return askStep(ctx, s, 'color');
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
      return askStep(ctx, s, 'lastName');
    }
    case 'lastName': {
      const lastName = raw.trim() === '-' ? '' : raw.trim();
      if (!core.validName(lastName)) return say(ctx, warn('Familiya 20 belgigacha, faqat harflar va tinish belgilaridan iborat bo‘lsin.'));
      s.draft.lastName = lastName;
      return askStep(ctx, s, 'number');
    }
    case 'number': {
      const number = raw.trim();
      if (!/\d/.test(number) || !core.validCardNumber(number)) return say(ctx, warn('Faqat raqamlar (19 tagacha) va bo‘shliqdan foydalaning.'));
      return sendSticker(ctx, s, { templateId: template.id, ...s.draft, number });
    }
    default:
      return askFirstStep(ctx, s);
  }
}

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
  return say(ctx, ...shapeView(s.media));
});
const KIND_TOGGLE = (current) => [['emoji', '✨ Emoji'], ['sticker', '🖼 Stiker']].map(([kind, label]) => ({
  text: `${kind === current ? '✅ ' : ''}${label}`, callback_data: `photo:as:${kind}`, style: kind === current ? 'success' : undefined
}));
function shapeView({ video, kind }) {
  const sticker = kind === 'sticker';
  return [`${video ? '🎬' : '📸'} <b>Shaklini tanlang</b>\n\nNatija ${sticker ? 'stiker' : 'emoji'} paketingizga qo‘shiladi.${video ? '\nVideoning birinchi 3 soniyasi olinadi, ovozsiz.' : ''}`,
    { reply_markup: { inline_keyboard: [KIND_TOGGLE(kind), ...photoEmoji.shapeButtons({ video, sticker })] } }];
}
function photoHelpView(kind) {
  return ['📸 <b>Rasmdan yasash</b>\n\nMenga rasm, GIF yoki video yuboring. Asosiy narsa markazda tursin.\n\n' +
    'Rasm oddiy, GIF va video harakatlanuvchi bo‘lib chiqadi (birinchi 3 soniya, 20 MB gacha).\n\nNima yasaymiz?', { reply_markup: { inline_keyboard: [KIND_TOGGLE(kind)] } }];
}
async function photoHelp(ctx) {
  const s = session(ctx.chat.id);
  s.media = null;
  await startNewAction(ctx, s);
  return say(ctx, ...photoHelpView(modeOf(s)));
}
bot.callbackQuery('photo:help', async (ctx) => { await ctx.answerCallbackQuery(); await photoHelp(ctx); });
bot.callbackQuery(/^photo:as:(emoji|sticker)$/, async (ctx) => {
  const s = session(ctx.chat.id);
  await ctx.answerCallbackQuery();
  s.kind = ctx.match[1];
  if (s.media) s.media.kind = s.kind;
  const [text, options] = s.media ? shapeView(s.media) : photoHelpView(s.kind);
  await ctx.editMessageText(text, { parse_mode: 'HTML', ...options }).catch(() => {});
});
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
  await deliverResult(ctx, s, pack, 'media');
});

bot.on('message', (ctx) => say(ctx, `${e('write')} Matn, rasm, GIF yoki video yuboring — emoji yasab beraman.`));

bot.catch((err) => {
  const error = err.error;
  console.error(`Xato (update ${err.ctx.update.update_id}):`, error instanceof GrammyError ? error.description : error);
});

bot.api.setMyCommands([
  { command: 'start', description: 'Asosiy menyu' },
  { command: 'emoji', description: 'Emoji yasash' },
  { command: 'stiker', description: 'Stiker yasash' },
  { command: 'banner', description: 'Banner yasash' },
  { command: 'rasm', description: 'Rasm, GIF yoki videodan yasash' },
  { command: 'hammasi', description: 'Bitta matn — hamma shablonda' },
  { command: 'paket', description: 'Paketlarim' },
  { command: 'premium', description: 'Premium' },
  { command: 'referal', description: 'Do‘stlarni taklif qilib, Premium olish' },
  { command: 'help', description: 'Yordam' }
]).catch(() => {});

bot.api.setMyDescription(
  'Matningizdan animatsion emoji va stiker yasab beraman.\n\n' +
  '1. Matn yozing\n' +
  '2. Shablon va rang tanlang\n' +
  '3. Tayyor emoji shaxsiy paketingizga tushadi\n\n' +
  'Banner, rasm va videodan emoji ham bor. Boshlash uchun pastdagi tugmani bosing 👇'
).catch((error) => console.error('Bot tavsifini o‘rnatib bo‘lmadi:', error.description || error.message));
bot.api.setMyShortDescription('✨ Matningizdan animatsion emoji, stiker va banner yasayman.')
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
  icons.setup(bot.api, { botUsername: bot.botInfo.username, ownerIds: [...ADMIN_IDS] }).catch((error) => console.error('Ikonkalar:', error.description || error.message));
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
