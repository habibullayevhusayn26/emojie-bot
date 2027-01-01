for (const key of ['MONGODB_URI', 'RENDER_EXTERNAL_URL', 'WEBAPP_URL']) delete process.env[key];
process.env.BOT_TOKEN = '1:test';
process.env.ADMIN_IDS = '1';
const bot = require('./index');
const { store, billing } = bot;

const DAY = 24 * 60 * 60 * 1000;
let failed = 0;
const check = (name, ok) => { if (!ok) failed++; console.log(`${ok ? '✓' : '✗'} promokod: ${name}`); };

async function main() {
  const sets = new Map(), calls = [];
  let messageId = 10, updateId = 1, unique = 0, refuse = false;
  bot.botInfo = { id: 1, is_bot: true, first_name: 'Bot', username: 'test_bot' };
  bot.api.config.use(async (prev, method, payload) => {
    calls.push([method, payload]);
    const ok = (result) => ({ ok: true, result });
    const chat = { id: payload.chat_id, type: 'private', first_name: 'A' };
    if (method === 'getStickerSet') return sets.has(payload.name) ? ok(structuredClone(sets.get(payload.name))) : { ok: false, error_code: 400, description: 'Bad Request: STICKERSET_INVALID' };
    if (['createNewStickerSet', 'addStickerToSet'].includes(method)) {
      if (refuse) return { ok: false, error_code: 400, description: 'Bad Request: bad' };
      const set = sets.get(payload.name) || { name: payload.name, title: payload.title, stickers: [] };
      for (const _ of payload.stickers || [payload.sticker]) set.stickers.push({ file_id: `f${++unique}`, file_unique_id: `u${unique}`, custom_emoji_id: String(unique) });
      sets.set(payload.name, set);
      return ok(true);
    }
    if (method === 'sendPhoto') return ok({ message_id: ++messageId, date: 0, chat, photo: [{ file_id: 'p' + messageId }] });
    if (method.startsWith('send')) return ok({ message_id: ++messageId, date: 0, chat, text: payload.text });
    return ok(true);
  });
  const from = (id) => ({ id, is_bot: false, first_name: 'Ali' });
  const chat = (id) => ({ id, type: 'private', first_name: 'A' });
  const say = (id, text) => bot.handleUpdate({ update_id: updateId++, message: { message_id: ++messageId, date: 0, chat: chat(id), from: from(id), text,
    ...(text.startsWith('/') ? { entities: [{ type: 'bot_command', offset: 0, length: text.split(' ')[0].length }] } : {}) } });
  const tap = (id, data) => bot.handleUpdate({ update_id: updateId++, callback_query: { id: 'q', chat_instance: 'c', from: from(id), data, message: { message_id: 5, date: 1, chat: chat(id), text: 'x' } } });
  const last = (id) => calls.findLast(([m, p]) => ['sendMessage', 'editMessageText'].includes(m) && p.chat_id === id)[1];
  const buttons = (id) => last(id).reply_markup.inline_keyboard.flat().map((b) => b.callback_data);
  const made = () => [...sets.values()].reduce((sum, set) => sum + set.stickers.length, 0);
  const emoji = async (id, text) => { await tap(id, 'tpl:purple-label'); await say(id, text); };
  const create = async (code, kind, value, uses) => {
    await tap(1, 'adm:promo:new');
    await say(1, code);
    await tap(1, `adm:promo:k:${kind}`);
    if (value) await say(1, String(value));
    await (uses ? say(1, String(uses)) : tap(1, 'adm:promo:nolimit'));
  };
  const enter = async (id, code) => { await say(id, '🏷 Promokod'); await say(id, code); };
  await billing.saveSettings({ free: 0 });

  await create('2027', 'week');
  const week = await store.getPromo('2027');
  check('admin 1 haftalik kod yaratadi', week?.kind === 'days' && week.value === 7 && week.maxUses === 0 && last(1).text.includes('yaratildi'));
  await create('182dsjds', 'count', 2, 2);
  const count = await store.getPromo('182DSJDS');
  check('admin emojilar soni bo‘yicha kod yaratadi', count?.kind === 'count' && count.value === 2 && count.maxUses === 2);
  await tap(1, 'adm:promo:new');
  await say(1, '2027');
  check('takroriy kod yaratilmaydi', last(1).text.includes('allaqachon'));
  await say(1, 'yo‘q kod');
  check('noto‘g‘ri kod yaratilmaydi', last(1).text.includes('3–32'));
  await say(1, '/help');
  await say(1, 'SALOM');
  check('buyruq yaratishni to‘xtatadi', !(await store.getPromo('SALOM')));
  await tap(7, 'adm:promo:new');
  await say(7, 'HACK');
  check('oddiy user kod yarata olmaydi', !(await store.getPromo('HACK')));

  await say(7, '/start');
  check('/start promokodni eslatadi, menyuda tugma bor', calls.some(([m, p]) => m === 'sendPhoto' && p.caption.includes('Promokod') && JSON.stringify(p.reply_markup).includes('🏷 Promokod')));
  await enter(7, '2027');
  const until = (await store.getUser(7)).promoUntil;
  check('1 hafta bepul beriladi', Math.abs(until - Date.now() - 7 * DAY) < 10000 && last(7).text.includes('qabul qilindi'));
  for (const text of ['A', 'B', 'C']) await emoji(7, text);
  check('muddat ichida cheksiz bepul', made() === 3 && (await billing.status(7)).cost === 0);
  await enter(7, '2027');
  check('bir kod ikki marta ishlamaydi', last(7).text.includes('avval ishlatgansiz') && (await store.getPromo('2027')).used === 1);
  (await store.getUser(7)).promoUntil = new Date(Date.now() - 1000);
  check('muddat tugasa pullik', (await billing.status(7)).cost === 2);

  await emoji(8, 'Uch');
  check('balans yetmasa promokod tugmasi chiqadi', buttons(8).includes('promo'));
  await tap(8, 'promo');
  await say(8, ' 182DSjds ');
  const order = buttons(8).find((d) => d?.startsWith('ord:'));
  check('promokoddan keyin buyurtma davom etadi', Boolean(order) && last(8).text.includes('«Uch»') && last(8).text.includes('bepul'));
  refuse = true;
  await tap(8, order);
  refuse = false;
  check('xatoda bepul emoji qaytariladi', (await store.getUser(8)).promoLeft === 2 && made() === 3);
  await emoji(8, 'Bir');
  await emoji(8, 'Ikki');
  check('berilgan sondan keyin pullik', made() === 5 && (await billing.status(8)).promoLeft === 0 && (await billing.status(8)).cost === 2);
  await store.touchUser(from(9));
  await store.touchUser(from(10));
  await Promise.all([say(9, '/promokod 182dsjds'), say(10, '/promokod 182dsjds')]);
  const winners = (await Promise.all([9, 10].map((id) => store.getUser(id)))).filter((u) => u.promoLeft === 2).length;
  check('foydalanish limiti bir vaqtda ham buzilmaydi', winners === 1 && (await store.getPromo('182DSJDS')).used === 2);

  await say(11, '/promokod');
  await tap(11, 'tpl:purple-label');
  await say(11, '2027');
  check('boshqa tugma bosilsa matn promokod deb olinmaydi', !(await store.getUser(11)).promos && last(11).text.includes('«2027»'));
  await say(12, '/promokod');
  for (let i = 0; i < 10; i++) await say(12, `XATO${i}`);
  await say(12, '2027');
  check('ko‘p xato urinish to‘xtatiladi', last(12).text.includes('Juda ko‘p') && !(await store.getUser(12)).promos);

  const studio = (id, code) => bot.studioApi().routes.promo.handler(from(id), { code });
  const good = await studio(14, ' 2027 '), again = await studio(14, '2027'), bad = await studio(14, { $ne: 1 });
  check('Studio: kod qabul qilinadi', good.status === 200 && good.body.gift.includes('7 kun') && good.body.balance.cost === 0);
  check('Studio: takroriy va noto‘g‘ri kod rad etiladi', again.status === 400 && again.body.error.includes('avval') && bad.status === 400);
  check('Studio: urinishlar cheklovi bot bilan umumiy', (await studio(12, '2027')).status === 429);

  await tap(1, 'adm:promo:del:2027');
  check('admin kodni o‘chiradi', !(await store.getPromo('2027')) && !last(1).text.includes('2027'));
  await say(13, '/promokod 2027');
  check('o‘chirilgan kod ishlamaydi', last(13).text.includes('topilmadi'));
}

main().catch((error) => { failed++; console.log('✗ test:', error.stack); }).finally(() => {
  console.log(failed ? `\n${failed} ta xato` : '\nPromokod testlari o‘tdi');
  process.exit(failed ? 1 : 0);
});
