const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFile } = require('child_process');
const sharp = require('sharp');

const DEFAULT_SIZE = 100;
const STICKER_SIZE = 512;
const MAX_INPUT = 20 * 1024 * 1024;
const VIDEO_SECONDS = 2.9;
const VIDEO_MAX_BYTES = 256 * 1024;
const VIDEO_FPS = 30;
const SHAPES = {
  circle: { label: '⭕ Doira', radius: 50 },
  round: { label: '▢ Yumaloq', radius: 22 },
  square: { label: '⬛ Kvadrat', radius: 0 },
  original: { label: '🖼 Asl ko‘rinish', radius: 0, stickerOnly: true }
};
const radiusFor = (shape, size) => Math.round(((SHAPES[shape] || SHAPES.circle).radius * size) / DEFAULT_SIZE);
const removeBgKey = () => process.env.REMOVE_BG_API_KEY || '';

async function downloadFile(api, token, fileId) {
  const file = await api.getFile(fileId);
  if (file.file_size && file.file_size > MAX_INPUT) throw new Error('Fayl juda katta (20 MB gacha).');
  const res = await fetch(`https://api.telegram.org/file/bot${token}/${file.file_path}`);
  if (!res.ok) throw new Error(`Faylni yuklab bo‘lmadi (${res.status})`);
  return Buffer.from(await res.arrayBuffer());
}

async function removeBackground(buffer) {
  const form = new FormData();
  form.append('image_file', new Blob([buffer]), 'photo.jpg');
  form.append('size', 'preview');
  const res = await fetch('https://api.remove.bg/v1.0/removebg', { method: 'POST', headers: { 'X-Api-Key': removeBgKey() }, body: form });
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    console.error('remove.bg xatosi:', res.status, detail.slice(0, 200));
    throw new Error(res.status === 402 ? 'Fonni olib tashlash limiti tugagan. Boshqa shaklni tanlang.' : 'Fonni olib tashlab bo‘lmadi. Boshqa shaklni tanlang.');
  }
  return Buffer.from(await res.arrayBuffer());
}

async function makePhotoEmoji(buffer, shape, { size: SIZE = DEFAULT_SIZE } = {}) {
  if (shape === 'original') {
    return sharp(buffer).rotate().resize(SIZE, SIZE, { fit: 'inside' }).webp({ quality: 92 }).toBuffer();
  }
  if (shape === 'cutout') {
    const cut = await removeBackground(buffer);
    return sharp(cut).trim().resize(SIZE, SIZE, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).webp({ quality: 92 }).toBuffer();
  }
  const radius = radiusFor(shape, SIZE);
  const square = await sharp(buffer).rotate().resize(SIZE, SIZE, { fit: 'cover', position: sharp.strategy.attention }).ensureAlpha().png().toBuffer();
  if (!radius) return sharp(square).webp({ quality: 92 }).toBuffer();
  const mask = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}"><rect width="${SIZE}" height="${SIZE}" rx="${radius}" ry="${radius}"/></svg>`);
  return sharp(square).composite([{ input: mask, blend: 'dest-in' }]).webp({ quality: 92 }).toBuffer();
}

const ffmpegPath = (() => {
  try { const p = require('ffmpeg-static'); if (p && fs.existsSync(p)) return p; } catch { }
  return process.env.FFMPEG_PATH || null;
})();
const videoSupported = () => Boolean(ffmpegPath);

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
function maskPng(radius, SIZE) {
  return sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}"><rect width="${SIZE}" height="${SIZE}" fill="#000"/><rect width="${SIZE}" height="${SIZE}" rx="${radius}" ry="${radius}" fill="#fff"/></svg>`)).png().toBuffer();
}
async function makeVideoEmoji(buffer, shape, { size: SIZE = DEFAULT_SIZE } = {}) {
  if (!ffmpegPath) throw new Error('GIF/video → emoji hozircha mavjud emas.');
  const radius = radiusFor(shape, SIZE);
  const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'vemoji-'));
  try {
    const input = path.join(dir, 'input'), mask = path.join(dir, 'mask.png'), output = path.join(dir, 'emoji.webm');
    await fs.promises.writeFile(input, buffer);
    await fs.promises.writeFile(mask, await maskPng(radius, SIZE));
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

function shapeButtons({ video = false, sticker = false } = {}) {
  const buttons = Object.entries(SHAPES).filter(([, s]) => sticker || !s.stickerOnly).map(([id, s]) => ({ text: s.label, callback_data: `photo:${id}`, style: 'primary' }));
  const rows = buttons.length > 3 ? [buttons.slice(0, 3), buttons.slice(3)] : [buttons];
  if (!video && removeBgKey()) rows.push([{ text: '🪄 Fonsiz (fonni olib tashlash)', callback_data: 'photo:cutout', style: 'success' }]);
  rows.push([{ text: '✖️ Bekor qilish', callback_data: 'photo:cancel', style: 'danger' }]);
  return rows;
}

module.exports = { STICKER_SIZE, makePhotoEmoji, makeVideoEmoji, videoSupported, downloadFile, shapeButtons, SHAPES, removeBgKey, MAX_INPUT };
