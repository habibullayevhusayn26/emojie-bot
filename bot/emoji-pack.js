// Har bir foydalanuvchi uchun bitta custom emoji pack (sticker pack emas).
// Pack nomi foydalanuvchi ID sidan maxfiy hash bilan olinadi — baza kerak emas va
// bot qayta ishga tushsa ham shu pack topiladi. Havolada ID ko‘rinmaydi; sarlavha — foydalanuvchi ismi.
const crypto = require('crypto');
const { InputFile, GrammyError } = require('grammy');

// Pack nomi oxiriga har doim BOT username qo'shiladi: "Ism Familiya by @EmojieeeBot".
const titleSuffix = (botUsername) => `by @${botUsername}`;
const MAX_TITLE = 64;                  // Telegram limiti
const MAX_PER_PACK = 200;              // Telegram limiti: emoji pack'da 200 ta
const MAX_PACKS = 10;                  // to'lsa keyingi pack ochiladi (…_2, …_3)
const DEFAULT_EMOJI = '✨';            // har bir emojiga bog'lanadigan oddiy emoji

function userHash(userId) {
  // BOT_TOKEN maxfiy kalit sifatida: tashqaridan pack nomidan ID ni topib bo'lmaydi.
  return crypto.createHmac('sha256', process.env.BOT_TOKEN || '').update(String(userId)).digest('hex');
}
// Paket turlari: emoji (custom emoji), adaptiv (needs_repainting — Telegram matn rangiga bo'yaydi), stiker (oddiy stiker paket).
const KINDS = {
  emoji: { prefix: 'e', tag: '', type: 'custom_emoji', link: 'addemoji', max: 200 },
  adaptive: { prefix: 'a', tag: ' Adaptiv', type: 'custom_emoji', link: 'addemoji', max: 200, repaint: true },
  sticker: { prefix: 's', tag: ' Stikerlar', type: 'regular', link: 'addstickers', max: 120 }
};
const kindOf = ({ kind, adaptive }) => KINDS[kind] ? kind : adaptive ? 'adaptive' : 'emoji';
function packName(userId, botUsername, index, kind = 'emoji') {
  return `${KINDS[kind].prefix}${userHash(userId).slice(0, 12)}${index > 1 ? `_${index}` : ''}_by_${botUsername}`;
}
/** Foydalanuvchining ko'rinadigan ismi (Telegram profilidan). */
function displayName(from) {
  return [from.first_name, from.last_name].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim() || 'Emoji';
}
/** Pack nomi: "Ism Familiya by @bot" (2-pack: "Ism Familiya #2 by @bot"). */
function packTitle(name, index, kind = 'emoji', botUsername = '') {
  const tail = `${KINDS[kind].tag}${index > 1 ? ` #${index}` : ''} ${titleSuffix(botUsername)}`;
  const room = MAX_TITLE - tail.length;
  const chars = [...name];
  const base = chars.length > room ? `${chars.slice(0, room - 1).join('').trimEnd()}…` : name;
  return base + tail;
}
function packLink(name, kind = 'emoji') { return `https://t.me/${KINDS[kind].link}/${name}`; }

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
function addEmoji(api, { from, botUsername, tgs, emoji = DEFAULT_EMOJI, format = 'animated', adaptive = false, kind: kindName }) {
  const userId = from.id;
  const kind = kindOf({ kind: kindName, adaptive });
  const cfg = KINDS[kind];
  return queued(userId, async () => {
    const input = () => ({ sticker: new InputFile(tgs, format === 'static' ? 'emoji.webp' : format === 'video' ? 'emoji.webm' : 'emoji.tgs'), format, emoji_list: [emoji] });
    for (let index = 1; index <= MAX_PACKS; index++) {
      const name = packName(userId, botUsername, index, kind);
      const title = packTitle(displayName(from), index, kind, botUsername);
      let set = await getSet(api, name);
      let created = false;
      if (!set) {
        await api.createNewStickerSet(userId, name, title, [input()], { sticker_type: cfg.type, ...(cfg.repaint ? { needs_repainting: true } : {}) });
        created = true;
      } else if (set.stickers.length >= cfg.max) {
        continue; // bu pack to'lgan — keyingisi
      } else {
        await api.addStickerToSet(userId, name, input());
        // Foydalanuvchi pack nomini o'zi tahrirlagan, ismini o'zgartirgan yoki eski nomli pack bo'lsa —
        // har safar asl nomi ("… by @bot") qaytariladi.
        if (set.title !== title) await api.setStickerSetTitle(name, title).catch((error) => console.warn('Pack nomini yangilab bo‘lmadi:', error.message));
      }
      set = await api.getStickerSet(name);
      const last = set.stickers.at(-1);
      return { name, link: packLink(name, kind), title: set.title, count: set.stickers.length, max: cfg.max, customEmojiId: last?.custom_emoji_id, fileId: last?.file_id, created, adaptive: kind === 'adaptive', kind };
    }
    throw new Error(`Paketlar to‘lib qoldi (${MAX_PACKS} × ${cfg.max}).`);
  });
}

/** Foydalanuvchining birinchi pack'i (bo'lsa). */
// from berilsa — foydalanuvchi o'zgartirgan nom asliga qaytariladi.
async function findPack(api, { userId, botUsername, adaptive = false, kind: kindName, from = null }) {
  const kind = kindOf({ kind: kindName, adaptive });
  const name = packName(userId, botUsername, 1, kind);
  const set = await getSet(api, name);
  if (set && from) {
    const title = packTitle(displayName(from), 1, kind, botUsername);
    if (set.title !== title) {
      await api.setStickerSetTitle(name, title).then(() => { set.title = title; }).catch((error) => console.warn('Pack nomini tiklab bo‘lmadi:', error.message));
    }
  }
  return set ? { name, link: packLink(name, kind), title: set.title, count: set.stickers.length, max: KINDS[kind].max, kind } : null;
}

module.exports = { addEmoji, findPack, packTitle, MAX_PER_PACK, KINDS };
