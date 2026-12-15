// Admin panel (bot ichida): /admin
//   📊 Statistika · 📢 Hammaga xabar yuborish · 🔎 Foydalanuvchini topish va bloklash
// Adminlar .env dagi ADMIN_IDS orqali beriladi (vergul bilan). O'z ID ingizni /id bilan bilasiz.
const { Composer, InlineKeyboard, GrammyError } = require('grammy');
const core = require('./core');
const ui = require('./ui');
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
      { text: '✖️ Yopish', callback_data: 'adm:close', style: 'danger' }
    ]
  ]);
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
    `Holat: ${user.banned ? '🚫 bloklangan' : '✅ faol'}${user.botBlocked ? ' · botni bloklagan' : ''}`
  ].join('\n');
}
function userKeyboard(user) {
  return InlineKeyboard.from([
    [user.banned
      ? { text: '✅ Blokdan chiqarish', callback_data: `adm:unban:${user._id}`, style: 'success' }
      : { text: '🚫 Bloklash', callback_data: `adm:ban:${user._id}`, style: 'danger' }],
    [{ text: '⬅️ Orqaga', callback_data: 'adm:home' }]
  ]);
}

/**
 * @param store   db.js dagi store
 * @param session (chatId) => sessiya obyekti
 * @param subscription subscription.js dagi obyekt (kanallar o'zgarganda keshni yangilash uchun)
 */
function createAdmin({ store, session, subscription }) {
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
