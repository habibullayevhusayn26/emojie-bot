const { Composer, InputFile } = require('grammy');

const INLINE_TEMPLATES = ['em-fire', 'em-heart', 'husayn-original', 'em-crown', 'em-neon', 'em-chat', 'purple-label', 'username-template', 'red-label', 'watch-name-template', 'gold-label', 'green-label', 'username-template-2'];
const MAX_RESULTS = 6;
const DEBOUNCE_MS = 700;
const CACHE_MAX = 2000;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function createInline({ core, store, watermarkFor, storageChat, isAdmin }) {
  const cache = new Map();
  const latest = new Map();
  let warned = false;

  function stickerFileId(api, chatId, template, text, watermark) {
    const key = `${template.id}|${watermark || ''}|${text}`;
    if (!cache.has(key)) {
      const task = (async () => {
        const tgs = core.generateSticker({ templateId: template.id, text, thickness: core.MAX_THICKNESS, watermark });
        const message = await api.sendSticker(chatId, new InputFile(tgs, 'emoji.tgs'), { disable_notification: true });
        api.deleteMessage(chatId, message.message_id).catch(() => {});
        return message.sticker.file_id;
      })();
      task.catch(() => cache.delete(key));
      cache.set(key, task);
      if (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value);
    }
    return cache.get(key);
  }

  const composer = new Composer();
  composer.on('inline_query', async (ctx) => {
    const query = ctx.inlineQuery;
    const userId = ctx.from.id;
    const text = query.query.replace(/\s+/g, ' ').trim();
    latest.set(userId, query.id);
    const button = (label) => ({ text: label, start_parameter: 'inline' });
    if (!text) {
      return ctx.answerInlineQuery([], { cache_time: 5, is_personal: true, button: button('✍️ Matn yozing — emoji tayyorlayman') }).catch(() => {});
    }
    await sleep(DEBOUNCE_MS);
    if (latest.get(userId) !== query.id) return;
    latest.delete(userId);

    const user = await store.getUser(userId).catch(() => null);
    if (user?.banned && !isAdmin(userId)) return ctx.answerInlineQuery([], { cache_time: 60, is_personal: true }).catch(() => {});
    const chatId = storageChat();
    if (!chatId) {
      if (!warned) { warned = true; console.warn('Inline: ombor chat yo‘q (ADMIN_IDS yoki INLINE_STORAGE_CHAT_ID bering).'); }
      return ctx.answerInlineQuery([], { cache_time: 5, is_personal: true, button: button('🎨 Botda yaratish') }).catch(() => {});
    }

    const templates = INLINE_TEMPLATES.map((id) => core.getTemplate(id))
      .filter((t) => t && core.validText(t, core.normalizeText(t, text)))
      .slice(0, MAX_RESULTS);
    if (!templates.length) {
      return ctx.answerInlineQuery([], { cache_time: 30, is_personal: true, button: button('⚠️ Faqat lotin/rus harflari, 12 belgigacha') }).catch(() => {});
    }
    const watermark = await watermarkFor(userId).catch(() => null);
    const settled = await Promise.allSettled(templates.map((t) => stickerFileId(ctx.api, chatId, t, core.normalizeText(t, text), watermark)));
    const results = settled
      .map((r, i) => (r.status === 'fulfilled' ? { type: 'sticker', id: templates[i].id.slice(0, 64), sticker_file_id: r.value } : null))
      .filter(Boolean);
    const failed = settled.find((r) => r.status === 'rejected');
    if (failed) console.error('Inline stiker xatosi:', failed.reason?.description || failed.reason?.message);
    await ctx.answerInlineQuery(results, { cache_time: 300, is_personal: Boolean(watermark), button: button('🎨 Ko‘proq shablon — botda') })
      .catch((error) => console.error('Inline javob xatosi:', error.description || error.message));
  });

  return { composer };
}

module.exports = { createInline, INLINE_TEMPLATES };
