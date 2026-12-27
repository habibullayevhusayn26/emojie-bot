const crypto = require('crypto');
const { InputFile, GrammyError } = require('grammy');

const titleSuffix = (botUsername) => `by @${botUsername}`;
const MAX_TITLE = 64;
const MAX_PER_PACK = 200;
const MAX_PACKS = 10;
const DEFAULT_EMOJI = '✨';

function userHash(userId) {
  return crypto.createHmac('sha256', process.env.BOT_TOKEN || '').update(String(userId)).digest('hex');
}
const KINDS = {
  emoji: { prefix: 'e', tag: '', type: 'custom_emoji', link: 'addemoji', max: 200 },
  adaptive: { prefix: 'a', tag: ' Adaptiv', type: 'custom_emoji', link: 'addemoji', max: 200, repaint: true },
  banner: { prefix: 'b', tag: ' Bannerlar', type: 'custom_emoji', link: 'addemoji', max: 200 },
  sticker: { prefix: 's', tag: ' Stikerlar', type: 'regular', link: 'addstickers', max: 120 },
  shop: { prefix: 'u', tag: ' Savdo stikerlari', type: 'regular', link: 'addstickers', max: 120 },
  dev: { prefix: 'd', tag: ' Dev stikerlar', type: 'regular', link: 'addstickers', max: 120 }
};
const isSticker = (kind) => KINDS[kind]?.type === 'regular';
const kindOf = ({ kind, adaptive }) => KINDS[kind] ? kind : adaptive ? 'adaptive' : 'emoji';
function packName(userId, botUsername, index, kind = 'emoji') {
  return `${KINDS[kind].prefix}${userHash(userId).slice(0, 12)}${index > 1 ? `_${index}` : ''}_by_${botUsername}`;
}
function displayName(from) {
  return [from.first_name, from.last_name].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim() || 'Emoji';
}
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

const TASK_TIMEOUT_MS = 2 * 60 * 1000;
const SHORT_WAIT_S = 60;
const LONG_WAIT_S = 15 * 60;
const queues = new Map();
function withTimeout(promise, ms) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error('Telegram javob bermadi (vaqt tugadi). Birozdan keyin qayta urinib ko‘ring.')), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}
function queued(userId, task, ms = TASK_TIMEOUT_MS) {
  const previous = queues.get(userId) || Promise.resolve();
  const next = previous.catch(() => {}).then(() => withTimeout(task(), ms));
  queues.set(userId, next);
  next.finally(() => { if (queues.get(userId) === next) queues.delete(userId); }).catch(() => {});
  return next;
}

const retryAfter = (error) => error instanceof GrammyError && error.error_code === 429 ? error.parameters?.retry_after ?? 5 : null;
function waitText(seconds) { return seconds < 60 ? `${Math.max(1, Math.ceil(seconds))} soniya` : `${Math.ceil(seconds / 60)} daqiqa`; }
function limitNotice(error) {
  const seconds = retryAfter(error);
  return seconds === null ? null : `Telegram paketga qo‘shish tezligini vaqtincha chekladi. Taxminan ${waitText(seconds)}dan keyin qayta urinib ko‘ring.`;
}
async function patient(request, { maxWait = SHORT_WAIT_S, onWait = () => {} } = {}) {
  const deadline = Date.now() + maxWait * 1000;
  for (;;) {
    try { return await request(); }
    catch (error) {
      const seconds = retryAfter(error);
      if (seconds === null || seconds > maxWait || Date.now() + seconds * 1000 > deadline) throw error;
      onWait(seconds);
      await new Promise((resolve) => setTimeout(resolve, (seconds + 1) * 1000));
    }
  }
}

function addEmoji(api, { from, botUsername, tgs, emoji = DEFAULT_EMOJI, format = 'animated', adaptive = false, kind: kindName, maxWait = SHORT_WAIT_S, onWait }) {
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
        await patient(() => api.createNewStickerSet(userId, name, title, [input()], { sticker_type: cfg.type, ...(cfg.repaint ? { needs_repainting: true } : {}) }), { maxWait, onWait });
        created = true;
      } else if (set.stickers.length >= cfg.max) {
        continue;
      } else {
        await patient(() => api.addStickerToSet(userId, name, input()), { maxWait, onWait });
        if (set.title !== title) await api.setStickerSetTitle(name, title).catch((error) => console.warn('Pack nomini yangilab bo‘lmadi:', error.message));
      }
      set = await api.getStickerSet(name);
      const last = set.stickers.at(-1);
      return { name, link: packLink(name, kind), title: set.title, count: set.stickers.length, max: cfg.max, customEmojiId: last?.custom_emoji_id, fileId: last?.file_id, created, adaptive: kind === 'adaptive', kind };
    }
    throw new Error(`Paketlar to‘lib qoldi (${MAX_PACKS} × ${cfg.max}).`);
  }, TASK_TIMEOUT_MS + maxWait * 1000);
}

/**
 * Banner bo'laklari foydalanuvchining bitta «Bannerlar» paketiga ketma-ket qo'shiladi (chapdan o'ngga).
 * Banner ikki paketga bo'linmaydi: joy yetmasa, keyingi paket ochiladi. Yarmida xato bo'lsa, qo'shilgan bo'laklar o'chiriladi.
 */
function addBanner(api, { from, botUsername, tiles, emoji = DEFAULT_EMOJI, maxWait = SHORT_WAIT_S, onWait }) {
  const kind = 'banner', cfg = KINDS[kind], userId = from.id;
  return queued(userId, async () => {
    const deadline = Date.now() + (maxWait + 30) * 1000;
    const send = (request) => patient(request, { maxWait: Math.max(1, Math.min(maxWait, (deadline - Date.now()) / 1000)), onWait });
    const input = (tgs) => ({ sticker: new InputFile(tgs, 'emoji.tgs'), format: 'animated', emoji_list: [emoji] });
    for (let index = 1; index <= MAX_PACKS; index++) {
      const name = packName(userId, botUsername, index, kind);
      const title = packTitle(displayName(from), index, kind, botUsername);
      const before = await getSet(api, name);
      if (before && before.stickers.length + tiles.length > cfg.max) continue;
      if (!before) {
        await send(() => api.createNewStickerSet(userId, name, title, tiles.map(input), { sticker_type: cfg.type }));
      } else {
        try {
          for (const tgs of tiles) await send(() => api.addStickerToSet(userId, name, input(tgs)));
        } catch (error) {
          const known = new Set(before.stickers.map((sticker) => sticker.file_unique_id));
          const partial = await getSet(api, name).catch(() => null);
          for (const sticker of partial?.stickers.slice(before.stickers.length) || []) {
            if (!known.has(sticker.file_unique_id)) await api.deleteStickerFromSet(sticker.file_id).catch((e) => console.warn('Yarim bannerni o‘chirib bo‘lmadi:', e.message));
          }
          throw error;
        }
        if (before.title !== title) await api.setStickerSetTitle(name, title).catch((error) => console.warn('Pack nomini yangilab bo‘lmadi:', error.message));
      }
      const set = await api.getStickerSet(name);
      return {
        name, title: set.title, link: packLink(name, kind), kind, created: !before, count: set.stickers.length, max: cfg.max, size: tiles.length,
        ids: set.stickers.slice(-tiles.length).map((sticker) => sticker.custom_emoji_id).filter(Boolean)
      };
    }
    throw new Error(`Paketlar to‘lib qoldi (${MAX_PACKS} × ${cfg.max}).`);
  }, TASK_TIMEOUT_MS + maxWait * 1000);
}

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

/** Foydalanuvchining barcha paketlari (to‘lganidan keyin ochilganlari ham). `get` — keshli o‘qish uchun. */
async function findPacks(api, { userId, botUsername, from = null, get = (name) => getSet(api, name) }) {
  const lists = await Promise.all(Object.entries(KINDS).map(async ([kind, cfg]) => {
    const found = [];
    for (let index = 1; index <= 50; index++) {
      const name = packName(userId, botUsername, index, kind);
      const set = await get(name).catch(() => null);
      if (!set) break;
      const title = from ? packTitle(displayName(from), index, kind, botUsername) : set.title;
      if (set.title !== title) await api.setStickerSetTitle(name, title).then(() => { set.title = title; }).catch((error) => console.warn('Pack nomini tiklab bo‘lmadi:', error.message));
      found.push({ name, kind, index, link: packLink(name, kind), title: set.title, count: set.stickers.length, max: cfg.max, stickers: set.stickers });
      if (set.stickers.length < cfg.max - 8) break; // banner sig‘masa ham yangi paket ochiladi (8 tagacha bo‘lak)
    }
    return found;
  }));
  return lists.flat();
}

module.exports = { addEmoji, addBanner, limitNotice, waitText, LONG_WAIT_S, isSticker, findPack, findPacks, packTitle, MAX_PER_PACK, KINDS };
