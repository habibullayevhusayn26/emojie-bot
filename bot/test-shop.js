for (const key of ['MONGODB_URI', 'USERBOT_SESSION', 'RENDER_EXTERNAL_URL', 'WEBAPP_URL']) delete process.env[key];
process.env.BOT_TOKEN = '1:test';
process.env.ADMIN_IDS = '1';
const zlib = require('zlib');
const core = require('./core');
const bot = require('./index');

let failed = 0;
const check = (name, ok) => { if (!ok) failed++; console.log(`${ok ? '✓' : '✗'} stiker: ${name}`); };
const open = (tgs) => JSON.parse(zlib.gunzipSync(tgs));
const PHONE = '+998 90 123 45 67';

function testTemplates() {
  const original = (id) => JSON.parse(require('fs').readFileSync(`${__dirname}/../templates/${id}.json`, 'utf8'));
  const motion = (json) => {
    const layers = [json, ...(json.assets || [])].flatMap((comp) => comp.layers || []);
    return JSON.stringify([json.ip, json.op, json.fr, layers.map((l) => [l.nm, l.ip, l.op, l.ks.p, l.ks.s, l.ks.r, l.ks.o])]);
  };
  check('16 ta shablon', core.SHOP_TEMPLATES.length === 16);
  for (const template of core.SHOP_TEMPLATES) {
    const results = ['A', 'MyShop', 'Мой магазин 24-7'].map((text) => core.generateSticker({ templateId: template.id, text, phone: PHONE, watermark: 'emoji_bot' }));
    const colored = open(core.generateSticker({ templateId: template.id, text: 'Shop', phone: PHONE, colors: core.groupColorMap(template, { main: '#12a150' }) }));
    const colors = core.colorKeys(colored, template);
    const plain = open(core.generateSticker({ templateId: template.id, text: 'Shop', phone: PHONE }));
    check(`${template.id}: hajm, animatsiya, rang`, results.every((tgs) => tgs.length < 64 * 1024) &&
      motion(plain) === motion(original(template.id)) && colors.includes('#12a150') && !colors.includes('#f61d32'));
  }
  for (const template of core.SHOP_TEMPLATES.filter((t) => t.title)) {
    const make = (title) => open(core.generateSticker({ templateId: template.id, text: 'Shop', title, watermark: 'emoji_bot' }));
    const custom = make('*VIP* paket sotuvda: 100% JFWX'), plain = make('');
    const frames = (json) => json.layers.flatMap((l) => l.shapes || []).filter((g) => g.nm === 'frame').length;
    const moves = (json) => JSON.stringify(json.layers.filter((l) => l.ks.p?.a).map((l) => l.ks.p));
    check(`${template.id}: asosiy matn`, frames(custom) === 1 && frames(make('Oddiy matn')) === 0 && frames(plain) === 0 && moves(custom) === moves(plain) &&
      custom.layers.filter((l) => l.shapes?.[0]?.nm === 'title').length === 2 && core.validTitle(template.title) && [template.title, 'A', '1\n2\n3\n4', 'Щ'.repeat(40)].every((t) => make(t)));
  }
  check('15 ta dasturchi stikeri', core.DEV_TEMPLATES.length === 15);
  for (const template of core.DEV_TEMPLATES) {
    const make = (options) => core.generateSticker({ templateId: template.id, text: 'Мой магазин 24-7', watermark: 'emoji_bot', ...options });
    const longest = make({ title: 'Щ'.repeat(20) + ' ' + '*' + 'Ю'.repeat(19) + '*' }), plain = open(make({})), custom = open(make({ title: 'Salom' }));
    const green = core.colorKeys(open(make({ colors: core.groupColorMap(template, { main: '#12a150' }) })), template);
    const text = JSON.stringify(plain);
    const refs = new Set(plain.assets.map((asset) => asset.id));
    check(`${template.id}: 3D, matn, rang, hajm`, longest.length < 60 * 1024 && plain.op === 180 && plain.fr === 60 && plain.w === 512 && plain.h === 512 &&
      (text.match(/"a":1/g) || []).length > 20 && text !== JSON.stringify(custom) && green.includes('#12a150') && !green.includes(template.colorGroups[0].ref) &&
      plain.layers.every((layer) => !layer.refId || refs.has(layer.refId)) && !text.includes('null') && !/"ddd":1|"ty":"(sr|rp|gs|mm)"/.test(text));
  }
  check('asosiy matn chegaralari', core.validTitle('Bo‘ldi!') && !core.validTitle('a'.repeat(41)) && !core.validTitle('1\n2\n3\n4\n5') && !core.validTitle('salom 😀') && !core.validTitle(' ** '));
  const { glyphs } = JSON.parse(require('fs').readFileSync(`${__dirname}/../templates/glyphs.json`, 'utf8')).weights['1.2'];
  check('ruscha harflar shrifti butun', [...'аеорсуВОРС'].every((ch, i) => glyphs[ch].contours.flat().length === glyphs['aeopcyBOPC'[i]].contours.flat().length));
  check('telefon formatlari', core.phoneLines('901234567') === '+998 90\n123 45 67' && core.phoneLines('+7 999 123-45-67') === '+799912\n34567' && core.phoneLines('salom') === null);
}

async function testFlow() {
  await bot.billing.saveSettings({ free: 1000 });
  const sets = new Map(), calls = [];
  let messageId = 10, updateId = 1, failCreate = [], addsLeft = Infinity, unique = 0;
  bot.botInfo = { id: 1, is_bot: true, first_name: 'Bot', username: 'test_bot' };
  const add = (name, count, title) => {
    const set = sets.get(name) || { name, title, stickers: [] };
    for (let i = 0; i < count; i++) set.stickers.push({ file_id: `${name}-${set.stickers.length}`, file_unique_id: `u${++unique}` });
    sets.set(name, set);
  };
  bot.api.config.use(async (prev, method, payload) => {
    calls.push([method, payload]);
    const ok = (result) => ({ ok: true, result });
    const chat = { id: payload.chat_id, type: 'private', first_name: 'A' };
    if (method === 'getStickerSet') return sets.has(payload.name) ? ok(structuredClone(sets.get(payload.name))) : { ok: false, error_code: 400, description: 'Bad Request: STICKERSET_INVALID' };
    if (method === 'createNewStickerSet' && failCreate.length) return failCreate.shift();
    if (method === 'createNewStickerSet') { add(payload.name, payload.stickers.length, payload.title); return ok(true); }
    if (method === 'addStickerToSet' && addsLeft-- <= 0) return { ok: false, error_code: 400, description: 'Bad Request: <bad>' };
    if (method === 'deleteStickerFromSet') { for (const set of sets.values()) set.stickers = set.stickers.filter((x) => x.file_id !== payload.sticker); return ok(true); }
    if (method === 'addStickerToSet') { add(payload.name, 1); return ok(true); }
    if (method === 'sendPhoto') return ok({ message_id: ++messageId, date: 0, chat, photo: [{ file_id: 'p' + messageId }] });
    if (method.startsWith('send')) return ok({ message_id: ++messageId, date: 0, chat, text: payload.text });
    return ok(true);
  });
  const from = (id) => ({ id, is_bot: false, first_name: 'Ali' });
  const say = (id, text) => bot.handleUpdate({ update_id: updateId++, message: { message_id: ++messageId, date: 0, chat: { id, type: 'private', first_name: 'A' }, from: from(id), text, ...(text.startsWith('/') ? { entities: [{ type: 'bot_command', offset: 0, length: text.length }] } : {}) } });
  const tap = (id, data, messageRef = 5) => bot.handleUpdate({ update_id: updateId++, callback_query: { id: 'q', chat_instance: 'c', from: from(id), data, message: { message_id: messageRef, date: 1, chat: { id, type: 'private', first_name: 'A' }, text: 'x' } } });
  const texts = () => calls.filter(([m]) => m === 'sendMessage' || m === 'sendPhoto').map(([, p]) => p.text || p.caption);
  const last = () => texts().at(-1);
  const count = (prefix) => [...sets.values()].filter((s) => s.name.startsWith(prefix)).map((s) => s.stickers.length);
  const picker = () => calls.filter(([m, p]) => ['sendPhoto', 'editMessageMedia'].includes(m) && p.reply_markup?.inline_keyboard).at(-1)[1];
  const buttons = () => picker().reply_markup.inline_keyboard.flat().map((b) => b.callback_data);

  const templates = (prefix = '') => buttons().filter((d) => d?.startsWith('tpl:' + prefix)).length;
  await say(20, '/savdo');
  check('savdo bo‘limida faqat 16 ta stiker', templates('st-') === 16 && templates() === 16 && !buttons().includes('bulk'));
  await say(20, '/stiker');
  await tap(20, 'cat:anim');
  check('stiker yasashda animatsion shablonlar', templates('em-') === 16 && templates() === 16 && buttons().includes('cat:shop') && buttons().includes('cat:dev') && !buttons().includes('cat:adaptive'));
  await tap(20, 'mode:shop');
  check('eski «savdo» tugmasi ham ishlaydi', templates('st-') === 16);
  await tap(20, 'cat:dev');
  check('dasturchi bo‘limida faqat 15 ta stiker', templates('dv-') === 15 && templates() === 15);
  await say(20, '/emoji');
  const seen = new Set();
  for (const cat of ['anim', 'mono:0', 'mono:1', 'mono:2', 'mono:3', 'mono:4', 'label', 'name', 'adaptive']) {
    await tap(20, 'cat:' + cat);
    for (const d of buttons()) if (d?.startsWith('tpl:')) seen.add(d);
  }
  check('emoji yasash: toifalarda hamma 140 shablon, stikerlar yo‘q', seen.size === 140 && !buttons().includes('cat:shop') && ![...seen].some((d) => /tpl:(st|dv)-/.test(d)));
  check('raqamlar bir qatorda 6 tadan', core.CATEGORIES.every((c) => c.templates.length) && picker().reply_markup.inline_keyboard.filter((row) => row[0].callback_data?.startsWith('tpl:')).every((row) => row.length <= 6));
  await tap(20, 'cat:mono:4');
  const lastPage = picker().reply_markup.inline_keyboard.flat();
  check('qora to‘plam: sahifalar, umumiy raqamlar, 100 tadan kam tugma', core.getCategory('mono').templates.length === 103 && templates('mn-') === 7 && templates() === 7 &&
    lastPage.some((b) => b.text === '103') && lastPage.filter((b) => b.callback_data?.startsWith('cat:mono:')).length === 5 && lastPage.length < 100 && !buttons().includes('bulk') &&
    core.categoryPages(core.getCategory('mono')).every(({ image }) => require('fs').existsSync(`${__dirname}/assets/templates-${image}.png`)));
  const menuId = messageId, sentBefore = calls.length;
  await tap(20, 'cat:label', menuId);
  check('toifa o‘sha oynaning o‘zida almashadi', templates() === 11 && calls.slice(sentBefore).some(([m]) => m === 'editMessageMedia') && !calls.slice(sentBefore).some(([m]) => m === 'sendPhoto'));

  await tap(24, 'tpl:mn-coin');
  await say(24, 'Husayn');
  await tap(24, 'col:1');
  check('qora to‘plam: emoji odatdagi emoji paketiga tushadi', count('e').length === 1 && count('e')[0] === 1 && sets.size === 1);
  sets.clear();

  await say(21, 'Husayn');
  check('matn yozilsa — shu matn uchun shablon tanlanadi', last().includes('«Husayn»'));
  await tap(21, 'tpl:em-fire');
  check('matn qayta so‘ralmaydi, rang so‘raladi', last().includes('Rangni tanlang') && last().includes('2/2-qadam'));
  await tap(21, 'back');
  check('orqaga — matn qadami', last().includes('1/2-qadam') && last().includes('Matnni yuboring'));
  await tap(21, 'cancel');
  check('bekor qilish — tanlov oynasi', templates() === 16 && !last().includes('Husayn'));
  await tap(21, 'tpl:bank-card');
  await say(21, 'Ali');
  await tap(21, 'nolast');
  check('familiyasiz davom etish', last().includes('Karta raqamini') && last().includes('3/3-qadam'));
  await say(21, '/rasm');
  await tap(21, 'photo:as:sticker');
  check('rasmdan yasash: natija turi almashadi', calls.at(-1)[0] === 'editMessageText' && calls.at(-1)[1].reply_markup.inline_keyboard[0][1].text.includes('✅'));
  await say(21, '/start');
  check('/start — rasm va menyu', calls.at(-1)[0] === 'sendPhoto' && calls.at(-1)[1].caption.includes('Salom, Ali') && calls.at(-1)[1].reply_markup.keyboard.length === 4);
  await say(21, '📦 Mening paketlarim');
  check('eski menyu yozuvi ishlaydi, bo‘sh paketlar', last().includes('Hali paketingiz yo‘q'));

  await tap(20, 'tpl:st-salom');
  check('avval asosiy matn so‘raladi', last().includes('asosiy matnini') && last().includes('Assalomu alaykum'));
  await say(20, 'salom 😀');
  check('noto‘g‘ri asosiy matn rad etiladi', last().includes('40'));
  await say(20, '*Aksiya* boshlandi!');
  check('keyin pastki yozuv so‘raladi', last().includes('pastidagi yozuvni'));
  await tap(20, 'keep');
  await say(20, 'Mening Shop');
  check('rang so‘raladi', last().includes('Rangni tanlang'));
  await say(20, 'yashil');
  check('noto‘g‘ri rang rad etiladi', last().includes('rang kodini'));
  await tap(20, 'col:2');
  check('bitta stiker alohida paketga', count('u').join() === '1' && count('e').length === 0 && count('s').length === 0);
  await tap(20, 'col:2');
  check('eski rang tugmasi ishlamaydi', count('u').join() === '1');
  await tap(20, 'tpl:st-phone');
  await say(20, 'Shop');
  await say(20, 'abc');
  check('noto‘g‘ri telefon rad etiladi', last().includes('Telefon raqamni'));
  await say(20, PHONE);
  await say(20, '#ff8800');
  check('telefonli stiker, rang kodi bilan', count('u').join() === '2');

  await say(20, '/savdo');
  const packButton = picker().reply_markup.inline_keyboard.flat().find((b) => b.url?.includes('/addstickers/u'));
  check('bo‘limda o‘z paketi ko‘rinadi', packButton?.text.includes('(2)'));
  const before = calls.length;
  await tap(20, 'set');
  check('eski «butun to‘plam» tugmasi ishlamaydi', calls.slice(before).every(([m]) => m === 'answerCallbackQuery') && count('u').join() === '2');
  const refused = { ok: false, error_code: 400, description: 'Bad Request: <bad>' };
  const limited = (seconds) => ({ ok: false, error_code: 429, description: 'Too Many Requests', parameters: { retry_after: seconds } });
  const shown = () => calls.filter(([m]) => m === 'editMessageText').at(-1)[1].text;
  failCreate = [limited(0)];
  await tap(34, 'tpl:st-salom');
  await tap(34, 'keep');
  await say(34, 'Shop');
  await tap(34, 'col:1');
  check('bitta stiker ham 429 dan keyin qo‘shiladi', last().includes('yaratildi'));
  failCreate = [limited(224)];
  await tap(35, 'tpl:st-salom');
  await tap(35, 'keep');
  await say(35, 'Shop');
  await tap(35, 'col:1');
  check('uzoq cheklovda aniq vaqt aytiladi', shown().includes('4 daqiqa'));
  const makeOne = async (id) => { await tap(id, 'tpl:st-salom'); await say(id, 'Yangi *matn*'); await say(id, 'Shop'); await tap(id, 'col:1'); };
  failCreate = [refused];
  await makeOne(33);
  check('xato sababi oddiy userga ko‘rinmaydi', shown().includes('qo‘shib bo‘lmadi') && !shown().includes('bad'));
  failCreate = [refused];
  await makeOne(1);
  check('admin haqiqiy sababni ko‘radi', shown().includes('&lt;bad&gt;'));
  await makeOne(1);
  const { store } = bot;
  await store.setSetting('emojiChannel', { id: -100500, title: 'Kanal', username: null });
  const channel = () => calls.filter(([m, p]) => p.chat_id === -100500);
  const settle = async (count) => { for (let i = 0; i < 200 && channel().length < count; i++) await new Promise((resolve) => setTimeout(resolve, 10)); };
  const sticker = async (id, command, template, ...texts) => { await say(id, command); await tap(id, `tpl:${template}`); for (const text of texts) await say(id, text); };
  await makeOne(41);
  await settle(1);
  const [info] = channel();
  check('yangi savdo paketi haqida kanalga xabar boradi', channel().length === 1 && info[0] === 'sendMessage' && info[1].text.includes('Yangi stiker paket') && info[1].text.includes('Savdo stikerlari') && info[1].text.includes('/addstickers/') && !info[1].text.includes('YANGI MATN'));
  await sticker(41, '/stiker', 'purple-label', 'Salom');
  await settle(2);
  check('yangi stiker paketi ham yuboriladi', channel().length === 2 && channel()[1][1].text.includes('Yangi stiker paket'));
  await sticker(41, '/emoji', 'purple-label', 'Salom');
  await settle(3);
  check('yangi emoji paketi yuboriladi', channel().length === 3 && channel()[2][1].text.includes('Yangi emoji paket') && channel()[2][1].text.includes('/addemoji/'));
  await tap(41, 'ban:blue');
  await say(41, 'Salom');
  await tap(41, 'col:1');
  await settle(4);
  check('yangi banner paketi yuboriladi', channel().length === 4 && channel()[3][1].text.includes('Bannerlar'));
  const packed = [...sets.values()].reduce((sum, set) => sum + set.stickers.length, 0);
  await makeOne(41);
  await sticker(41, '/emoji', 'purple-label', 'Yana');
  await sticker(42, '/stiker', 'st-phone', 'Shop', PHONE);
  await tap(42, 'col:1');
  await new Promise((resolve) => setTimeout(resolve, 100));
  check('bor paketga qo‘shilgan emoji va telefon raqamli paket kanalga chiqmaydi', channel().length === 4 && [...sets.values()].reduce((sum, set) => sum + set.stickers.length, 0) === packed + 3);
  await store.deleteSetting('emojiChannel');
  for (const name of [...sets.keys()]) if (!name.startsWith('u')) sets.delete(name);

  await tap(1, 'tpl:dv-react');
  await say(1, 'React *zo‘r*');
  await say(1, 'Shop');
  await tap(1, 'col:2');
  check('dasturchi stikeri alohida paketga', count('d').join() === '1' && last().includes('yaratildi'));
  await say(1, '/paket');
  check('/paket da dasturchi paketi', last().includes('Dasturchi 3D stikerlari'));
  await say(1, '/paket');
  check('/paket da ko‘rinadi', last().includes('Savdo stikerlari'));
  await tap(1, 'tpl:purple-label');
  await say(1, 'Salom');
  check('emoji shablonlari avvalgidek', count('s').length + count('e').length === 1);
  await say(20, '/emoji');
  await tap(20, 'tpl:em-fire');
  await say(20, 'Salom dunyo');
  check('yangi emoji: matndan keyin rang so‘raladi', last().includes('Rangni tanlang'));
  const emojiBefore = count('e').reduce((a, b) => a + b, 0);
  await tap(20, 'col:1');
  check('yangi emoji: emoji paketga qo‘shiladi', count('e').reduce((a, b) => a + b, 0) === emojiBefore + 1);

  const banners = () => [...sets.values()].filter((s) => s.name.startsWith('b'));
  await say(30, '/banner');
  check('banner: 17 ta uslub', buttons().filter((d) => d?.startsWith('ban:')).length === 17);
  await tap(30, 'ban:blue');
  await say(30, 'salom 😀');
  check('banner: noto‘g‘ri matn rad etiladi', last().includes('Banner matni'));
  await say(30, 'HUSAYN SHOP');
  check('banner: rang so‘raladi', last().includes('Rangni tanlang'));
  await say(30, '#1d6cf6');
  check('banner: birinchi banner paket ochadi', banners().length === 1 && banners()[0].stickers.length === 4 && last().includes('Banner tayyor'));
  await tap(30, 'col:1');
  check('banner: eski rang tugmasi qayta yaratmaydi', banners().length === 1);
  const makeBanner = async () => { await tap(30, 'ban:ruby'); await say(30, 'Salom'); await tap(30, 'col:0'); };
  await makeBanner();
  check('banner: ikkinchisi ham o‘sha paketga', banners().length === 1 && banners()[0].stickers.length === 8);
  addsLeft = 2;
  await makeBanner();
  addsLeft = Infinity;
  check('banner: xatoda yarim banner qolmaydi', banners().length === 1 && banners()[0].stickers.length === 8);
  add(banners()[0].name, 190);
  await makeBanner();
  check('banner: paket to‘lsa yangisi ochiladi, banner bo‘linmaydi', banners().length === 2 && banners()[0].stickers.length === 198 && banners()[1].stickers.length === 4);
  await say(30, '/paket');
  check('banner: /paket da ko‘rinadi', last().includes('Bannerlar'));

  const packs = (await bot.studioApi().routes.packs.handler(from(30), {})).body.packs;
  check('Studio: paketlar ro‘yxati, to‘lganidan keyingisi ham', packs.map((p) => p.title).join() === 'Bannerlar,Bannerlar 2' && packs[0].count === 198 && packs[0].items.length === 5);
  const app = await bot.createEmojiFromApp(from(1), { templateId: 'st-phone', text: 'Shop', phone: PHONE, thickness: 1.2 });
  const bad = await bot.createEmojiFromApp(from(1), { templateId: 'st-phone', text: 'Shop', thickness: 1.2 });
  const titled = await bot.createEmojiFromApp(from(1), { templateId: 'st-uc', text: 'Shop', title: 'Yangi *UC*', thickness: 1.2 });
  const badTitle = await bot.createEmojiFromApp(from(1), { templateId: 'st-uc', text: 'Shop', title: '😀', thickness: 1.2 });
  check('Mini App’dan asosiy matn', titled.status === 200 && badTitle.status === 400);
  check('Mini App’dan stiker', app.status === 200 && app.body.link.includes('/addstickers/') && bad.status === 400);
}

async function testIcons() {
  const icons = require('./icons'), list = require('./icon-list');
  const sent = [], sets = new Map();
  let premium = false, refuse = false;
  const { Api, GrammyError } = require('grammy');
  const api = new Api('1:test');
  const raw = async (method, payload) => {
    sent.push([method, payload]);
    if (method === 'getStickerSet') return sets.has(payload.name) ? { ok: true, result: { stickers: sets.get(payload.name) } } : { ok: false, error_code: 400, description: 'Bad Request: STICKERSET_INVALID' };
    const add = (name, stickers) => sets.set(name, [...(sets.get(name) || []), ...stickers.map((s) => ({ custom_emoji_id: 'id' + s.emoji_list[0] }))]);
    if (method === 'createNewStickerSet') add(payload.name, payload.stickers);
    if (method === 'addStickerToSet') add(payload.name, [payload.sticker]);
    if (refuse && JSON.stringify(payload).includes('icon_custom_emoji_id')) return { ok: false, error_code: 400, description: 'Bad Request: icon emoji invalid' };
    return { ok: true, result: { message_id: 1, entities: premium ? [{ type: 'custom_emoji' }] : [] } };
  };
  api.config.use((prev, method, payload) => raw(method, payload));
  const options = { botUsername: 'test_bot', ownerIds: [1] };
  check('ikonka: Premium bo‘lmasa yoqilmaydi', (await icons.setup(api, options)) === false && [...sets.values()][0].length === list.length);
  premium = true;
  const created = sent.filter(([m]) => m === 'addStickerToSet').length;
  check('ikonka: paket bir marta yaratiladi', await icons.setup(api, options) && sent.filter(([m]) => m === 'addStickerToSet').length === created && sets.size === 1);
  const send = async (payload) => { sent.length = 0; const res = await icons.transformer(raw, 'sendMessage', payload); return [res, sent.at(-1)[1], sent.length]; };
  const message = { chat_id: 5, parse_mode: 'HTML', text: '✅ <b>Tayyor</b> <code>✅</code> <tg-emoji emoji-id="7">🔥</tg-emoji>',
    reply_markup: { inline_keyboard: [[{ text: '⬅️ Orqaga', callback_data: 'a' }, { text: '✖️ Yo‘q', callback_data: 'b' }, { text: '7', callback_data: 'c' }]] } };
  const [, out] = await send(message);
  const [back, no, seven] = out.reply_markup.inline_keyboard[0];
  check('ikonka: xabar va tugmalar', out.text === '<tg-emoji emoji-id="id✅">✅</tg-emoji> <b>Tayyor</b> <code>✅</code> <tg-emoji emoji-id="7">🔥</tg-emoji>' &&
    back.text === 'Orqaga' && back.icon_custom_emoji_id === 'id⬅️' && no.style === 'danger' && seven.style === 'primary' && message.reply_markup.inline_keyboard[0][0].text === '⬅️ Orqaga');
  const [, channel] = await send({ ...message, chat_id: -100 });
  check('ikonka: kanalda oddiy emoji, tugma rangli', channel.text === message.text && channel.reply_markup.inline_keyboard[0][0].text === '⬅️ Orqaga' && channel.reply_markup.inline_keyboard[0].every((b) => b.style));
  refuse = true;
  const [res, plain, tries] = await send(message);
  check('ikonka: rad etilsa oddiy emoji bilan yuboriladi', res.ok && tries === 2 && plain.reply_markup.inline_keyboard[0][0].text === '⬅️ Orqaga');
  check('ikonka: pastki menyu yozuvi tanib olinadi', icons.fullLabel('Emoji yasash') === '✨ Emoji yasash' && icons.fullLabel('Bekor qilish') === '✖️ Bekor qilish' && !icons.fullLabel('Salom'));
  icons.use(null);
  const covered = new Set(list.flatMap((icon) => icon.emojis));
  const files = ['index.js', 'billing.js', 'files.js', 'referral.js', 'subscription.js', 'admin.js', 'photo-emoji.js', 'ui.js'].map((f) => require('fs').readFileSync(`${__dirname}/${f}`, 'utf8')).join('');
  const missing = [...new Set(files.match(/\p{RGI_Emoji}/gv))].filter((emoji) => !covered.has(emoji) && !covered.has(emoji.replace('\uFE0F', '')));
  check(`ikonka: hamma emojilarga ikonka bor ${missing.join(' ')}`, !missing.length);
}

function testBanners() {
  const banner = require('./banner');
  for (const { id, colors } of banner.STYLES) {
    const make = (text, color) => banner.makeBanner({ styleId: id, text, color, watermark: 'emoji_bot' });
    const long = make('Щ'.repeat(24)), short = make('A'), green = make('HUSAYN SHOP', '#12a150');
    const json = green.tiles.map(open);
    const used = new Set(json.flatMap((tile) => core.colorKeys(tile, null)));
    check(`banner ${id}: bo‘laklar, hajm, rang`, long.count === 8 && short.count === 4 && [...long.tiles, ...short.tiles].every((tgs) => tgs.length < 64 * 1024) &&
      json.every((tile) => tile.w === 512 && tile.h === 512 && tile.fr === 60 && tile.op <= 180 && !/null|NaN/.test(JSON.stringify(tile))) && used.has('#12a150') && !used.has(colors[0]));
  }
  const two = banner.makeBanner({ styleId: 'blue', text: 'Emojieee Bot | Obuna bo‘ling' }).tiles.map(open);
  check('banner: ikki yozuv almashadi', two.every((tile) => tile.layers.filter((l) => l.nm === 'text').length === 2) && !banner.validText('a | b | c'));
  check('banner: matn chegaralari', banner.validText('Do‘stlar!') && !banner.validText('a'.repeat(25)) && !banner.validText('...') && !banner.validText('😀'));
}

testTemplates();
testBanners();
testFlow().then(testIcons).catch((error) => { failed++; console.log('✗ test:', error.stack); }).finally(() => {
  console.log(failed ? `\n${failed} ta xato` : '\nStiker testlari o‘tdi');
  process.exit(failed ? 1 : 0);
});
