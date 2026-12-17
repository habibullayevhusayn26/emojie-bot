const { InlineKeyboard } = require('grammy');
const { createLogin, parseCredentials, parsePhone } = require('./userbot-auth');
const { escapeHtml } = require('./ui');

const html = { parse_mode: 'HTML', link_preview_options: { is_disabled: true } };
const CANCEL_TEXT = '✖️ Bekor qilish';
const MODE = 'userbot';
const cancelButton = { text: CANCEL_TEXT, callback_data: 'adm:ub:cancel', style: 'danger' };
const cancelKeyboard = () => InlineKeyboard.from([[cancelButton]]);

function statusView(status, persistent) {
  const lines = ['🤖 <b>Avtoto‘lov</b>', ''];
  if (status.connected) {
    lines.push(`Holat: 🟢 ulangan — <b>${escapeHtml(status.account)}</b>`);
    lines.push(status.cardMessages === 0
      ? `⚠️ Bu akkauntda @${status.cardBot} xabarlari yo‘q. Shu akkauntdan @${status.cardBot} ga kiring va kartangizni ulang.`
      : `Bot @${status.cardBot} xabarlarini o‘qib, to‘lovlarni o‘zi tasdiqlaydi.`);
  } else {
    lines.push(`Holat: 🔴 ${escapeHtml(status.error || 'ulanmagan')}`, 'To‘lovlar hozir faqat qo‘lda tasdiqlanadi.');
  }
  lines.push('', '<b>Qanday ishlaydi:</b>',
    `1. Kartangiz @${status.cardBot} ga ulangan bo‘lsin`,
    '2. O‘sha Telegram akkauntni shu yerda ulang',
    '3. Kartaga pul tushganda premium avtomatik yoqiladi');
  if (!persistent) lines.push('', '⚠️ MongoDB ulanmagan: bot qayta ishga tushsa, akkauntni yana ulash kerak bo‘ladi.');
  const rows = [[{ text: status.connected ? '🔄 Boshqa akkaunt ulash' : '🔗 Akkauntni ulash', callback_data: 'adm:ub:login', style: 'success' }]];
  if (status.source) rows.push([{ text: '🔌 Akkauntni uzish', callback_data: 'adm:ub:off', style: 'danger' }]);
  rows.push([{ text: '🔑 API kalitni almashtirish', callback_data: 'adm:ub:api' }]);
  rows.push([{ text: '🔄 Yangilash', callback_data: 'adm:ub' }, { text: '⬅️ Orqaga', callback_data: 'adm:prem' }]);
  return { text: lines.join('\n'), reply_markup: InlineKeyboard.from(rows) };
}

function codeView(state, note = '') {
  const { kind, length } = state.delivery;
  const where = kind === 'App' ? 'Telegram’dagi rasmiy <b>Telegram</b> chatiga'
    : kind === 'EmailCode' ? 'elektron pochtangizga'
    : kind === 'Call' ? 'qo‘ng‘iroq orqali' : 'SMS orqali';
  const cells = Array.from({ length }, (_, i) => state.digits[i] || '•').join(' ');
  const text = `🔢 <b>Kodni kiriting</b>\n\nKod <b>${escapeHtml(state.phone)}</b> raqami uchun ${where} yuborildi.\n\n` +
    `<code>${cells}</code>\n\n` +
    (note ? `⚠️ ${escapeHtml(note)}\n\n` : '') +
    '❗️ Kodni faqat <b>pastdagi tugmalar</b> bilan tering. Chatga yozsangiz yoki forward qilsangiz, Telegram uni bekor qiladi.';
  const key = (n) => ({ text: String(n), callback_data: `adm:ub:k:${n}` });
  return {
    text,
    reply_markup: InlineKeyboard.from([
      [key(1), key(2), key(3)],
      [key(4), key(5), key(6)],
      [key(7), key(8), key(9)],
      [{ text: '⌫', callback_data: 'adm:ub:k:del' }, key(0), { text: '🔁 Yangi kod', callback_data: 'adm:ub:resend' }],
      [cancelButton]
    ])
  };
}

const API_TEXT = '🔑 <b>API kalit</b> (bir marta kiritiladi)\n\n' +
  '1. https://my.telegram.org saytiga telefon raqamingiz bilan kiring\n' +
  '2. <b>API development tools</b> bo‘limini oching\n' +
  '3. App title va Short name ga istalgan inglizcha nom yozib, <b>Create application</b> ni bosing\n' +
  '4. Chiqqan <b>api_id</b> va <b>api_hash</b> ni bitta xabarda shu yerga yuboring\n\n' +
  'Masalan:\n<code>12345678 0123456789abcdef0123456789abcdef</code>';
const PASSWORD_TEXT = '🔐 <b>Ikki bosqichli parol</b>\n\nAkkauntingizda qo‘shimcha parol yoqilgan. Uni shu yerga yuboring.\n' +
  'Xabaringiz o‘qilishi bilan o‘chiriladi, parol saqlanmaydi.';

function attachUserbotPanel({ only, session, userbot, persistent, mainKeyboard, login = null }) {
  const flow = login || createLogin({ onSuccess: (config) => userbot.connect(config) });
  const panel = only.filter((ctx) => ctx.chat?.type === 'private');

  const view = () => statusView(userbot.status(), persistent);
  const send = (ctx, { text, reply_markup }) => ctx.reply(text, { ...html, reply_markup });
  const edit = (ctx, content) => ctx.editMessageText(content.text, { ...html, reply_markup: content.reply_markup })
    .catch((error) => (/not modified/i.test(error.description || '') ? null : send(ctx, content)));
  const askApi = (ctx) => ctx.reply(API_TEXT, { ...html, reply_markup: cancelKeyboard() });
  const askPhone = (ctx) => ctx.reply(
    `📱 <b>Telefon raqam</b>\n\n@${userbot.status().cardBot} ulangan Telegram akkaunt raqamini yuboring.\n\n` +
    'Hozirgi akkauntingiz bo‘lsa, pastdagi tugmani bosing. Boshqa akkaunt bo‘lsa, raqamni yozing: <code>+998901234567</code>',
    {
      ...html,
      reply_markup: {
        keyboard: [[{ text: '📱 Shu akkaunt raqamini yuborish', request_contact: true, style: 'success' }], [{ text: CANCEL_TEXT, style: 'danger' }]],
        resize_keyboard: true, one_time_keyboard: true
      }
    });
  const expired = (ctx) => ctx.answerCallbackQuery({ text: 'Ulash jarayoni tugagan. «Akkauntni ulash» ni qayta bosing.', show_alert: true });

  async function begin(ctx, credentials) {
    session(ctx.chat.id).admin = { mode: MODE };
    await flow.begin(ctx.from.id, credentials);
    await (credentials ? askPhone(ctx) : askApi(ctx));
  }
  async function afterLogin(ctx) {
    session(ctx.chat.id).admin = null;
    const status = userbot.status();
    await ctx.reply(status.connected ? '✅ <b>Akkaunt ulandi!</b>' : `⚠️ Akkauntga kirildi, lekin ulanmadi: ${escapeHtml(status.error || '')}`,
      { ...html, reply_markup: mainKeyboard(ctx.from.id) });
    await send(ctx, view());
  }
  async function sendCode(ctx, state, phone) {
    const pending = flow.requestCode(state, phone);
    await ctx.reply('⏳ Kod so‘ralmoqda...', { reply_markup: mainKeyboard(ctx.from.id) }).catch(() => {});
    const { error } = await pending;
    if (flow.get(ctx.from.id) !== state) return;
    if (!error) return send(ctx, codeView(state));
    await ctx.reply(`⚠️ ${escapeHtml(error)}`, html);
    return state.step === 'api' ? askApi(ctx) : askPhone(ctx);
  }

  panel.callbackQuery('adm:ub', async (ctx) => {
    await ctx.answerCallbackQuery();
    session(ctx.chat.id).admin = null;
    await edit(ctx, view());
  });
  panel.callbackQuery('adm:ub:login', async (ctx) => {
    await ctx.answerCallbackQuery();
    await begin(ctx, await userbot.credentials());
  });
  panel.callbackQuery('adm:ub:api', async (ctx) => {
    await ctx.answerCallbackQuery();
    await begin(ctx, null);
  });
  panel.callbackQuery('adm:ub:cancel', async (ctx) => {
    await ctx.answerCallbackQuery({ text: 'Bekor qilindi' });
    await flow.cancel(ctx.from.id);
    session(ctx.chat.id).admin = null;
    await edit(ctx, view());
  });
  panel.callbackQuery('adm:ub:off', async (ctx) => {
    await ctx.answerCallbackQuery();
    await edit(ctx, {
      text: '🔌 <b>Akkauntni uzasizmi?</b>\n\nTo‘lovlar avtomatik tasdiqlanmaydi, har birini qo‘lda tasdiqlaysiz.',
      reply_markup: InlineKeyboard.from([[
        { text: '✅ Ha, uzish', callback_data: 'adm:ub:off:yes', style: 'danger' },
        { text: '⬅️ Orqaga', callback_data: 'adm:ub' }
      ]])
    });
  });
  panel.callbackQuery('adm:ub:off:yes', async (ctx) => {
    await ctx.answerCallbackQuery({ text: 'Uzilmoqda...' });
    await userbot.disconnect();
    await edit(ctx, view());
  });
  panel.callbackQuery('adm:ub:resend', async (ctx) => {
    const state = flow.get(ctx.from.id);
    if (!state?.phone) return expired(ctx);
    if (state.step !== 'code') return ctx.answerCallbackQuery({ text: '⏳ Kuting...' });
    const pending = sendCode(ctx, state, state.phone);
    await ctx.answerCallbackQuery({ text: 'Yangi kod so‘ralmoqda...' }).catch(() => {});
    await ctx.deleteMessage().catch(() => {});
    await pending;
  });
  panel.callbackQuery(/^adm:ub:k:(\d|del)$/, async (ctx) => {
    const state = flow.get(ctx.from.id);
    if (!state) return expired(ctx);
    if (state.step !== 'code') return ctx.answerCallbackQuery({ text: '⏳ Kuting...' });
    if (!flow.press(state, ctx.match[1])) {
      await ctx.answerCallbackQuery().catch(() => {});
      return edit(ctx, codeView(state));
    }
    const pending = flow.submitCode(state);
    await ctx.answerCallbackQuery({ text: '⏳ Tekshirilmoqda...' }).catch(() => {});
    const result = await pending;
    if (result.done) {
      await ctx.deleteMessage().catch(() => {});
      return afterLogin(ctx);
    }
    if (flow.get(ctx.from.id) !== state) return;
    if (result.password) {
      session(ctx.chat.id).admin = { mode: MODE };
      return edit(ctx, { text: PASSWORD_TEXT, reply_markup: cancelKeyboard() });
    }
    if (state.step === 'code') return edit(ctx, codeView(state, result.error));
    session(ctx.chat.id).admin = { mode: MODE };
    await ctx.reply(`⚠️ ${escapeHtml(result.error)}`, html);
    return askPhone(ctx);
  });

  panel.on('message', async (ctx, next) => {
    const s = session(ctx.chat.id);
    if (s.admin?.mode !== MODE) return next();
    const text = ctx.message.text || '';
    if (/^\/[a-z_]{2,32}(@\w+)?(\s|$)/i.test(text)) {
      s.admin = null;
      await flow.cancel(ctx.from.id);
      return next();
    }
    if (text === CANCEL_TEXT) {
      s.admin = null;
      await flow.cancel(ctx.from.id);
      await ctx.reply('Bekor qilindi.', { reply_markup: mainKeyboard(ctx.from.id) });
      return send(ctx, view());
    }
    await ctx.deleteMessage().catch(() => {});
    const state = flow.get(ctx.from.id);
    if (!state) {
      s.admin = null;
      await ctx.reply('⌛ Ulash jarayoni tugagan. Qaytadan boshlang.', { reply_markup: mainKeyboard(ctx.from.id) });
      return send(ctx, view());
    }
    if (state.step === 'api') {
      const credentials = parseCredentials(text);
      if (!credentials) return ctx.reply('⚠️ api_id (raqam) va api_hash (32 ta belgi) ni bitta xabarda yuboring.', { reply_markup: cancelKeyboard() });
      flow.setCredentials(state, credentials);
      return askPhone(ctx);
    }
    if (state.step === 'phone') {
      const phone = parsePhone(ctx.message.contact?.phone_number || text);
      if (!phone) return ctx.reply('⚠️ Raqamni to‘liq yozing. Masalan: +998901234567');
      return sendCode(ctx, state, phone);
    }
    if (state.step === 'code') {
      return send(ctx, codeView(state, 'Kodni chatga yozgan bo‘lsangiz, Telegram uni bekor qilgan bo‘lishi mumkin. «🔁 Yangi kod» ni bosing va tugmalar bilan tering.'));
    }
    if (state.step === 'password') {
      if (!text) return ctx.reply('Parolni matn qilib yuboring.', { reply_markup: cancelKeyboard() });
      await ctx.replyWithChatAction('typing').catch(() => {});
      const result = await flow.submitPassword(state, text);
      if (result.done) return afterLogin(ctx);
      if (result.error) return ctx.reply(`⚠️ ${escapeHtml(result.error)}`, { ...html, reply_markup: cancelKeyboard() });
      return;
    }
    return ctx.reply('⏳ Kuting...');
  });
}

module.exports = { attachUserbotPanel };
