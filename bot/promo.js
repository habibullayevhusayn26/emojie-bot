const { Composer, InlineKeyboard } = require('grammy');
const { escapeHtml, formatDate } = require('./ui');

const html = { parse_mode: 'HTML' };
const CODE = /^[A-Z0-9_-]{3,32}$/;
const WEEK = 7;
const MAX_MISSES = 10;
const MISS_WINDOW_MS = 60 * 60 * 1000;
const LIST_LIMIT = 30;
const LIMITS = { days: 3650, count: 10000, uses: 1000000 };
const ERRORS = {
  missing: 'Bunday promokod topilmadi. Tekshirib, qayta yuboring.',
  used: 'Siz bu promokodni avval ishlatgansiz.',
  spent: 'Bu promokod tugagan.',
  locked: 'Juda ko‘p noto‘g‘ri urinish bo‘ldi. Bir soatdan keyin qayta urinib ko‘ring.'
};
const normalizeCode = (text) => String(text || '').trim().toUpperCase();
const number = (text, max) => {
  const value = /^\d{1,7}$/.test(String(text || '').trim()) ? Number(text) : 0;
  return value >= 1 && value <= max ? value : 0;
};
const giftText = ({ kind, value }) => (kind === 'days' ? `${value} kun cheksiz bepul` : `${value} ta bepul emoji yoki stiker`);
const usesText = (promo) => `${promo.used}/${promo.maxUses || 'cheklovsiz'}`;
const isSpent = (promo) => promo.maxUses > 0 && promo.used >= promo.maxUses;

function createPromo({ store, billing, isAdmin, session, onRedeemed = null }) {
  const misses = new Map();
  function isLocked(userId) {
    const entry = misses.get(userId);
    if (entry && Date.now() - entry.since > MISS_WINDOW_MS) misses.delete(userId);
    return (misses.get(userId)?.count || 0) >= MAX_MISSES;
  }
  function addMiss(userId) {
    if (misses.size > 5000) misses.delete(misses.keys().next().value);
    const entry = misses.get(userId) || { count: 0, since: Date.now() };
    entry.count++;
    misses.set(userId, entry);
  }

  async function apply(userId, text) {
    const code = normalizeCode(text);
    const promo = CODE.test(code) ? await store.getPromo(code) : null;
    if (!promo) return { error: 'missing' };
    const user = await store.getUser(userId);
    if (user?.promos?.includes(code)) return { error: 'used' };
    if (!(await store.claimPromo(code))) return { error: 'spent' };
    let applied = null;
    try {
      applied = await store.applyPromo(userId, promo);
    } finally {
      if (!applied) await store.releasePromo(code).catch((error) => console.error('Promokod hisobini qaytarib bo‘lmadi:', error.message));
    }
    return applied ? { promo } : { error: 'used' };
  }
  async function redeem(userId, text) {
    if (isLocked(userId)) return { error: 'locked', message: ERRORS.locked };
    const { error, promo } = await apply(userId, text);
    if (error === 'missing') addMiss(userId);
    if (error) return { error, message: ERRORS[error] };
    misses.delete(userId);
    return { gift: giftText(promo) };
  }

  const composer = new Composer();
  const chats = composer.filter((ctx) => ctx.chat?.type === 'private' && Boolean(ctx.from));
  const cancelRow = [{ text: '✖️ Bekor qilish', callback_data: 'promo:cancel', style: 'danger' }];
  async function ask(ctx) {
    Object.assign(session(ctx.chat.id), { promo: true, topup: false, admin: null });
    await ctx.reply('🏷 <b>Promokod</b>\n\nPromokodingizni yuboring. Masalan: <code>2027</code>', { ...html, reply_markup: InlineKeyboard.from([cancelRow]) });
  }
  async function submit(ctx, text) {
    const s = session(ctx.chat.id), userId = ctx.from.id;
    const result = await redeem(userId, text);
    if (result.error) {
      s.promo = result.error !== 'locked';
      if (!s.promo) return ctx.reply(`⏳ ${result.message}`);
      return ctx.reply(`⚠️ ${result.message}`, { reply_markup: InlineKeyboard.from([cancelRow]) });
    }
    s.promo = false;
    const line = billing.statusLine(await billing.status(userId));
    await ctx.reply(`🎉 <b>Promokod qabul qilindi!</b>\n\n🎁 Sovg‘a: <b>${result.gift}</b>\n${line}`, {
      ...html, reply_markup: InlineKeyboard.from([[{ text: '✨ Emoji yasash', callback_data: 'mode:emoji', style: 'success' }]])
    });
    await onRedeemed?.(ctx);
  }

  chats.on('callback_query:data', async (ctx, next) => {
    const s = session(ctx.chat.id), data = ctx.callbackQuery.data;
    if (s.promo) s.promo = false;
    if (s.admin?.mode === 'promo' && !data.startsWith('adm:promo:')) s.admin = null;
    return next();
  });
  chats.callbackQuery('promo', async (ctx) => { await ctx.answerCallbackQuery(); await ask(ctx); });
  chats.callbackQuery('promo:cancel', async (ctx) => {
    await ctx.answerCallbackQuery({ text: 'Bekor qilindi' });
    await ctx.deleteMessage().catch(() => {});
  });
  chats.command(['promokod', 'promo'], (ctx) => (ctx.match.trim() ? submit(ctx, ctx.match) : ask(ctx)));

  const admin = chats.filter((ctx) => isAdmin(ctx.from.id));
  const back = (to) => [{ text: '⬅️ Orqaga', callback_data: to }];
  const cancelNew = [{ text: '✖️ Bekor qilish', callback_data: 'adm:promo', style: 'danger' }];
  const edit = (ctx, text, rows) => {
    const options = { ...html, reply_markup: InlineKeyboard.from(rows) };
    return ctx.editMessageText(text, options).catch(() => ctx.reply(text, options));
  };
  const reply = (ctx, text, rows) => ctx.reply(text, { ...html, reply_markup: InlineKeyboard.from(rows) });

  async function showList(ctx) {
    const list = await store.listPromos(LIST_LIMIT);
    const rows = [];
    list.forEach((promo, i) => {
      if (i % 2 === 0) rows.push([]);
      rows.at(-1).push({ text: promo._id, callback_data: `adm:promo:v:${promo._id}` });
    });
    const lines = list.map((promo, i) => `${i + 1}. ${isSpent(promo) ? '🔴' : '🟢'} <code>${escapeHtml(promo._id)}</code> — ${giftText(promo)} · ${usesText(promo)}`);
    await edit(ctx, `🏷 <b>Promokodlar</b>\n\n${lines.join('\n') || '<i>Hozircha promokod yo‘q.</i>'}`,
      [...rows, [{ text: '➕ Yangi promokod', callback_data: 'adm:promo:new', style: 'success' }], back('adm:home')]);
  }
  function cardView(promo) {
    return [
      `🏷 <b>Promokod:</b> <code>${escapeHtml(promo._id)}</code>\n\n` +
      `🎁 Sovg‘a: <b>${giftText(promo)}</b>\n` +
      `👥 Ishlatilgan: <b>${usesText(promo)}</b>\n` +
      `📅 Yaratilgan: ${formatDate(promo.createdAt)}`,
      [[{ text: '🗑 O‘chirish', callback_data: `adm:promo:del:${promo._id}`, style: 'danger' }], back('adm:promo')]
    ];
  }
  const LIMIT_PROMPT = '👥 Promokodni jami necha kishi ishlata olsin? Son yuboring yoki tugmani bosing.\n\n<i>Har bir foydalanuvchi bitta promokodni faqat bir marta ishlatadi.</i>';
  const limitRows = [[{ text: '♾ Cheklovsiz', callback_data: 'adm:promo:nolimit', style: 'success' }], cancelNew];
  const KIND_PROMPT = '🎁 Promokod nima beradi?';
  const kindRows = [
    [{ text: '📅 1 hafta bepul', callback_data: 'adm:promo:k:week', style: 'success' }],
    [{ text: '📅 Boshqa muddat', callback_data: 'adm:promo:k:days' }, { text: '✨ Emojilar soni', callback_data: 'adm:promo:k:count' }],
    cancelNew
  ];
  const VALUE_PROMPTS = {
    days: '📅 Necha <b>kun</b> bepul bo‘lsin? Masalan: <code>7</code>',
    count: '✨ Nechta emoji yoki stiker <b>bepul</b> bo‘lsin? Masalan: <code>10</code>'
  };
  async function save(ctx, maxUses) {
    const s = session(ctx.chat.id), { code, kind, value } = s.admin;
    s.admin = null;
    const promo = { _id: code, kind, value, maxUses, used: 0, createdAt: new Date() };
    if (!(await store.createPromo(promo))) return reply(ctx, '⚠️ Bunday promokod allaqachon bor.', [back('adm:promo')]);
    const [text, rows] = cardView(promo);
    return reply(ctx, `✅ <b>Promokod yaratildi</b>\n\n${text}`, rows);
  }
  const draftAt = (ctx, step) => {
    const draft = session(ctx.chat.id).admin;
    return draft?.mode === 'promo' && draft.step === step ? draft : null;
  };
  const stale = (ctx) => ctx.answerCallbackQuery({ text: 'Bu tugma eskirgan. Qaytadan boshlang.' });

  admin.callbackQuery('adm:promo', async (ctx) => {
    await ctx.answerCallbackQuery();
    session(ctx.chat.id).admin = null;
    await showList(ctx);
  });
  admin.callbackQuery('adm:promo:new', async (ctx) => {
    await ctx.answerCallbackQuery();
    session(ctx.chat.id).admin = { mode: 'promo', step: 'code' };
    await edit(ctx, '🏷 <b>Yangi promokod</b>\n\nPromokodni yuboring: 3–32 ta lotin harfi yoki raqam. Masalan: <code>2027</code>\n\n<i>Katta-kichik harf farq qilmaydi.</i>', [cancelNew]);
  });
  admin.callbackQuery(/^adm:promo:k:(week|days|count)$/, async (ctx) => {
    const draft = draftAt(ctx, 'kind'), choice = ctx.match[1];
    if (!draft) return stale(ctx);
    await ctx.answerCallbackQuery();
    if (choice === 'week') {
      Object.assign(draft, { kind: 'days', value: WEEK, step: 'limit' });
      return edit(ctx, LIMIT_PROMPT, limitRows);
    }
    Object.assign(draft, { kind: choice, step: 'value' });
    return edit(ctx, VALUE_PROMPTS[choice], [cancelNew]);
  });
  admin.callbackQuery('adm:promo:nolimit', async (ctx) => {
    if (!draftAt(ctx, 'limit')) return stale(ctx);
    await ctx.answerCallbackQuery();
    await save(ctx, 0);
  });
  admin.callbackQuery(/^adm:promo:v:([A-Z0-9_-]{3,32})$/, async (ctx) => {
    await ctx.answerCallbackQuery();
    const promo = await store.getPromo(ctx.match[1]);
    return promo ? edit(ctx, ...cardView(promo)) : showList(ctx);
  });
  admin.callbackQuery(/^adm:promo:del:([A-Z0-9_-]{3,32})$/, async (ctx) => {
    await store.deletePromo(ctx.match[1]);
    await ctx.answerCallbackQuery({ text: 'O‘chirildi' });
    await showList(ctx);
  });
  admin.on('message:text', async (ctx, next) => {
    const s = session(ctx.chat.id), draft = s.admin, text = ctx.message.text;
    if (draft?.mode !== 'promo') return next();
    if (text.startsWith('/')) { s.admin = null; return next(); }
    if (draft.step === 'code') {
      const code = normalizeCode(text);
      if (!CODE.test(code)) return reply(ctx, '⚠️ 3–32 ta lotin harfi, raqam, <code>-</code> yoki <code>_</code> bo‘lsin, bo‘sh joysiz.', [cancelNew]);
      if (await store.getPromo(code)) return reply(ctx, '⚠️ Bunday promokod allaqachon bor. Boshqasini yuboring.', [cancelNew]);
      Object.assign(draft, { code, step: 'kind' });
      return reply(ctx, KIND_PROMPT, kindRows);
    }
    if (draft.step === 'kind') return reply(ctx, KIND_PROMPT, kindRows);
    if (draft.step === 'value') {
      const value = number(text, LIMITS[draft.kind]);
      if (!value) return reply(ctx, `⚠️ 1 dan ${LIMITS[draft.kind]} gacha butun son yuboring.`, [cancelNew]);
      Object.assign(draft, { value, step: 'limit' });
      return reply(ctx, LIMIT_PROMPT, limitRows);
    }
    const uses = number(text, LIMITS.uses);
    if (!uses) return reply(ctx, `⚠️ 1 dan ${LIMITS.uses} gacha butun son yuboring yoki tugmani bosing.`, limitRows);
    return save(ctx, uses);
  });

  chats.on('message:text', async (ctx, next) => {
    const s = session(ctx.chat.id);
    if (!s.promo) return next();
    if (ctx.message.text.startsWith('/')) { s.promo = false; return next(); }
    return submit(ctx, ctx.message.text);
  });

  return { composer, redeem };
}

module.exports = { createPromo };
