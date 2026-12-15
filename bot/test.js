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

// @CardXabarBot xabarlarini tahlil qilish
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

// Studio: emoji to'plam havolasidan nomini olish
const { setNameFrom } = require('./studio-api');
for (const [input, expected] of [
  ['https://t.me/addemoji/Husayn_Pack', 'Husayn_Pack'], ['t.me/addstickers/Cats123', 'Cats123'],
  ['tg://addemoji?set=MyPack', 'MyPack'], ['MyPack', 'MyPack'], ['salom dunyo', null], ['https://t.me/addemoji/../x', null]
]) {
  const got = setNameFrom(input);
  if (got !== expected) failed++;
  console.log(`${got === expected ? '✓' : '✗'} havola: ${input} -> ${got}`);
}

// Premium to'lov oqimi (xotira bazasi, userbotsiz)
async function premiumFlow() {
  delete process.env.USERBOT_SESSION; delete process.env.MONGODB_URI; // xotira bazasi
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

premiumFlow().catch((error) => { failed++; console.log('✗ premium:', error.message); }).finally(() => {
  console.log(failed ? `\n${failed} ta xato` : `\nHammasi o‘tdi. Fayllar: ${outDir}`);
  process.exit(failed ? 1 : 0);
});
