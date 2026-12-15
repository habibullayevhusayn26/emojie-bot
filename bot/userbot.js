// Userbot: admin Telegram akkaunti orqali @CardXabarBot xabarlarini o'qish (to'lovlarni avtomatik tasdiqlash uchun).
// Bot API boshqa botning xabarlarini o'qiy olmaydi, shuning uchun admin akkaunti (MTProto, GramJS) ishlatiladi.
//
// Sozlash (.env):
//   TG_API_ID, TG_API_HASH — https://my.telegram.org → API development tools
//   USERBOT_SESSION        — `npm run userbot` bilan olinadi (akkauntga to'liq kirish kaliti — HECH KIMGA BERMANG)
//   CARD_BOT               — bildirishnoma boti (standart: CardXabarBot)
//
// Userbot faqat o'qiydi: hech narsa yubormaydi va hech narsani o'chirmaydi.
const { TelegramClient } = require('telegram');
const { StringSession } = require('telegram/sessions');
const { NewMessage } = require('telegram/events');

const CARD_BOT = (process.env.CARD_BOT || 'CardXabarBot').replace(/^@/, '');

function config() {
  const apiId = Number(process.env.TG_API_ID);
  const apiHash = process.env.TG_API_HASH;
  const session = process.env.USERBOT_SESSION;
  return apiId && apiHash && session ? { apiId, apiHash, session } : null;
}

/**
 * onMessage({ id, text, date }) — @CardXabarBot dan har bir xabar uchun (yangi va qayta tekshirilganlar).
 * Bir xil xabar bir necha marta kelishi mumkin — qabul qiluvchi o'zi takrorlanishni tekshiradi (txId).
 */
function createUserbot({ onMessage }) {
  const cfg = config();
  const state = { enabled: Boolean(cfg), connected: false, account: null, error: cfg ? null : 'sozlanmagan', lastMessageAt: null };
  let client = null;

  const toItem = (message) => ({ id: message.id, text: message.message || '', date: new Date(message.date * 1000) });
  async function handle(message) {
    if (!message || message.out) return;
    state.lastMessageAt = new Date();
    try { await onMessage(toItem(message)); }
    catch (error) { console.error('CardXabar xabarini ishlab bo‘lmadi:', error.message); }
  }

  async function start() {
    if (!cfg) {
      console.log('Userbot: TG_API_ID / TG_API_HASH / USERBOT_SESSION yo‘q — to‘lovlar faqat qo‘lda tasdiqlanadi.');
      return;
    }
    try {
      client = new TelegramClient(new StringSession(cfg.session), cfg.apiId, cfg.apiHash, { connectionRetries: 10, autoReconnect: true });
      client.setLogLevel('error');
      await client.connect();
      if (!(await client.checkAuthorization())) throw new Error('USERBOT_SESSION yaroqsiz (akkauntdan chiqarilgan?). `npm run userbot` bilan qayta oling.');
      const me = await client.getMe();
      state.account = me.username ? `@${me.username}` : [me.firstName, me.lastName].filter(Boolean).join(' ') || String(me.id);
      await client.getInputEntity(CARD_BOT); // bot topilmasa — darhol xato
      client.addEventHandler((event) => handle(event.message), new NewMessage({ chats: [CARD_BOT], incoming: true }));
      state.connected = true;
      state.error = null;
      console.log(`Userbot ulandi: ${state.account} → @${CARD_BOT}`);
      await sync(); // bot o'chiq turgan paytdagi xabarlar
    } catch (error) {
      state.connected = false;
      state.error = error.errorMessage || error.message;
      console.error('Userbot ishga tushmadi:', state.error);
    }
  }

  /** Oxirgi xabarlarni qayta o'qish (Render uxlab qolgan bo'lsa yoki "To'ladim" bosilganda). */
  let syncing = null;
  function sync(limit = 20) {
    if (!client || !state.connected) return Promise.resolve(false);
    if (syncing) return syncing;
    syncing = (async () => {
      try {
        if (!client.connected) await client.connect();
        const messages = await client.getMessages(CARD_BOT, { limit });
        for (const message of [...messages].reverse()) await handle(message);
        return true;
      } catch (error) {
        console.error('CardXabar xabarlarini o‘qib bo‘lmadi:', error.errorMessage || error.message);
        return false;
      } finally {
        syncing = null;
      }
    })();
    return syncing;
  }

  return { start, sync, status: () => ({ ...state, cardBot: CARD_BOT }) };
}

module.exports = { createUserbot, CARD_BOT };
