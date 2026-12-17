const { TelegramClient, Api } = require('telegram');
const { StringSession } = require('telegram/sessions');
const { computeCheck } = require('telegram/Password');

const LOGIN_TTL = 10 * 60 * 1000;
const CALL_TIMEOUT = 45 * 1000;

function withTimeout(promise, ms = CALL_TIMEOUT) {
  let timer;
  const limit = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('TIMEOUT')), ms); });
  return Promise.race([promise, limit]).finally(() => clearTimeout(timer));
}

function createTelegramClient({ apiId, apiHash, session = '' }, options = {}) {
  const client = new TelegramClient(new StringSession(session), apiId, apiHash, { connectionRetries: 3, floodSleepThreshold: 0, ...options });
  client.setLogLevel('error');
  return client;
}

function parseCredentials(text) {
  const apiHash = /\b[0-9a-f]{32}\b/i.exec(text)?.[0];
  if (!apiHash) return null;
  const apiId = Number(/\b\d{4,10}\b/.exec(text.replace(apiHash, ' '))?.[0]);
  return apiId ? { apiId, apiHash: apiHash.toLowerCase() } : null;
}

function parsePhone(text) {
  if (!/^[+\d\s()-]+$/.test(text.trim())) return null;
  const digits = text.replace(/\D/g, '');
  if (digits.length === 9) return `+998${digits}`;
  return digits.length >= 10 && digits.length <= 15 ? `+${digits}` : null;
}

const ERRORS = {
  API_ID_INVALID: 'api_id yoki api_hash noto‘g‘ri. Ularni my.telegram.org dan qayta nusxalang.',
  API_ID_PUBLISHED_FLOOD: 'Bu api_id Telegram tomonidan cheklangan. my.telegram.org dan o‘zingiznikini oling.',
  PHONE_NUMBER_INVALID: 'Telefon raqam noto‘g‘ri. Masalan: +998901234567',
  PHONE_NUMBER_BANNED: 'Bu raqam Telegram’da bloklangan.',
  PHONE_NUMBER_FLOOD: 'Bu raqam bilan juda ko‘p urinish bo‘ldi. Keyinroq qayta urinib ko‘ring.',
  PHONE_NUMBER_UNOCCUPIED: 'Bu raqamda Telegram akkaunt yo‘q.',
  PHONE_CODE_INVALID: 'Kod noto‘g‘ri. Qayta tering.',
  PHONE_CODE_EXPIRED: 'Kod eskirgan yoki bekor qilingan. Yangi kod so‘rang.',
  PASSWORD_HASH_INVALID: 'Parol noto‘g‘ri. Qayta yuboring.',
  CODE_UNSUPPORTED: 'Telegram kodni bot qabul qila olmaydigan usulda yubormoqchi. Akkauntga telefoningizdagi Telegram’dan kiring va qayta urinib ko‘ring.',
  TIMEOUT: 'Telegram javob bermadi. Birozdan keyin qayta urinib ko‘ring.'
};
function errorCode(error) { return error?.errorMessage || error?.message || 'UNKNOWN'; }
function errorText(error) {
  if (Number(error?.seconds) > 0) return `Juda ko‘p urinish bo‘ldi. ${Math.ceil(error.seconds / 60)} daqiqadan keyin qayta urinib ko‘ring.`;
  return ERRORS[errorCode(error)] || `Telegram xatosi: ${errorCode(error)}`;
}

const CODE_KINDS = new Set(['App', 'Sms', 'Call', 'EmailCode', 'FragmentSms', 'FirebaseSms']);
function codeDelivery(type) {
  const kind = String(type?.className || '').replace(/^.*SentCodeType/, '');
  return CODE_KINDS.has(kind) ? { kind, length: type.length || 5 } : null;
}

function createLogin({ createClient = createTelegramClient, hashPassword = computeCheck, onSuccess, ttl = LOGIN_TTL }) {
  let current = null;

  const destroy = async (client) => { try { await client?.destroy(); } catch { } };
  const close = (state) => {
    clearTimeout(state.timer);
    state.closed = true;
    return destroy(state.client);
  };
  const get = (ownerId) => (current?.ownerId === ownerId ? current : null);
  async function cancel(ownerId = null) {
    const state = current;
    if (!state || (ownerId !== null && state.ownerId !== ownerId)) return false;
    current = null;
    await close(state);
    return true;
  }
  async function begin(ownerId, credentials = null) {
    await cancel();
    const state = { ownerId, credentials, step: credentials ? 'phone' : 'api', digits: '', client: null, closed: false };
    current = state;
    state.timer = setTimeout(() => { if (current === state) cancel(); }, ttl);
    state.timer.unref();
    return state;
  }
  function setCredentials(state, credentials) {
    state.credentials = credentials;
    state.step = 'phone';
  }

  async function requestCode(state, phone) {
    state.step = 'busy';
    const { apiId, apiHash } = state.credentials;
    try {
      await destroy(state.client);
      state.client = createClient(state.credentials);
      await withTimeout(state.client.connect());
      const send = () => state.client.invoke(new Api.auth.SendCode({ phoneNumber: phone, apiId, apiHash, settings: new Api.CodeSettings({}) }));
      const sent = await withTimeout(send().catch((error) => {
        if (errorCode(error) === 'AUTH_RESTART') return send();
        throw error;
      }));
      const delivery = codeDelivery(sent.type);
      if (!delivery || !sent.phoneCodeHash) throw new Error('CODE_UNSUPPORTED');
      Object.assign(state, { phone, hash: sent.phoneCodeHash, delivery, digits: '', step: 'code' });
      if (state.closed) await close(state);
      return { ok: true };
    } catch (error) {
      state.step = errorCode(error).startsWith('API_ID') ? 'api' : 'phone';
      await destroy(state.client);
      state.client = null;
      return { error: errorText(error) };
    }
  }

  async function finish(state) {
    const session = state.client.session.save();
    if (current === state) current = null;
    await close(state);
    await onSuccess({ ...state.credentials, session });
    return { done: true };
  }

  function press(state, key) {
    if (state.step !== 'code') return false;
    if (key === 'del') state.digits = state.digits.slice(0, -1);
    else if (state.digits.length < state.delivery.length) state.digits += key;
    return state.digits.length === state.delivery.length;
  }

  async function submitCode(state) {
    if (state.step !== 'code') return { ignored: true };
    state.step = 'busy';
    let result;
    try {
      result = await withTimeout(state.client.invoke(new Api.auth.SignIn({
        phoneNumber: state.phone, phoneCodeHash: state.hash, phoneCode: state.digits
      })));
    } catch (error) {
      state.digits = '';
      if (errorCode(error) === 'SESSION_PASSWORD_NEEDED') {
        state.step = 'password';
        return { password: true };
      }
      state.step = 'code';
      return { error: errorText(error) };
    }
    if (result?.className === 'auth.AuthorizationSignUpRequired') {
      state.step = 'phone';
      return { error: ERRORS.PHONE_NUMBER_UNOCCUPIED };
    }
    return finish(state);
  }

  async function submitPassword(state, password) {
    if (state.step !== 'password') return { ignored: true };
    state.step = 'busy';
    try {
      const request = await withTimeout(state.client.invoke(new Api.account.GetPassword()));
      await withTimeout(state.client.invoke(new Api.auth.CheckPassword({ password: await hashPassword(request, password) })));
    } catch (error) {
      state.step = 'password';
      return { error: errorText(error) };
    }
    return finish(state);
  }

  return { begin, get, cancel, setCredentials, requestCode, press, submitCode, submitPassword };
}

module.exports = { createLogin, createTelegramClient, parseCredentials, parsePhone, withTimeout, errorCode };
