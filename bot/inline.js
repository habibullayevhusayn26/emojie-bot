// Inline rejim: istalgan chatda "@bot Salom" — tayyor emoji (stiker) variantlari chiqadi.
//
// Telegram inline natijada faqat Telegram'dagi fayl (file_id) ni qabul qiladi. Shuning uchun yangi stiker
// "ombor" chatga (INLINE_STORAGE_CHAT_ID yoki birinchi admin) ovozsiz yuboriladi, file_id olinadi va xabar
// darhol o'chiriladi. Bir xil matn + shablon keshlanadi — qayta yuklanmaydi.
//
// Yoqish: @BotFather → /setinline → botni tanlang → placeholder (masalan: "Matn yozing...").
const { Composer, InputFile } = require('grammy');

// Inline'da ko'rsatiladigan shablonlar (tez va oddiy matnli). Tartib — natijalar tartibi.
const INLINE_TEMPLATES = ['husayn-original', 'purple-label', 'username-template', 'red-label', 'watch-name-template', 'gold-label', 'green-label', 'username-template-2'];
const MAX_RESULTS = 6;
const DEBOUNCE_MS = 700;           // foydalanuvchi yozib bo'lishini kutamiz
const CACHE_MAX = 2000;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * @param core         core.js (generateSticker, getTemplate, validText, normalizeText)
 * @param store        db.js
 * @param watermarkFor async (userId) => string | null
 * @param storageChat  () => chat id | null
 */
function createInline({ core, store, watermarkFor, storageChat, isAdmin }) {
  const cache = new Map();     // `${templateId}|${watermark}|${text}` -> Promise<file_id>
  const latest = new Map();    // userId -> oxirgi inline so'rov id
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
    if (latest.get(userId) !== query.id) return; // foydalanuvchi yozishda davom etyapti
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
