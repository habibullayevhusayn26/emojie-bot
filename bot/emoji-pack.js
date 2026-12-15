// Har bir foydalanuvchi uchun bitta custom emoji pack (sticker pack emas).
// Pack nomi foydalanuvchi ID sidan maxfiy hash bilan olinadi — baza kerak emas va
// bot qayta ishga tushsa ham shu pack topiladi. Havolada ID ko‘rinmaydi; sarlavha — foydalanuvchi ismi.
const crypto = require('crypto');
const { InputFile, GrammyError } = require('grammy');

const TITLE_SUFFIX = 'by @emojieee';   // pack nomi oxiriga qo'shiladi: "Ism Familiya by @emojieee"
const MAX_TITLE = 64;                  // Telegram limiti
const MAX_PER_PACK = 200;              // Telegram limiti: emoji pack'da 200 ta
const MAX_PACKS = 10;                  // to'lsa keyingi pack ochiladi (…_2, …_3)
const DEFAULT_EMOJI = '✨';            // har bir emojiga bog'lanadigan oddiy emoji

function userHash(userId) {
  // BOT_TOKEN maxfiy kalit sifatida: tashqaridan pack nomidan ID ni topib bo'lmaydi.
  return crypto.createHmac('sha256', process.env.BOT_TOKEN || '').update(String(userId)).digest('hex');
}
// adaptive — alohida "adaptiv" pack (needs_repainting: Telegram emojini matn rangiga bo'yaydi): nomi 'a…' bilan boshlanadi.
function packName(userId, botUsername, index, adaptive = false) {
  return `${adaptive ? 'a' : 'e'}${userHash(userId).slice(0, 12)}${index > 1 ? `_${index}` : ''}_by_${botUsername}`;
}
/** Foydalanuvchining ko'rinadigan ismi (Telegram profilidan). */
function displayName(from) {
  return [from.first_name, from.last_name].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim() || 'Emoji';
}
/** Pack nomi: "Ism Familiya by @emojieee" (2-pack: "Ism Familiya #2 by @emojieee"). */
function packTitle(name, index, adaptive = false) {
  const tail = `${adaptive ? ' Adaptiv' : ''}${index > 1 ? ` #${index}` : ''} ${TITLE_SUFFIX}`;
  const room = MAX_TITLE - tail.length;
  const chars = [...name];
  const base = chars.length > room ? `${chars.slice(0, room - 1).join('').trimEnd()}…` : name;
  return base + tail;
}
function packLink(name) { return `https://t.me/addemoji/${name}`; }

function isMissingSet(error) {
  return error instanceof GrammyError && error.error_code === 400 && /STICKERSET_INVALID|not found/i.test(error.description);
}
async function getSet(api, name) {
  try { return await api.getStickerSet(name); }
  catch (error) { if (isMissingSet(error)) return null; throw error; }
}

// Bir foydalanuvchining so'rovlari ketma-ket bajariladi (ikki marta pack yaratilmasligi uchun).
// Har bir vazifa ko'pi bilan TASK_TIMEOUT_MS davom etadi — osilib qolsa navbat to'xtab qolmaydi.
const TASK_TIMEOUT_MS = 2 * 60 * 1000;
const queues = new Map();
function withTimeout(promise) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error('Telegram javob bermadi (vaqt tugadi). Birozdan keyin qayta urinib ko‘ring.')), TASK_TIMEOUT_MS);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}
function queued(userId, task) {
  const previous = queues.get(userId) || Promise.resolve();
  const next = previous.catch(() => {}).then(() => withTimeout(task()));
  queues.set(userId, next);
  next.finally(() => { if (queues.get(userId) === next) queues.delete(userId); }).catch(() => {});
  return next;
}

/**
 * Emojini foydalanuvchining emoji pack'iga qo'shadi (pack bo'lmasa yaratadi).
 * from — Telegram foydalanuvchisi (ctx.from): pack nomi uning ismidan olinadi.
 * tgs — fayl (Buffer); format — 'animated' (.tgs, standart) yoki 'static' (.webp 100×100, rasmdan emoji).
 * Qaytaradi: { name, link, title, count, customEmojiId, created }
 */
function addEmoji(api, { from, botUsername, tgs, emoji = DEFAULT_EMOJI, format = 'animated', adaptive = false }) {
  const userId = from.id;
  return queued(userId, async () => {
    const input = () => ({ sticker: new InputFile(tgs, format === 'static' ? 'emoji.webp' : format === 'video' ? 'emoji.webm' : 'emoji.tgs'), format, emoji_list: [emoji] });
    for (let index = 1; index <= MAX_PACKS; index++) {
      const name = packName(userId, botUsername, index, adaptive);
      const title = packTitle(displayName(from), index, adaptive);
      let set = await getSet(api, name);
      let created = false;
      if (!set) {
        await api.createNewStickerSet(userId, name, title, [input()], { sticker_type: 'custom_emoji', ...(adaptive ? { needs_repainting: true } : {}) });
        created = true;
      } else if (set.stickers.length >= MAX_PER_PACK) {
        continue; // bu pack to'lgan — keyingisi
      } else {
        await api.addStickerToSet(userId, name, input());
        // Foydalanuvchi ismini o'zgartirgan bo'lsa (yoki eski nomli pack bo'lsa) — nomini yangilaymiz.
        if (set.title !== title) await api.setStickerSetTitle(name, title).catch((error) => console.warn('Pack nomini yangilab bo‘lmadi:', error.message));
      }
      set = await api.getStickerSet(name);
      const last = set.stickers.at(-1);
      return { name, link: packLink(name), title: set.title, count: set.stickers.length, customEmojiId: last?.custom_emoji_id, created, adaptive };
    }
    throw new Error(`Emoji pack'lar to‘lib qoldi (${MAX_PACKS} × ${MAX_PER_PACK}).`);
  });
}

/** Foydalanuvchining birinchi pack'i (bo'lsa). */
async function findPack(api, { userId, botUsername, adaptive = false }) {
  const name = packName(userId, botUsername, 1, adaptive);
  const set = await getSet(api, name);
  return set ? { name, link: packLink(name), title: set.title, count: set.stickers.length } : null;
}

module.exports = { addEmoji, findPack, MAX_PER_PACK, TITLE_SUFFIX };
