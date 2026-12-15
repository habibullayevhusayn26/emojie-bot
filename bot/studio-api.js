// Studio (Mini App) API: premium va "Emoji yuklab olish" (TGS + PNG).
//
// Telegram Premium'i yo'q foydalanuvchi chatga custom emoji yubora olmaydi — Studio'da esa emoji to'plam havolasini
// (t.me/addemoji/... yoki t.me/addstickers/...) qo'yib, istalgan emojini tanlaydi. PNG ni Studio o'zi chizadi
// (lottie → canvas), server esa asl faylni (TGS/WEBM/WEBP) va PNG ni bot orqali chatga yuboradi.
//
// Yo'nalishlar (POST /app/api/<nom>, Telegram initData imzosi webapp.js da tekshiriladi):
//   premium          — holat: premium, narx, muddat
//   premium/buy      — to'lov hisobi (noyob summa, karta)
//   premium/check    — hisob holati (userbot @CardXabarBot ni qayta o'qiydi)
//   premium/ask      — 1 daqiqada topilmasa: adminga so'rov
//   pack             — to'plamdagi emojilar ro'yxati ({ link } yoki { mine: true })
//   sticker          — bitta emoji: lottie JSON (TGS) yoki fayl (base64) — ko'rinish va PNG uchun
//   sticker/send     — premium: asl fayl + PNG chatga
// GET /app/api/thumb?f=<file_id>&s=<imzo> — kichik rasm (imzo faqat server bergan havolalarga ruxsat beradi).
const crypto = require('crypto');
const zlib = require('zlib');
const { InputFile, GrammyError } = require('grammy');

const SET_TTL = 30 * 1000;               // to'plam ro'yxati keshi
const FILE_CACHE_MAX = 300;               // xotirada saqlanadigan fayllar soni
const MAX_FILE = 2 * 1024 * 1024;         // emoji fayli (TGS ~64 KB, WEBM ~256 KB)
const MAX_PNG = 3 * 1024 * 1024;          // Studio chizgan PNG
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const TYPES = { webp: 'image/webp', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', tgs: 'application/x-tgsticker', webm: 'video/webm' };
const ok = (body) => ({ status: 200, body: { ok: true, ...body } });
const fail = (status, error, extra = {}) => ({ status, body: { ok: false, error, ...extra } });

/** "https://t.me/addemoji/Name", "t.me/addstickers/Name", "tg://addemoji?set=Name", "Name" -> "Name" */
function setNameFrom(input) {
  const text = String(input || '').trim();
  const m = text.match(/(?:addemoji|addstickers)[/?](?:set=)?([A-Za-z0-9_]{1,64})/i) || text.match(/^@?([A-Za-z0-9_]{1,64})$/);
  return m ? m[1] : null;
}
const kindOf = (sticker) => (sticker.is_animated ? 'tgs' : sticker.is_video ? 'webm' : 'webp');
const keyOf = (sticker) => sticker.custom_emoji_id || sticker.file_unique_id;

/**
 * @param api        bot.api
 * @param token      BOT_TOKEN (fayllarni yuklab olish va thumb havolalarini imzolash uchun)
 * @param store, premium, isAdmin, emojiPack, botUsername: () => string, subscription
 */
function createStudioApi({ api, token, store, premium, isAdmin, emojiPack, botUsername, subscription }) {
  const sign = (fileId) => crypto.createHmac('sha256', token).update(`thumb:${fileId}`).digest('hex').slice(0, 24);

  // --- Telegram fayllari (keshlangan) ---
  const files = new Map(); // file_id -> Promise<Buffer>
  function download(fileId) {
    if (!files.has(fileId)) {
      const task = (async () => {
        const file = await api.getFile(fileId);
        if (file.file_size && file.file_size > MAX_FILE) throw new Error('Fayl juda katta.');
        const res = await fetch(`https://api.telegram.org/file/bot${token}/${file.file_path}`);
        if (!res.ok) throw new Error(`Faylni yuklab bo‘lmadi (${res.status})`);
        return { body: Buffer.from(await res.arrayBuffer()), path: file.file_path };
      })();
      task.catch(() => files.delete(fileId));
      files.set(fileId, task);
      if (files.size > FILE_CACHE_MAX) files.delete(files.keys().next().value);
    }
    return files.get(fileId);
  }
  const sets = new Map(); // nom -> { at, promise }
  function getSet(name) {
    const cached = sets.get(name);
    if (cached && Date.now() - cached.at < SET_TTL) return cached.promise;
    const promise = api.getStickerSet(name);
    promise.catch(() => sets.delete(name));
    sets.set(name, { at: Date.now(), promise });
    return promise;
  }
  async function findSticker(setName, key) {
    const name = setNameFrom(setName);
    if (!name || typeof key !== 'string' || !key) return null;
    let set = await getSet(name).catch(() => null);
    let sticker = set?.stickers.find((s) => keyOf(s) === key);
    if (!sticker && set) {
      // Yangi qo'shilgan emoji keshdagi ro'yxatda bo'lmasligi mumkin — bir marta yangilab ko'ramiz.
      sets.delete(name);
      set = await getSet(name).catch(() => null);
      sticker = set?.stickers.find((s) => keyOf(s) === key);
    }
    return sticker ? { set, sticker } : null;
  }

  // Bloklangan foydalanuvchi va majburiy obuna — botdagi kabi.
  async function guard(user) {
    const dbUser = await store.touchUser(user).catch(() => null);
    if (dbUser?.banned && !isAdmin(user.id)) return fail(403, 'Siz botdan foydalanishdan bloklangansiz.');
    const missing = await subscription.listMissing(api, user.id);
    if (missing.length) return fail(403, 'Avval kanallarga obuna bo‘ling.', { reason: 'subscribe', subscribe: missing });
    return null;
  }

  const routes = {
    // ------------------------------------------------ Premium
    premium: { handler: async (user) => (await guard(user)) || ok(await premium.appStatus(user.id)) },
    'premium/buy': {
      cooldownMs: 1500,
      handler: async (user) => {
        const blocked = await guard(user);
        if (blocked) return blocked;
        const { invoice, error } = await premium.appBuy(user.id);
        return error ? fail(400, error) : ok({ invoice });
      }
    },
    'premium/check': {
      cooldownMs: 2500,
      handler: async (user, body) => {
        const result = await premium.appCheck(user.id, body?.id);
        return result ? ok(result) : fail(404, 'Hisob topilmadi.');
      }
    },
    'premium/ask': {
      cooldownMs: 3000,
      handler: async (user, body) => {
        const result = await premium.appAsk(user, body?.id);
        return result.error ? fail(400, result.error) : ok({});
      }
    },

    // ------------------------------------------------ Emoji yuklab olish
    pack: {
      cooldownMs: 800,
      handler: async (user, body) => {
        const blocked = await guard(user);
        if (blocked) return blocked;
        let name;
        if (body?.mine) {
          const own = await emojiPack.findPack(api, { userId: user.id, botUsername: botUsername() }).catch(() => null);
          if (!own) return fail(404, 'Sizda hali emoji to‘plam yo‘q. Avval emoji yarating.');
          name = own.name;
        } else {
          name = setNameFrom(body?.link);
          if (!name) return fail(400, 'Havola noto‘g‘ri. Masalan: t.me/addemoji/NomiBor');
        }
        let set;
        try { set = await getSet(name); }
        catch (error) {
          return fail(404, error instanceof GrammyError && /STICKERSET_INVALID|not found/i.test(error.description)
            ? 'Bunday emoji to‘plam topilmadi.' : 'To‘plamni olib bo‘lmadi. Keyinroq urinib ko‘ring.');
        }
        const items = set.stickers.map((s) => {
          const thumb = s.thumbnail?.file_id;
          return { key: keyOf(s), kind: kindOf(s), emoji: s.emoji || '', thumb: thumb ? `api/thumb?f=${encodeURIComponent(thumb)}&s=${sign(thumb)}` : null };
        });
        return ok({ name: set.name, title: set.title, type: set.sticker_type, link: `https://t.me/${set.sticker_type === 'custom_emoji' ? 'addemoji' : 'addstickers'}/${set.name}`, items });
      }
    },
    sticker: {
      handler: async (user, body) => {
        const found = await findSticker(body?.set, body?.key);
        if (!found) return fail(404, 'Emoji topilmadi.');
        const kind = kindOf(found.sticker);
        try {
          const { body: data } = await download(found.sticker.file_id);
          if (kind === 'tgs') return ok({ kind, animation: JSON.parse(zlib.gunzipSync(data).toString('utf8')) });
          return ok({ kind, base64: data.toString('base64'), type: TYPES[kind] });
        } catch (error) {
          console.error('Studio: emojini yuklab bo‘lmadi:', error.description || error.message);
          return fail(500, 'Emojini yuklab bo‘lmadi. Keyinroq urinib ko‘ring.');
        }
      }
    },
    'sticker/send': {
      maxBody: Math.ceil(MAX_PNG * 1.4) + 4096, // base64
      cooldownMs: 2500,
      handler: async (user, body) => {
        const blocked = await guard(user);
        if (blocked) return blocked;
        if (!(await premium.isPremium(user.id))) return fail(402, 'TGS va PNG — faqat Premium uchun.', { reason: 'premium' });
        const found = await findSticker(body?.set, body?.key);
        if (!found) return fail(404, 'Emoji topilmadi.');
        const match = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(String(body?.png || ''));
        const png = match ? Buffer.from(match[1], 'base64') : null;
        if (png && (png.length > MAX_PNG || !png.subarray(0, 8).equals(PNG_SIGNATURE))) return fail(400, 'PNG noto‘g‘ri.');

        const kind = kindOf(found.sticker);
        const base = `${found.sticker.custom_emoji_id ? 'emoji' : 'sticker'}_${keyOf(found.sticker)}`;
        try {
          const { body: data } = await download(found.sticker.file_id);
          const note = kind === 'tgs' ? '' : `\n<i>Bu ${kind === 'webm' ? 'video' : 'rasm'} emoji — .${kind} fayl.</i>`;
          // disable_content_type_detection — fayllar stiker/rasmga aylanmasdan, hujjat bo'lib borsin.
          await api.sendDocument(user.id, new InputFile(data, `${base}.${kind}`), {
            parse_mode: 'HTML', caption: `📥 <b>${base}.${kind}</b>${note}`, disable_content_type_detection: true
          });
          if (png) {
            await api.sendDocument(user.id, new InputFile(png, `${base}.png`), {
              parse_mode: 'HTML', caption: `🖼 <b>${base}.png</b>`, disable_content_type_detection: true
            });
          }
        } catch (error) {
          console.error('Studio: faylni yuborib bo‘lmadi:', error.description || error.message);
          if (error instanceof GrammyError && error.error_code === 403) return fail(403, 'Avval botga /start yuboring — fayllar o‘sha yerga keladi.');
          return fail(500, 'Faylni yuborib bo‘lmadi. Keyinroq urinib ko‘ring.');
        }
        return ok({ sent: png ? 2 : 1 });
      }
    }
  };

  /** GET /app/api/thumb — faqat server imzolagan file_id lar. */
  async function getThumb(params) {
    const fileId = params.get('f') || '';
    const signature = params.get('s') || '';
    if (!fileId || !/^[0-9a-f]{24}$/.test(signature) || !crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(sign(fileId)))) return null;
    try {
      const { body, path } = await download(fileId);
      const ext = (path.split('.').pop() || '').toLowerCase();
      return { type: TYPES[ext] || 'application/octet-stream', body };
    } catch { return null; }
  }

  return { routes, getThumb };
}

module.exports = { createStudioApi, setNameFrom };
