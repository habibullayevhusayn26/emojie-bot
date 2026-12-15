// templates/*.json fayllarini bitta templates/data.js ga yig'adi.
// Shunda sayt Live Serversiz (file:// orqali) ham ishlaydi.
// JSON fayllarni o'zgartirgandan keyin qayta ishga tushiring:  node build-data.js
const fs = require('fs');
const path = require('path');

const dir = path.join(__dirname, 'templates');
const files = fs.readdirSync(dir).filter((name) => name.endsWith('.json')).sort();

let out = '// Avtomatik yaratilgan fayl — qo\'lda tahrirlamang. Yangilash: node build-data.js\n';
out += 'window.EMBEDDED_DATA = {\n';
for (const name of files) {
  const json = JSON.stringify(JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8')));
  out += `  ${JSON.stringify('templates/' + name)}: ${json},\n`;
}
out += '};\n';

fs.writeFileSync(path.join(dir, 'data.js'), out);
console.log(`templates/data.js yaratildi (${files.length} ta fayl, ${(out.length / 1024 / 1024).toFixed(2)} MB)`);
