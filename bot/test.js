// Tokensiz tekshiruv: har bir shablon uchun stiker yaratadi va test-output/ ga saqlaydi.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const core = require('./core');

const outDir = path.join(__dirname, 'test-output');
fs.mkdirSync(outDir, { recursive: true });

const cases = core.TEMPLATES.map((template) => ({
  templateId: template.id,
  text: template.wrappedTextTarget ? 'Salom dunyo\nQalaysan?' : 'Salom!',
  letter: 'S',
  firstName: 'Ali', lastName: 'Valiyev', number: '8600 1234 5678 9012'
}));

let failed = 0;
for (const input of cases) {
  for (const thickness of [0.5, 1.2]) {
    try {
      const data = core.generateSticker({ ...input, thickness });
      const json = JSON.parse(zlib.gunzipSync(data));
      if (json.w !== 512 || json.h !== 512) throw new Error(`o‘lcham ${json.w}x${json.h}`);
      fs.writeFileSync(path.join(outDir, `${input.templateId}-${thickness}.tgs`), data);
      console.log(`✓ ${input.templateId.padEnd(22)} ${thickness}  ${(data.byteLength / 1024).toFixed(1)} KB`);
    } catch (error) {
      failed++;
      console.log(`✗ ${input.templateId.padEnd(22)} ${thickness}  ${error.message}`);
    }
  }
}

// Noto'g'ri kiritishlar rad etilishi kerak
const bad = [
  ['husayn-original', 'Juda uzun matn bu yerda'],
  ['husayn-original', 'Emoji 😀'],
  ['wrapped-text', 'a\nb\nc']
];
for (const [id, text] of bad) {
  const ok = !core.validText(core.getTemplate(id), text);
  if (!ok) failed++;
  console.log(`${ok ? '✓' : '✗'} rad etildi: ${JSON.stringify(text)}`);
}

console.log(failed ? `\n${failed} ta xato` : `\nHammasi o‘tdi. Fayllar: ${outDir}`);
process.exit(failed ? 1 : 0);
