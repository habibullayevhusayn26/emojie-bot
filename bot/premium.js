// Premium obuna: emoji/stikerlarning .tgs faylini olish.
//
// To'lov (Click/Payme shartnomasiz):
//   1. Foydalanuvchi "💳 Sotib olish" ni bosadi — bot NOYOB summa beradi: narx + 1…99 so'm (masalan, 15 037 so'm),
//      hisob 30 daqiqa amal qiladi.
//   2. Foydalanuvchi shu summani admin kartasiga o'tkazadi.
//   3. Karta bildirishnomasi (@CardXabarBot) admin akkauntiga keladi — userbot.js uni o'qiydi, summani hisob bilan
//      solishtiradi va premiumni avtomatik yoqadi. Bitta bildirishnoma faqat bitta hisobni yopadi.
//   4. Foydalanuvchi "✅ To'lov qildim" ni bosadi — bot 1 daqiqa kutadi. Topilmasa, "📨 Adminga so'rov yuborish" tugmasi
//      chiqadi va admin "✅ Tasdiqlash" bilan qo'lda tasdiqlaydi.
// Muddat tugashidan oldin va tugaganda foydalanuvchiga "Uzaytirish" tugmasi bilan eslatma boradi.
//
// Sozlamalar (narx, muddat, karta) — admin panel → 💎 Premium.
const crypto = require('crypto');
const { Composer, InlineKeyboard, InputFile, GrammyError } = require('grammy');
const { parseCardMessage, cardTailOf } = require('./card-parser');
const { createUserbot } = require('./userbot');
const { escapeHtml } = require('./ui');

const MIN = 60 * 1000, HOUR = 60 * MIN, DAY = 24 * HOUR;
const INVOICE_TTL = 30 * MIN;      // hisob amal qilish muddati
const LATE_GRACE = 15 * MIN;       // muddatdan keyin kelgan to'lov ham qabul qilinadi
const EARLY_SKEW = 2 * MIN;        // serverlar soati farqi
const CONFIRM_WAIT = MIN;          // "To'lov qildim" dan keyin shuncha kutiladi, keyin — "Adminga so'rov yuborish"
const CONFIRM_STEP = 10 * 1000;    // kutish paytida har 10 soniyada tekshiriladi
const REMIND_BEFORE = 3 * DAY;     // tugashidan oldin eslatma
const MAX_FILES = 10;              // bitta xabardan ko'pi bilan nechta fayl
// watermark — bepul foydalanuvchilar emojisida kichik bot nomi; ref* — referal: refNeed ta do'st → refDays kun premium.
// freeLimit — bepul tarifda ko'pi bilan nechta emoji (va alohida nechta stiker) yasash mumkin; 0 — cheksiz.
const DEFAULTS = { enabled: false, price: 0, days: 30, card: '', holder: '', watermark: true, refEnabled: true, refNeed: 3, refDays: 7, freeLimit: 30 };
const html = { parse_mode: 'HTML' };
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const formatSum = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
const formatCard = (card) => String(card || '').replace(/\D/g, '').replace(/(\d{4})(?=\d)/g, '$1 ');
function formatDate(date) {
  if (!date) return '—';
  return new Date(date).toLocaleString('uz-UZ', { timeZone: 'Asia/Tashkent', dateStyle: 'short', timeStyle: 'short' });
}
function formatTime(date) {
  return new Date(date).toLocaleTimeString('uz-UZ', { timeZone: 'Asia/Tashkent', hour: '2-digit', minute: '2-digit' });
}
const isActive = (user) => Boolean(user?.premiumUntil && new Date(user.premiumUntil) > new Date());
const userName = (user) => escapeHtml([user?.firstName, user?.lastName].filter(Boolean).join(' ') || '—');

/**
 * @param store    db.js
 * @param isAdmin  (id) => boolean — adminlarga premium shart emas
 * @param adminIds [id] — to'lov xabarlari yuboriladigan adminlar
 * @param token    BOT_TOKEN — fayllarni yuklab olish uchun
 */
function createPremium({ store, isAdmin, adminIds, token, api: botApi = null }) {
  let api = botApi; // fon xabarlari uchun (start() ham beradi)
  const userbot = createUserbot({ onMessage: (message) => handleCardMessage(message) });

  // ---------------------------------------------------------------- Sozlamalar
  async function settings() { return { ...DEFAULTS, ...(await store.getSetting('premium')) }; }
  async function saveSettings(patch) {
    const next = { ...(await settings()), ...patch };
    await store.setSetting('premium', next);
    return next;
  }
  /** Sotuv ochiqmi: yoqilgan, narx va karta kiritilgan. */
  const onSale = (s) => Boolean(s.enabled && s.price > 0 && s.days > 0 && cardTailOf(s.card));

  async function isPremium(userId) {
    if (isAdmin(userId)) return true;
    return isActive(await store.getUser(userId).catch(() => null));
  }

  // ---------------------------------------------------------------- Ko'rinishlar
  async function offerView(userId) {
    const [s, user] = await Promise.all([settings(), store.getUser(userId).catch(() => null)]);
    const active = isActive(user);
    const status = isAdmin(userId) ? '👑 admin — cheklovsiz'
      : active ? `✅ faol — <b>${formatDate(user.premiumUntil)}</b> gacha` : '❌ faol emas';
    let text = '💎 <b>Premium obuna</b>\n\n<b>Premium bilan nimalar qila olasiz:</b>\n' +
      (s.freeLimit ? `♾ <b>Cheksiz</b> emoji va stikerlar (bepul tarifda — ${s.freeLimit} tagacha)\n` : '') +
      '📥 Har bir yaratgan emojingizning <b>.tgs</b> faylini olasiz\n' +
      '🧩 Istalgan custom emoji yoki stikerni yuborsangiz — <b>.tgs</b> faylini qaytaraman\n' +
      '🖼 Studio’da istalgan emoji paketidan emojini <b>TGS + PNG</b> qilib olasiz (Telegram Premium shart emas)\n' +
      '🎁 <b>Bitta matndan butun paket</b> — matn barcha shablonlarda birdan yasaladi (/hammasi)\n' +
      (s.watermark ? '💧 Emojilaringizda <b>suv belgisi bo‘lmaydi</b>\n' : '') +
      '\n' + `Holat: ${status}`;
    let kb;
    if (onSale(s)) {
      text += `\n💰 Narx: <b>${formatSum(s.price)} so‘m</b> / ${s.days} kun`;
      kb = InlineKeyboard.from([[{ text: active ? '🔄 Uzaytirish' : '💳 Sotib olish', callback_data: 'prem:buy', style: 'success' }]]);
    } else if (!isAdmin(userId)) {
      text += '\n\n<i>Premium hozircha sotuvda emas. Keyinroq urinib ko‘ring.</i>';
    }
    if (s.refEnabled && !isAdmin(userId)) {
      text += `\n\n🎁 Yoki bepul: <b>${s.refNeed} ta do‘st</b> taklif qiling — <b>${s.refDays} kun</b> Premium.`;
      const refButton = { text: '🎁 Do‘stlar orqali bepul olish', callback_data: 'ref:info', style: 'primary' };
      kb = kb ? kb.row(refButton) : InlineKeyboard.from([[refButton]]);
    }
    return { text, reply_markup: kb };
  }
  function invoiceView(payment, s) {
    const text = '💳 <b>Premium to‘lovi</b>\n\n' +
      'Quyidagi kartaga <b>aynan shu summani</b> o‘tkazing:\n\n' +
      `💳 Karta: <code>${formatCard(s.card)}</code>\n` +
      (s.holder ? `👤 Egasi: <b>${escapeHtml(s.holder)}</b>\n` : '') +
      `💰 Summa: <code>${formatSum(payment.amount)}</code> <b>so‘m</b>\n` +
      `📅 Muddat: ${payment.days} kun\n` +
      `⏳ Hisob <b>${formatTime(payment.expiresAt)}</b> gacha amal qiladi\n\n` +
      `⚠️ Summa <b>tiyinigacha aniq</b> bo‘lsin (${formatSum(payment.amount)}, ${formatSum(payment.price)} emas) — ` +
      'to‘lov aynan shu summa orqali avtomatik topiladi.\n\n' +
      '<i>Pulni o‘tkazganingizdan keyin «✅ To‘lov qildim» tugmasini bosing.</i>';
    const reply_markup = InlineKeyboard.from([
      [{ text: '✅ To‘lov qildim', callback_data: `prem:check:${payment._id}`, style: 'success' }],
      [{ text: '✖️ Bekor qilish', callback_data: `prem:cancel:${payment._id}`, style: 'danger' }]
    ]);
    return { text, reply_markup };
  }
  const offerKeyboard = (label = '💎 Premium olish') => InlineKeyboard.from([[{ text: label, callback_data: 'prem:info', style: 'success' }]]);

  // ---------------------------------------------------------------- Hisob (invoice)
  /** Ochiq hisoblarda band bo'lmagan summa: narx + 1…99 (kerak bo'lsa — 999 gacha). */
  async function uniqueAmount(price) {
    const open = await store.openPayments(new Date(Date.now() - LATE_GRACE));
    const used = new Set(open.map((p) => p.amount));
    for (const max of [99, 999, 9999]) {
      for (let i = 0; i < 60; i++) {
        const amount = price + crypto.randomInt(1, max + 1);
        if (!used.has(amount)) return amount;
      }
    }
    throw new Error('Bo‘sh summa topilmadi — keyinroq urinib ko‘ring.');
  }
  async function createInvoice(userId) {
    const s = await settings();
    if (!onSale(s)) return { error: 'Premium hozircha sotuvda emas.' };
    const existing = await store.activePayment(userId);
    if (existing && existing.price === s.price && existing.days === s.days) return { payment: existing, settings: s };
    if (existing) await store.updatePayment(existing._id, { status: 'cancelled' }); // narx o'zgargan
    const now = new Date();
    const payment = {
      _id: crypto.randomBytes(5).toString('hex'),
      userId, price: s.price, days: s.days,
      amount: await uniqueAmount(s.price),
      status: 'pending', createdAt: now, expiresAt: new Date(now.getTime() + INVOICE_TTL)
    };
    await store.createPayment(payment);
    return { payment, settings: s };
  }

  // ---------------------------------------------------------------- To'lovni tasdiqlash
  /** @CardXabarBot xabari: summa ochiq hisobga mos kelsa — to'lov tasdiqlanadi. */
  async function handleCardMessage({ id, text, date }) {
    const parsed = parseCardMessage(text);
    if (!parsed?.credit) return null;
    const txId = `cx:${id}`;
    if (await store.isTxUsed(txId)) return null;
    const s = await settings();
    const tail = cardTailOf(s.card);
    if (tail && parsed.cardTail && parsed.cardTail !== tail) return null; // boshqa kartaga tushgan
    const at = date.getTime();
    const open = await store.openPayments(new Date(at - LATE_GRACE));
    const payment = open.find((p) => Math.abs(p.amount - parsed.amount) < 0.01 &&
      new Date(p.createdAt).getTime() - EARLY_SKEW <= at && at <= new Date(p.expiresAt).getTime() + LATE_GRACE);
    if (!payment) return null;
    const ok = await completePayment(payment, { txId, by: 'auto' });
    if (ok) console.log(`Premium to‘lov tasdiqlandi (avto): ${payment.userId}, ${payment.amount} so‘m`);
    return ok ? payment : null;
  }

  /** Hisobni yopadi, premiumni uzaytiradi va foydalanuvchi + adminlarga xabar beradi. */
  async function completePayment(payment, fields) {
    if (!(await store.markPaid(payment._id, fields))) return false;
    const user = await store.addPremium(payment.userId, payment.days);
    if (!api) return true;
    const text = '🎉 <b>To‘lov qabul qilindi!</b>\n\n' +
      `💎 Premium <b>${formatDate(user?.premiumUntil)}</b> gacha faol.\n\n` +
      'Endi har bir emoji tagida <b>📥 TGS fayl</b> tugmasi ishlaydi. Istalgan custom emoji yoki stikerni yuborsangiz — faylini qaytaraman.';
    const sent = payment.message
      ? await api.editMessageText(payment.userId, payment.message, text, html).then(() => true).catch(() => false)
      : false;
    if (!sent) await api.sendMessage(payment.userId, text, html).catch(() => {});
    const how = fields.by === 'auto' ? '🤖 avtomatik (CardXabar)' : `👤 qo‘lda (admin <code>${fields.by}</code>)`;
    const adminText = '💰 <b>Yangi premium to‘lov</b>\n\n' +
      `👤 <a href="tg://user?id=${payment.userId}">${userName(user)}</a> · <code>${payment.userId}</code>\n` +
      `💵 Summa: <b>${formatSum(payment.amount)} so‘m</b> · ${payment.days} kun\n` +
      `✅ Tasdiq: ${how}\n` +
      `📅 Premium: ${formatDate(user?.premiumUntil)} gacha`;
    await Promise.all(adminIds.map((id) => api.sendMessage(id, adminText, html).catch(() => {})));
    return true;
  }

  /** Admin qo'lda premium beradi (/premium_ber yoki foydalanuvchi kartasidagi tugma). */
  async function grant(userId, days) {
    const user = await store.addPremium(userId, days);
    if (user && api) {
      await api.sendMessage(userId, `💎 Sizga <b>${days} kunlik</b> Premium berildi!\nMuddat: <b>${formatDate(user.premiumUntil)}</b> gacha.`, html).catch(() => {});
    }
    return user;
  }

  // ---------------------------------------------------------------- Fayllar
  async function download(fileId) {
    const file = await api.getFile(fileId);
    const res = await fetch(`https://api.telegram.org/file/bot${token}/${file.file_path}`);
    if (!res.ok) throw new Error(`Faylni yuklab bo‘lmadi (${res.status})`);
    return Buffer.from(await res.arrayBuffer());
  }
  const extOf = (sticker) => (sticker.is_animated ? 'tgs' : sticker.is_video ? 'webm' : 'webp');
  async function sendStickerFile(ctx, sticker, index = 1) {
    const ext = extOf(sticker);
    const data = await download(sticker.file_id);
    const name = `${sticker.custom_emoji_id ? 'emoji' : 'sticker'}_${sticker.custom_emoji_id || sticker.file_unique_id || index}.${ext}`;
    const note = ext === 'tgs' ? '' : `\n<i>Bu ${ext === 'webm' ? 'video' : 'rasm'} emoji — .tgs emas, .${ext} fayl.</i>`;
    // disable_content_type_detection — fayl stikerga aylanmasdan, hujjat bo'lib borsin.
    await ctx.replyWithDocument(new InputFile(data, name), {
      ...html, caption: `📥 <b>${name}</b>${note}`, disable_content_type_detection: true
    });
  }
  async function sendEmojiFiles(ctx, ids) {
    const unique = [...new Set(ids)].slice(0, MAX_FILES);
    const stickers = await ctx.api.getCustomEmojiStickers(unique);
    if (!stickers.length) return ctx.reply('⚠️ Emoji topilmadi.');
    await ctx.replyWithChatAction('upload_document').catch(() => {});
    for (const [i, sticker] of stickers.entries()) await sendStickerFile(ctx, sticker, i + 1);
  }
  const fileError = (ctx, error) => {
    console.error('TGS faylni yuborib bo‘lmadi:', error instanceof GrammyError ? error.description : error.message);
    return ctx.reply('⚠️ Faylni olib bo‘lmadi. Birozdan keyin qayta urinib ko‘ring.').catch(() => {});
  };

  // ---------------------------------------------------------------- Foydalanuvchi tugmalari
  const composer = new Composer();
  composer.use((ctx, next) => { api ??= ctx.api; return next(); });
  const showOffer = async (ctx, edit = false) => {
    const { text, reply_markup } = await offerView(ctx.from.id);
    if (edit) return ctx.editMessageText(text, { ...html, reply_markup }).catch(() => ctx.reply(text, { ...html, reply_markup }));
    return ctx.reply(text, { ...html, reply_markup });
  };

  composer.command('premium', (ctx) => showOffer(ctx));
  composer.callbackQuery('prem:info', async (ctx) => {
    await ctx.answerCallbackQuery();
    await showOffer(ctx);
  });

  composer.callbackQuery('prem:buy', async (ctx) => {
    if (isAdmin(ctx.from.id)) return ctx.answerCallbackQuery({ text: 'Adminlarga premium shart emas 🙂', show_alert: true });
    const { payment, settings: s, error } = await createInvoice(ctx.from.id).catch((err) => ({ error: err.message }));
    if (error) return ctx.answerCallbackQuery({ text: error, show_alert: true });
    await ctx.answerCallbackQuery();
    const { text, reply_markup } = invoiceView(payment, s);
    const sent = await ctx.reply(text, { ...html, reply_markup });
    // Oldingi hisob xabari bo'lsa — tugmalari olib tashlanadi (bitta hisob — bitta xabar).
    if (payment.message && payment.message !== sent.message_id) {
      await ctx.api.editMessageReplyMarkup(ctx.chat.id, payment.message, { reply_markup: { inline_keyboard: [] } }).catch(() => {});
    }
    await store.updatePayment(payment._id, { message: sent.message_id });
  });

  // "✅ To'lov qildim": bot 1 daqiqa davomida (har 10 soniyada) @CardXabarBot xabarlarini tekshiradi.
  // Topilsa — completePayment xabarni "To'lov qabul qilindi" ga almashtiradi.
  // Topilmasa — "📨 Adminga so'rov yuborish" tugmasi chiqadi.
  const watching = new Set(); // hozir kutilayotgan hisoblar (bir hisob — bitta kutish)
  const waitView = (payment, left) => ({
    text: '⏳ <b>To‘lov tekshirilmoqda...</b>\n\n' +
      `💰 Summa: <b>${formatSum(payment.amount)} so‘m</b>\n` +
      `🕐 Qoldi: <b>${left} soniya</b>\n\n` +
      '<i>Karta bildirishnomasi kelishi bilan premium yoqiladi.</i>',
    reply_markup: { inline_keyboard: [] }
  });
  const notFoundView = (payment) => ({
    text: '⚠️ <b>To‘lov 1 daqiqada topilmadi.</b>\n\n' +
      `Pulni aynan <b>${formatSum(payment.amount)} so‘m</b> qilib o‘tkazgan bo‘lsangiz — adminga so‘rov yuboring, u qo‘lda tekshiradi.\n\n` +
      '<i>Bildirishnoma kechiksa ham, kelishi bilan premium avtomatik yoqiladi.</i>',
    reply_markup: InlineKeyboard.from([
      [{ text: '📨 Adminga so‘rov yuborish', callback_data: `prem:ask:${payment._id}`, style: 'primary' }],
      [{ text: '🔄 Qayta tekshirish', callback_data: `prem:check:${payment._id}`, style: 'success' }],
      [{ text: '✖️ Bekor qilish', callback_data: `prem:cancel:${payment._id}`, style: 'danger' }]
    ])
  });
  /** Hisob hali kutilayotgan holatdami (aks holda foydalanuvchiga sababini aytadi). */
  async function pendingPaymentFor(ctx, id) {
    const payment = await store.getPayment(id);
    if (!payment || payment.userId !== ctx.from.id) { await ctx.answerCallbackQuery({ text: 'Hisob topilmadi.' }); return null; }
    if (payment.status === 'paid') { await ctx.answerCallbackQuery({ text: '✅ To‘lov allaqachon qabul qilingan.' }); return null; }
    if (payment.status === 'cancelled') { await ctx.answerCallbackQuery({ text: 'Bu hisob bekor qilingan.' }); return null; }
    return payment;
  }

  async function waitForPayment(payment, chatId, messageId) {
    const edit = ({ text, reply_markup }) => api.editMessageText(chatId, messageId, text, { ...html, reply_markup }).catch(() => {});
    const isPaid = async () => (await store.getPayment(payment._id))?.status !== 'pending';
    const deadline = Date.now() + CONFIRM_WAIT;
    try {
      while (Date.now() < deadline) {
        if (userbot.status().connected) await userbot.sync();
        if (await isPaid()) return; // xabar completePayment da yangilangan
        const left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
        if (left <= 0) break;
        await edit(waitView(payment, left));
        await sleep(Math.min(CONFIRM_STEP, deadline - Date.now()));
      }
      if (userbot.status().connected) await userbot.sync();
      if (await isPaid()) return;
      await edit(notFoundView(payment));
    } finally {
      watching.delete(payment._id);
    }
  }

  composer.callbackQuery(/^prem:check:(\w+)$/, async (ctx) => {
    const payment = await pendingPaymentFor(ctx, ctx.match[1]);
    if (!payment) return;
    if (new Date(payment.expiresAt).getTime() + LATE_GRACE < Date.now()) {
      await ctx.answerCallbackQuery();
      return ctx.editMessageText(notFoundView(payment).text.replace('1 daqiqada topilmadi', 'topilmadi, hisob muddati tugagan'),
        { ...html, reply_markup: notFoundView(payment).reply_markup }).catch(() => {});
    }
    if (watching.has(payment._id)) return ctx.answerCallbackQuery({ text: '⏳ Tekshirilmoqda, kuting...' });
    watching.add(payment._id);
    await ctx.answerCallbackQuery({ text: '⏳ Tekshirilmoqda...' });
    const message = ctx.callbackQuery.message;
    if (message && payment.message !== message.message_id) await store.updatePayment(payment._id, { message: message.message_id });
    // Fonda: webhook javobi kutib qolmasin.
    waitForPayment(payment, ctx.chat.id, message?.message_id ?? payment.message)
      .catch((error) => console.error('To‘lovni kutishda xato:', error.message));
  });

  composer.callbackQuery(/^prem:ask:(\w+)$/, async (ctx) => {
    const payment = await pendingPaymentFor(ctx, ctx.match[1]);
    if (!payment) return;
    if (!payment.adminAsked) {
      await store.updatePayment(payment._id, { adminAsked: true });
      await notifyAdminsToConfirm(payment, ctx.from);
    }
    await ctx.answerCallbackQuery({ text: '📨 Adminga yuborildi' });
    await ctx.editMessageText(
      '📨 <b>So‘rov adminga yuborildi.</b>\n\n' +
      `💰 Summa: <b>${formatSum(payment.amount)} so‘m</b>\n\n` +
      'Admin kartani tekshirib tasdiqlagach, premium yoqiladi va sizga xabar keladi.',
      { ...html, reply_markup: InlineKeyboard.from([[{ text: '🔄 Qayta tekshirish', callback_data: `prem:check:${payment._id}`, style: 'success' }]]) }
    ).catch(() => {});
  });

  composer.callbackQuery(/^prem:cancel:(\w+)$/, async (ctx) => {
    const payment = await store.getPayment(ctx.match[1]);
    if (payment?.userId === ctx.from.id && payment.status === 'pending') await store.updatePayment(payment._id, { status: 'cancelled' });
    await ctx.answerCallbackQuery({ text: 'Bekor qilindi' });
    await ctx.deleteMessage().catch(() => {});
  });

  // Natija xabaridagi "📥 TGS fayl" tugmasi.
  composer.callbackQuery(/^tgs:(\d+)$/, async (ctx) => {
    if (!(await isPremium(ctx.from.id))) {
      await ctx.answerCallbackQuery({ text: '💎 TGS fayl — faqat Premium uchun' });
      return showOffer(ctx);
    }
    await ctx.answerCallbackQuery({ text: '📥 Yuborilmoqda...' });
    await sendEmojiFiles(ctx, [ctx.match[1]]).catch((error) => fileError(ctx, error));
  });

  // Istalgan custom emoji yoki stiker yuborilsa — faylini qaytarish (faqat shaxsiy chatda).
  composer.on(['message:text', 'message:sticker'], async (ctx, next) => {
    if (ctx.chat.type !== 'private') return next();
    const sticker = ctx.message.sticker;
    const ids = (ctx.message.entities || []).filter((x) => x.type === 'custom_emoji').map((x) => x.custom_emoji_id);
    if (!sticker && !ids.length) return next();
    if (!(await isPremium(ctx.from.id))) {
      return ctx.reply('💎 Emoji va stikerlarning <b>.tgs</b> faylini olish — <b>Premium</b> funksiya.', { ...html, reply_markup: offerKeyboard() });
    }
    try {
      if (sticker) await sendStickerFile(ctx, sticker);
      else await sendEmojiFiles(ctx, ids);
    } catch (error) {
      await fileError(ctx, error);
    }
    if (isAdmin(ctx.from.id)) return next(); // adminlarga emoji ID lari ham (index.js)
  });

  // ---------------------------------------------------------------- Admin: qo'lda tasdiqlash
  async function notifyAdminsToConfirm(payment, from) {
    if (!api) return;
    const name = escapeHtml([from.first_name, from.last_name].filter(Boolean).join(' ') || '—');
    const text = '🧾 <b>To‘lovni tekshiring</b>\n\n' +
      `👤 <a href="tg://user?id=${payment.userId}">${name}</a>${from.username ? ' @' + escapeHtml(from.username) : ''} · <code>${payment.userId}</code>\n` +
      `💵 Kutilgan summa: <b>${formatSum(payment.amount)} so‘m</b>\n` +
      `🕓 Hisob: ${formatDate(payment.createdAt)}\n\n` +
      'Foydalanuvchi «To‘lov qildim» ni bosdi, lekin to‘lov 1 daqiqada avtomatik topilmadi' +
      (userbot.status().connected ? '' : ' (userbot ulanmagan)') + '. Kartangizni tekshiring.';
    const reply_markup = InlineKeyboard.from([[
      { text: '✅ Tasdiqlash', callback_data: `adm:pay:ok:${payment._id}`, style: 'success' },
      { text: '❌ Rad etish', callback_data: `adm:pay:no:${payment._id}`, style: 'danger' }
    ]]);
    await Promise.all(adminIds.map((id) => api.sendMessage(id, text, { ...html, reply_markup }).catch(() => {})));
  }
  const adminOnly = composer.filter((ctx) => Boolean(ctx.from && isAdmin(ctx.from.id)));
  adminOnly.callbackQuery(/^adm:pay:(ok|no):(\w+)$/, async (ctx) => {
    const [, action, id] = ctx.match;
    const payment = await store.getPayment(id);
    if (!payment) return ctx.answerCallbackQuery({ text: 'Hisob topilmadi.' });
    if (payment.status !== 'pending') {
      await ctx.answerCallbackQuery({ text: `Allaqachon: ${payment.status === 'paid' ? 'to‘langan' : 'bekor qilingan'}` });
      return ctx.editMessageReplyMarkup({ reply_markup: { inline_keyboard: [] } }).catch(() => {});
    }
    if (action === 'ok') {
      const ok = await completePayment(payment, { by: ctx.from.id });
      await ctx.answerCallbackQuery({ text: ok ? '✅ Tasdiqlandi' : 'Tasdiqlab bo‘lmadi' });
    } else {
      await store.updatePayment(id, { status: 'cancelled', rejectedBy: ctx.from.id });
      await api.sendMessage(payment.userId, `❌ <b>${formatSum(payment.amount)} so‘m</b> to‘lovingiz topilmadi va hisob bekor qilindi. Xato bo‘lsa — admin bilan bog‘laning.`, html).catch(() => {});
      await ctx.answerCallbackQuery({ text: 'Rad etildi' });
    }
    const status = action === 'ok' ? '✅ <b>Tasdiqlandi</b>' : '❌ <b>Rad etildi</b>';
    await ctx.editMessageText(`${ctx.callbackQuery.message?.text ? escapeHtml(ctx.callbackQuery.message.text) : ''}\n\n${status}`, html).catch(() => {});
  });

  // ---------------------------------------------------------------- Fon vazifalari
  /** Ochiq hisob bo'lsa — CardXabar xabarlari har daqiqada qayta o'qiladi (bildirishnoma o'tib ketmasin). */
  async function pollOpenInvoices() {
    if (!userbot.status().connected) return;
    const open = await store.openPayments(new Date(Date.now() - LATE_GRACE));
    if (open.length) await userbot.sync();
  }
  /** Muddat tugashiga oz qolganda va tugaganda eslatma ("Uzaytirish" tugmasi bilan). */
  async function sendReminders() {
    if (!api) return;
    const now = Date.now();
    const s = await settings();
    const kb = onSale(s) ? offerKeyboard('🔄 Uzaytirish') : undefined;
    const soon = await store.premiumUsersBetween(new Date(now), new Date(now + REMIND_BEFORE));
    const ended = await store.premiumUsersBetween(new Date(now - REMIND_BEFORE), new Date(now));
    for (const [list, kind] of [[soon, 'soon'], [ended, 'end']]) {
      for (const user of list) {
        const notice = `${kind}:${new Date(user.premiumUntil).getTime()}`;
        if (user.premiumNotice === notice || isAdmin(user._id) || user.banned) continue;
        await store.setPremiumNotice(user._id, notice);
        const text = kind === 'soon'
          ? `⏰ Premium <b>${formatDate(user.premiumUntil)}</b> da tugaydi.\nUzilib qolmasligi uchun oldindan uzaytirib qo‘ying.`
          : '⌛ <b>Premium muddati tugadi.</b>\nTGS fayllarni olishda davom etish uchun uzaytiring.';
        await api.sendMessage(user._id, text, { ...html, reply_markup: kb }).catch(() => {});
      }
    }
  }

  // ---------------------------------------------------------------- Studio (Mini App) uchun
  // Bot bilan bir xil mantiq: noyob summa, 1 daqiqa kutish (Studio o'zi sanaydi), keyin — adminga so'rov.
  async function appStatus(userId) {
    const [s, user] = await Promise.all([settings(), store.getUser(userId).catch(() => null)]);
    return {
      premium: isAdmin(userId) || isActive(user), admin: isAdmin(userId),
      until: user?.premiumUntil || null, onSale: onSale(s), price: s.price, days: s.days
    };
  }
  function invoiceForApp(payment, s) {
    return {
      id: payment._id, amount: payment.amount, amountText: formatSum(payment.amount), price: payment.price, days: payment.days,
      card: formatCard(s.card), holder: s.holder || '', expiresAt: payment.expiresAt
    };
  }
  async function appBuy(userId) {
    if (isAdmin(userId)) return { error: 'Adminlarga premium shart emas.' };
    const { payment, settings: s, error } = await createInvoice(userId).catch((err) => ({ error: err.message }));
    return error ? { error } : { invoice: invoiceForApp(payment, s) };
  }
  /** Hisob holati: paid | pending | expired | cancelled (yoki null — hisob topilmadi). */
  async function appCheck(userId, id) {
    let payment = await store.getPayment(String(id || ''));
    if (!payment || payment.userId !== userId) return null;
    if (payment.status === 'pending' && userbot.status().connected) {
      await userbot.sync();
      payment = await store.getPayment(payment._id);
    }
    let status = payment.status;
    if (status === 'pending' && new Date(payment.expiresAt).getTime() + LATE_GRACE < Date.now()) status = 'expired';
    const user = status === 'paid' ? await store.getUser(userId).catch(() => null) : null;
    return { status, until: user?.premiumUntil || null, adminAsked: Boolean(payment.adminAsked) };
  }
  async function appAsk(from, id) {
    const payment = await store.getPayment(String(id || ''));
    if (!payment || payment.userId !== from.id) return { error: 'Hisob topilmadi.' };
    if (payment.status !== 'pending') return { error: payment.status === 'paid' ? 'To‘lov allaqachon qabul qilingan.' : 'Hisob bekor qilingan.' };
    if (!payment.adminAsked) {
      await store.updatePayment(payment._id, { adminAsked: true });
      await notifyAdminsToConfirm(payment, from);
    }
    return { ok: true };
  }

  function start(botApi) {
    api = botApi;
    userbot.start().catch(() => {});
    const safe = (fn, label) => () => fn().catch((error) => console.error(`${label}:`, error.message));
    setInterval(safe(pollOpenInvoices, 'To‘lovlarni tekshirish'), MIN).unref();
    setInterval(safe(sendReminders, 'Premium eslatmalari'), HOUR).unref();
    setTimeout(safe(sendReminders, 'Premium eslatmalari'), 2 * MIN).unref();
  }

  return {
    composer, start, settings, saveSettings, onSale, isPremium, grant, handleCardMessage,
    userbotStatus: () => userbot.status(), syncUserbot: () => userbot.sync(), offerKeyboard,
    appStatus, appBuy, appCheck, appAsk
  };
}

module.exports = { createPremium, formatSum, formatCard, isActive };
