const { Composer, InlineKeyboard } = require('grammy');
const { escapeHtml, formatDate } = require('./ui');

const CURRENCY = 'XTR';
const MAX_TOPUP = 10000;
const TOPUPS = [10, 20, 50, 100, 250, 500];
const CREDIT_TRIES = 4;
const DEFAULTS = { price: 2, free: 2, refEnabled: true, refNeed: 3, refStars: 2 };
const html = { parse_mode: 'HTML' };
const PROMO_ROW = [{ text: '🏷 Promokod kiritish', callback_data: 'promo' }];
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const validAmount = (n) => Number.isInteger(n) && n >= 1 && n <= MAX_TOPUP;

function createBilling({ store, isAdmin, adminIds, api, session = null, onToppedUp = null, retryMs = 1500 }) {
  async function settings() {
    const [saved, legacy] = await Promise.all([store.getSetting('billing'), store.getSetting('premium')]);
    return { ...DEFAULTS, ...(legacy?.refEnabled === false ? { refEnabled: false } : {}), ...saved };
  }
  async function saveSettings(patch) {
    await store.setSetting('billing', { ...(await store.getSetting('billing')), ...patch });
    return settings();
  }

  async function status(userId) {
    const [s, user] = await Promise.all([settings(), store.getUser(userId)]);
    const admin = isAdmin(userId);
    const freeLeft = user ? Math.max(0, s.free - (user.freeUsed || 0)) : 0;
    const promoUntil = user?.promoUntil > new Date() ? user.promoUntil : null;
    const promoLeft = user?.promoLeft || 0;
    const isFree = admin || promoUntil || freeLeft > 0 || promoLeft > 0;
    return { admin, balance: user?.balance || 0, price: s.price, freeLimit: s.free, freeLeft, promoUntil, promoLeft, cost: isFree ? 0 : s.price };
  }
  async function charge(userId, maxPrice) {
    if (isAdmin(userId)) return { kind: 'admin', amount: 0 };
    const [s, user] = await Promise.all([settings(), store.getUser(userId)]);
    if (user?.promoUntil > new Date()) return { kind: 'period', amount: 0 };
    if (await store.useFree(userId, s.free)) return { kind: 'free', amount: 0 };
    if (await store.usePromo(userId)) return { kind: 'promo', amount: 0 };
    if (s.price > maxPrice) return null;
    return (await store.spend(userId, s.price)) ? { kind: 'paid', amount: s.price } : null;
  }
  async function refund(userId, charged) {
    try {
      if (charged.kind === 'free') await store.returnFree(userId);
      if (charged.kind === 'promo') await store.returnPromo(userId);
      if (charged.kind === 'paid') await store.addBalance(userId, charged.amount);
    } catch (error) {
      console.error(`Balansga qaytarib bo‘lmadi: ${userId}, ${charged.kind}, ${charged.amount}:`, error.message);
    }
  }
  async function grant(userId, amount) {
    const user = await store.addBalance(userId, amount);
    if (user && amount > 0) {
      await api.sendMessage(userId, `🎁 Balansingizga <b>${amount} ⭐</b> qo‘shildi. Hozir: <b>${user.balance} ⭐</b>`, html).catch(() => {});
    }
    return user;
  }

  const freeLine = (b) => `🎁 Bepul qoldi: <b>${b.promoLeft ? `${b.freeLeft + b.promoLeft} ta` : `${b.freeLeft}/${b.freeLimit}`}</b>`;
  const statusLine = (b) => (b.admin ? '👑 Siz adminsiz — hammasi bepul'
    : b.promoUntil ? `🏷 Cheksiz bepul: <b>${formatDate(b.promoUntil)}</b> gacha`
    : b.freeLeft + b.promoLeft > 0 ? freeLine(b) : `⭐ Balans: <b>${b.balance}</b>`);
  function topupRows(shortage = 0) {
    const amounts = [...(shortage ? [shortage] : []), ...TOPUPS.filter((n) => n > shortage)].slice(0, 6);
    const buttons = amounts.map((n) => ({ text: `⭐ ${n}`, callback_data: `bal:add:${n}`, style: n === shortage ? 'success' : 'primary' }));
    const rows = [];
    for (let i = 0; i < buttons.length; i += 3) rows.push(buttons.slice(i, i + 3));
    return [...rows, [{ text: '✏️ Boshqa miqdor', callback_data: 'bal:other' }]];
  }
  async function balanceView(userId) {
    const [b, s] = await Promise.all([status(userId), settings()]);
    const text = '⭐ <b>Balans</b>\n\n' +
      `Hisobingizda: <b>${b.balance} ⭐</b>\n` +
      (b.admin ? `${statusLine(b)}\n` : `${b.promoUntil ? `${statusLine(b)}\n` : ''}${freeLine(b)}\n`) +
      `\nHar bir emoji yoki stiker — <b>${b.price} ⭐</b>. Hammasi suv belgisisiz.\n\n` +
      'To‘ldirish uchun miqdorni tanlang. Telegram Stars bilan to‘laysiz, balans darhol to‘ladi.';
    const rows = [...topupRows(), PROMO_ROW];
    if (s.refEnabled) rows.push([{ text: '👥 Do‘st taklif qilib olish', callback_data: 'ref:info' }]);
    return { text, reply_markup: InlineKeyboard.from(rows) };
  }

  const invoice = (amount) => [`${amount} Stars — bot balansi`, 'Balans emoji va stiker yasash uchun ishlatiladi.', `topup:${amount}`];
  const prices = (amount) => [{ label: 'Balansni to‘ldirish', amount }];
  const sendInvoice = (chatId, amount) => api.sendInvoice(chatId, ...invoice(amount), CURRENCY, prices(amount));
  const invoiceLink = (amount) => api.createInvoiceLink(...invoice(amount), '', CURRENCY, prices(amount));
  const validPayment = (p) => p.currency === CURRENCY && p.invoice_payload === `topup:${p.total_amount}`;

  async function credit(from, payment) {
    for (let attempt = 1; ; attempt++) {
      try {
        await store.touchUser(from);
        return await store.creditPayment({ id: payment.telegram_payment_charge_id, userId: from.id, amount: payment.total_amount });
      } catch (error) {
        console.error(`To‘lovni yozib bo‘lmadi (${attempt}): ${from.id}, ${payment.total_amount} XTR, ${payment.telegram_payment_charge_id}:`, error.message);
        if (attempt >= CREDIT_TRIES) throw error;
        await sleep(retryMs * attempt);
      }
    }
  }
  const tellAdmins = (text) => Promise.all(adminIds.map((id) => api.sendMessage(id, text, html).catch(() => {})));
  const person = (from) => `👤 <a href="tg://user?id=${from.id}">${escapeHtml([from.first_name, from.last_name].filter(Boolean).join(' ') || '—')}</a> · <code>${from.id}</code>`;

  const payments = new Composer();
  payments.on('pre_checkout_query', async (ctx) => {
    const ok = validPayment(ctx.preCheckoutQuery);
    await ctx.answerPreCheckoutQuery(ok, ok ? undefined : { error_message: 'Hisob eskirgan. Botda /balans ni ochib, qayta urinib ko‘ring.' });
  });
  payments.on('message:successful_payment', async (ctx) => {
    const payment = ctx.message.successful_payment, from = ctx.from;
    if (!validPayment(payment)) return console.error('Notanish to‘lov:', JSON.stringify(payment));
    let result;
    try {
      result = await credit(from, payment);
    } catch {
      await tellAdmins(`⚠️ <b>To‘lov balansga tushmadi</b>\n\n${person(from)}\n⭐ ${payment.total_amount}\n<code>${escapeHtml(payment.telegram_payment_charge_id)}</code>\n\nFoydalanuvchini topib, balansini qo‘lda to‘ldiring.`);
      await api.sendMessage(from.id, '⚠️ To‘lovingiz qabul qilindi, lekin balansga yozishda xato bo‘ldi. Adminga xabar berdik, balansingiz qo‘lda to‘ldiriladi.').catch(() => {});
      return;
    }
    if (!result.added) return;
    await api.sendMessage(from.id, `✅ <b>Balans to‘ldirildi: +${payment.total_amount} ⭐</b>\nHozir: <b>${result.balance} ⭐</b>`, html).catch(() => {});
    await tellAdmins(`💰 <b>Balans to‘ldirildi</b>\n\n${person(from)}\n⭐ <b>${payment.total_amount}</b>`);
    if (ctx.chat.type === 'private') await onToppedUp?.(ctx);
  });

  const composer = new Composer();
  const show = async (ctx) => {
    const { text, reply_markup } = await balanceView(ctx.from.id);
    return ctx.reply(text, { ...html, reply_markup });
  };
  composer.command(['balans', 'balance', 'premium'], show);
  composer.callbackQuery(['bal', /^prem:/], async (ctx) => { await ctx.answerCallbackQuery(); await show(ctx); });
  composer.callbackQuery(/^bal:add:(\d{1,5})$/, async (ctx) => {
    const amount = Number(ctx.match[1]);
    await ctx.answerCallbackQuery();
    if (validAmount(amount)) await sendInvoice(ctx.from.id, amount);
  });
  composer.callbackQuery('bal:other', async (ctx) => {
    await ctx.answerCallbackQuery();
    session(ctx.chat.id).topup = true;
    await ctx.reply(`✏️ Necha Stars qo‘shasiz? 1 dan ${MAX_TOPUP} gacha son yuboring.`);
  });
  composer.on('message:text', async (ctx, next) => {
    const s = ctx.chat.type === 'private' ? session(ctx.chat.id) : null;
    if (!s?.topup) return next();
    if (ctx.message.text.startsWith('/') || !/\d/.test(ctx.message.text)) { s.topup = false; return next(); }
    const amount = Number(ctx.message.text.replace(/[\s⭐]/gu, ''));
    if (!validAmount(amount)) return ctx.reply(`⚠️ 1 dan ${MAX_TOPUP} gacha butun son yuboring. Masalan: 30`);
    s.topup = false;
    await sendInvoice(ctx.from.id, amount);
  });
  composer.command('paysupport', async (ctx) => {
    const text = ctx.match.trim();
    if (!text) return ctx.reply('To‘lov bo‘yicha muammoni shu ko‘rinishda yozing:\n<code>/paysupport To‘ladim, balans to‘lmadi</code>', html);
    await tellAdmins(`📨 <b>To‘lov bo‘yicha murojaat</b>\n\n${person(ctx.from)}\n\n${escapeHtml(text.slice(0, 1000))}`);
    await ctx.reply('✅ Murojaatingiz adminga yuborildi.');
  });

  return { payments, composer, settings, saveSettings, status, charge, refund, grant, statusLine, topupRows, PROMO_ROW, invoiceLink, validAmount, TOPUPS };
}

module.exports = { createBilling };
