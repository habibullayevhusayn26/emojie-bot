// Botning o'z ikonkalari va rangli tugmalar. Hamma chiquvchi xabarlar shu yerdan o'tadi, shuning uchun
// boshqa fayllarda oddiy emoji yoziladi: u xabarda custom emojiga, tugmada esa ikonkaga aylanadi.
// Ikonka uchun bot egasida Telegram Premium kerak; bo'lmasa yoki Telegram rad etsa — oddiy emojilar qoladi.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { InputFile, GrammyError } = require('grammy');
const icons = require('./icon-list');

const DIR = path.join(__dirname, 'assets', 'icons');
const EMOJI = /\p{RGI_Emoji}|\p{Extended_Pictographic}\uFE0F?/gv;
const LEADING = /^(\p{RGI_Emoji}|\p{Extended_Pictographic}\uFE0F?)\s*/v;
const MAX_ENTITIES = 100; // Telegram: bitta xabarda ko'pi bilan 100 ta custom emoji
const plain = (emoji) => emoji.replaceAll('\uFE0F', '');
const known = new Set(icons.flatMap((icon) => icon.emojis.map(plain)));

let ids = null; // emoji → custom_emoji_id (ikonkalar tayyor bo'lmaguncha null)
function use(map) { ids = map; }

// ---------------------------------------------------------------- Pastki klaviatura yozuvlari
const labels = new Map();
const strip = (text) => { const match = LEADING.exec(text); return match && known.has(plain(match[1])) ? text.slice(match[0].length) : text; };
function registerLabels(list) { for (const text of list) if (strip(text) !== text && !labels.has(strip(text))) labels.set(strip(text), text); }
const fullLabel = (text) => labels.get(text) || null;

// ---------------------------------------------------------------- Bezash
const DANGER = new Set(['✖', '❌', '🚫', '🗑', '🔴', '❗'].map(plain));
const SUCCESS = new Set(['✅', '➕', '🟢', '💚', '📦', '▶', '🎁'].map(plain));
function styleFor(text) {
  const emoji = plain(LEADING.exec(text)?.[1] || '');
  return DANGER.has(emoji) ? 'danger' : SUCCESS.has(emoji) ? 'success' : 'primary';
}
function decorateButton(source, withIcons) {
  const button = typeof source === 'string' ? { text: source } : { ...source };
  button.style ||= styleFor(button.text);
  const id = withIcons && !button.icon_custom_emoji_id && ids.get(plain(LEADING.exec(button.text)?.[1] || ''));
  const text = id && strip(button.text);
  if (text) Object.assign(button, { text, icon_custom_emoji_id: id });
  return button;
}
function decorateHtml(html) {
  let skip = 0, left = MAX_ENTITIES - (html.match(/<tg-emoji/g) || []).length;
  return html.split(/(<[^>]+>)/).map((part) => {
    if (part.startsWith('<')) {
      if (/^<(tg-emoji|code|pre)\b/.test(part)) skip++;
      else if (/^<\/(tg-emoji|code|pre)>/.test(part)) skip--;
      return part;
    }
    if (skip) return part;
    return part.replace(EMOJI, (emoji) => {
      const id = ids.get(plain(emoji));
      return id && left-- > 0 ? `<tg-emoji emoji-id="${id}">${emoji}</tg-emoji>` : emoji;
    });
  }).join('');
}
function decorate(payload, withIcons) {
  const result = { ...payload };
  const markup = payload.reply_markup;
  for (const key of ['inline_keyboard', 'keyboard']) {
    if (markup?.[key]) result.reply_markup = { ...markup, [key]: markup[key].map((row) => row.map((button) => decorateButton(button, withIcons))) };
  }
  if (withIcons) {
    if (payload.parse_mode === 'HTML') for (const key of ['text', 'caption']) if (typeof payload[key] === 'string') result[key] = decorateHtml(payload[key]);
    if (payload.media?.parse_mode === 'HTML' && payload.media.caption) result.media = { ...payload.media, caption: decorateHtml(payload.media.caption) };
  }
  return result;
}
const withoutCustom = (payload) => {
  const result = { ...payload };
  for (const key of ['text', 'caption']) if (typeof result[key] === 'string') result[key] = result[key].replace(/<\/?tg-emoji[^>]*>/g, '');
  return result;
};
const refused = (response) => !response.ok && response.error_code === 400 && /emoji|entit|icon/i.test(response.description || '');

async function transformer(prev, method, payload, signal) {
  if (!payload || !(payload.reply_markup || payload.text || payload.caption || payload.media)) return prev(method, payload, signal);
  // Ikonkalar faqat shaxsiy chatda: kanal va inline xabarlarda tugma ikonkasiga ruxsat yo'q.
  const withIcons = Boolean(ids) && Number(payload.chat_id) > 0;
  const response = await prev(method, decorate(payload, withIcons), signal);
  if (!refused(response)) return response;
  const second = withIcons ? await prev(method, decorate(payload, false), signal) : response;
  if (withIcons && second.ok) console.warn(`Ikonkali xabar rad etildi (${response.description}) — oddiy emoji bilan yuborildi.`);
  return refused(second) ? prev(method, decorate(withoutCustom(payload), false), signal) : second;
}

// ---------------------------------------------------------------- Ikonkalar paketi
async function patient(request) {
  for (let attempt = 0; ; attempt++) {
    try { return await request(); }
    catch (error) {
      const seconds = error instanceof GrammyError ? error.parameters?.retry_after : null;
      if (!seconds || attempt >= 5) throw error;
      await new Promise((resolve) => setTimeout(resolve, (seconds + 1) * 1000));
    }
  }
}
/** Paket nomi rasmlar mazmunidan olinadi: ikonka o'zgarsa — yangi paket, aks holda borini ishlatadi. */
function setName(botUsername) {
  const hash = crypto.createHash('sha1');
  for (const icon of icons) hash.update(icon.emojis.join()).update(fs.readFileSync(path.join(DIR, icon.file)));
  return `icons_${hash.digest('hex').slice(0, 8)}_by_${botUsername}`;
}
async function ensureSet(api, ownerId, name) {
  const input = (icon) => ({ sticker: new InputFile(path.join(DIR, icon.file)), format: 'static', emoji_list: icon.emojis });
  let set = await patient(() => api.getStickerSet(name)).catch((error) => {
    if (error instanceof GrammyError && /STICKERSET_INVALID|not found/i.test(error.description)) return null;
    throw error;
  });
  if (set?.stickers.length === icons.length) return set;
  if (!set) await patient(() => api.createNewStickerSet(ownerId, name, 'Bot ikonkalari', icons.slice(0, 50).map(input), { sticker_type: 'custom_emoji' }));
  for (const icon of icons.slice(set ? set.stickers.length : 50)) await patient(() => api.addStickerToSet(ownerId, name, input(icon)));
  set = await api.getStickerSet(name);
  if (set.stickers.length !== icons.length) throw new Error(`paketda ${set.stickers.length} ta, ${icons.length} ta bo‘lishi kerak`);
  return set;
}
/** Bot ishga tushganda: paketni (kerak bo'lsa) yaratadi, custom emoji ishlashini tekshiradi va yoqadi. */
async function setup(api, { botUsername, ownerIds }) {
  const name = setName(botUsername);
  let lastError = new Error('ADMIN_IDS bo‘sh — paket egasi kerak');
  for (const ownerId of ownerIds) {
    try {
      const set = await ensureSet(api, ownerId, name);
      const map = new Map(icons.flatMap((icon, i) => icon.emojis.map((emoji) => [plain(emoji), set.stickers[i].custom_emoji_id])));
      // Telegram ruxsat bermasa custom emojini jimgina olib tashlaydi: bitta ovozsiz xabar bilan bilib olamiz.
      const [emoji, id] = map.entries().next().value;
      const probe = await api.sendMessage(ownerId, `<tg-emoji emoji-id="${id}">${emoji}</tg-emoji>`, { parse_mode: 'HTML', disable_notification: true });
      await api.deleteMessage(ownerId, probe.message_id).catch(() => {});
      if (!probe.entities?.some((entity) => entity.type === 'custom_emoji')) {
        console.warn('Ikonkalar yoqilmadi: bot egasida Telegram Premium yo‘q. Oddiy emojilar ishlatiladi.');
        return false;
      }
      use(map);
      console.log(`Ikonkalar yoqildi: https://t.me/addemoji/${name}`);
      return true;
    } catch (error) { lastError = error; }
  }
  throw lastError;
}

module.exports = { transformer, setup, use, registerLabels, fullLabel, decorate };
