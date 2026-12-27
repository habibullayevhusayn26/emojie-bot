// Bot ikonkalarini (bot/assets/icons/*.png, 100×100) yaratadi. Ro'yxat — bot/icon-list.js.
// Belgilar @phosphor-icons/core (MIT) paketidan olinadi, u loyihaga o'rnatilmaydi:
//   npm pack @phosphor-icons/core  → ochib:  ICONS_DIR=.../package/assets node build-icons.js
const fs = require('fs');
const path = require('path');
const sharp = require('./bot/node_modules/sharp');
const icons = require('./bot/icon-list');

const source = process.env.ICONS_DIR;
if (!source) throw new Error('ICONS_DIR kerak: @phosphor-icons/core paketidagi assets papkasi.');
const OUT = path.join(__dirname, 'bot', 'assets', 'icons');
const COLORS = {
  blue: ['#3fa0ff', '#0a63f5'], green: ['#4fdc7c', '#16a94a'], red: ['#ff7468', '#ec2a33'], orange: ['#ffb84a', '#f57c00'], yellow: ['#ffd84d', '#eda200'],
  purple: ['#c88bff', '#8a3df0'], indigo: ['#8d8bff', '#4c43e0'], teal: ['#3fe0cc', '#0ba596'], cyan: ['#5fd0fb', '#1294dc'], pink: ['#ff83bd', '#ee2a7b'],
  gray: ['#b3b8c2', '#767d8a'], dark: ['#5b6275', '#262b38']
};
// To'ldirilgan ko'rinishida katak ichida turadigan belgilar — qalin chiziqli variantda.
const BOLD = new Set(['check', 'x', 'plus', 'minus', 'hash', 'text-aa', 'text-t', 'link', 'infinity', 'waves', 'code']);
const SIZE = 100, INSET = 3, RADIUS = 27, BOX = SIZE - INSET * 2;

function svg({ glyph, color }) {
  const [top, bottom] = COLORS[color];
  const style = BOLD.has(glyph) ? 'bold' : 'fill';
  const shape = fs.readFileSync(path.join(source, style, `${glyph}-${style}.svg`), 'utf8').replace(/^[\s\S]*?<svg[^>]*>|<\/svg>\s*$/g, '');
  const rect = (inset, extra) => `<rect x="${INSET + inset}" y="${INSET + inset}" width="${BOX - inset * 2}" height="${BOX - inset * 2}" rx="${RADIUS - inset}" ${extra}/>`;
  const symbol = (dy, fill, opacity) => `<g transform="translate(18 ${18 + dy}) scale(.25)" fill="${fill}" opacity="${opacity}">${shape}</g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}"><defs>
    <linearGradient id="b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${top}"/><stop offset="1" stop-color="${bottom}"/></linearGradient>
    <linearGradient id="r" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset=".38" stop-color="#fff" stop-opacity=".12"/><stop offset=".66" stop-color="#fff" stop-opacity=".08"/><stop offset="1" stop-color="#fff" stop-opacity=".7"/></linearGradient>
    <radialGradient id="g" cx=".5" cy="0" r=".75"><stop offset="0" stop-color="#fff" stop-opacity=".42"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
  </defs>${rect(0, 'fill="url(#b)"')}${rect(0, 'fill="url(#g)"')}${rect(1.5, 'fill="none" stroke="url(#r)" stroke-width="3"')}${symbol(2, bottom, .55)}${symbol(0, '#fff', 1)}</svg>`;
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const files = new Set(icons.map((icon) => icon.file));
  if (files.size !== icons.length) throw new Error('Bir xil belgi va rang ikki marta yozilgan — emojilarni bitta qatorga yig‘ing.');
  await Promise.all(icons.map((icon) => sharp(Buffer.from(svg(icon))).png().toFile(path.join(OUT, icon.file))));
  for (const file of fs.readdirSync(OUT)) if (file.endsWith('.png') && !files.has(file)) fs.rmSync(path.join(OUT, file));
  console.log(`bot/assets/icons: ${icons.length} ta`);
})().catch((error) => { console.error(error); process.exit(1); });
