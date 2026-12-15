// Bot uchun emoji yaratish: engine.js (umumiy mantiq) + fayldan yuklash + gzip.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const engine = require('./engine');

const TEMPLATES_DIR = path.join(__dirname, '..', 'templates');
const fileCache = new Map();
function loadFile(file) {
  if (!fileCache.has(file)) fileCache.set(file, JSON.parse(fs.readFileSync(path.join(TEMPLATES_DIR, file), 'utf8')));
  return fileCache.get(file);
}
engine.useGlyphs(loadFile('glyphs.json'));

/**
 * Stiker yaratadi va gzip qilingan .tgs Buffer qaytaradi.
 * input: { templateId, text, letter, firstName, lastName, number, thickness, palette?, watermark? }
 *   watermark — emoji pastidagi kichik yozuv (bepul foydalanuvchilar uchun, masalan "@emojieee_bot")
 */
function generateSticker(input) {
  const template = engine.getTemplate(input.templateId);
  if (!template) throw new Error('Shablon topilmadi.');
  const options = {
    text: input.text ?? engine.DEFAULT_TEXT,
    letter: input.letter ?? '',
    firstName: input.firstName ?? '',
    lastName: input.lastName ?? '',
    number: input.number ?? '',
    thickness: input.thickness ?? engine.MAX_THICKNESS,
    textSize: engine.TEXT_SIZES.includes(Number(input.textSize)) ? Number(input.textSize) : 1
  };
  if (!engine.THICKNESSES.includes(options.thickness.toFixed(1))) throw new Error('Qalinlik 0.5 dan 1.2 gacha bo‘lishi kerak.');
  const animation = structuredClone(loadFile(template.file));
  // Rangli shablonlarda foydalanuvchi o'z ranglarini berishi mumkin (Mini App); aks holda shablon ranglari.
  if (template.colorPalette) engine.applyPalette(animation, engine.validPalette(input.palette) ? input.palette : template.colorPalette);
  engine.replaceText(animation, template, options);
  if (template.customColors && engine.validColors(input.colors)) engine.recolor(animation, input.colors);
  // Adaptiv emojilarda suv belgisi yo'q (bepul foydalanuvchilarda ham).
  if (input.watermark && !template.adaptive) engine.addWatermark(animation, input.watermark);
  const data = zlib.gzipSync(JSON.stringify(animation), { level: 9 });
  if (data.byteLength > engine.MAX_BYTES) throw new Error(`Stiker hajmi ${(data.byteLength / 1024).toFixed(1)} KB — Telegram limiti 64 KB. Qisqaroq matn yozing.`);
  return data;
}

module.exports = { ...engine, generateSticker };
