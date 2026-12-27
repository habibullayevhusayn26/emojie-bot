// "Uslubni tanlang" rasmini (bot/assets/banners.png) yaratadi. Chrome yoki Edge kerak (boshqa joyda bo'lsa CHROME=...).
//   node build-banners-preview.js
const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');
const { execFileSync } = require('child_process');
const { pathToFileURL } = require('url');
const banner = require('./bot/banner');
const sharp = require('./bot/node_modules/sharp');

const chrome = [process.env.CHROME, 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find((file) => file && fs.existsSync(file));
if (!chrome) throw new Error('Chrome topilmadi. CHROME=/yo‘l/chrome bilan ishga tushiring.');

const TILE = 132, FRAME = 0, SAMPLE = 'Emojieee Bot', COLS = 2;
const rows = banner.STYLES.map((style) => banner.makeBanner({ styleId: style.id, text: SAMPLE }).tiles.map((tgs) => JSON.parse(zlib.gunzipSync(tgs))));
const LINES = Math.ceil(rows.length / COLS);
const WIDTH = COLS * (TILE * Math.max(...rows.map((row) => row.length)) + 110) + 60, HEIGHT = LINES * (TILE + 14) + 40;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'banners-'));
fs.copyFileSync(path.join(__dirname, 'bot/node_modules/lottie-web/build/player/lottie_canvas.min.js'), path.join(tmp, 'lottie.js'));
fs.writeFileSync(path.join(tmp, 'rows.js'), `window.rows = ${JSON.stringify(rows)};`);
fs.writeFileSync(path.join(tmp, 'page.html'), `<!doctype html><meta charset="utf-8"><style>
  @font-face{font-family:Unbounded;src:url("${pathToFileURL(path.join(__dirname, 'miniapp/fonts/unbounded-latin.woff2')).href}");font-weight:200 900}
  body{margin:0;padding:20px;box-sizing:border-box;display:grid;grid-template-columns:repeat(${COLS},max-content);column-gap:20px;background:#cfc3f7;font-family:Unbounded,Arial,sans-serif}
  .row{display:flex;align-items:center;height:${TILE}px;margin-bottom:14px;filter:drop-shadow(0 6px 7px rgba(36,26,82,.28))} .row div{flex:none;width:${TILE}px;height:${TILE}px}
  b{flex:none;width:84px;height:84px;margin-right:20px;border-radius:42px;background:#5b3fd9;color:#fff;font-size:38px;font-weight:700;line-height:84px;text-align:center}
</style><body><script src="lottie.js"></script><script src="rows.js"></script><script>
  rows.forEach((row, i) => {
    const line = document.createElement('section'); line.className = 'row'; line.innerHTML = '<b>' + (i + 1) + '</b>'; document.body.append(line);
    for (const animationData of row) {
      const container = document.createElement('div'); line.append(container);
      lottie.loadAnimation({ container, renderer: 'canvas', loop: false, autoplay: false, animationData, rendererSettings: { dpr: 1 } }).goToAndStop(${FRAME}, true);
    }
  });
</script>`);
const shot = path.join(tmp, 'shot.png');
execFileSync(chrome, ['--headless', '--disable-gpu', '--no-first-run', '--hide-scrollbars', '--allow-file-access-from-files', `--user-data-dir=${path.join(tmp, 'profile')}`,
  `--window-size=${WIDTH},${HEIGHT}`, '--virtual-time-budget=8000', `--screenshot=${shot}`, pathToFileURL(path.join(tmp, 'page.html')).href], { stdio: 'ignore' });
sharp(shot).png({ palette: true, quality: 90 }).toFile(path.join(__dirname, 'bot/assets/banners.png'))
  .then(({ size }) => console.log(`bot/assets/banners.png  ${rows.length} ta uslub, ${(size / 1024).toFixed(0)} KB`))
  .finally(() => fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }));
