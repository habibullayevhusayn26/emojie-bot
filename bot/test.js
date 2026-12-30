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
  firstName: 'Ali', lastName: 'Valiyev', number: '8600 1234 5678 9012', phone: '+998 90 123 45 67'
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

const { parseCardMessage } = require('./card-parser');
const parseCases = [
  ['🟢 Пополнение\n➕ 15 037.00 UZS\n💳 HUMOCARD *1234\n🕓 12:30 15.12.2026\n💰 1 250 000.00 UZS', { amount: 15037, credit: true, cardTail: '1234' }],
  ['💸 To‘ldirish\nSumma: 15,037.00 so‘m\nKarta: 8600 **** **** 1234', { amount: 15037, credit: true, cardTail: '1234' }],
  ['🔴 Оплата\n➖ 15 037.00 UZS\n📍 KORZINKA\n💳 *1234', { amount: 15037, credit: false, cardTail: '1234' }],
  ['Списание -20 000,50 сум', { amount: 20000.5, credit: false, cardTail: null }],
  ['Perevod na kartu 1.015.037,00 UZS', { amount: 1015037, credit: true, cardTail: null }],
  ['Salom, bu oddiy xabar', null]
];
for (const [text, expected] of parseCases) {
  const got = parseCardMessage(text);
  const ok = JSON.stringify(got) === JSON.stringify(expected);
  if (!ok) failed++;
  console.log(`${ok ? '✓' : '✗'} karta xabari: ${JSON.stringify(text.split('\n')[0])} -> ${JSON.stringify(got)}`);
}

const { setNameFrom } = require('./studio-api');
for (const [input, expected] of [
  ['https://t.me/addemoji/Husayn_Pack', 'Husayn_Pack'], ['t.me/addstickers/Cats123', 'Cats123'],
  ['tg://addemoji?set=MyPack', 'MyPack'], ['MyPack', 'MyPack'], ['salom dunyo', null], ['https://t.me/addemoji/../x', null]
]) {
  const got = setNameFrom(input);
  if (got !== expected) failed++;
  console.log(`${got === expected ? '✓' : '✗'} havola: ${input} -> ${got}`);
}

async function premiumFlow() {
  delete process.env.USERBOT_SESSION; delete process.env.MONGODB_URI;
  const { createStore } = require('./db');
  const { createPremium } = require('./premium');
  const store = createStore();
  const premium = createPremium({ store, isAdmin: () => false, adminIds: [], token: 'x' });
  await store.touchUser({ id: 42, first_name: 'Ali' });
  await premium.saveSettings({ enabled: true, price: 15000, days: 30, card: '8600123412341234' });
  const check = (name, ok) => { if (!ok) failed++; console.log(`${ok ? '✓' : '✗'} premium: ${name}`); };

  const open = await store.openPayments(new Date(0));
  check('ochiq hisob yo‘q', open.length === 0);
  const now = new Date();
  await store.createPayment({ _id: 'p1', userId: 42, price: 15000, days: 30, amount: 15037, status: 'pending', createdAt: now, expiresAt: new Date(now.getTime() + 30 * 60000) });
  check('premium hali yo‘q', !(await premium.isPremium(42)));
  check('boshqa summa mos kelmaydi', !(await premium.handleCardMessage({ id: 1, text: '➕ 15 036.00 UZS *1234', date: new Date() })));
  check('boshqa karta mos kelmaydi', !(await premium.handleCardMessage({ id: 2, text: '➕ 15 037.00 UZS *9999', date: new Date() })));
  check('chiqim mos kelmaydi', !(await premium.handleCardMessage({ id: 3, text: '🔴 Оплата ➖ 15 037.00 UZS *1234', date: new Date() })));
  check('to‘g‘ri to‘lov tasdiqlanadi', Boolean(await premium.handleCardMessage({ id: 4, text: '🟢 Пополнение ➕ 15 037.00 UZS *1234', date: new Date() })));
  check('premium yoqildi', await premium.isPremium(42));
  check('bir xabar ikki marta ishlamaydi', !(await premium.handleCardMessage({ id: 4, text: '🟢 Пополнение ➕ 15 037.00 UZS *1234', date: new Date() })));
  const user = await store.getUser(42);
  const days = Math.round((user.premiumUntil - Date.now()) / 86400000);
  check(`muddat 30 kun (${days})`, days === 30);
}

async function featureFlow() {
  const check = (name, ok) => { if (!ok) failed++; console.log(`${ok ? '✓' : '✗'} ${name}`); };

  const template = core.getTemplate('black-label');
  const plain = core.generateSticker({ templateId: template.id, text: 'Salom' });
  const marked = core.generateSticker({ templateId: template.id, text: 'Salom', watermark: 'emojibot' });
  const layers = JSON.parse(zlib.gunzipSync(marked)).layers;
  check('suv belgisi: qatlam qo‘shildi', layers[0].nm === 'watermark');
  check(`suv belgisi: hajm ${(marked.length / 1024).toFixed(1)} KB < 64 KB`, marked.length < 64 * 1024 && marked.length > plain.length);

  const textBox = (buf) => { const j = JSON.parse(zlib.gunzipSync(buf)); const ys = []; const walk = (it) => it.forEach((x) => { if (x.ty === 'gr') walk(x.it); if (x.ty === 'sh') x.ks.k.v.forEach((p) => ys.push(p[1])); }); walk(j.layers[0].shapes.find((g) => g.nm === 'ATS text').it); return Math.max(...ys) - Math.min(...ys); };
  const small = textBox(core.generateSticker({ templateId: 'shield', text: 'OK' })), big = textBox(core.generateSticker({ templateId: 'shield', text: 'OK', textSize: 1.6 }));
  check(`kattalik: bayroq OK 1 → 1.6 (${small.toFixed(0)} → ${big.toFixed(0)})`, big > small * 1.5);
  check('kattalik: logo olib tashlangan', !JSON.parse(zlib.gunzipSync(core.generateSticker({ templateId: 'key', text: 'OK' }))).layers[10].shapes.some((g) => g.nm === 'Star'));
  check('kattalik: oddiy shablonga ta‘sir qilmaydi', core.generateSticker({ templateId: 'black-label', text: 'OK', textSize: 1.6 }).equals(core.generateSticker({ templateId: 'black-label', text: 'OK' })));
  for (const id of ['shield', 'key']) {
    const t = core.getTemplate(id);
    const keys = core.colorKeys(JSON.parse(zlib.gunzipSync(core.generateSticker({ templateId: id, text: 'OK' }))), t);
    const colors = Object.fromEntries(keys.map((k, i) => [k, i === 0 ? '#ffffff' : '#12ab34']));
    const after = core.colorKeys(JSON.parse(zlib.gunzipSync(core.generateSticker({ templateId: id, text: 'OK', colors }))), t);
    check(`ranglar: ${id} — ${keys.length} ta rang, yozuv ${keys[0]} → ${after[0]}`, keys.length >= 9 && after[0] === '#ffffff' && after.length === 2);
  }
  for (const id of ['shield', 'key']) {
    const t = core.getTemplate(id);
    const keys = core.colorKeys(JSON.parse(zlib.gunzipSync(core.generateSticker({ templateId: id, text: 'OK' }))), t);
    const all = t.colorGroups.flatMap((g) => g.colors);
    const map = core.groupColorMap(t, { main: '#fde047', second: '#15803d', text: '#ffffff' });
    check(`ranglar: ${id} — 3 guruh, ${keys.length} rang hammasi guruhda`, t.colorGroups.length === 3 && all.length === keys.length && keys.every((k) => all.includes(k)) && Object.keys(map).length === keys.length && map['#0b1f44'] === '#ffffff');
  }
  check('ranglar: noto‘g‘ri qiymat e‘tiborsiz', core.generateSticker({ templateId: 'key', text: 'OK', colors: { '#0b1f44': 'red' } }).equals(core.generateSticker({ templateId: 'key', text: 'OK' })));
  check('ranglar: oddiy shablonga ta‘sir qilmaydi', core.generateSticker({ templateId: 'red-label', text: 'OK', colors: { '#ffffff': '#000000' } }).equals(core.generateSticker({ templateId: 'red-label', text: 'OK' })));
  check('premium: Bayroq va Tugma premium', core.getTemplate('shield').premium && core.getTemplate('key').premium && !core.getTemplate('black-label').premium);

  const mono = core.TEMPLATES.filter((t) => t.mono);
  check('qora to‘plam: 103 ta', mono.length === 103 && new Set(mono.map((t) => t.name)).size === 103);
  for (const t of mono) {
    const make = (text, colors, watermark) => core.generateSticker({ templateId: t.id, text, colors, watermark });
    const open = (tgs) => JSON.parse(zlib.gunzipSync(tgs));
    const long = make('ЩЖЮЩЖЮЩЖ ЩЖЮЩЖЮЩ', undefined, 'uzun_nomli_emoji_bot'), json = open(make('OK'));
    const keys = core.colorKeys(json, t), grouped = t.colorGroups.flatMap((g) => g.colors), refs = new Set(json.assets?.map((a) => a.id));
    const layers = [json, ...(json.assets || [])].flatMap((comp) => comp.layers || []);
    const recolored = t.colorGroups.every((g) => core.colorKeys(open(make('OK', core.groupColorMap(t, { [g.id]: '#123456' }))), t).includes('#123456'));
    check(`qora to‘plam: ${t.id} — ${(long.length / 1024).toFixed(1)} KB, matn, ranglar`,
      long.length < 60 * 1024 && json.w === 512 && json.h === 512 && json.op - json.ip <= 180 && [30, 60].includes(json.fr) && t.preview < json.op - json.ip - 1 &&
      layers.every((l) => !l.refId || refs.has(l.refId)) && !make('OK').equals(make('Salom')) && grouped.every((hex) => keys.includes(hex)) && new Set(grouped).size === grouped.length && recolored);
  }
  const fitted = core.TEMPLATES.filter((t) => t.fitText && !t.mono);
  check('yangi emojilar: 16 ta + 3 ta adaptiv', fitted.filter((t) => !t.adaptive).length === 16 && fitted.filter((t) => t.adaptive).length === 3);
  const allowed = new Set(['gr', 'sh', 'rc', 'el', 'fl', 'st', 'tr', 'tm']);
  for (const t of fitted) {
    const make = (text, colors) => JSON.parse(zlib.gunzipSync(core.generateSticker({ templateId: t.id, text, colors })));
    const json = make('Assalomu alaykum');
    const types = new Set();
    const walk = (items) => items.forEach((item) => { types.add(item.ty); if (item.it) walk(item.it); });
    json.layers.forEach((layer) => walk(layer.shapes || []));
    const keys = core.colorKeys(json, t), groups = t.colorGroups || [];
    const grouped = groups.flatMap((g) => g.colors);
    const recolored = groups.every((g) => core.colorKeys(make('OK', core.groupColorMap(t, { [g.id]: '#123456' })), t).includes('#123456'));
    check(`yangi emoji: ${t.id} — hajm, ranglar, TGS talablari`,
      json.fr === 60 && json.op <= 180 && json.layers.every((l) => [3, 4].includes(l.ty)) && [...types].every((type) => allowed.has(type)) &&
      grouped.every((hex) => keys.includes(hex)) && new Set(grouped).size === grouped.length && recolored && (!t.adaptive || keys.join() === '#ffffff'));
  }

  const sharp = require('sharp');
  const { makePhotoEmoji } = require('./photo-emoji');
  const photo = await sharp({ create: { width: 640, height: 480, channels: 3, background: '#3a7bd5' } }).jpeg().toBuffer();
  for (const shape of ['circle', 'round', 'square']) {
    const webp = await makePhotoEmoji(photo, shape);
    const meta = await sharp(webp).metadata();
    const corner = await sharp(webp).ensureAlpha().extract({ left: 0, top: 0, width: 1, height: 1 }).raw().toBuffer();
    const cornerOk = shape === 'square' ? corner[3] === 255 : corner[3] === 0;
    check(`rasm: ${shape} → ${meta.format} ${meta.width}x${meta.height}, burchak alfa ${corner[3]}`, meta.format === 'webp' && meta.width === 100 && meta.height === 100 && cornerOk);
  }

  const pe = require('./photo-emoji');
  if (pe.videoSupported()) {
    const os = require('os'), { execFileSync } = require('child_process');
    const src = path.join(os.tmpdir(), 'emoji-test.mp4');
    execFileSync(require('ffmpeg-static'), ['-y', '-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=320x240:rate=30:duration=4', '-pix_fmt', 'yuv420p', src]);
    const webm = await pe.makeVideoEmoji(fs.readFileSync(src), 'circle');
    fs.rmSync(src, { force: true });
    check(`video: circle → webm ${(webm.length / 1024).toFixed(1)} KB`, webm.readUInt32BE(0) === 0x1a45dfa3 && webm.length <= 256 * 1024);
  } else {
    console.log('– video: ffmpeg yo‘q, o‘tkazib yuborildi');
  }

  const { createStore } = require('./db');
  const { createPremium } = require('./premium');
  const { createReferral } = require('./referral');
  const store = createStore();
  const sent = [];
  const api = { sendMessage: async (id, text) => { sent.push({ id, text }); } };
  const premium = createPremium({ store, isAdmin: () => false, adminIds: [], token: 'x', api });
  const referral = createReferral({ store, premium });
  await store.touchUser({ id: 1, first_name: 'Ota' });
  const start = (id, text) => referral.capture({ from: { id }, chat: { type: 'private' }, message: { text } }, async () => {});
  for (const id of [2, 3, 4]) {
    await store.touchUser({ id, first_name: 'Do‘st' + id });
    await start(id, '/start ref_1');
  }
  await start(1, '/start ref_1');
  check('referal: o‘zini taklif qilolmaydi', !(await store.getUser(1)).referredBy);
  await store.touchUser({ id: 5, first_name: 'Eski' });
  check('referal: ikkinchi marta yozilmaydi', !(await store.setReferrer(2, 5)));
  await referral.onEmoji(api, 2);
  await referral.onEmoji(api, 2);
  await referral.onEmoji(api, 3);
  check('referal: 2 ta do‘st — hali premium yo‘q', !(await premium.isPremium(1)) && (await store.getUser(1)).refCount === 2);
  await referral.onEmoji(api, 4);
  check('referal: 3 ta do‘st — premium berildi', await premium.isPremium(1));
  check('referal: xabarlar yuborildi', sent.filter((m) => m.id === 1).length >= 3);
  const stats = await store.referralStats();
  check(`referal: statistika ${JSON.stringify(stats)}`, stats.joined === 3 && stats.credited === 3);
}

premiumFlow().then(featureFlow).catch((error) => { failed++; console.log('✗ test:', error.stack); }).finally(() => {
  console.log(failed ? `\n${failed} ta xato` : `\nHammasi o‘tdi. Fayllar: ${outDir}`);
  process.exit(failed ? 1 : 0);
});
