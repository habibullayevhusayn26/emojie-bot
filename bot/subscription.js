// Majburiy obuna: foydalanuvchi admin qo'shgan barcha kanal/guruhlarga a'zo bo'lmaguncha bot ishlamaydi.
// Kanallar admin paneldan qo'shiladi (admin.js → 📌 Majburiy obuna).
const { InlineKeyboard } = require('grammy');
const { escapeHtml } = require('./ui');

const MEMBER_CACHE_MS = 5 * 60 * 1000;   // a'zolik tasdiqlansa — 5 daqiqa qayta tekshirilmaydi
const CHANNELS_CACHE_MS = 30 * 1000;     // kanallar ro'yxati keshi
const MEMBER_STATUSES = new Set(['creator', 'administrator', 'member']);

function channelUrl(channel) {
  return channel.username ? `https://t.me/${channel.username}` : channel.inviteLink;
}

function createSubscription({ store, isAdmin, onPassed }) {
  let channelsCache = null, channelsAt = 0;
  const memberCache = new Map(); // `${userId}:${chatId}` -> vaqt
  const warned = new Set();

  async function channels() {
    if (!channelsCache || Date.now() - channelsAt > CHANNELS_CACHE_MS) {
      channelsCache = await store.listChannels();
      channelsAt = Date.now();
    }
    return channelsCache;
  }
  function invalidate() { channelsCache = null; }

  async function isMember(api, chat, userId, force) {
    const key = `${userId}:${chat._id}`;
    if (!force && Date.now() - (memberCache.get(key) || 0) < MEMBER_CACHE_MS) return true;
    try {
      const member = await api.getChatMember(chat._id, userId);
      const ok = MEMBER_STATUSES.has(member.status) || (member.status === 'restricted' && member.is_member);
      if (ok) memberCache.set(key, Date.now()); else memberCache.delete(key);
      return ok;
    } catch (error) {
      // Bot kanaldan chiqarilgan/admin emas — foydalanuvchini qulflab qo'ymaslik uchun o'tkazib yuboramiz.
      if (!warned.has(chat._id)) {
        warned.add(chat._id);
        console.warn(`Majburiy obuna: "${chat.title}" (${chat._id}) ni tekshirib bo‘lmadi — bot u yerda adminmi?`, error.description || error.message);
      }
      return true;
    }
  }
  /** Foydalanuvchi a'zo bo'lmagan kanallar ro'yxati. */
  async function missing(api, userId, force = false) {
    const list = (await channels()).filter(channelUrl);
    const results = await Promise.all(list.map((chat) => isMember(api, chat, userId, force)));
    return list.filter((_, i) => !results[i]);
  }

  function gate(list) {
    const kb = new InlineKeyboard();
    for (const chat of list) {
      kb.row({ text: `${chat.type === 'channel' ? '📢' : '👥'} ${chat.title}`, url: channelUrl(chat), style: 'primary' });
    }
    kb.row({ text: '✅ Tekshirish', callback_data: 'sub:check', style: 'success' });
    const text = '📌 <b>Botdan foydalanish uchun quyidagilarga obuna bo‘ling:</b>\n\n' +
      list.map((chat, i) => `${i + 1}. ${escapeHtml(chat.title)}`).join('\n') +
      '\n\nObuna bo‘lgach, <b>✅ Tekshirish</b> tugmasini bosing.';
    return { text, reply_markup: kb };
  }

  async function middleware(ctx, next) {
    // Faqat shaxsiy chatda, oddiy foydalanuvchilar uchun.
    if (!ctx.from || ctx.chat?.type !== 'private' || isAdmin(ctx.from.id)) return next();

    if (ctx.callbackQuery?.data === 'sub:check') {
      const list = await missing(ctx.api, ctx.from.id, true);
      if (list.length) {
        await ctx.answerCallbackQuery({ text: '❗ Hali hammasiga obuna bo‘lmadingiz.', show_alert: true });
        const { text, reply_markup } = gate(list);
        await ctx.editMessageText(text, { parse_mode: 'HTML', reply_markup }).catch(() => {});
        return;
      }
      await ctx.answerCallbackQuery({ text: '✅ Rahmat! Obuna tasdiqlandi.' });
      await ctx.deleteMessage().catch(() => {});
      return onPassed(ctx);
    }

    const list = await missing(ctx.api, ctx.from.id).catch((error) => { console.error('Obunani tekshirib bo‘lmadi:', error.message); return []; });
    if (!list.length) return next();
    if (ctx.callbackQuery) await ctx.answerCallbackQuery({ text: 'Avval kanallarga obuna bo‘ling.' }).catch(() => {});
    const { text, reply_markup } = gate(list);
    await ctx.reply(text, { parse_mode: 'HTML', reply_markup, link_preview_options: { is_disabled: true } });
  }

  /** Mini App uchun: obuna bo'lmagan kanallar bo'lsa, botda obuna xabarini yuboradi va true qaytaradi. */
  async function blockIfMissing(api, userId) {
    if (isAdmin(userId)) return false;
    const list = await missing(api, userId).catch(() => []);
    if (!list.length) return false;
    const { text, reply_markup } = gate(list);
    await api.sendMessage(userId, text, { parse_mode: 'HTML', reply_markup, link_preview_options: { is_disabled: true } }).catch(() => {});
    return true;
  }

  /** Mini App uchun: obuna bo'lmagan kanallar ro'yxati [{ title, url, type }] (adminlarga — bo'sh). */
  async function listMissing(api, userId, force = false) {
    if (isAdmin(userId)) return [];
    const list = await missing(api, userId, force).catch(() => []);
    return list.map((chat) => ({ title: chat.title, url: channelUrl(chat), type: chat.type }));
  }

  return { middleware, invalidate, channelUrl, blockIfMissing, listMissing };
}

module.exports = { createSubscription, channelUrl };
