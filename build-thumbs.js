// Shablonlar uchun kichik rasmlar (thumbs/<id>.webp) yaratadi — Mini App'da og'ir animatsiyalar o'rniga.
// Kerak: Node.js va Google Chrome (yoki Edge). Shablon qo'shsangiz/o'zgartirsangiz qayta ishga tushiring:
//   node build-thumbs.js
// Chrome boshqa joyda bo'lsa: CHROME=/yo'l/chrome node build-thumbs.js
const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');
const { execFileSync } = require('child_process');
const core = require('./bot/core');

const SIZE = Number(process.env.THUMB_SIZE) || 240;      // px (Studio'da ~110 px ko'rinadi, 2x)
const QUALITY = 0.82;
const OUT = process.env.THUMB_OUT || path.join(__dirname, 'thumbs');

function findChrome() {
  const candidates = [
    process.env.CHROME,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'
  ].filter(Boolean);
  const found = candidates.find((file) => fs.existsSync(file));
  if (!found) throw new Error('Chrome topilmadi. CHROME=/yo‘l/chrome bilan ishga tushiring.');
  return found;
}

require('./miniapp/diecut.js'); // kadrlar va oq chiziq — Studio bilan umumiy
// Sinov: node build-thumbs.js --try=0,40,80,120,160  → thumbs/_try/<id>-<kadr>.webp (tanlash uchun)
const tryFrames = (process.argv.find((a) => a.startsWith('--try=')) || '').slice(6).split(',').filter(Boolean).map(Number);

// Har bir shablon: "Emoji" yozuvi bilan tayyor animatsiya (bot bilan bir xil mantiq).
const animations = core.TEMPLATES.flatMap((template) => {
  const tgs = core.generateSticker({ templateId: template.id, text: 'Emoji', letter: 'A', firstName: 'Emoji', lastName: '', number: '0000 0000 0000 0000', phone: '+998 90 000 00 00' });
  const json = JSON.parse(zlib.gunzipSync(tgs));
  // Adaptiv shablon oq — kartada ko'rinishi uchun binafsha rangda chiziladi.
  if (template.adaptive) core.recolor(json, { '#ffffff': '#8b5cf6' });
  const frames = tryFrames.length ? tryFrames : [dieCut.frameFor(template, json)];
  return frames.map((frame) => ({ id: tryFrames.length ? `_try/${template.id}-${frame}` : template.id, json, frame, template: { id: template.id, shop: template.shop, pack: template.pack } }));
});

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'thumbs-'));
fs.copyFileSync(require.resolve('lottie-web/build/player/lottie_canvas.min.js', { paths: [path.join(__dirname, 'bot')] }), path.join(tmp, 'lottie.js'));
fs.copyFileSync(path.join(__dirname, 'miniapp', 'diecut.js'), path.join(tmp, 'diecut.js'));
fs.writeFileSync(path.join(tmp, 'items.js'), `window.items = ${JSON.stringify(animations)};`);
const html = `<!doctype html><html><body><div id="stage"></div><pre id="out">pending</pre>
<script>window.onerror = (m) => { document.getElementById('out').textContent = 'ERROR ' + m; };</script>
<script src="lottie.js"></script>
<script src="items.js"></script>
<script src="diecut.js"></script>
<script>
(async () => {
  const result = {};
  for (const item of window.items) {
    const box = document.createElement('div');
    box.style.cssText = 'width:${SIZE}px;height:${SIZE}px';
    document.getElementById('stage').append(box);
    const anim = lottie.loadAnimation({ container: box, renderer: 'canvas', loop: false, autoplay: false, animationData: item.json,
      rendererSettings: { preserveAspectRatio: 'xMidYMid meet', clearCanvas: true, dpr: 1 } });
    if (!anim.isLoaded) await new Promise((r) => anim.addEventListener('DOMLoaded', r));
    anim.goToAndStop(item.frame, true);
    await new Promise((r) => setTimeout(r, 50));
    result[item.id] = dieCut(box.querySelector('canvas'), ${SIZE}, dieCut.colorFor(item.template)).toDataURL('image/webp', ${QUALITY});
    anim.destroy(); box.remove();
  }
  document.getElementById('out').textContent = JSON.stringify(result);
})().catch((e) => { document.getElementById('out').textContent = 'ERROR ' + e.message; });
</script></body></html>`;
const page = path.join(tmp, 'thumbs.html');
fs.writeFileSync(page, html);

try {
  const dom = execFileSync(findChrome(), [
    '--headless', '--disable-gpu', '--no-first-run', '--allow-file-access-from-files', `--user-data-dir=${path.join(tmp, 'profile')}`,
    '--virtual-time-budget=30000', '--dump-dom', 'file:///' + page.replace(/\\/g, '/')
  ], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] });
  const text = dom.match(/<pre id="out">([\s\S]*?)<\/pre>/)?.[1] || '';
  if (!text.startsWith('{')) throw new Error('Rasmlarni yaratib bo‘lmadi: ' + text.slice(0, 200));
  const images = JSON.parse(text.replace(/&quot;/g, '"').replace(/&amp;/g, '&'));

  fs.mkdirSync(path.join(OUT, tryFrames.length ? '_try' : ''), { recursive: true });
  for (const [id, dataUrl] of Object.entries(images)) {
    const buffer = Buffer.from(dataUrl.split(',')[1], 'base64');
    fs.writeFileSync(path.join(OUT, `${id}.webp`), buffer);
    console.log(`thumbs/${id}.webp  ${(buffer.length / 1024).toFixed(1)} KB`);
  }
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
