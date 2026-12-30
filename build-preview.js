// Botdagi tanlov oynasi rasmlari (bot/assets/templates-<toifa>.png) va /start rasmini (welcome.png) yaratadi.
// Raqamlar tugmalar bilan bir xil: ikkalasi ham engine.CATEGORIES tartibidan olinadi.
//   node build-preview.js   (Chrome yoki Edge kerak; boshqa joyda bo'lsa CHROME=/yo'l/chrome)
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { pathToFileURL } = require('url');
const core = require('./bot/core');
const sharp = require('./bot/node_modules/sharp');

const chrome = [process.env.CHROME, 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find((file) => file && fs.existsSync(file));
if (!chrome) throw new Error('Chrome topilmadi. CHROME=/yo‘l/chrome bilan ishga tushiring.');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'preview-'));
const font = (name) => pathToFileURL(path.join(__dirname, `miniapp/fonts/unbounded-${name}.woff2`)).href;
const BASE = `@font-face{font-family:Unbounded;src:url("${font('latin')}");font-weight:200 900}
  @font-face{font-family:Unbounded;src:url("${font('cyrillic')}");font-weight:200 900;unicode-range:U+0400-04FF}
  *{box-sizing:border-box} body{margin:0;font-family:Unbounded,Arial,sans-serif;color:#241a52;background:#cfc3f7}
  img{display:block;filter:drop-shadow(0 6px 7px rgba(36,26,82,.28))}`;

async function shoot(name, width, height, html) {
  const page = path.join(tmp, `${name}.html`), shot = path.join(tmp, `${name}.png`);
  fs.writeFileSync(page, `<!doctype html><meta charset="utf-8"><style>${BASE}</style>${html}`);
  execFileSync(chrome, ['--headless', '--disable-gpu', '--no-first-run', '--hide-scrollbars', '--allow-file-access-from-files', `--user-data-dir=${path.join(tmp, 'profile')}`,
    `--window-size=${width},${height}`, '--virtual-time-budget=5000', `--screenshot=${shot}`, pathToFileURL(page).href], { stdio: 'ignore' });
  const { size } = await sharp(shot).png({ palette: true, quality: 90 }).toFile(path.join(__dirname, 'bot', 'assets', `${name}.png`));
  console.log(`bot/assets/${name}.png  ${width}×${height}, ${(size / 1024).toFixed(0)} KB`);
}

/** Toifa: 6 tadan kam bo'lsa — kattaroq; aks holda 4 ustun (telefonda raqam va yozuv o'qiladi). */
function sheet({ image, start, templates }) {
  const cols = templates.length <= 4 ? 2 : templates.length <= 9 ? 3 : 4, width = 1200, cell = Math.floor((width - 40) / cols);
  const art = Math.round(cell * 0.78), rowHeight = art + 62;
  const cards = templates.map((template, i) => `<div class="c"><b>${start + i + 1}</b><img src="${template.id}.webp">
    <span>${template.name}${template.premium ? ' <i>Premium</i>' : ''}</span></div>`).join('');
  return shoot(`templates-${image}`, width, Math.ceil(templates.length / cols) * rowHeight + 50, `<style>
    body{padding:25px 20px;display:flex;flex-wrap:wrap;justify-content:center;align-content:flex-start}
    .c{position:relative;width:${cell}px;height:${rowHeight}px} img{width:${art}px;height:${art}px;margin:0 auto}
    span{display:block;margin-top:2px;text-align:center;font-size:${cols > 3 ? 20 : 24}px;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;padding:0 6px}
    b{position:absolute;left:2px;top:0;min-width:56px;height:56px;padding:0 8px;border-radius:28px;background:#5b3fd9;color:#fff;font-size:27px;font-weight:700;line-height:56px;text-align:center;z-index:1}
    i{font-style:normal;font-size:.75em;background:#ffd93d;border-radius:8px;padding:3px 9px}</style>${cards}`);
}

function welcome() {
  const stickers = [['em-fire', 700, 20, 300, -9], ['em-cat', 965, 60, 290, 7], ['em-heart', 610, 300, 280, 6], ['em-chat', 860, 335, 290, -6],
    ['em-crown', 1120, 420, 150, 10], ['em-3d', 420, 395, 235, -7]];
  return shoot('welcome', 1280, 640, `<style>
    body{position:relative;height:640px;overflow:hidden;background:#5b3fd9;color:#fff}
    h1{position:absolute;left:64px;top:92px;margin:0;font-size:62px;line-height:1.16;font-weight:800;letter-spacing:-.02em}
    p{position:absolute;left:66px;top:328px;margin:0;font-size:25px;line-height:1.5;font-weight:400;color:#e6dcff}
    img{position:absolute;filter:drop-shadow(0 12px 14px rgba(20,8,70,.42))}</style>
    <h1>Matningiz<br>jonli emoji<br>bo‘ladi</h1><p>Yozing, tanlang,<br>ulashing</p>
    ${stickers.map(([id, x, y, size, turn]) => `<img src="${id}.webp" style="left:${x}px;top:${y}px;width:${size}px;transform:rotate(${turn}deg)">`).join('')}`);
}

(async () => {
  try {
    execFileSync(process.execPath, [path.join(__dirname, 'build-thumbs.js')], { env: { ...process.env, THUMB_SIZE: '460', THUMB_OUT: tmp }, stdio: 'ignore' });
    for (const page of core.CATEGORIES.flatMap(core.categoryPages)) await sheet(page);
    await welcome();
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
})().catch((error) => { console.error(error); process.exit(1); });
