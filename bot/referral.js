const { Composer, InlineKeyboard } = require('grammy');
const { escapeHtml } = require('./ui');

const html = { parse_mode: 'HTML' };
const NEW_USER_MS = 2 * 60 * 1000;

function createReferral({ store, billing }) {
  const link = (botUsername, userId) => `https://t.me/${botUsername}?start=ref_${userId}`;

  async function capture(ctx, next) {
    const text = ctx.message?.text || '';
    const match = /^\/start(?:@\w+)?\s+ref_(\d{1,15})$/.exec(text.trim());
    if (match && ctx.from && ctx.chat?.type === 'private') {
      const refId = Number(match[1]);
      try {
        const [user, ref, s] = await Promise.all([store.getUser(ctx.from.id), store.getUser(refId), billing.settings()]);
        const isNew = user?.createdAt && Date.now() - new Date(user.createdAt).getTime() < NEW_USER_MS;
        if (s.refEnabled && isNew && ref && refId !== ctx.from.id) await store.setReferrer(ctx.from.id, refId);
      } catch (error) {
        console.error('Referalni yozib bo‘lmadi:', error.message);
      }
    }
    return next();
  }

  async function onEmoji(api, userId) {
    const s = await billing.settings();
    if (!s.refEnabled) return;
    const user = await store.creditReferral(userId);
    if (!user) return;
    const ref = await store.incRefCount(user.referredBy);
    if (!ref) return;
    const need = Math.max(1, s.refNeed);
    const count = ref.refCount || 0;
    const name = escapeHtml([user.firstName, user.lastName].filter(Boolean).join(' ') || 'Do‘stingiz');
    if (count % need === 0) {
      await billing.grant(ref._id, s.refStars);
      await api.sendMessage(ref._id, `🎁 <b>${name}</b> ham qo‘shildi — siz <b>${s.refStars} ⭐</b> yutdingiz! Rahmat 💜`, html).catch(() => {});
    } else {
      await api.sendMessage(ref._id,
        `👥 <b>${name}</b> sizning havolangiz orqali qo‘shildi!\n` +
        `Keyingi sovg‘agacha: <b>${need - (count % need)}</b> ta do‘st (${count % need}/${need}).`, html).catch(() => {});
    }
  }

  async function view(ctx) {
    const s = await billing.settings();
    const user = await store.getUser(ctx.from.id);
    const need = Math.max(1, s.refNeed);
    const count = user?.refCount || 0;
    const url = link(ctx.me.username, ctx.from.id);
    if (!s.refEnabled) return { text: '🎁 Taklif dasturi hozircha o‘chiq.', reply_markup: undefined };
    const left = need - (count % need);
    const share = `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent('✨ Ismingizdan animatsion emoji yasang — bepul!')}`;
    const done = count % need;
    const text =
      `👥 <b>Do‘stlarni taklif qiling</b>\n\nHar <b>${need} ta</b> do‘st uchun balansingizga <b>${s.refStars} ⭐</b> qo‘shiladi.\n\n` +
      `${'🟣'.repeat(Math.min(done, 10))}${'⚪'.repeat(Math.min(need, 10) - Math.min(done, 10))} yana <b>${left}</b> ta qoldi\n` +
      `Jami taklif qilganlaringiz: <b>${count}</b>\n\n` +
      `🔗 Havolangiz (bosib nusxalang):\n<code>${escapeHtml(url)}</code>\n\n` +
      '<i>Do‘st havola orqali kirib, birinchi emojisini yasaganda hisoblanadi.</i>';
    return { text, reply_markup: InlineKeyboard.from([[{ text: '📤 Do‘stlarga yuborish', url: share, style: 'success' }]]) };
  }

  const composer = new Composer();
  const show = async (ctx) => {
    const { text, reply_markup } = await view(ctx);
    return ctx.reply(text, { ...html, reply_markup, link_preview_options: { is_disabled: true } });
  };
  composer.command(['referal', 'dostlar'], show);
  composer.callbackQuery('ref:info', async (ctx) => { await ctx.answerCallbackQuery(); await show(ctx); });

  return { capture, onEmoji, composer };
}

module.exports = { createReferral };
