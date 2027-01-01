for (const key of ['MONGODB_URI', 'RENDER_EXTERNAL_URL', 'WEBAPP_URL']) delete process.env[key];
process.env.BOT_TOKEN = '1:test';
process.env.ADMIN_IDS = '1';
const zlib = require('zlib');
const { Bot } = require('grammy');
const bot = require('./index');
const { createBilling } = require('./billing');
const { store, billing } = bot;

let failed = 0;
const check = (name, ok) => { if (!ok) failed++; console.log(`${ok ? '✓' : '✗'} balans: ${name}`); };

async function main() {
  const sets = new Map(), calls = [], files = [];
  let messageId = 10, updateId = 1, refuse = false, unique = 0;
  bot.botInfo = { id: 1, is_bot: true, first_name: 'Bot', username: 'test_bot' };
  const keep = async (input) => { files.push(JSON.parse(zlib.gunzipSync(await input.sticker.toRaw()))); };
  bot.api.config.use(async (prev, method, payload) => {
    calls.push([method, payload]);
    const ok = (result) => ({ ok: true, result });
    const chat = { id: payload.chat_id, type: 'private', first_name: 'A' };
    if (method === 'getStickerSet') return sets.has(payload.name) ? ok(structuredClone(sets.get(payload.name))) : { ok: false, error_code: 400, description: 'Bad Request: STICKERSET_INVALID' };
    if (['createNewStickerSet', 'addStickerToSet'].includes(method)) {
      if (refuse) return { ok: false, error_code: 400, description: 'Bad Request: bad' };
      const list = payload.stickers || [payload.sticker], set = sets.get(payload.name) || { name: payload.name, title: payload.title, stickers: [] };
      for (const input of list) { await keep(input); set.stickers.push({ file_id: `f${++unique}`, file_unique_id: `u${unique}`, custom_emoji_id: String(unique) }); }
      sets.set(payload.name, set);
      return ok(true);
    }
    if (method === 'createInvoiceLink') return ok('https://t.me/$abc');
    if (method === 'sendPhoto') return ok({ message_id: ++messageId, date: 0, chat, photo: [{ file_id: 'p' + messageId }] });
    if (method.startsWith('send')) return ok({ message_id: ++messageId, date: 0, chat, text: payload.text });
    return ok(true);
  });
  const from = (id) => ({ id, is_bot: false, first_name: 'Ali' });
  const send = (id, extra) => bot.handleUpdate({ update_id: updateId++, message: { message_id: ++messageId, date: 0, chat: { id, type: 'private', first_name: 'A' }, from: from(id), ...extra } });
  const say = (id, text) => send(id, { text, ...(text.startsWith('/') ? { entities: [{ type: 'bot_command', offset: 0, length: text.split(' ')[0].length }] } : {}) });
  const tap = (id, data) => bot.handleUpdate({ update_id: updateId++, callback_query: { id: 'q', chat_instance: 'c', from: from(id), data, message: { message_id: 5, date: 1, chat: { id, type: 'private', first_name: 'A' }, text: 'x' } } });
  const pay = (id, amount, charge, payload = `topup:${amount}`) => send(id, { successful_payment: { currency: 'XTR', total_amount: amount, invoice_payload: payload, telegram_payment_charge_id: charge, provider_payment_charge_id: '' } });
  const messages = (id) => calls.filter(([m, p]) => m === 'sendMessage' && p.chat_id === id).map(([, p]) => p);
  const last = (id) => messages(id).at(-1);
  const buttons = (id) => last(id).reply_markup.inline_keyboard.flat().map((b) => b.callback_data);
  const confirm = (id) => buttons(id).find((d) => d?.startsWith('ord:'));
  const made = () => [...sets.values()].reduce((sum, set) => sum + set.stickers.length, 0);
  const balance = async (id) => (await store.getUser(id)).balance;
  const emoji = async (id, text) => { await tap(id, 'tpl:purple-label'); await say(id, text); };
  const clean = (json) => !JSON.stringify(json).includes('"nm":"watermark"');

  await emoji(7, 'Bir');
  await emoji(7, 'Ikki');
  check('yangi user 2 ta emojini bepul yasaydi', made() === 2 && (await billing.status(7)).freeLeft === 0);
  check('bepul emojida suv belgisi yo‘q', files.length === 2 && files.every(clean));

  await emoji(7, 'Uch');
  check('3-emoji: oxirida balans so‘raladi, emoji hali yasalmaydi', made() === 2 && last(7).text.includes('Balansni to‘ldiring') && last(7).text.includes('«Uch»') && buttons(7)[0] === 'bal:add:2' && !confirm(7));
  await tap(7, 'bal:add:2');
  const invoice = calls.findLast(([m]) => m === 'sendInvoice')[1];
  check('hisob Telegram Stars’da ochiladi', invoice.currency === 'XTR' && invoice.prices.length === 1 && invoice.prices[0].amount === 2 && invoice.payload === 'topup:2');
  const checkout = (amount, payload) => bot.handleUpdate({ update_id: updateId++, pre_checkout_query: { id: 'pc', from: from(7), currency: 'XTR', total_amount: amount, invoice_payload: payload } });
  await checkout(2, 'topup:2');
  const good = calls.at(-1);
  await checkout(2, 'topup:500');
  check('to‘lovdan oldingi tekshiruv', good[0] === 'answerPreCheckoutQuery' && good[1].ok === true && calls.at(-1)[1].ok === false);
  await pay(7, 2, 'c1');
  check('to‘lovdan keyin o‘sha emoji tasdiqlashga chiqadi', (await balance(7)) === 2 && Boolean(confirm(7)) && last(7).text.includes('«Uch»') && made() === 2);
  await pay(7, 2, 'c1');
  check('bitta to‘lov ikki marta hisoblanmaydi', (await balance(7)) === 2);
  check('adminga to‘lov haqida xabar boradi', messages(1).some((m) => m.text.includes('Balans to‘ldirildi')));
  const order = confirm(7);
  await tap(7, order);
  check('tasdiqlansa 2 Stars yechiladi, emoji yasaladi', (await balance(7)) === 0 && made() === 3 && last(7).text.includes('tayyor'));
  check('pullik emojida suv belgisi yo‘q', files.length === 3 && clean(files[2]));
  await tap(7, order);
  check('eski tasdiqlash tugmasi ishlamaydi', (await balance(7)) === 0 && made() === 3);

  await pay(7, 10, 'c2');
  await emoji(7, 'Tort');
  check('balans yetsa ham avval tasdiq so‘raladi', made() === 3 && Boolean(confirm(7)));
  const both = confirm(7);
  await Promise.all([tap(7, both), tap(7, both)]);
  check('tugma ikki marta bosilsa bir marta yechiladi', (await balance(7)) === 8 && made() === 4);
  refuse = true;
  await emoji(7, 'Xato');
  await tap(7, confirm(7));
  refuse = false;
  check('xato bo‘lsa Stars qaytariladi', (await balance(7)) === 8 && made() === 4 && last(7).text.includes('qaytarildi'));
  await emoji(7, 'Narx');
  await billing.saveSettings({ price: 5 });
  await tap(7, confirm(7));
  check('narx o‘zgarsa qayta tasdiqlanadi', (await balance(7)) === 8 && made() === 4 && last(7).text.includes('5 ⭐') && Boolean(confirm(7)));
  await billing.saveSettings({ price: 2 });
  await tap(7, 'cancel');

  await tap(7, 'ban:blue');
  await say(7, 'Salom');
  await tap(7, 'col:1');
  const before = made();
  await tap(7, confirm(7));
  check('banner — bitta narx, suv belgisisiz', (await balance(7)) === 6 && made() === before + 4 && files.slice(-4).every(clean));
  await send(7, { photo: [{ file_id: 'ph', file_unique_id: 'x', width: 10, height: 10 }] });
  await tap(7, 'photo:circle');
  check('rasmdan yasashda ham oxirida tasdiq', Boolean(confirm(7)) && last(7).text.includes('Rasmdan'));

  await say(7, '/balans');
  check('/balans bo‘limi', last(7).text.includes('6 ⭐') && buttons(7).includes('bal:add:50'));
  await tap(7, 'bal:other');
  await say(7, '99999');
  check('noto‘g‘ri miqdor rad etiladi', last(7).text.includes('butun son'));
  await say(7, '37');
  check('boshqa miqdor', calls.findLast(([m]) => m === 'sendInvoice')[1].prices[0].amount === 37);
  await pay(7, 5, 'c3', 'boshqa');
  check('begona to‘lov balansga yozilmaydi', (await balance(7)) === 6);
  await say(7, '/premium');
  check('/premium endi balansni ochadi', last(7).text.includes('Balans'));
  await say(7, '/hammasi');
  check('«hamma shablonda» yo‘q', last(7).text.includes('Bunday buyruq yo‘q'));

  const app = (id, body) => bot.createEmojiFromApp(from(id), { templateId: 'purple-label', text: 'App', thickness: 1.2, ...body });
  const free = [await app(8), await app(8)], empty = await app(8);
  check('Studio: 2 ta bepul, keyin balans so‘raladi', free.every((r) => r.status === 200) && empty.status === 402 && empty.body.reason === 'balance' && empty.body.balance.cost === 2);
  const link = await bot.studioApi().routes['balance/topup'].handler(from(8), { amount: 10 });
  const badLink = await bot.studioApi().routes['balance/topup'].handler(from(8), { amount: -5 });
  check('Studio: Stars hisobi', link.body.link === 'https://t.me/$abc' && badLink.status === 400);
  await pay(8, 10, 'c4');
  const unconfirmed = await app(8), paid = await app(8, { price: 2 });
  check('Studio: narx tasdiqlanmasa yechilmaydi', unconfirmed.status === 409 && paid.status === 200 && paid.body.balance.balance === 8);
  refuse = true;
  const broken = await app(8, { price: 2 });
  refuse = false;
  check('Studio: xatoda qaytariladi', broken.status === 500 && (await balance(8)) === 8);
  const profile = await bot.getProfileFromApp(from(8), {});
  check('Studio: profilda balans bor, suv belgisi yo‘q', profile.body.balance.balance === 8 && profile.body.topups.length === 6 && !('watermark' in profile.body));

  const count = made();
  for (const text of ['A', 'B', 'C']) await emoji(1, text);
  check('admin uchun bepul', made() === count + 3);
  await say(1, '/admin');
  await tap(1, 'adm:bill');
  await tap(1, 'adm:bill:set:price');
  await say(1, '3');
  check('admin narxni o‘zgartiradi', (await billing.settings()).price === 3);
  await tap(1, 'adm:star:8');
  await say(1, '-100');
  check('admin balansni o‘zgartiradi, manfiy bo‘lmaydi', (await balance(8)) === 0);
  const stats = await store.paymentStats();
  check('statistika: faqat to‘langan Stars', stats.all.count === 3 && stats.all.total === 22);

  let tries = 0;
  const flaky = { ...store, creditPayment: async (p) => { if (++tries < 3) throw new Error('baza uzildi'); return store.creditPayment(p); } };
  const shaky = createBilling({ store: flaky, isAdmin: () => false, adminIds: [], api: bot.api, retryMs: 1 });
  const second = new Bot('1:test', { botInfo: bot.botInfo });
  second.use(shaky.payments);
  await second.handleUpdate({ update_id: 1, message: { message_id: 1, date: 0, chat: { id: 9, type: 'private', first_name: 'A' }, from: from(9),
    successful_payment: { currency: 'XTR', total_amount: 4, invoice_payload: 'topup:4', telegram_payment_charge_id: 'c5', provider_payment_charge_id: '' } } });
  check('baza vaqtincha uzilsa ham to‘lov yo‘qolmaydi', (await balance(9)) === 4 && tries === 3);
}

main().catch((error) => { failed++; console.log('✗ test:', error.stack); }).finally(() => {
  console.log(failed ? `\n${failed} ta xato` : '\nBalans testlari o‘tdi');
  process.exit(failed ? 1 : 0);
});
