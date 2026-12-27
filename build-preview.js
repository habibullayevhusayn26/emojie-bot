// Botdagi "Shablonni tanlang" rasmini (bot/assets/templates.png) yaratadi: raqamlar tugmalar bilan bir xil.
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

const list = core.TEMPLATES.filter((template) => !template.adaptive && !template.shop);
const COLS = 6, CELL = 320, WIDTH = COLS * CELL, HEIGHT = Math.ceil(list.length / COLS) * CELL + 20;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'preview-'));
try {
  execFileSync(process.execPath, [path.join(__dirname, 'build-thumbs.js')], { env: { ...process.env, THUMB_SIZE: '260', THUMB_OUT: tmp }, stdio: 'ignore' });
  const cards = list.map((template, index) => `<div class="card"><b>${index + 1}</b>${template.premium ? '<i>Premium</i>' : ''}<img src="${template.id}.webp"><span>${template.name}</span></div>`).join('');
  fs.writeFileSync(path.join(tmp, 'page.html'), `<!doctype html><meta charset="utf-8"><style>
    *{box-sizing:border-box} body{margin:0;padding:10px;background:#141830;font-family:"Segoe UI",Arial,sans-serif;color:#fff;display:flex;flex-wrap:wrap;justify-content:center;width:${WIDTH}px}
    .card{position:relative;width:${CELL - 28}px;height:${CELL - 20}px;margin:10px;background:#262c52;border-radius:36px;text-align:center}
    img{width:232px;height:232px;margin-top:14px} span{position:absolute;left:0;right:0;bottom:10px;font-size:32px;font-weight:600}
    b{position:absolute;left:-6px;top:-6px;width:74px;height:74px;border-radius:50%;background:#ffc61a;color:#141830;font-size:42px;line-height:72px;z-index:1}
    i{position:absolute;right:14px;top:12px;background:#7c5cff;border-radius:14px;padding:3px 12px;font:600 22px "Segoe UI",Arial}
  </style>${cards}`);
  const shot = path.join(tmp, 'shot.png');
  execFileSync(chrome, ['--headless', '--disable-gpu', '--no-first-run', '--hide-scrollbars', '--allow-file-access-from-files', `--user-data-dir=${path.join(tmp, 'profile')}`,
    `--window-size=${WIDTH},${HEIGHT}`, '--virtual-time-budget=5000', `--screenshot=${shot}`, pathToFileURL(path.join(tmp, 'page.html')).href], { stdio: 'ignore' });
  const out = path.join(__dirname, 'bot', 'assets', 'templates.png');
  sharp(shot).png({ palette: true, quality: 90 }).toFile(out).then(({ size }) => {
    console.log(`bot/assets/templates.png  ${list.length} ta, ${(size / 1024).toFixed(0)} KB`);
  }).finally(() => fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }));
} catch (error) {
  fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  throw error;
}
