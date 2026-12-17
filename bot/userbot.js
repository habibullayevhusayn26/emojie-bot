const crypto = require('crypto');
const { Api } = require('telegram');
const { NewMessage } = require('telegram/events');
const { createTelegramClient, withTimeout, errorCode } = require('./userbot-auth');

const CARD_BOT = (process.env.CARD_BOT || 'CardXabarBot').replace(/^@/, '');
const SETTING = 'userbot';
const REVOKED = /AUTH_KEY_(UNREGISTERED|INVALID|DUPLICATED)|SESSION_(REVOKED|EXPIRED)|USER_DEACTIVATED/;
const REVOKED_TEXT = 'akkaunt uzilgan, qayta ulang';
const OFF_TEXT = 'ulanmagan';

function createVault(secret) {
  const key = crypto.createHash('sha256').update(`userbot:${secret}`).digest();
  return {
    seal(text) {
      const iv = crypto.randomBytes(12);
      const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
      const data = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
      return Buffer.concat([iv, cipher.getAuthTag(), data]).toString('base64');
    },
    open(sealed) {
      try {
        const raw = Buffer.from(sealed, 'base64');
        const decipher = crypto.createDecipheriv('aes-256-gcm', key, raw.subarray(0, 12), { authTagLength: 16 });
        decipher.setAuthTag(raw.subarray(12, 28));
        return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString('utf8');
      } catch { return null; }
    }
  };
}

function createUserbot({ onMessage, store, token, createClient = createTelegramClient }) {
  const vault = createVault(token);
  const state = { connected: false, account: null, error: OFF_TEXT, lastMessageAt: null, source: null, cardMessages: null };
  let active = null;
  let syncing = null;
  let queue = Promise.resolve();
  const exclusive = (fn) => {
    const run = queue.then(fn);
    queue = run.catch(() => {});
    return run;
  };

  function envCredentials() {
    const apiId = Number(process.env.TG_API_ID), apiHash = process.env.TG_API_HASH;
    return apiId && apiHash ? { apiId, apiHash } : null;
  }
  async function credentials() {
    const saved = await store.getSetting(SETTING);
    const apiHash = saved?.apiHash ? vault.open(saved.apiHash) : null;
    return apiHash ? { apiId: saved.apiId, apiHash } : envCredentials();
  }
  async function load() {
    const saved = await store.getSetting(SETTING);
    if (saved?.session) {
      const apiHash = vault.open(saved.apiHash), session = vault.open(saved.session);
      if (!apiHash || !session) return { error: 'bot tokeni almashgan, akkauntni qayta ulang' };
      return { config: { apiId: saved.apiId, apiHash, session, source: 'panel' } };
    }
    const env = envCredentials();
    if (!saved?.disabled && env && process.env.USERBOT_SESSION) {
      return { config: { ...env, session: process.env.USERBOT_SESSION, source: 'env' } };
    }
    return { error: OFF_TEXT };
  }

  async function handle(link, message) {
    if (!message || message.out) return;
    state.lastMessageAt = new Date();
    try {
      await onMessage({ id: message.id, account: link.accountId, text: message.message || '', date: new Date(message.date * 1000) });
    } catch (error) { console.error('CardXabar xabarini ishlab bo‘lmadi:', error.message); }
  }

  async function release(link, { logOut = false } = {}) {
    if (!link?.client) return;
    if (logOut) {
      await withTimeout(link.client.invoke(new Api.auth.LogOut()), 10000)
        .catch((error) => console.error('Eski sessiyani yopib bo‘lmadi:', errorCode(error)));
    }
    try { await link.client.destroy(); } catch { }
  }

  async function open(config) {
    const link = { client: null, accountId: null, source: config.source };
    try {
      link.client = createClient(config, { connectionRetries: 10, autoReconnect: true, floodSleepThreshold: 60 });
      await link.client.connect();
      if (!(await link.client.checkAuthorization())) throw new Error('AUTH_KEY_UNREGISTERED');
      const me = await link.client.getMe();
      link.accountId = String(me.id);
      await link.client.getInputEntity(CARD_BOT);
      link.client.addEventHandler((event) => handle(link, event.message), new NewMessage({ chats: [CARD_BOT], incoming: true }));
      active = link;
      Object.assign(state, {
        connected: true, error: null, source: config.source, cardMessages: null,
        account: me.username ? `@${me.username}` : [me.firstName, me.lastName].filter(Boolean).join(' ') || String(me.id)
      });
      console.log(`Userbot ulandi: ${state.account} → @${CARD_BOT}`);
    } catch (error) {
      active = null;
      Object.assign(state, {
        connected: false, account: null, source: config.source, cardMessages: null,
        error: REVOKED.test(errorCode(error)) ? REVOKED_TEXT : errorCode(error)
      });
      await release(link);
      console.error('Userbot ishga tushmadi:', state.error);
    }
  }

  const start = () => exclusive(async () => {
    const { config, error } = await load();
    if (!config) {
      state.error = error;
      console.log(`Userbot: ${error}. To‘lovlar faqat qo‘lda tasdiqlanadi (/admin → Premium → Avtoto‘lov).`);
      return;
    }
    await open(config);
    await sync();
  });

  const connect = ({ apiId, apiHash, session }) => exclusive(async () => {
    await store.setSetting(SETTING, { apiId, apiHash: vault.seal(apiHash), session: vault.seal(session), disabled: false });
    const previous = active;
    active = null;
    state.connected = false;
    await syncing;
    await open({ apiId, apiHash, session, source: 'panel' });
    await release(previous, { logOut: previous?.source === 'panel' });
    await sync();
  });

  const disconnect = () => exclusive(async () => {
    const saved = await store.getSetting(SETTING);
    await store.setSetting(SETTING, { apiId: saved?.apiId ?? null, apiHash: saved?.apiHash ?? null, session: null, disabled: true });
    const previous = active;
    active = null;
    Object.assign(state, { connected: false, account: null, error: OFF_TEXT, source: null, cardMessages: null });
    await release(previous, { logOut: previous?.source === 'panel' });
  });

  function sync(limit = 20) {
    const link = active;
    if (!link) return Promise.resolve(false);
    if (syncing) return syncing;
    syncing = (async () => {
      try {
        if (!link.client.connected) await link.client.connect();
        const messages = await link.client.getMessages(CARD_BOT, { limit });
        if (active === link) state.cardMessages = messages.length;
        for (const message of [...messages].reverse()) await handle(link, message);
        return true;
      } catch (error) {
        console.error('CardXabar xabarlarini o‘qib bo‘lmadi:', errorCode(error));
        if (active === link && REVOKED.test(errorCode(error))) {
          active = null;
          Object.assign(state, { connected: false, account: null, error: REVOKED_TEXT });
          await release(link);
        }
        return false;
      } finally {
        syncing = null;
      }
    })();
    return syncing;
  }

  return { start, sync, connect, disconnect, credentials, status: () => ({ ...state, cardBot: CARD_BOT }) };
}

module.exports = { createUserbot, createVault, CARD_BOT };
