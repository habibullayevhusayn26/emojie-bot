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
  sticker: { prefix: 's', tag: ' Stikerlar', type: 'regular', link: 'addstickers', max: 120 },
  shop: { prefix: 'u', tag: ' Savdo stikerlari', type: 'regular', link: 'addstickers', max: 120 }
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
const SET_BUDGET_MS = 25 * 60 * 1000;
const SHORT_WAIT_S = 60;
const LONG_WAIT_S = 15 * 60;
const MAX_CREATE_ATTEMPTS = 3;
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

const reasonOf = (error) => error instanceof GrammyError ? error.description : error.message;
const retryAfter = (error) => error instanceof GrammyError && error.error_code === 429 ? error.parameters?.retry_after ?? 5 : null;
function waitText(seconds) { return seconds < 60 ? `${Math.max(1, Math.ceil(seconds))} soniya` : `${Math.ceil(seconds / 60)} daqiqa`; }
function limitNotice(error) {
  const seconds = retryAfter(error);
  return seconds === null ? null : `Telegram paketga qo‘shish tezligini vaqtincha chekladi. Taxminan ${waitText(seconds)}dan keyin qayta urinib ko‘ring.`;
}
async function patient(request, { maxWait = SHORT_WAIT_S, budget, onWait = () => {} } = {}) {
  const deadline = budget ?? Date.now() + maxWait * 1000;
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

function addStickers(api, { from, botUsername, files, kind = 'shop', emoji = DEFAULT_EMOJI, onProgress = () => {}, onWait = () => {} }) {
  const userId = from.id;
  const cfg = KINDS[kind];
  return queued(userId, async () => {
    const budget = Date.now() + SET_BUDGET_MS;
    const input = (data) => ({ sticker: new InputFile(data, 'sticker.tgs'), format: 'animated', emoji_list: [emoji] });
    for (let index = 1; index <= MAX_PACKS; index++) {
      const name = packName(userId, botUsername, index, kind);
      const title = packTitle(displayName(from), index, kind, botUsername);
      const existing = await getSet(api, name);
      if (existing && existing.stickers.length + files.length > cfg.max) continue;
      let ready = Boolean(existing);
      let failure = null;
      const added = [];
      for (const [i, data] of files.entries()) {
        try {
          await patient(() => ready
            ? api.addStickerToSet(userId, name, input(data))
            : api.createNewStickerSet(userId, name, title, [input(data)], { sticker_type: cfg.type }), { maxWait: LONG_WAIT_S, budget, onWait: (seconds) => onWait(seconds, added.length) });
          ready = true;
          added.push(i);
        } catch (error) {
          failure = failure || error;
          console.error(`To‘plam: ${i + 1}-stiker qo‘shilmadi:`, reasonOf(error));
          if (!(error instanceof GrammyError) || error.error_code !== 400 || (!ready && i + 1 >= MAX_CREATE_ATTEMPTS)) break;
        }
        onProgress(i + 1);
      }
      if (!added.length) throw failure;
      if (existing && existing.title !== title) await api.setStickerSetTitle(name, title).catch((error) => console.warn('Pack nomini yangilab bo‘lmadi:', error.message));
      const set = await api.getStickerSet(name);
      return { name, link: packLink(name, kind), title: set.title, count: set.stickers.length, max: cfg.max, fileId: (set.stickers.at(-added.length) || set.stickers.at(-1))?.file_id, created: !existing, kind, added, failure };
    }
    throw new Error(`Paketlar to‘lib qoldi (${MAX_PACKS} × ${cfg.max}).`);
  }, SET_BUDGET_MS + TASK_TIMEOUT_MS);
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

module.exports = { addEmoji, addStickers, limitNotice, waitText, LONG_WAIT_S, isSticker, findPack, packTitle, MAX_PER_PACK, KINDS };
