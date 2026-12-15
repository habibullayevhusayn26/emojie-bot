// HTTP server: Telegram Mini App (sayt) + uning API si + (Render'da) Telegram webhook.
//
//   GET  /               — "Bot ishlayapti" (Render health check)
//   GET  /app/           — Mini App (miniapp/index.html + miniapp.css/js, engine.js, logo, thumbs, templates)
//   POST /app/api/me     — foydalanuvchi profili: ismi, emoji to'plami, majburiy obuna holati
//   GET  /app/api/config — bot username (Telegram'dan tashqarida ochilganda havola uchun)
//   POST /app/api/emoji  — Mini App'dan emoji yaratish (Telegram initData imzosi tekshiriladi)
//   POST /app/api/<nom>  — qo'shimcha yo'nalishlar (routes): premium, to'plam, TGS/PNG yuborish (studio-api.js)
//   GET  /app/api/thumb  — emoji kichik rasmi (imzolangan havola, studio-api.js)
//   POST /telegram/<…>   — Telegram webhook (faqat webhook rejimida)
const http = require('http');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');

const ROOT = path.join(__dirname, '..');
// Faqat shu fayllar tashqariga beriladi — bot/.env va boshqa fayllar hech qachon.
// Kalit — URL dagi yo'l (/app/ dan keyin), qiymat — [loyihadagi fayl, turi].
const STATIC = new Map([
  ['index.html', ['miniapp/index.html', 'text/html; charset=utf-8']],
  ['miniapp.css', ['miniapp/miniapp.css', 'text/css; charset=utf-8']],
  ['miniapp.js', ['miniapp/miniapp.js', 'text/javascript; charset=utf-8']],
  ['engine.js', ['bot/engine.js', 'text/javascript; charset=utf-8']],
  ['logo.svg', ['logo.svg', 'image/svg+xml']]
]);
const TEMPLATE_JSON = /^templates\/[a-z0-9-]+\.json$/;
const THUMB = /^thumbs\/[a-z0-9-]+\.webp$/;
const MAX_BODY = 16 * 1024;
const INIT_DATA_MAX_AGE = 24 * 60 * 60; // soniya

// --- Telegram initData imzosini tekshirish (https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app)
function validateInitData(initData, token, maxAge = INIT_DATA_MAX_AGE) {
  if (typeof initData !== 'string' || !initData) return null;
  const params = new URLSearchParams(initData);
  const hash = params.get('hash');
  if (!hash || !/^[0-9a-f]{64}$/.test(hash)) return null;
  params.delete('hash');
  const dataCheckString = [...params.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([key, value]) => `${key}=${value}`)
    .join('\n');
  const secret = crypto.createHmac('sha256', 'WebAppData').update(token).digest();
  const expected = crypto.createHmac('sha256', secret).update(dataCheckString).digest();
  if (!crypto.timingSafeEqual(expected, Buffer.from(hash, 'hex'))) return null;
  const authDate = Number(params.get('auth_date'));
  if (!authDate || Date.now() / 1000 - authDate > maxAge) return null;
  try {
    const user = JSON.parse(params.get('user') || 'null');
    return user && Number.isInteger(user.id) ? user : null;
  } catch { return null; }
}

// --- Statik fayllar (xotirada, gzip bilan) ---
const fileCache = new Map();
function loadStatic(rel) {
  if (fileCache.has(rel)) return fileCache.get(rel);
  const [source, type] = STATIC.get(rel)
    || (TEMPLATE_JSON.test(rel) ? [rel, 'application/json; charset=utf-8'] : THUMB.test(rel) ? [rel, 'image/webp'] : []);
  if (!type) return null;
  const file = path.join(ROOT, source);
  if (!file.startsWith(ROOT + path.sep) || !fs.existsSync(file)) return null;
  const body = fs.readFileSync(file);
  const entry = { type, body, gzip: zlib.gzipSync(body, { level: 9 }) };
  fileCache.set(rel, entry);
  return entry;
}
function sendStatic(req, res, rel) {
  const entry = loadStatic(rel);
  if (!entry) return sendText(res, 404, 'Topilmadi');
  const gzip = /\bgzip\b/.test(req.headers['accept-encoding'] || '');
  res.writeHead(200, {
    'Content-Type': entry.type,
    'Cache-Control': /\.(html|css|js)$/.test(rel) ? 'no-cache' : 'public, max-age=86400',
    'X-Content-Type-Options': 'nosniff',
    ...(gzip ? { 'Content-Encoding': 'gzip', Vary: 'Accept-Encoding' } : {})
  });
  res.end(gzip ? entry.gzip : entry.body);
}
function sendText(res, status, text) {
  res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8' }).end(text);
}
function sendJson(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }).end(JSON.stringify(data));
}
function readJson(req, maxBody = MAX_BODY) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBody) { reject(new Error('too large')); req.destroy(); return; }
      chunks.push(chunk);
    });
    req.on('end', () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); } catch (error) { reject(error); } });
    req.on('error', reject);
  });
}

/**
 * @param token        BOT_TOKEN
 * @param createEmoji  async (user, body) => { status, body } — index.js dagi mantiq
 * @param getProfile   async (user) => { status, body } — Mini App ochilganda
 * @param config       () => object — ochiq sozlamalar (bot username)
 * @param webhook      { path, secret, process(update) } | null
 * @param routes       { [nom]: { handler: async (user, body) => { status, body }, maxBody?, cooldownMs? } } — POST /app/api/<nom>
 * @param getThumb     async (URLSearchParams) => { type, body } | null — GET /app/api/thumb
 */
function createServer({ token, createEmoji, getProfile = null, config = () => ({}), webhook = null, routes = {}, getThumb = null }) {
  const cooldown = new Map(); // userId -> oxirgi so'rov vaqti (spamdan himoya)

  return http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const pathname = decodeURIComponent(url.pathname);
    try {
      if (webhook && req.method === 'POST' && pathname === webhook.path) {
        // Telegram'ga DARHOL javob beramiz, update esa fonda ishlanadi.
        // Aks holda uzoq ish (emoji paket yaratish) paytida Telegram 10 soniyadan keyin
        // xuddi shu xabarni qayta-qayta yuboradi ("Yaratilmoqda..." takrorlanib ketadi).
        const header = req.headers['x-telegram-bot-api-secret-token'];
        if (header !== webhook.secret) return sendText(res, 401, 'secret');
        let update;
        try { update = await readJson(req, 2 * 1024 * 1024); } catch { return sendText(res, 400, 'bad update'); }
        sendText(res, 200, 'ok');
        webhook.process(update);
        return;
      }

      if (req.method === 'GET' && pathname === '/app/api/config') return sendJson(res, 200, { ok: true, ...config() });

      if (req.method === 'POST' && pathname === '/app/api/me' && getProfile) {
        let body;
        try { body = await readJson(req); } catch { return sendJson(res, 400, { ok: false, error: 'Noto‘g‘ri so‘rov.' }); }
        const user = validateInitData(body?.initData, token);
        if (!user) return sendJson(res, 401, { ok: false, error: 'Telegram orqali oching (imzo tasdiqlanmadi).' });
        const result = await getProfile(user, body);
        return sendJson(res, result.status, result.body);
      }

      if (req.method === 'POST' && pathname === '/app/api/emoji') {
        let body;
        try { body = await readJson(req); } catch { return sendJson(res, 400, { ok: false, error: 'Noto‘g‘ri so‘rov.' }); }
        const user = validateInitData(body?.initData, token);
        if (!user) return sendJson(res, 401, { ok: false, error: 'Telegram orqali oching (imzo tasdiqlanmadi).' });
        const last = cooldown.get(user.id) || 0;
        if (Date.now() - last < 2000) return sendJson(res, 429, { ok: false, error: 'Biroz kuting va qayta urinib ko‘ring.' });
        cooldown.set(user.id, Date.now());
        const result = await createEmoji(user, body);
        return sendJson(res, result.status, result.body);
      }

      const routeName = req.method === 'POST' && pathname.startsWith('/app/api/') ? pathname.slice('/app/api/'.length) : null;
      const route = routeName && Object.hasOwn(routes, routeName) ? routes[routeName] : null;
      if (route) {
        let body;
        try { body = await readJson(req, route.maxBody || MAX_BODY); } catch { return sendJson(res, 400, { ok: false, error: 'Noto‘g‘ri yoki juda katta so‘rov.' }); }
        const user = validateInitData(body?.initData, token);
        if (!user) return sendJson(res, 401, { ok: false, error: 'Telegram orqali oching (imzo tasdiqlanmadi).' });
        if (route.cooldownMs) {
          const key = `${routeName}:${user.id}`;
          if (Date.now() - (cooldown.get(key) || 0) < route.cooldownMs) return sendJson(res, 429, { ok: false, error: 'Biroz kuting va qayta urinib ko‘ring.' });
          cooldown.set(key, Date.now());
        }
        const result = await route.handler(user, body);
        return sendJson(res, result.status, result.body);
      }

      if (req.method === 'GET' && pathname === '/app/api/thumb' && getThumb) {
        const file = await getThumb(url.searchParams);
        if (!file) return sendText(res, 404, 'Topilmadi');
        res.writeHead(200, { 'Content-Type': file.type, 'Cache-Control': 'public, max-age=604800, immutable', 'X-Content-Type-Options': 'nosniff' });
        return res.end(file.body);
      }

      if (req.method !== 'GET' && req.method !== 'HEAD') return sendText(res, 405, 'Method not allowed');
      if (pathname === '/') return sendText(res, 200, 'Bot ishlayapti');
      if (pathname === '/app') { res.writeHead(301, { Location: '/app/' }).end(); return; }
      if (pathname === '/app/') return sendStatic(req, res, 'index.html');
      if (pathname.startsWith('/app/')) return sendStatic(req, res, pathname.slice('/app/'.length));
      return sendText(res, 404, 'Topilmadi');
    } catch (error) {
      console.error('HTTP xato:', error);
      if (!res.headersSent) sendJson(res, 500, { ok: false, error: 'Serverda xato. Keyinroq urinib ko‘ring.' });
    }
  });
}

module.exports = { createServer, validateInitData };
