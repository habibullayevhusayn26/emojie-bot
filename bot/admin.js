// Admin panel (bot ichida): /admin
//   📊 Statistika · 📢 Hammaga xabar yuborish · 🔎 Foydalanuvchini topish va bloklash
// Adminlar .env dagi ADMIN_IDS orqali beriladi (vergul bilan). O'z ID ingizni /id bilan bilasiz.
const { Composer, InlineKeyboard, GrammyError } = require('grammy');
const core = require('./core');
const ui = require('./ui');
const { parseCardMessage, cardTailOf } = require('./card-parser');
const { formatSum, formatCard, isActive } = require('./premium');
const { escapeHtml } = ui;

const ADMIN_IDS = new Set(String(process.env.ADMIN_IDS || '').split(/[,\s]+/).filter(Boolean).map(Number));
const isAdmin = (id) => ADMIN_IDS.has(id);
const html = { parse_mode: 'HTML' };
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function templateName(id) { return core.getTemplate(id)?.name || id; }
/** Shablon emojisi — botdagi tugmalardagi bilan bir xil (ui.js → TEMPLATE_BUTTONS). */
function templateEmoji(id) {
  const icon = ui.TEMPLATE_BUTTONS[id]?.icon;
  if (!icon) return '✨';
  return icon.id ? `<tg-emoji emoji-id="${icon.id}">${icon.emoji}</tg-emoji>` : icon.emoji;
}
function formatSize(bytes) {
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  return `${(bytes / 1024).toFixed(0)} KB`;
}
function progressBar(ratio, width = 12) {
  const filled = Math.min(width, Math.round(ratio * width));
  return '▰'.repeat(filled) + '▱'.repeat(width - filled);
}
function storageText(info) {
  if (!info) return '';
  const ratio = info.used / info.limit;
  const level = ratio >= 0.9 ? '🔴' : ratio >= 0.7 ? '🟡' : '🟢';
  const others = info.databases.filter((d) => d.name !== info.botDb);
  return '\n\n💾 <b>MongoDB xotirasi</b>\n' +
    `${level} ${progressBar(ratio)} <b>${(ratio * 100).toFixed(1)}%</b>\n` +
    `Band: <b>${formatSize(info.used)}</b> / ${formatSize(info.limit)} · Bo‘sh: <b>${formatSize(Math.max(0, info.limit - info.used))}</b>\n` +
    `Bot bazasi: <b>${formatSize(info.botUsed)}</b> (${info.objects} ta yozuv)` +
    (others.length ? `\nBoshqa bazalar: ${others.map((d) => `${escapeHtml(d.name)} — ${formatSize(d.size)}`).join(', ')}` : '');
}
function formatDate(date) {
  if (!date) return '—';
  return new Date(date).toLocaleString('uz-UZ', { timeZone: 'Asia/Tashkent', dateStyle: 'short', timeStyle: 'short' });
}

function panelKeyboard() {
  return InlineKeyboard.from([
    [
      { text: '📊 Statistika', callback_data: 'adm:stats', style: 'primary' },
      { text: '📢 Xabar yuborish', callback_data: 'adm:bc', style: 'success' }
    ],
    [
      { text: '🔎 Foydalanuvchi', callback_data: 'adm:user', style: 'primary' },
      { text: '📌 Majburiy obuna', callback_data: 'adm:subs', style: 'success' }
    ],
    [
      { text: '📣 Emoji kanal', callback_data: 'adm:ech', style: 'primary' },
      { text: '💎 Premium', callback_data: 'adm:prem', style: 'success' }
    ],
    [{ text: '✖️ Yopish', callback_data: 'adm:close', style: 'danger' }]
  ]);
}

// --- Premium ---
async function premiumView(store, premium) {
  const [s, count, pay, ref] = await Promise.all([premium.settings(), store.countPremium(), store.paymentStats(), store.referralStats()]);
  const bot = premium.userbotStatus();
  const userbotLine = bot.connected
    ? `🟢 ulangan — ${escapeHtml(bot.account)} → @${escapeHtml(bot.cardBot)}`
    : `🔴 ulanmagan${bot.error ? ` (${escapeHtml(bot.error)})` : ''} — to‘lovlar faqat qo‘lda tasdiqlanadi`;
  const sale = premium.onSale(s) ? '🟢 sotuvda' : s.enabled ? '🟡 yoqilgan, lekin narx yoki karta kiritilmagan' : '🔴 o‘chiq';
  const text = '💎 <b>Premium</b>\n\n' +
    `Holat: ${sale}\n` +
    `💰 Narx: <b>${s.price ? formatSum(s.price) + ' so‘m' : '—'}</b> / ${s.days} kun\n` +
    `💳 Karta: ${s.card ? `<code>${formatCard(s.card)}</code>` : '—'}\n` +
    `👤 Karta egasi: ${s.holder ? escapeHtml(s.holder) : '—'}\n\n` +
    `🤖 Userbot: ${userbotLine}\n\n` +
    `👥 Premium foydalanuvchilar: <b>${count}</b>\n` +
    `💵 Bugun: <b>${pay.today.count}</b> ta · ${formatSum(pay.today.total)} so‘m\n` +
    `💵 Jami: <b>${pay.all.count}</b> ta · ${formatSum(pay.all.total)} so‘m\n\n` +
    `🔢 Bepul limit: ${s.freeLimit ? `<b>${s.freeLimit}</b> ta emoji + ${s.freeLimit} ta stiker` : '♾ cheksiz'}\n` +
    `💧 Watermark (bepul emojilarda bot nomi): ${s.watermark ? '🟢 yoqilgan' : '🔴 o‘chiq'}\n` +
    `🎁 Referal: ${s.refEnabled ? `🟢 ${s.refNeed} ta do‘st → ${s.refDays} kun` : '🔴 o‘chiq'} · kelgan: <b>${ref.joined}</b>, hisoblangan: <b>${ref.credited}</b>\n\n` +
    '<i>Foydalanuvchi noyob summa (narx + 1…99 so‘m) o‘tkazadi — @CardXabarBot xabari kelishi bilan premium avtomatik yoqiladi.</i>';
  const reply_markup = InlineKeyboard.from([
    [{ text: s.enabled ? '⏸ Sotuvni to‘xtatish' : '▶️ Sotuvni yoqish', callback_data: 'adm:prem:toggle', style: s.enabled ? 'danger' : 'success' }],
    [
      { text: '💰 Narx', callback_data: 'adm:prem:set:price', style: 'primary' },
      { text: '📅 Muddat', callback_data: 'adm:prem:set:days', style: 'primary' }
    ],
    [
      { text: '💳 Karta', callback_data: 'adm:prem:set:card', style: 'primary' },
      { text: '👤 Karta egasi', callback_data: 'adm:prem:set:holder', style: 'primary' }
    ],
    [
      { text: s.watermark ? '💧 Watermark: o‘chirish' : '💧 Watermark: yoqish', callback_data: 'adm:prem:flag:watermark' },
      { text: s.refEnabled ? '🎁 Referal: o‘chirish' : '🎁 Referal: yoqish', callback_data: 'adm:prem:flag:refEnabled' }
    ],
    [
      { text: '🎁 Necha do‘st', callback_data: 'adm:prem:set:refNeed', style: 'primary' },
      { text: '🎁 Necha kun', callback_data: 'adm:prem:set:refDays', style: 'primary' }
    ],
    [{ text: '🔢 Bepul limit', callback_data: 'adm:prem:set:freeLimit', style: 'primary' }],
    [
      { text: '🧾 Oxirgi to‘lovlar', callback_data: 'adm:prem:list' },
      { text: '🧪 Xabarni tekshirish', callback_data: 'adm:prem:test' }
    ],
    [
      { text: '🔄 Yangilash', callback_data: 'adm:prem' },
      { text: '⬅️ Orqaga', callback_data: 'adm:home' }
    ]
  ]);
  return { text, reply_markup };
}
const PREMIUM_PROMPTS = {
  price: '💰 <b>Narx</b> (so‘mda) yuboring. Masalan: <code>15000</code>',
  days: '📅 <b>Muddat</b> (kunda) yuboring. Masalan: <code>30</code>',
  card: '💳 <b>Karta raqami</b>ni yuboring (16 raqam). Bu kartaga @CardXabarBot ulangan bo‘lishi kerak.',
  holder: '👤 <b>Karta egasining ismi</b>ni yuboring (foydalanuvchiga ko‘rsatiladi). O‘chirish uchun <code>-</code>',
  refNeed: '🎁 Necha <b>do‘st</b> taklif qilsa premium beriladi? Masalan: <code>3</code>',
  refDays: '🎁 Taklif uchun necha <b>kun</b> premium beriladi? Masalan: <code>7</code>',
  freeLimit: '🔢 Bepul tarifda nechta emoji (va alohida nechta stiker) yasash mumkin? Masalan: <code>30</code>. Cheksiz qilish uchun <code>0</code>'
};
function parsePremiumInput(field, raw) {
  const text = raw.trim();
  if (field === 'price') {
    const n = Number(text.replace(/[\s,.'’]/g, ''));
    return Number.isInteger(n) && n >= 1000 && n <= 10_000_000 ? { value: n } : { error: 'Narx 1 000 dan 10 000 000 so‘mgacha butun son bo‘lsin.' };
  }
  if (field === 'days') {
    const n = Number(text);
    return Number.isInteger(n) && n >= 1 && n <= 3650 ? { value: n } : { error: 'Muddat 1 dan 3650 kungacha butun son bo‘lsin.' };
  }
  if (field === 'freeLimit') {
    const n = Number(text);
    return Number.isInteger(n) && n >= 0 && n <= 10000 ? { value: n } : { error: '0 dan 10 000 gacha butun son yuboring (0 — cheksiz).' };
  }
  if (field === 'refNeed' || field === 'refDays') {
    const n = Number(text);
    return Number.isInteger(n) && n >= 1 && n <= 365 ? { value: n } : { error: '1 dan 365 gacha butun son yuboring.' };
  }
  if (field === 'card') {
    const digits = text.replace(/\D/g, '');
    return digits.length === 16 ? { value: digits } : { error: 'Karta raqami 16 ta raqamdan iborat bo‘lsin.' };
  }
  if (text === '-') return { value: '' };
  return text.length <= 64 ? { value: text } : { error: 'Ism 64 belgidan oshmasin.' };
}

// --- Majburiy obuna: kanal/guruhni tugma orqali tanlash ---
// Telegram ro'yxatda faqat admin o'zi admin bo'lgan (va botni admin qila oladigan) chatlarni ko'rsatadi,
// tanlanganda esa botni o'sha chatga shu huquqlar bilan admin qilib qo'shadi.
function rights(extra) {
  return {
    is_anonymous: false, can_manage_chat: true, can_delete_messages: false, can_manage_video_chats: false,
    can_restrict_members: false, can_promote_members: false, can_change_info: false, can_invite_users: true,
    can_post_stories: false, can_edit_stories: false, can_delete_stories: false, can_send_welcome_messages: false,
    ...extra
  };
}
const BOT_RIGHTS = rights();                                   // bot: a'zolarni ko'rish + taklif havolasi
const USER_RIGHTS = rights({ can_promote_members: true });     // admin: botni admin qila olishi kerak
const REQUEST_CHANNEL = 1, REQUEST_GROUP = 2, REQUEST_EMOJI_CHANNEL = 3;
// Emoji kanal: bot kanalga xabar yoza olishi kerak.
const POST_BOT_RIGHTS = rights({ can_invite_users: false, can_post_messages: true });
const POST_USER_RIGHTS = rights({ can_invite_users: false, can_post_messages: true, can_promote_members: true });
function pickEmojiChannelKeyboard() {
  return {
    keyboard: [
      [{ text: '📣 Kanal tanlash', style: 'primary', request_chat: {
        request_id: REQUEST_EMOJI_CHANNEL, chat_is_channel: true,
        user_administrator_rights: POST_USER_RIGHTS, bot_administrator_rights: POST_BOT_RIGHTS,
        request_title: true, request_username: true
      } }],
      [{ text: CANCEL_TEXT, style: 'danger' }]
    ],
    resize_keyboard: true,
    one_time_keyboard: true
  };
}
function channelLink(chat) { return chat.username ? `https://t.me/${chat.username}` : null; }
function emojiChannelView(chat) {
  const current = chat
    ? (channelLink(chat) ? `<a href="${channelLink(chat)}">${escapeHtml(chat.title)}</a>` : `<b>${escapeHtml(chat.title)}</b>`)
    : '<i>tanlanmagan</i>';
  const kb = new InlineKeyboard()
    .row({ text: chat ? '🔄 Kanalni almashtirish' : '➕ Kanal tanlash', callback_data: 'adm:echset', style: 'success' });
  if (chat) kb.row({ text: '🧪 Sinov xabari', callback_data: 'adm:echtest', style: 'primary' }, { text: '🗑 O‘chirish', callback_data: 'adm:echdel', style: 'danger' });
  kb.row({ text: '⬅️ Orqaga', callback_data: 'adm:home' });
  return {
    text: '📣 <b>Emoji kanal</b>\n\n' +
      `Kanal: ${current}\n\n` +
      'Har bir yangi yaratilgan emoji shu kanalga avtomatik yuboriladi: emojining o‘zi, nomi va havolasi — ' +
      '«Emoji to‘plamni ochish» va «Botni ochish» tugmalari bilan.',
    reply_markup: kb
  };
}
const CANCEL_TEXT = '✖️ Bekor qilish';
function pickChatKeyboard() {
  const request = (request_id, chat_is_channel) => ({
    request_id, chat_is_channel,
    user_administrator_rights: USER_RIGHTS, bot_administrator_rights: BOT_RIGHTS,
    request_title: true, request_username: true
  });
  return {
    keyboard: [
      [{ text: '📢 Kanal tanlash', request_chat: request(REQUEST_CHANNEL, true), style: 'primary' }],
      [{ text: '👥 Guruh tanlash', request_chat: request(REQUEST_GROUP, false), style: 'success' }],
      [{ text: CANCEL_TEXT, style: 'danger' }]
    ],
    resize_keyboard: true,
    one_time_keyboard: true
  };
}
function subsView(channels, channelUrl) {
  const list = channels.length
    ? channels.map((c, i) => `${i + 1}. ${c.type === 'channel' ? '📢' : '👥'} <a href="${escapeHtml(channelUrl(c) || '')}">${escapeHtml(c.title)}</a>`).join('\n')
    : '<i>Hozircha kanal yo‘q — majburiy obuna o‘chiq.</i>';
  const kb = new InlineKeyboard();
  for (const c of channels) kb.row({ text: `🗑 ${c.title}`, callback_data: `adm:subdel:${c._id}`, style: 'danger' });
  kb.row({ text: '➕ Kanal / guruh qo‘shish', callback_data: 'adm:subadd', style: 'success' });
  kb.row({ text: '⬅️ Orqaga', callback_data: 'adm:home' });
  return { text: `📌 <b>Majburiy obuna</b>\n\n${list}\n\nO‘chirish uchun 🗑 tugmasini bosing.`, reply_markup: kb };
}
const backKeyboard = () => InlineKeyboard.from([[{ text: '⬅️ Orqaga', callback_data: 'adm:home' }]]);
const cancelKeyboard = () => InlineKeyboard.from([[{ text: '✖️ Bekor qilish', callback_data: 'adm:home', style: 'danger' }]]);
const PANEL_TEXT = '🛠 <b>Admin panel</b>\n\nKerakli bo‘limni tanlang:';

function userCard(user) {
  const name = escapeHtml([user.firstName, user.lastName].filter(Boolean).join(' ') || '—');
  return [
    `👤 <b>${name}</b>`,
    `ID: <code>${user._id}</code>`,
    `Username: ${user.username ? '@' + escapeHtml(user.username) : '—'}`,
    `Ro‘yxatdan o‘tgan: ${formatDate(user.createdAt)}`,
    `Oxirgi faollik: ${formatDate(user.lastSeenAt)}`,
    `Emojilar: <b>${user.emojiCount || 0}</b>`,
    `Premium: ${isActive(user) ? `💎 ${formatDate(user.premiumUntil)} gacha` : '—'}`,
    `Holat: ${user.banned ? '🚫 bloklangan' : '✅ faol'}${user.botBlocked ? ' · botni bloklagan' : ''}`
  ].join('\n');
}
function userKeyboard(user) {
  const premiumRow = [{ text: '💎 Premium berish', callback_data: `adm:pgive:${user._id}`, style: 'success' }];
  if (isActive(user)) premiumRow.push({ text: '💎 Olib tashlash', callback_data: `adm:ptake:${user._id}`, style: 'danger' });
  return InlineKeyboard.from([
    [user.banned
      ? { text: '✅ Blokdan chiqarish', callback_data: `adm:unban:${user._id}`, style: 'success' }
      : { text: '🚫 Bloklash', callback_data: `adm:ban:${user._id}`, style: 'danger' }],
    premiumRow,
    [{ text: '⬅️ Orqaga', callback_data: 'adm:home' }]
  ]);
}

/**
 * @param store   db.js dagi store
 * @param session (chatId) => sessiya obyekti
 * @param subscription subscription.js dagi obyekt (kanallar o'zgarganda keshni yangilash uchun)
 * @param premium premium.js dagi obyekt (narx, karta, to'lovlar)
 */
function createAdmin({ store, session, subscription, premium }) {
  const admin = new Composer();
  let broadcasting = false;

  // Hamma uchun: o'z ID sini bilish (ADMIN_IDS ga yozish uchun kerak).
  admin.command('id', (ctx) => ctx.reply(`Sizning ID: <code>${ctx.from.id}</code>`, html));

  const only = admin.filter((ctx) => Boolean(ctx.from && isAdmin(ctx.from.id)));

  only.command('admin', async (ctx) => {
    session(ctx.chat.id).admin = null;
    await ctx.reply(PANEL_TEXT, { ...html, reply_markup: panelKeyboard() });
  });

  const edit = (ctx, text, reply_markup) => ctx.editMessageText(text, { ...html, reply_markup }).catch(() => ctx.reply(text, { ...html, reply_markup }));

  only.callbackQuery('adm:home', async (ctx) => {
    await ctx.answerCallbackQuery();
    session(ctx.chat.id).admin = null;
    await edit(ctx, PANEL_TEXT, panelKeyboard());
  });
  only.callbackQuery('adm:close', async (ctx) => {
    await ctx.answerCallbackQuery();
    session(ctx.chat.id).admin = null;
    await ctx.deleteMessage().catch(() => {});
  });

  only.callbackQuery('adm:stats', async (ctx) => {
    await ctx.answerCallbackQuery();
    const [st, storage] = await Promise.all([
      store.stats(),
      store.storageInfo().catch((error) => { console.error('Xotira ma’lumotini olib bo‘lmadi:', error.message); return null; })
    ]);
    const top = st.top.length
      ? st.top.map((item, i) => `${i + 1}. ${templateEmoji(item._id)} ${escapeHtml(templateName(item._id))} — <b>${item.count}</b>`).join('\n')
      : '—';
    await edit(ctx,
      '📊 <b>Statistika</b>\n\n' +
      `👥 Foydalanuvchilar: <b>${st.total}</b>\n` +
      `🆕 Bugun qo‘shilgan: <b>${st.newToday}</b>\n` +
      `🟢 24 soatda faol: <b>${st.active24h}</b>\n` +
      `🚫 Bloklangan: <b>${st.banned}</b>\n` +
      `📵 Botni bloklagan: <b>${st.botBlocked}</b>\n\n` +
      `✨ Jami emojilar: <b>${st.emojiTotal}</b>\n` +
      `📅 Bugun yaratilgan: <b>${st.emojisToday}</b>\n\n` +
      `🏆 <b>Eng ko‘p ishlatilgan shablonlar:</b>\n${top}` +
      storageText(storage) +
      (st.cleanup ? `\n🧹 Avto-tozalash: emoji yozuvlari — ${st.cleanup.emojiDays} kun, faol bo‘lmagan sessiyalar — ${st.cleanup.sessionDays} kun` : '') +
      `\n\n<i>Baza: ${escapeHtml(store.kind)}</i>`,
      backKeyboard());
  });

  // --- Hammaga xabar yuborish ---
  only.callbackQuery('adm:bc', async (ctx) => {
    await ctx.answerCallbackQuery();
    if (broadcasting) return ctx.reply('⏳ Oldingi xabar hali yuborilmoqda. Tugashini kuting.');
    session(ctx.chat.id).admin = { mode: 'broadcast' };
    await edit(ctx, '📢 <b>Xabar yuborish</b>\n\nHammaga yuboriladigan xabarni yuboring (matn, rasm, video, stiker — istalgani).', cancelKeyboard());
  });
  only.callbackQuery('adm:bc:go', async (ctx) => {
    const s = session(ctx.chat.id);
    const pending = s.admin?.pending;
    if (!pending) return ctx.answerCallbackQuery({ text: 'Xabar topilmadi.' });
    if (broadcasting) return ctx.answerCallbackQuery({ text: 'Oldingi xabar hali yuborilmoqda.' });
    await ctx.answerCallbackQuery({ text: 'Yuborish boshlandi' });
    s.admin = null;
    const ids = await store.broadcastIds();
    const status = await ctx.editMessageText(`📤 Yuborilmoqda... 0/${ids.length}`).catch(() => null);
    // Fon rejimida: webhook so'rovi kutib qolmasligi uchun await qilinmaydi.
    runBroadcast(ctx.api, ids, pending, ctx.chat.id, status?.message_id).catch((error) => console.error('Broadcast xatosi:', error));
  });

  async function runBroadcast(api, ids, pending, adminChatId, statusId) {
    broadcasting = true;
    let sent = 0, failed = 0, blocked = 0;
    const report = (done) => {
      const text = `${done ? '✅ <b>Yuborish tugadi</b>' : '📤 Yuborilmoqda...'}\n\n` +
        `Jami: <b>${ids.length}</b>\nYuborildi: <b>${sent}</b>\nBotni bloklagan: <b>${blocked}</b>\nXato: <b>${failed}</b>`;
      return statusId
        ? api.editMessageText(adminChatId, statusId, text, html).catch(() => {})
        : (done ? api.sendMessage(adminChatId, text, html).catch(() => {}) : Promise.resolve());
    };
    try {
      for (let i = 0; i < ids.length; i++) {
        const id = ids[i];
        for (let attempt = 0; attempt < 3; attempt++) {
          try {
            await api.copyMessage(id, pending.chatId, pending.messageId);
            sent++;
            break;
          } catch (error) {
            if (error instanceof GrammyError && error.error_code === 429) {
              await sleep(((error.parameters?.retry_after) || 3) * 1000); // Telegram limiti — kutamiz
              continue;
            }
            if (error instanceof GrammyError && error.error_code === 403) {
              blocked++;
              await store.setBotBlocked(id, true).catch(() => {});
            } else {
              failed++;
            }
            break;
          }
        }
        if ((i + 1) % 25 === 0) await report(false);
        await sleep(40); // ~25 ta xabar/soniya — Telegram limitidan past
      }
    } finally {
      broadcasting = false;
      await report(true);
    }
  }

  // --- Foydalanuvchini topish ---
  only.callbackQuery('adm:user', async (ctx) => {
    await ctx.answerCallbackQuery();
    session(ctx.chat.id).admin = { mode: 'user' };
    await edit(ctx, '🔎 <b>Foydalanuvchini topish</b>\n\nID yoki @username yuboring.', cancelKeyboard());
  });
  const setBan = async (ctx, id, banned) => {
    if (isAdmin(id)) return ctx.answerCallbackQuery({ text: 'Adminni bloklab bo‘lmaydi.' });
    const user = await store.setBanned(id, banned);
    if (!user) return ctx.answerCallbackQuery({ text: 'Foydalanuvchi topilmadi.' });
    await ctx.answerCallbackQuery({ text: banned ? 'Bloklandi' : 'Blokdan chiqarildi' });
    await edit(ctx, userCard(user), userKeyboard(user));
  };
  only.callbackQuery(/^adm:ban:(\d+)$/, (ctx) => setBan(ctx, Number(ctx.match[1]), true));
  only.callbackQuery(/^adm:unban:(\d+)$/, (ctx) => setBan(ctx, Number(ctx.match[1]), false));
  // Yangi foydalanuvchi xabaridagi "👤 Ko'rish" tugmasi.
  only.callbackQuery(/^adm:view:(\d+)$/, async (ctx) => {
    const user = await store.getUser(Number(ctx.match[1]));
    if (!user) return ctx.answerCallbackQuery({ text: 'Foydalanuvchi topilmadi.' });
    await ctx.answerCallbackQuery();
    await ctx.reply(userCard(user), { ...html, reply_markup: userKeyboard(user) });
  });

  // Buyruqlar: /ban 123456  /unban 123456
  for (const [command, banned] of [['ban', true], ['unban', false]]) {
    only.command(command, async (ctx) => {
      const id = Number(ctx.match.trim());
      if (!id) return ctx.reply(`Foydalanish: <code>/${command} 123456789</code>`, html);
      if (isAdmin(id)) return ctx.reply('Adminni bloklab bo‘lmaydi.');
      const user = await store.setBanned(id, banned);
      if (!user) return ctx.reply('Foydalanuvchi topilmadi.');
      await ctx.reply(userCard(user), { ...html, reply_markup: userKeyboard(user) });
    });
  }

  // --- Majburiy obuna ---
  const showSubs = async (ctx, asNew = false) => {
    const { text, reply_markup } = subsView(await store.listChannels(), subscription.channelUrl);
    const options = { ...html, reply_markup, link_preview_options: { is_disabled: true } };
    return asNew ? ctx.reply(text, options) : ctx.editMessageText(text, options).catch(() => ctx.reply(text, options));
  };
  only.callbackQuery('adm:subs', async (ctx) => {
    await ctx.answerCallbackQuery();
    session(ctx.chat.id).admin = null;
    await showSubs(ctx);
  });
  only.callbackQuery('adm:subadd', async (ctx) => {
    await ctx.answerCallbackQuery();
    session(ctx.chat.id).admin = { mode: 'subadd' };
    await ctx.reply(
      '➕ <b>Kanal yoki guruh qo‘shish</b>\n\n' +
      'Pastdagi tugmani bosing va ro‘yxatdan kanal/guruhni tanlang.\n' +
      'Bot o‘sha yerga <b>avtomatik admin qilib qo‘shiladi</b> — boshqa hech narsa qilish shart emas.\n\n' +
      '<i>Ro‘yxatda faqat siz admin bo‘lgan (admin qo‘shish huquqi bor) chatlar chiqadi.</i>',
      { ...html, reply_markup: pickChatKeyboard() }
    );
  });
  only.callbackQuery(/^adm:subdel:(-?\d+)$/, async (ctx) => {
    await store.removeChannel(Number(ctx.match[1]));
    subscription.invalidate();
    await ctx.answerCallbackQuery({ text: 'O‘chirildi' });
    await showSubs(ctx);
  });

  // --- Emoji kanal ---
  const showEmojiChannel = async (ctx, asNew = false) => {
    const { text, reply_markup } = emojiChannelView(await store.getSetting('emojiChannel'));
    const options = { ...html, reply_markup, link_preview_options: { is_disabled: true } };
    return asNew ? ctx.reply(text, options) : ctx.editMessageText(text, options).catch(() => ctx.reply(text, options));
  };
  only.callbackQuery('adm:ech', async (ctx) => {
    await ctx.answerCallbackQuery();
    session(ctx.chat.id).admin = null;
    await showEmojiChannel(ctx);
  });
  only.callbackQuery('adm:echset', async (ctx) => {
    await ctx.answerCallbackQuery();
    session(ctx.chat.id).admin = { mode: 'echset' };
    await ctx.reply(
      '📣 <b>Emoji kanalni tanlash</b>\n\n' +
      'Pastdagi tugmani bosing va kanalni tanlang. Bot u yerga <b>xabar yozish huquqi bilan avtomatik admin</b> qilinadi.\n\n' +
      '<i>Ro‘yxatda faqat siz admin bo‘lgan (admin qo‘shish huquqi bor) kanallar chiqadi.</i>',
      { ...html, reply_markup: pickEmojiChannelKeyboard() }
    );
  });
  only.callbackQuery('adm:echdel', async (ctx) => {
    await store.deleteSetting('emojiChannel');
    await ctx.answerCallbackQuery({ text: 'O‘chirildi — emojilar endi kanalga yuborilmaydi.' });
    await showEmojiChannel(ctx);
  });
  only.callbackQuery('adm:echtest', async (ctx) => {
    const chat = await store.getSetting('emojiChannel');
    if (!chat) return ctx.answerCallbackQuery({ text: 'Kanal tanlanmagan.' });
    try {
      await ctx.api.sendMessage(chat.id, '🧪 Sinov xabari: emoji kanal to‘g‘ri ulangan ✅');
      await ctx.answerCallbackQuery({ text: '✅ Kanalga yuborildi' });
    } catch (error) {
      await ctx.answerCallbackQuery({ text: `⚠️ Yuborib bo‘lmadi: ${error.description || error.message}`.slice(0, 190), show_alert: true });
    }
  });

  // --- Premium ---
  const showPremium = async (ctx, asNew = false) => {
    const { text, reply_markup } = await premiumView(store, premium);
    const options = { ...html, reply_markup, link_preview_options: { is_disabled: true } };
    return asNew ? ctx.reply(text, options) : ctx.editMessageText(text, options).catch(() => ctx.reply(text, options));
  };
  only.callbackQuery('adm:prem', async (ctx) => {
    await ctx.answerCallbackQuery();
    session(ctx.chat.id).admin = null;
    await showPremium(ctx);
  });
  only.callbackQuery('adm:prem:toggle', async (ctx) => {
    const s = await premium.settings();
    const next = await premium.saveSettings({ enabled: !s.enabled });
    const note = next.enabled && !premium.onSale(next) ? 'Yoqildi, lekin narx va kartani ham kiriting.' : next.enabled ? 'Sotuv yoqildi' : 'Sotuv to‘xtatildi';
    await ctx.answerCallbackQuery({ text: note, show_alert: next.enabled && !premium.onSale(next) });
    await showPremium(ctx);
  });
  only.callbackQuery(/^adm:prem:flag:(watermark|refEnabled)$/, async (ctx) => {
    const key = ctx.match[1];
    const s = await premium.saveSettings({ [key]: !(await premium.settings())[key] });
    await ctx.answerCallbackQuery({ text: s[key] ? 'Yoqildi' : 'O‘chirildi' });
    await showPremium(ctx);
  });
  only.callbackQuery(/^adm:prem:set:(price|days|card|holder|refNeed|refDays|freeLimit)$/, async (ctx) => {
    await ctx.answerCallbackQuery();
    const field = ctx.match[1];
    session(ctx.chat.id).admin = { mode: 'premset', field };
    await edit(ctx, PREMIUM_PROMPTS[field], InlineKeyboard.from([[{ text: '✖️ Bekor qilish', callback_data: 'adm:prem', style: 'danger' }]]));
  });
  only.callbackQuery('adm:prem:test', async (ctx) => {
    await ctx.answerCallbackQuery();
    session(ctx.chat.id).admin = { mode: 'premtest' };
    await edit(ctx,
      '🧪 <b>Xabarni tekshirish</b>\n\n@CardXabarBot dan kelgan to‘lov xabarini shu yerga <b>forward</b> qiling (yoki matnini nusxalab yuboring) — ' +
      'bot uni qanday tushunishini ko‘rsataman. Hech narsa tasdiqlanmaydi.',
      InlineKeyboard.from([[{ text: '⬅️ Orqaga', callback_data: 'adm:prem' }]]));
  });
  only.callbackQuery('adm:prem:list', async (ctx) => {
    await ctx.answerCallbackQuery();
    const list = await store.recentPayments(15);
    const users = await Promise.all(list.map((p) => store.getUser(p.userId).catch(() => null)));
    const lines = list.map((p, i) => {
      const u = users[i];
      const name = escapeHtml([u?.firstName, u?.lastName].filter(Boolean).join(' ') || String(p.userId));
      return `${i + 1}. ${formatDate(p.paidAt)} · <a href="tg://user?id=${p.userId}">${name}</a> · <b>${formatSum(p.amount)}</b> · ${p.by === 'auto' ? '🤖' : '👤'}`;
    });
    await edit(ctx, `🧾 <b>Oxirgi to‘lovlar</b>\n\n${lines.join('\n') || '<i>Hozircha to‘lov yo‘q.</i>'}\n\n🤖 — avtomatik, 👤 — qo‘lda`,
      InlineKeyboard.from([[{ text: '⬅️ Orqaga', callback_data: 'adm:prem' }]]));
  });

  // Foydalanuvchi kartasidagi premium tugmalari va buyruqlar: /premium_ber 123456 [kun], /premium_ol 123456
  only.callbackQuery(/^adm:pgive:(\d+)$/, async (ctx) => {
    const { days } = await premium.settings();
    const user = await premium.grant(Number(ctx.match[1]), days);
    if (!user) return ctx.answerCallbackQuery({ text: 'Foydalanuvchi topilmadi.' });
    await ctx.answerCallbackQuery({ text: `💎 +${days} kun berildi` });
    await edit(ctx, userCard(user), userKeyboard(user));
  });
  only.callbackQuery(/^adm:ptake:(\d+)$/, async (ctx) => {
    const user = await store.removePremium(Number(ctx.match[1]));
    if (!user) return ctx.answerCallbackQuery({ text: 'Foydalanuvchi topilmadi.' });
    await ctx.answerCallbackQuery({ text: 'Premium olib tashlandi' });
    await edit(ctx, userCard(user), userKeyboard(user));
  });
  only.command('premium_ber', async (ctx) => {
    const [idText, daysText] = ctx.match.trim().split(/\s+/);
    const id = Number(idText);
    const days = Number(daysText) || (await premium.settings()).days;
    if (!id || !Number.isInteger(days) || days < 1) return ctx.reply('Foydalanish: <code>/premium_ber 123456789 30</code>', html);
    const user = await premium.grant(id, days);
    if (!user) return ctx.reply('Foydalanuvchi topilmadi (botga hech yozmagan).');
    await ctx.reply(userCard(user), { ...html, reply_markup: userKeyboard(user) });
  });
  only.command('premium_ol', async (ctx) => {
    const id = Number(ctx.match.trim());
    if (!id) return ctx.reply('Foydalanish: <code>/premium_ol 123456789</code>', html);
    const user = await store.removePremium(id);
    if (!user) return ctx.reply('Foydalanuvchi topilmadi.');
    await ctx.reply(userCard(user), { ...html, reply_markup: userKeyboard(user) });
  });

  // Admin kanal/guruhni tanladi — bot u yerga admin bo'lib qo'shilgan.
  only.on('message:chat_shared', async (ctx) => {
    const s = session(ctx.chat.id);
    s.admin = null;
    const shared = ctx.message.chat_shared;
    const removeKeyboard = { reply_markup: { remove_keyboard: true } };

    if (shared.request_id === REQUEST_EMOJI_CHANNEL) {
      try {
        const me = await ctx.api.getChatMember(shared.chat_id, ctx.me.id);
        if (me.status !== 'administrator' || me.can_post_messages === false) throw new Error('bot xabar yoza olmaydi');
        const chat = await ctx.api.getChat(shared.chat_id);
        await store.setSetting('emojiChannel', { id: shared.chat_id, title: chat.title || shared.title || String(shared.chat_id), username: chat.username || null });
        await ctx.reply(`✅ <b>${escapeHtml(chat.title || shared.title || '')}</b> emoji kanal qilib belgilandi. Yangi emojilar shu yerga yuboriladi.`, { ...html, ...removeKeyboard });
      } catch (error) {
        console.error('Emoji kanal xatosi:', error.description || error.message);
        await ctx.reply('⚠️ Kanalni ulab bo‘lmadi: bot u yerda admin emas yoki xabar yozish huquqi yo‘q. Qayta urinib ko‘ring.', removeKeyboard);
      }
      return showEmojiChannel(ctx, true);
    }
    try {
      const me = await ctx.api.getChatMember(shared.chat_id, ctx.me.id);
      if (me.status !== 'administrator') throw new Error('bot admin emas');
      const chat = await ctx.api.getChat(shared.chat_id);
      let inviteLink = null;
      if (!chat.username) {
        // Yopiq kanal/guruh — obuna uchun taklif havolasi yaratamiz.
        inviteLink = (await ctx.api.createChatInviteLink(shared.chat_id, { name: 'Majburiy obuna' })).invite_link;
      }
      await store.saveChannel({
        _id: shared.chat_id,
        title: chat.title || shared.title || String(shared.chat_id),
        username: chat.username || null,
        inviteLink,
        type: chat.type === 'channel' ? 'channel' : 'group',
        addedBy: ctx.from.id
      });
      subscription.invalidate();
      await ctx.reply(`✅ <b>${escapeHtml(chat.title || shared.title || '')}</b> majburiy obunaga qo‘shildi.`, { ...html, ...removeKeyboard });
    } catch (error) {
      console.error('Kanal qo‘shish xatosi:', error.description || error.message);
      await ctx.reply(
        '⚠️ Kanalni qo‘shib bo‘lmadi: bot u yerda admin emas yoki huquqi yetarli emas.\n' +
        'Botni o‘sha kanal/guruhga “Foydalanuvchilarni qo‘shish” huquqi bilan admin qiling va qayta urinib ko‘ring.',
        removeKeyboard
      );
    }
    await showSubs(ctx, true);
  });

  // Admin rejimidagi xabarlar (broadcast matni yoki qidiruv). Boshqa holatda — oddiy bot ishlaydi.
  only.on('message', async (ctx, next) => {
    const s = session(ctx.chat.id);
    const mode = s.admin?.mode;
    if (!mode || ctx.message.text?.startsWith('/')) return next();

    if (mode === 'subadd' || mode === 'echset') {
      s.admin = null;
      if (ctx.message.text === CANCEL_TEXT) {
        await ctx.reply('Bekor qilindi.', { reply_markup: { remove_keyboard: true } });
        return mode === 'subadd' ? showSubs(ctx, true) : showEmojiChannel(ctx, true);
      }
      return next();
    }

    if (mode === 'premset') {
      const raw = ctx.message.text;
      if (!raw) return ctx.reply('Matn yuboring.');
      const { value, error } = parsePremiumInput(s.admin.field, raw);
      if (error) return ctx.reply(`⚠️ ${error}`, { reply_markup: InlineKeyboard.from([[{ text: '✖️ Bekor qilish', callback_data: 'adm:prem', style: 'danger' }]]) });
      await premium.saveSettings({ [s.admin.field]: value });
      s.admin = null;
      await ctx.reply('✅ Saqlandi.');
      return showPremium(ctx, true);
    }

    if (mode === 'premtest') {
      const raw = ctx.message.text || ctx.message.caption || '';
      const parsed = parseCardMessage(raw);
      const { card } = await premium.settings();
      const tail = cardTailOf(card);
      const result = !parsed
        ? '❌ Summa topilmadi — bu xabar to‘lov sifatida tanilmaydi.\n<i>Xabar namunasini dasturchiga yuboring: card-parser.js ni moslash kerak.</i>'
        : `💵 Summa: <b>${formatSum(parsed.amount)} so‘m</b>${parsed.amount % 1 ? ` (${parsed.amount})` : ''}\n` +
          `${parsed.credit ? '🟢 Kirim — to‘lov sifatida qabul qilinadi' : '🔴 Chiqim — e’tiborsiz qoldiriladi'}\n` +
          `💳 Karta: ${parsed.cardTail ? `*${parsed.cardTail}` : 'xabarda yo‘q'}` +
          (tail && parsed.cardTail && parsed.cardTail !== tail ? ` ⚠️ sozlamadagi karta *${tail} emas — e’tiborsiz qoldiriladi` : '');
      return ctx.reply(`🧪 <b>Natija</b>\n\n${result}\n\nYana xabar yuborishingiz mumkin.`, {
        ...html, reply_markup: InlineKeyboard.from([[{ text: '⬅️ Orqaga', callback_data: 'adm:prem' }]])
      });
    }

    if (mode === 'broadcast') {
      s.admin = { mode: 'broadcast', pending: { chatId: ctx.chat.id, messageId: ctx.message.message_id } };
      const count = (await store.broadcastIds()).length;
      return ctx.reply(`Yuqoridagi xabar <b>${count}</b> ta foydalanuvchiga yuborilsinmi?`, {
        ...html,
        reply_parameters: { message_id: ctx.message.message_id },
        reply_markup: InlineKeyboard.from([[
          { text: '✅ Ha, yuborish', callback_data: 'adm:bc:go', style: 'success' },
          { text: '✖️ Bekor qilish', callback_data: 'adm:home', style: 'danger' }
        ]])
      });
    }

    if (mode === 'user') {
      const query = (ctx.message.text || '').trim();
      const user = /^\d+$/.test(query)
        ? await store.getUser(Number(query))
        : await store.findUserByUsername(query.replace(/^@/, ''));
      if (!user) return ctx.reply('Topilmadi. Boshqa ID yoki @username yuboring.', { reply_markup: cancelKeyboard() });
      s.admin = null;
      return ctx.reply(userCard(user), { ...html, reply_markup: userKeyboard(user) });
    }
    return next();
  });

  return admin;
}

/** Yangi foydalanuvchi kelganda barcha adminlarga xabar. */
async function notifyNewUser(api, store, from) {
  if (!ADMIN_IDS.size || isAdmin(from.id)) return;
  const total = await store.countUsers().catch(() => null);
  const name = escapeHtml([from.first_name, from.last_name].filter(Boolean).join(' ') || '—');
  const text =
    '🆕 <b>Yangi foydalanuvchi!</b>\n\n' +
    `👤 <a href="tg://user?id=${from.id}">${name}</a>\n` +
    `Username: ${from.username ? '@' + escapeHtml(from.username) : '—'}\n` +
    `ID: <code>${from.id}</code>\n` +
    (from.language_code ? `Til: ${escapeHtml(from.language_code)}\n` : '') +
    (from.is_premium ? '⭐ Telegram Premium\n' : '') +
    (total !== null ? `\n👥 Jami foydalanuvchilar: <b>${total}</b>` : '');
  const reply_markup = InlineKeyboard.from([[{ text: '👤 Ko‘rish', callback_data: `adm:view:${from.id}`, style: 'primary' }]]);
  await Promise.all([...ADMIN_IDS].map((adminId) =>
    api.sendMessage(adminId, text, { ...html, reply_markup }).catch((error) => console.warn(`Adminga (${adminId}) xabar yuborib bo‘lmadi:`, error.description || error.message))
  ));
}

/**
 * Yangi emoji — emoji kanalga (admin paneldan tanlangan bo'lsa).
 * pack — emoji-pack.addEmoji natijasi, input — yaratish ma'lumoti, botUsername — "Botni ochish" uchun.
 */
async function announceEmoji(api, store, { pack, input, botUsername }) {
  const chat = await store.getSetting('emojiChannel').catch(() => null);
  if (!chat) return;
  const preview = pack.customEmojiId ? `<tg-emoji emoji-id="${pack.customEmojiId}">✨</tg-emoji>` : '✨';
  // Karta raqami hech qachon e'lon qilinmaydi.
  const caption = input.text ?? [input.firstName, input.lastName].filter(Boolean).join(' ');
  const text =
    `${preview} <b>Yangi emoji!</b>\n\n` +
    `${templateEmoji(input.templateId)} Shablon: <b>${escapeHtml(templateName(input.templateId))}</b>\n` +
    (caption ? `✍️ Yozuv: <b>${escapeHtml(caption)}</b>\n` : '') +
    `📦 To‘plam: <b>${escapeHtml(pack.title)}</b> (${pack.count} ta)\n` +
    `🔗 ${pack.link}`;
  const reply_markup = InlineKeyboard.from([[
    { text: '📦 Emoji to‘plamni ochish', url: pack.link, style: 'success' },
    { text: '🤖 Botni ochish', url: `https://t.me/${botUsername}`, style: 'primary' }
  ]]);
  await api.sendMessage(chat.id, text, { ...html, reply_markup, link_preview_options: { is_disabled: true } });
}

module.exports = { createAdmin, isAdmin, notifyNewUser, announceEmoji, ADMIN_IDS };
