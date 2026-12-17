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
  const { glyphs } = JSON.parse(require('fs').readFileSync(`${__dirname}/../templates/glyphs.json`, 'utf8')).weights['1.2'];
  check('ruscha harflar shrifti butun', [...'аеорсуВОРС'].every((ch, i) => glyphs[ch].contours.flat().length === glyphs['aeopcyBOPC'[i]].contours.flat().length));
  check('telefon formatlari', core.phoneLines('901234567') === '+998 90\n123 45 67' && core.phoneLines('+7 999 123-45-67') === '+799912\n34567' && core.phoneLines('salom') === null);
}

async function testFlow() {
  const sets = new Map(), calls = [];
  let messageId = 10, updateId = 1, failAfter = Infinity, failCreate = [];
  bot.botInfo = { id: 1, is_bot: true, first_name: 'Bot', username: 'test_bot' };
  const add = (name, count, title) => {
    const set = sets.get(name) || { name, title, stickers: [] };
    for (let i = 0; i < count; i++) set.stickers.push({ file_id: `${name}-${set.stickers.length}`, file_unique_id: 'u' });
    sets.set(name, set);
  };
  bot.api.config.use(async (prev, method, payload) => {
    calls.push([method, payload]);
    const ok = (result) => ({ ok: true, result });
    const chat = { id: payload.chat_id, type: 'private', first_name: 'A' };
    if (method === 'getStickerSet') return sets.has(payload.name) ? ok(structuredClone(sets.get(payload.name))) : { ok: false, error_code: 400, description: 'Bad Request: STICKERSET_INVALID' };
    if (method === 'createNewStickerSet' && failCreate.length) return failCreate.shift();
    if (method === 'createNewStickerSet') { add(payload.name, payload.stickers.length, payload.title); return ok(true); }
    if (method === 'addStickerToSet') {
      if (failAfter-- <= 0) return { ok: false, error_code: 400, description: 'Bad Request: test' };
      add(payload.name, 1); return ok(true);
    }
    if (method === 'sendPhoto') return ok({ message_id: ++messageId, date: 0, chat, photo: [{ file_id: 'p' + messageId }] });
    if (method.startsWith('send')) return ok({ message_id: ++messageId, date: 0, chat, text: payload.text });
    return ok(true);
  });
  const from = (id) => ({ id, is_bot: false, first_name: 'Ali' });
  const say = (id, text) => bot.handleUpdate({ update_id: updateId++, message: { message_id: ++messageId, date: 0, chat: { id, type: 'private', first_name: 'A' }, from: from(id), text, ...(text.startsWith('/') ? { entities: [{ type: 'bot_command', offset: 0, length: text.length }] } : {}) } });
  const tap = (id, data) => bot.handleUpdate({ update_id: updateId++, callback_query: { id: 'q', chat_instance: 'c', from: from(id), data, message: { message_id: 5, date: 1, chat: { id, type: 'private', first_name: 'A' }, text: 'x' } } });
  const texts = () => calls.filter(([m]) => m === 'sendMessage' || m === 'sendPhoto').map(([, p]) => p.text || p.caption);
  const last = () => texts().at(-1);
  const count = (prefix) => [...sets.values()].filter((s) => s.name.startsWith(prefix)).map((s) => s.stickers.length);
  const buttons = () => calls.filter(([m]) => m === 'sendPhoto').at(-1)[1].reply_markup.inline_keyboard.flat().map((b) => b.callback_data);

  await say(20, '/stiker');
  check('stiker rejimida 16 ta shablon va to‘plam tugmasi', buttons().filter((d) => d?.startsWith('tpl:st-')).length === 16 && buttons().includes('set') && buttons().filter((d) => d?.startsWith('tpl:')).length === 16);
  await say(20, '/emoji');
  check('emoji rejimida stiker shablonlari yo‘q', !buttons().some((d) => d?.startsWith('tpl:st-')) && buttons().filter((d) => d?.startsWith('tpl:')).length === 17);

  await tap(20, 'tpl:st-salom');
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

  await tap(20, 'set');
  await say(20, `Shop\n${PHONE}`);
  await tap(20, 'col:0');
  check('bor paketga 16 ta qo‘shiladi', count('u').join() === '18' && texts().some((t) => t.includes('16 ta stiker')));
  await tap(20, 'set');
  await say(20, 'Shop');
  await tap(20, 'col:1');
  check('bepul limit yetmasa — to‘plam yasalmaydi', count('u').join() === '18' && last().includes('12/30'));

  await tap(1, 'set');
  await say(1, 'Shop');
  await tap(1, 'col:1');
  const created = calls.filter(([m]) => m === 'createNewStickerSet').at(-1)[1];
  check('telefonsiz to‘plam — 15 ta, bittalab', created.user_id === 1 && created.stickers.length === 1 && sets.get(created.name).stickers.length === 15);
  const refused = { ok: false, error_code: 400, description: 'Bad Request: <bad>' };
  const makeSet = async (id) => { await tap(id, 'set'); await say(id, 'Shop'); await tap(id, 'col:1'); };
  failCreate = [refused];
  await makeSet(31);
  check('birinchi stiker o‘tmasa ham qolgani qo‘shiladi', texts().some((t) => t.includes('15 tadan <b>14 ta')));
  failCreate = [{ ok: false, error_code: 429, description: 'Too Many Requests', parameters: { retry_after: 0 } }];
  await makeSet(32);
  check('429 bo‘lsa kutib qayta uriniladi', texts().at(-2).includes('15 ta stiker') || last().includes('15 ta stiker'));
  check('kutish vaqti foydalanuvchiga aytiladi', calls.some(([m, p]) => m === 'editMessageText' && p.text.includes('o‘zi davom etadi')));
  const limited = (seconds) => ({ ok: false, error_code: 429, description: 'Too Many Requests', parameters: { retry_after: seconds } });
  const shown = () => calls.filter(([m]) => m === 'editMessageText').at(-1)[1].text;
  failCreate = [limited(0)];
  await tap(34, 'tpl:st-salom');
  await say(34, 'Shop');
  await tap(34, 'col:1');
  check('bitta stiker ham 429 dan keyin qo‘shiladi', last().includes('yaratildi'));
  failCreate = [limited(224)];
  await tap(35, 'tpl:st-salom');
  await say(35, 'Shop');
  await tap(35, 'col:1');
  check('uzoq cheklovda aniq vaqt aytiladi', shown().includes('4 daqiqa'));
  failCreate = [refused, refused, refused];
  await makeSet(33);
  check('to‘plam yaralmasa — sabab oddiy userga ko‘rinmaydi', last().includes('To‘plamni yaratib bo‘lmadi') && !last().includes('bad') && !failCreate.length);
  failCreate = [refused, refused, refused];
  const ownName = created.name, ownSet = sets.get(ownName);
  sets.delete(ownName);
  await makeSet(1);
  sets.set(ownName, ownSet);
  check('admin haqiqiy sababni ko‘radi', last().includes('&lt;bad&gt;'));
  failAfter = 3;
  await tap(1, 'again');
  await say(1, 'Shop');
  await tap(1, 'col:1');
  failAfter = Infinity;
  check('yarmida uzilsa — qo‘shilgani aniq aytiladi', texts().some((t) => t.includes('15 tadan <b>3 ta')));

  const own = [...sets.values()].find((s) => s.name === created.name);
  while (own.stickers.length < 110) own.stickers.push({ file_id: 'x', file_unique_id: 'x' });
  await tap(1, 'set');
  await say(1, 'Shop');
  await tap(1, 'col:1');
  check('joy yetmasa — to‘plam yangi paketga butunligicha', sets.get(created.name.replace('_by_', '_2_by_'))?.stickers.length === 15);

  await say(1, '/paket');
  check('/paket da ko‘rinadi', last().includes('Savdo stikerlari'));
  await tap(1, 'tpl:purple-label');
  await say(1, 'Salom');
  check('emoji shablonlari avvalgidek', count('s').length + count('e').length === 1);

  const app = await bot.createEmojiFromApp(from(1), { templateId: 'st-phone', text: 'Shop', phone: PHONE, thickness: 1.2 });
  const bad = await bot.createEmojiFromApp(from(1), { templateId: 'st-phone', text: 'Shop', thickness: 1.2 });
  check('Mini App’dan stiker', app.status === 200 && app.body.link.includes('/addstickers/') && bad.status === 400);
}

testTemplates();
testFlow().catch((error) => { failed++; console.log('✗ test:', error.stack); }).finally(() => {
  console.log(failed ? `\n${failed} ta xato` : '\nStiker testlari o‘tdi');
  process.exit(failed ? 1 : 0);
});
