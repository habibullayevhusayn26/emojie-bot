const EMOJI = {
  wave:    { emoji: '👋', id: '' },
  check:   { emoji: '✅', id: '' },
  write:   { emoji: '✍️', id: '' },
  card:    { emoji: '💳', id: '' },
  letter:  { emoji: '🔠', id: '' },
  number:  { emoji: '🔢', id: '' },
  warn:    { emoji: '⚠️', id: '' },
  wait:    { emoji: '⏳', id: '' },
  info:    { emoji: 'ℹ️', id: '' },
  down:    { emoji: '👇', id: '' },
  again:   { emoji: '✏️', id: '' },
  palette: { emoji: '🎨', id: '' },
  star:    { emoji: '✨', id: '' }
};

const TEMPLATE_BUTTONS = {
  'husayn-original':     { style: 'primary', icon: { emoji: '🧊', id: '5429375021954936124' } },
  'purple-label':        { style: 'primary', icon: { emoji: '💜', id: '5427111926377262017' } },
  'red-label':           { style: 'danger',  icon: { emoji: '❤️', id: '5427073898736821930' } },
  'blue-label':          { style: 'primary', icon: { emoji: '💙', id: '5427360905631411295' } },
  'black-label':         { style: null,      icon: { emoji: '🖤', id: '5429422215055581119' } },
  'username-template':   { style: 'success', icon: { emoji: '🏷', id: '5235719516423498963' } },
  'username-template-2': { style: 'danger',  icon: { emoji: '🩷', id: '5235877700069010604' } },
  'watch-name-template': { style: 'success', icon: { emoji: '⌚', id: '5238114523331734676' } },
  'emoji-card':          { style: 'primary', icon: { emoji: '🅰️', id: '5237877754669609037' } },
  'bank-card':           { style: 'success', icon: { emoji: '💳', id: '5235817922714182728' } },
  'wrapped-text':        { style: 'danger',  icon: { emoji: '📝', id: '5238134194281950010' } },
  'green-label':         { style: 'success', icon: { emoji: '💚', id: '' } },
  'gold-label':          { style: null,      icon: { emoji: '💛', id: '' } },
  'pink-label':          { style: 'danger',  icon: { emoji: '🩷', id: '' } },
  'cyan-label':          { style: 'primary', icon: { emoji: '🩵', id: '' } },
  'shield':              { style: 'primary', icon: { emoji: '🛡', id: '' } },
  'key':                 { style: null, icon: { emoji: '⌨️', id: '' } },
  'em-fire':             { style: 'danger', icon: { emoji: '🔥', id: '' } },
  'em-heart':            { style: 'danger', icon: { emoji: '❤️', id: '' } },
  'em-crown':            { style: null, icon: { emoji: '👑', id: '' } },
  'em-neon':             { style: 'primary', icon: { emoji: '💡', id: '' } },
  'em-chat':             { style: 'primary', icon: { emoji: '💬', id: '' } },
  'em-badge':            { style: 'danger', icon: { emoji: '🏅', id: '' } },
  'em-gift':             { style: 'primary', icon: { emoji: '🎁', id: '' } },
  'em-cloud':            { style: 'primary', icon: { emoji: '🌦', id: '' } },
  'em-wave':             { style: 'primary', icon: { emoji: '🌊', id: '' } },
  'em-cat':              { style: null, icon: { emoji: '🐱', id: '' } },
  'em-salute':           { style: 'success', icon: { emoji: '🎆', id: '' } },
  'em-bolt':             { style: null, icon: { emoji: '⚡', id: '' } },
  'em-stamp':            { style: 'danger', icon: { emoji: '🔖', id: '' } },
  'em-newyear':          { style: 'success', icon: { emoji: '🎅', id: '' } },
  'em-3d':               { style: 'danger', icon: { emoji: '🧊', id: '' } },
  'em-glitch':           { style: null, icon: { emoji: '📺', id: '' } }
};

const SHOP_COLORS = [
  { text: '🎨 Asl rang', hex: null },
  { text: '🔵 Ko‘k', hex: '#1d6cf6', style: 'primary' },
  { text: '🟢 Yashil', hex: '#12a150', style: 'success' },
  { text: '🟣 Binafsha', hex: '#7c3aed' },
  { text: '🟠 To‘q sariq', hex: '#f97316' },
  { text: '🩷 Pushti', hex: '#ec4899' },
  { text: '⚫ Qora', hex: '#111827' },
  { text: '🟡 Oltin', hex: '#d99a06' },
  { text: '🩵 Moviy', hex: '#0891b2' }
];

// Har xabarda bitta asosiy (yashil) tugma, qolganlari — oddiy.
const RESULT_BUTTONS = {
  open:  { style: 'success', icon: { emoji: '📦', id: '' } },
  again: { icon: EMOJI.again },
  list:  { icon: EMOJI.palette },
  tgs:   { icon: { emoji: '📥', id: '' } }
};
const NAV = {
  back: { text: '⬅️ Orqaga', callback_data: 'back' },
  cancel: { text: '✖️ Bekor qilish', callback_data: 'cancel', style: 'danger' }
};

// Paket turlari: /paket, natija xabari va Studio bir xil nomlaydi.
const PACK_LABELS = {
  emoji: ['✨', 'Emojilar'], adaptive: ['🌗', 'Adaptiv emojilar'], banner: ['🏞', 'Bannerlar'],
  sticker: ['🖼', 'Stikerlar'], shop: ['🛍', 'Savdo stikerlari'], dev: ['👨‍💻', 'Dasturchi 3D stikerlari']
};

function escapeHtml(text) {
  return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function e(name) {
  const item = EMOJI[name];
  if (!item) throw new Error(`ui.js: "${name}" emoji topilmadi`);
  return item.id ? `<tg-emoji emoji-id="${item.id}">${item.emoji}</tg-emoji>` : item.emoji;
}

const fallbackEmoji = new Map();
function button(text, callbackData, { style = null, icon = null } = {}) {
  const result = { text, callback_data: callbackData };
  if (icon?.id) { result.icon_custom_emoji_id = icon.id; fallbackEmoji.set(icon.id, icon.emoji); }
  else if (icon?.emoji) result.text = `${icon.emoji} ${text}`;
  if (style) result.style = style;
  return result;
}

function urlButton(text, url, look = {}) {
  const { callback_data, ...rest } = button(text, '', look);
  return { ...rest, url };
}

let premiumDisabled = false;
function stripPremium(payload) {
  const copy = { ...payload };
  const plain = (text) => text.replace(/<tg-emoji[^>]*>(.*?)<\/tg-emoji>/g, '$1');
  if (typeof copy.text === 'string') copy.text = plain(copy.text);
  if (typeof copy.caption === 'string') copy.caption = plain(copy.caption);
  if (copy.reply_markup?.inline_keyboard) {
    copy.reply_markup = {
      ...copy.reply_markup,
      inline_keyboard: copy.reply_markup.inline_keyboard.map((row) => row.map(({ icon_custom_emoji_id, ...rest }) => {
        const emoji = icon_custom_emoji_id && fallbackEmoji.get(icon_custom_emoji_id);
        return emoji ? { ...rest, text: `${emoji} ${rest.text}` } : rest;
      }))
    };
  }
  return copy;
}
function hasPremium(payload) {
  return /<tg-emoji/.test(payload?.text || '') || /<tg-emoji/.test(payload?.caption || '') ||
    Boolean(payload?.reply_markup?.inline_keyboard?.some((row) => row.some((b) => b.icon_custom_emoji_id)));
}
function premiumFallback() {
  return async (prev, method, payload, signal) => {
    if (!hasPremium(payload)) return prev(method, payload, signal);
    if (!premiumDisabled) {
      const res = await prev(method, payload, signal);
      if (res.ok || res.error_code !== 400 || !/emoji|entit|icon/i.test(res.description || '')) return res;
      premiumDisabled = true;
      console.warn(`Premium emoji rad etildi (${res.description}). Oddiy emojilarga o‘tildi. Bot egasida Telegram Premium bormi?`);
    }
    return prev(method, stripPremium(payload), signal);
  };
}

function customEmojisIn(message) {
  const text = message.text || message.caption || '';
  const entities = message.entities || message.caption_entities || [];
  return entities
    .filter((entity) => entity.type === 'custom_emoji')
    .map((entity) => ({ id: entity.custom_emoji_id, emoji: text.slice(entity.offset, entity.offset + entity.length) }));
}

module.exports = { EMOJI, TEMPLATE_BUTTONS, SHOP_COLORS, RESULT_BUTTONS, NAV, PACK_LABELS, escapeHtml, e, button, urlButton, premiumFallback, customEmojisIn };
