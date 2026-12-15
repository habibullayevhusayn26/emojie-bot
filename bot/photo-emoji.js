// Rasmdan emoji (Premium): foydalanuvchi rasm yuboradi — bot uni 100×100 WEBP custom emojiga aylantirib,
// shaxsiy emoji to'plamiga qo'shadi.
//
// Shakllar: ⭕ doira, ▢ yumaloq kvadrat, ⬛ kvadrat — va (REMOVE_BG_API_KEY bo'lsa) 🪄 fonsiz.
// Fonni olib tashlash remove.bg xizmati orqali (https://www.remove.bg/api — kalit .env dagi REMOVE_BG_API_KEY).
// Diqqat: "fonsiz" tanlansa, rasm remove.bg serveriga yuboriladi. Kalit bo'lmasa — bu tugma ko'rinmaydi.
const sharp = require('sharp');

const SIZE = 100;                         // Telegram: statik custom emoji — aynan 100×100
const MAX_INPUT = 15 * 1024 * 1024;       // yuklab olinadigan rasm hajmi
const SHAPES = {
  circle: { label: '⭕ Doira', radius: SIZE / 2 },
  round: { label: '▢ Yumaloq', radius: 22 },
  square: { label: '⬛ Kvadrat', radius: 0 }
};
const removeBgKey = () => process.env.REMOVE_BG_API_KEY || '';

async function downloadFile(api, token, fileId) {
  const file = await api.getFile(fileId);
  if (file.file_size && file.file_size > MAX_INPUT) throw new Error('Rasm juda katta (15 MB gacha).');
  const res = await fetch(`https://api.telegram.org/file/bot${token}/${file.file_path}`);
  if (!res.ok) throw new Error(`Rasmni yuklab bo‘lmadi (${res.status})`);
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
async function makePhotoEmoji(buffer, shape) {
  if (shape === 'cutout') {
    const cut = await removeBackground(buffer);
    return sharp(cut).trim().resize(SIZE, SIZE, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).webp({ quality: 92 }).toBuffer();
  }
  const { radius } = SHAPES[shape] || SHAPES.circle;
  // "attention" — rasmning eng qiziq joyi (yuz va h.k.) markazda qoladi.
  const square = await sharp(buffer).rotate().resize(SIZE, SIZE, { fit: 'cover', position: sharp.strategy.attention }).ensureAlpha().png().toBuffer();
  if (!radius) return sharp(square).webp({ quality: 92 }).toBuffer();
  const mask = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}"><rect width="${SIZE}" height="${SIZE}" rx="${radius}" ry="${radius}"/></svg>`);
  return sharp(square).composite([{ input: mask, blend: 'dest-in' }]).webp({ quality: 92 }).toBuffer();
}

/** Tanlash tugmalari (fonsiz — faqat kalit bo'lsa). */
function shapeButtons() {
  const buttons = Object.entries(SHAPES).map(([id, s]) => ({ text: s.label, callback_data: `photo:${id}`, style: 'primary' }));
  const rows = [buttons];
  if (removeBgKey()) rows.push([{ text: '🪄 Fonsiz (fonni olib tashlash)', callback_data: 'photo:cutout', style: 'success' }]);
  rows.push([{ text: '✖️ Bekor qilish', callback_data: 'photo:cancel', style: 'danger' }]);
  return rows;
}

module.exports = { makePhotoEmoji, downloadFile, shapeButtons, SHAPES, removeBgKey };
