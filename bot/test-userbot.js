for (const key of ['USERBOT_SESSION', 'TG_API_ID', 'TG_API_HASH', 'MONGODB_URI']) delete process.env[key];
const { Bot, Composer } = require('grammy');
const { createStore } = require('./db');
const { createLogin, parseCredentials, parsePhone } = require('./userbot-auth');
const { createUserbot, createVault } = require('./userbot');
const { createPremium } = require('./premium');
const { attachUserbotPanel } = require('./admin-userbot');

const HASH = '0123456789abcdef0123456789abcdef';
let failed = 0;
const check = (name, ok) => { if (!ok) failed++; console.log(`${ok ? '✓' : '✗'} avtoto‘lov: ${name}`); };
const rpcError = (errorMessage) => Object.assign(new Error(errorMessage), { errorMessage });

const telegram = { code: '12345', password: 'maxfiy parol', accountId: 777, messages: [], calls: [], open: 0, revoked: false, badApi: false };
function fakeClient(config) {
  let alive = false;
  return {
    config, connected: true,
    session: { save: () => `session-${telegram.accountId}` },
    async connect() { alive = true; telegram.open++; },
    async destroy() { if (alive) telegram.open--; alive = false; },
    async invoke(request) {
      telegram.calls.push(request.className);
      if (request.className === 'auth.SendCode') {
        if (telegram.badApi) throw rpcError('API_ID_INVALID');
        return { phoneCodeHash: 'hash', type: { className: 'auth.SentCodeTypeApp', length: 5 } };
      }
      if (request.className === 'auth.SignIn') {
        if (request.phoneCode !== telegram.code) throw rpcError('PHONE_CODE_INVALID');
        throw rpcError('SESSION_PASSWORD_NEEDED');
      }
      if (request.className === 'auth.CheckPassword') {
        if (request.password !== telegram.password) throw rpcError('PASSWORD_HASH_INVALID');
        return { className: 'auth.Authorization' };
      }
      return {};
    },
    async checkAuthorization() { return config.session === `session-${telegram.accountId}`; },
    async getMe() { return { id: telegram.accountId, username: `karta${telegram.accountId}` }; },
    async getInputEntity() { return {}; },
    addEventHandler() {},
    async getMessages() { if (telegram.revoked) throw rpcError('AUTH_KEY_UNREGISTERED'); return telegram.messages; }
  };
}

function createChat({ store, userbot }) {
  const bot = new Bot('1:test', { botInfo: { id: 1, is_bot: true, first_name: 'Bot', username: 'test_bot' } });
  const sent = [], deleted = [];
  let messageId = 100, updateId = 1;
  bot.api.config.use(async (prev, method, payload) => {
    if (method === 'deleteMessage') deleted.push(payload.message_id);
    if (method === 'sendMessage' || method === 'editMessageText') sent.push(payload);
    return { ok: true, result: method === 'sendMessage' ? { message_id: ++messageId, date: 0, chat: { id: 1, type: 'private' }, text: payload.text } : true };
  });
  const sessions = new Map();
  const session = (id) => { if (!sessions.has(id)) sessions.set(id, { admin: null }); return sessions.get(id); };
  const admin = new Composer();
  const login = createLogin({ createClient: fakeClient, hashPassword: async (_, password) => password, onSuccess: (config) => userbot.connect(config) });
  attachUserbotPanel({ only: admin.filter((ctx) => ctx.from?.id === 1), session, userbot, persistent: false, mainKeyboard: () => ({ keyboard: [[{ text: 'menyu' }]] }), login });
  bot.use(admin);
  const passed = [];
  bot.on('message', (ctx) => { passed.push(ctx.message.text); });
  const from = (id) => ({ id, is_bot: false, first_name: 'Admin' });
  return {
    sent, deleted, passed, session, login,
    last: () => sent.at(-1),
    async say(text, { id = 1, type = 'private', extra = {} } = {}) {
      const message_id = ++messageId;
      await bot.handleUpdate({ update_id: updateId++, message: { message_id, date: 0, chat: { id, type, first_name: 'A' }, from: from(id), ...(text ? { text } : {}), ...extra } });
      return message_id;
    },
    tap: (data, id = 1) => bot.handleUpdate({ update_id: updateId++, callback_query: { id: 'q', chat_instance: 'c', from: from(id), data, message: { message_id: 100, date: 1, chat: { id, type: 'private', first_name: 'A' }, text: 'x' } } }),
    async type(code) { for (const digit of code) await this.tap(`adm:ub:k:${digit}`); }
  };
}

async function main() {
  check('api kalit matndan ajratiladi', parseCredentials(`App api_id: 12345678\nApp api_hash: ${HASH}`)?.apiId === 12345678 && parseCredentials('12345678') === null);
  check('telefon raqam', parsePhone('90 123 45 67') === '+998901234567' && parsePhone('+7 (999) 123-45-67') === '+79991234567' && parsePhone('salom') === null);
  const vault = createVault('token-1');
  check('sessiya shifrlanadi', !vault.seal('session').includes('session') && vault.open(vault.seal('session')) === 'session');
  check('boshqa bot tokeni sessiyani ocholmaydi', createVault('token-2').open(vault.seal('session')) === null);

  const store = createStore();
  const received = [];
  const options = { store, token: '1:test', createClient: fakeClient, onMessage: async (message) => { received.push(message); } };
  const userbot = createUserbot(options);
  await userbot.start();
  check('boshida ulanmagan', !userbot.status().connected);
  const chat = createChat({ store, userbot });

  await chat.tap('adm:ub', 2);
  check('begona odamga panel ochilmaydi', chat.sent.length === 0);
  await chat.tap('adm:ub');
  check('panel ochiladi', chat.last().text.includes('Avtoto‘lov'));

  await chat.tap('adm:ub:login');
  check('api kalit so‘raladi', chat.last().text.includes('my.telegram.org'));
  const apiMessage = await chat.say(`12345678 ${HASH}`);
  check('telefon so‘raladi, kalit xabari o‘chiriladi', chat.last().text.includes('Telefon raqam') && chat.deleted.includes(apiMessage));
  telegram.badApi = true;
  await chat.say('+998901234567');
  check('noto‘g‘ri api kalit — qayta so‘raladi', chat.last().text.includes('my.telegram.org') && telegram.open === 0);
  telegram.badApi = false;
  await chat.say(`12345678 ${HASH}`);
  await chat.say('', { extra: { contact: { phone_number: '998901234567', first_name: 'A', user_id: 1 } } });
  check('kod tugmalari chiqadi', chat.last().text.includes('• • • • •') && chat.last().reply_markup.inline_keyboard.length === 5);

  await chat.type('12');
  check('terilgan raqamlar ko‘rinadi', chat.last().text.includes('1 2 • • •'));
  await chat.tap('adm:ub:k:del');
  check('oxirgi raqam o‘chadi', chat.last().text.includes('1 • • • •'));
  await chat.type('9999');
  check('noto‘g‘ri kod — qayta terish', chat.last().text.includes('Kod noto‘g‘ri') && chat.last().text.includes('• • • • •'));
  await chat.say('12345');
  check('kod chatga yozilsa — ogohlantirish', chat.last().text.includes('Yangi kod') && telegram.calls.filter((c) => c === 'auth.SignIn').length === 1);
  await chat.tap('adm:ub:resend');
  await chat.type('12345');
  check('ikki bosqichli parol so‘raladi', chat.last().text.includes('parol'));
  const wrong = await chat.say('xato');
  check('noto‘g‘ri parol', chat.last().text.includes('Parol noto‘g‘ri') && chat.deleted.includes(wrong));
  telegram.messages = [{ id: 5, message: 'test', date: 1 }];
  const right = await chat.say(telegram.password);
  check('akkaunt ulandi', userbot.status().connected && chat.last().text.includes('@karta777'));
  check('parol xabari o‘chirildi', chat.deleted.includes(right));
  check('login ulanishi yopildi, bitta ulanish qoldi', telegram.open === 1);
  check('eski xabarlar o‘qildi', received.length === 1 && received[0].account === '777');

  const raw = JSON.stringify(await store.getSetting('userbot'));
  check('bazada sessiya, kalit va parol ochiq yozilmagan', !raw.includes('session-777') && !raw.includes(HASH) && !raw.includes(telegram.password));
  check('chat sessiyasida maxfiy narsa yo‘q', chat.session(1).admin === null);

  const restarted = createUserbot(options);
  await restarted.start();
  check('qayta ishga tushganda o‘zi ulanadi', restarted.status().connected && restarted.status().source === 'panel');
  const sold = createUserbot({ ...options, token: '2:yangi' });
  await sold.start();
  check('token almashsa — qayta ulash so‘raladi', !sold.status().connected && sold.status().error.includes('qayta ulang'));

  await chat.tap('adm:ub:login');
  check('ikkinchi safar api kalit so‘ralmaydi', chat.last().text.includes('Telefon raqam'));
  await chat.say('/help');
  check('buyruq bosilsa jarayon bekor bo‘ladi', chat.login.get(1) === null && chat.passed.includes('/help'));

  telegram.accountId = 888;
  await chat.tap('adm:ub:login');
  await chat.say('+998907654321');
  await chat.type('12345');
  await chat.say(telegram.password);
  check('boshqa akkauntga almashadi, eskisi chiqariladi', userbot.status().account === '@karta888' && telegram.calls.includes('auth.LogOut'));

  telegram.revoked = true;
  await userbot.sync();
  check('sessiya Telegram’dan yopilsa — holat ko‘rinadi', !userbot.status().connected && userbot.status().error.includes('uzilgan'));
  telegram.revoked = false;
  await userbot.start();
  await chat.tap('adm:ub:off:yes');
  check('uzish', !userbot.status().connected && (await store.getSetting('userbot')).session === null);
  Object.assign(process.env, { TG_API_ID: '1', TG_API_HASH: HASH, USERBOT_SESSION: 'session-888' });
  await userbot.start();
  check('uzilgach .env sessiyasi o‘zi qaytib ulanmaydi', !userbot.status().connected);
  await store.deleteSetting('userbot');
  await userbot.start();
  check('eski usul (.env sessiyasi) ishlaydi', userbot.status().connected && userbot.status().source === 'env');
  await userbot.disconnect();
  for (const key of ['USERBOT_SESSION', 'TG_API_ID', 'TG_API_HASH']) delete process.env[key];

  const premium = createPremium({ store, isAdmin: () => false, adminIds: [], token: 'x' });
  await premium.saveSettings({ enabled: true, price: 1000, days: 1, card: '8600123412341234' });
  const pay = async (id, amount) => {
    await store.touchUser({ id, first_name: 'A' });
    const now = new Date();
    await store.createPayment({ _id: `u${id}`, userId: id, price: 1000, days: 1, amount, status: 'pending', createdAt: now, expiresAt: new Date(now.getTime() + 60000) });
  };
  await pay(10, 1010); await pay(11, 1011);
  const first = await premium.handleCardMessage({ id: 4, account: '777', text: '➕ 1 010.00 UZS *1234', date: new Date() });
  const second = await premium.handleCardMessage({ id: 4, account: '888', text: '➕ 1 011.00 UZS *1234', date: new Date() });
  check('akkaunt almashsa, xabar raqami to‘qnashmaydi', Boolean(first && second));
}

main().catch((error) => { failed++; console.log('✗ test:', error.stack); }).finally(() => {
  console.log(failed ? `\n${failed} ta xato` : '\nAvtoto‘lov testlari o‘tdi');
  process.exit(failed ? 1 : 0);
});
