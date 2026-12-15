// Rasm / GIF / video → emoji (bepul): foydalanuvchi yuborgan mediani custom emojiga aylantirib, shaxsiy to'plamiga qo'shadi.
//   rasm        → 100×100 WEBP (statik emoji, sharp)
//   GIF / video → 100×100 WEBM VP9, ≤3 s, ≤30 fps, ovozsiz, ≤256 KB (video emoji, ffmpeg-static)
//   Stiker rejimi: o'sha jarayon, lekin 512 px (Telegram: stikerning bir tomoni aynan 512).
//
// Shakllar: ⭕ doira, ▢ yumaloq kvadrat, ⬛ kvadrat — va (REMOVE_BG_API_KEY bo'lsa) 🪄 fonsiz.
// Fonni olib tashlash remove.bg xizmati orqali (https://www.remove.bg/api — kalit .env dagi REMOVE_BG_API_KEY).
// Diqqat: "fonsiz" tanlansa, rasm remove.bg serveriga yuboriladi. Kalit bo'lmasa — bu tugma ko'rinmaydi.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFile } = require('child_process');
const sharp = require('sharp');

const DEFAULT_SIZE = 100;                 // Telegram: statik custom emoji — aynan 100×100
const STICKER_SIZE = 512;                 // Telegram: oddiy stikerning bir tomoni aynan 512
const MAX_INPUT = 20 * 1024 * 1024;       // Bot API getFile limiti — 20 MB
const VIDEO_SECONDS = 2.9;                 // Telegram: video emoji ≤ 3 s
const VIDEO_MAX_BYTES = 256 * 1024;       // Telegram: video emoji ≤ 256 KB
const VIDEO_FPS = 30;
const SHAPES = {
  circle: { label: '⭕ Doira', radius: 50 },
  round: { label: '▢ Yumaloq', radius: 22 },
  square: { label: '⬛ Kvadrat', radius: 0 },
  original: { label: '🖼 Asl ko‘rinish', radius: 0, stickerOnly: true } // kesilmaydi — faqat stikerlar uchun
};
// Burchak radiusi 100 px uchun berilgan — boshqa o'lchamda proporsional.
const radiusFor = (shape, size) => Math.round(((SHAPES[shape] || SHAPES.circle).radius * size) / DEFAULT_SIZE);
const removeBgKey = () => process.env.REMOVE_BG_API_KEY || '';

async function downloadFile(api, token, fileId) {
  const file = await api.getFile(fileId);
  if (file.file_size && file.file_size > MAX_INPUT) throw new Error('Fayl juda katta (20 MB gacha).');
  const res = await fetch(`https://api.telegram.org/file/bot${token}/${file.file_path}`);
  if (!res.ok) throw new Error(`Faylni yuklab bo‘lmadi (${res.status})`);
  return Buffer.from(await res.arrayBuffer());
}

/** remove.bg: fonni olib tashlaydi (shaffof PNG). */
async function removeBackground(buffer) {
  const form = new FormData();
  form.append('image_file', new Blob([buffer]), 'photo.jpg');
  form.append('size', 'preview'); // 0.25 MP — 100×100 emoji uchun yetarli (va arzon)
  const res = await fetch('https://api.remove.bg/v1.0/removebg', { method: 'POST', headers: { 'X-Api-Key': removeBgKey() }, body: form });
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    console.error('remove.bg xatosi:', res.status, detail.slice(0, 200));
    throw new Error(res.status === 402 ? 'Fonni olib tashlash limiti tugagan. Boshqa shaklni tanlang.' : 'Fonni olib tashlab bo‘lmadi. Boshqa shaklni tanlang.');
  }
  return Buffer.from(await res.arrayBuffer());
}

/**
 * Rasm -> 100×100 WEBP (shaffof burchaklar bilan).
 * shape: circle | round | square | cutout (fonsiz — rasm butunligicha, markazda)
 */
async function makePhotoEmoji(buffer, shape, { size: SIZE = DEFAULT_SIZE } = {}) {
  if (shape === 'original') {
    return sharp(buffer).rotate().resize(SIZE, SIZE, { fit: 'inside' }).webp({ quality: 92 }).toBuffer();
  }
  if (shape === 'cutout') {
    const cut = await removeBackground(buffer);
    return sharp(cut).trim().resize(SIZE, SIZE, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).webp({ quality: 92 }).toBuffer();
  }
  const radius = radiusFor(shape, SIZE);
  // "attention" — rasmning eng qiziq joyi (yuz va h.k.) markazda qoladi.
  const square = await sharp(buffer).rotate().resize(SIZE, SIZE, { fit: 'cover', position: sharp.strategy.attention }).ensureAlpha().png().toBuffer();
  if (!radius) return sharp(square).webp({ quality: 92 }).toBuffer();
  const mask = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}"><rect width="${SIZE}" height="${SIZE}" rx="${radius}" ry="${radius}"/></svg>`);
  return sharp(square).composite([{ input: mask, blend: 'dest-in' }]).webp({ quality: 92 }).toBuffer();
}

// ---------------------------------------------------------------- GIF / video → video emoji (WEBM)
const ffmpegPath = (() => {
  try { const p = require('ffmpeg-static'); if (p && fs.existsSync(p)) return p; } catch { /* o'rnatilmagan */ }
  return process.env.FFMPEG_PATH || null;
})();
const videoSupported = () => Boolean(ffmpegPath);

// Bir vaqtda ko'pi bilan 2 ta ffmpeg (bepul serverni ortiqcha yuklamaslik uchun).
const MAX_JOBS = 2;
let running = 0;
const waiting = [];
async function withSlot(task) {
  if (running >= MAX_JOBS) await new Promise((resolve) => waiting.push(resolve));
  running++;
  try { return await task(); } finally { running--; waiting.shift()?.(); }
}
function runFfmpeg(args) {
  return new Promise((resolve, reject) => {
    execFile(ffmpegPath, args, { timeout: 90 * 1000, maxBuffer: 4 * 1024 * 1024 }, (error, _stdout, stderr) => {
      if (error) { console.error('ffmpeg xatosi:', String(stderr || error.message).slice(-400)); reject(new Error('Videoni emojiga aylantirib bo‘lmadi. Boshqa fayl yuboring.')); }
      else resolve();
    });
  });
}
/** Shakl niqobi: oq — ko'rinadigan joy, qora — shaffof (ffmpeg alphamerge uchun). */
function maskPng(radius, SIZE) {
  return sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}"><rect width="${SIZE}" height="${SIZE}" fill="#000"/><rect width="${SIZE}" height="${SIZE}" rx="${radius}" ry="${radius}" fill="#fff"/></svg>`)).png().toBuffer();
}
/**
 * GIF / video → 100×100 WEBM (VP9, shaffof burchaklar). Markazdan kvadrat kesiladi, birinchi ~3 soniya olinadi.
 * Hajm 256 KB dan oshsa — sifat pasaytirilib qayta kodlanadi.
 */
async function makeVideoEmoji(buffer, shape, { size: SIZE = DEFAULT_SIZE } = {}) {
  if (!ffmpegPath) throw new Error('GIF/video → emoji hozircha mavjud emas.');
  const radius = radiusFor(shape, SIZE);
  const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'vemoji-'));
  try {
    const input = path.join(dir, 'input'), mask = path.join(dir, 'mask.png'), output = path.join(dir, 'emoji.webm');
    await fs.promises.writeFile(input, buffer);
    await fs.promises.writeFile(mask, await maskPng(radius, SIZE));
    // original — kesilmaydi: uzun tomoni SIZE ga, qisqasi proporsional (juft son).
    const fit = shape === 'original'
      ? `scale='if(gte(iw,ih),${SIZE},-2)':'if(gte(iw,ih),-2,${SIZE})'`
      : `scale=${SIZE}:${SIZE}:force_original_aspect_ratio=increase,crop=${SIZE}:${SIZE}`;
    const video = `[0:v]fps=${VIDEO_FPS},${fit},setsar=1,format=yuva420p`;
    const filter = radius
      ? `${video}[v];[1:v]format=gray,scale=${SIZE}:${SIZE}[m];[v][m]alphamerge,format=yuva420p[out]`
      : `${video}[out]`;
    return await withSlot(async () => {
      for (const crf of [32, 40, 48, 56, 63]) {
        await runFfmpeg([
          '-y', '-hide_banner', '-loglevel', 'error', '-t', String(VIDEO_SECONDS + 0.5), '-i', input,
          ...(radius ? ['-loop', '1', '-i', mask] : []),
          '-filter_complex', filter, '-map', '[out]', '-t', String(VIDEO_SECONDS), '-an',
          '-c:v', 'libvpx-vp9', '-pix_fmt', 'yuva420p', '-b:v', '0', '-crf', String(crf),
          '-deadline', 'good', '-cpu-used', '4', '-row-mt', '1', '-auto-alt-ref', '0', output
        ]);
        const data = await fs.promises.readFile(output);
        if (data.length <= VIDEO_MAX_BYTES) return data;
      }
      throw new Error('Video juda murakkab — emoji 256 KB dan oshib ketdi. Qisqaroq yoki oddiyroq video yuboring.');
    });
  } finally {
    fs.promises.rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

/** Tanlash tugmalari (fonsiz — faqat rasm uchun va kalit bo'lsa). */
function shapeButtons({ video = false, sticker = false } = {}) {
  const buttons = Object.entries(SHAPES).filter(([, s]) => sticker || !s.stickerOnly).map(([id, s]) => ({ text: s.label, callback_data: `photo:${id}`, style: 'primary' }));
  const rows = buttons.length > 3 ? [buttons.slice(0, 3), buttons.slice(3)] : [buttons];
  if (!video && removeBgKey()) rows.push([{ text: '🪄 Fonsiz (fonni olib tashlash)', callback_data: 'photo:cutout', style: 'success' }]);
  rows.push([{ text: '✖️ Bekor qilish', callback_data: 'photo:cancel', style: 'danger' }]);
  return rows;
}

module.exports = { STICKER_SIZE, makePhotoEmoji, makeVideoEmoji, videoSupported, downloadFile, shapeButtons, SHAPES, removeBgKey, MAX_INPUT };
