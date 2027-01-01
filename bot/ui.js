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
  'husayn-original':     { style: 'primary', icon: { emoji: '🧊', id: '' } },
  'purple-label':        { style: 'primary', icon: { emoji: '💜', id: '' } },
  'red-label':           { style: 'danger',  icon: { emoji: '❤️', id: '' } },
  'blue-label':          { style: 'primary', icon: { emoji: '💙', id: '' } },
  'black-label':         { style: null,      icon: { emoji: '🖤', id: '' } },
  'username-template':   { style: 'success', icon: { emoji: '🏷', id: '' } },
  'username-template-2': { style: 'danger',  icon: { emoji: '🩷', id: '' } },
  'watch-name-template': { style: 'success', icon: { emoji: '⌚', id: '' } },
  'emoji-card':          { style: 'primary', icon: { emoji: '🅰️', id: '' } },
  'bank-card':           { style: 'success', icon: { emoji: '💳', id: '' } },
  'wrapped-text':        { style: 'danger',  icon: { emoji: '📝', id: '' } },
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

// Rangi ko‘rsatilmagan tugmalarni icons.js bo‘yaydi.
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

function formatDate(date) {
  if (!date) return '—';
  return new Date(date).toLocaleString('uz-UZ', { timeZone: 'Asia/Tashkent', dateStyle: 'short', timeStyle: 'short' });
}

function e(name) {
  const item = EMOJI[name];
  if (!item) throw new Error(`ui.js: "${name}" emoji topilmadi`);
  return item.id ? `<tg-emoji emoji-id="${item.id}">${item.emoji}</tg-emoji>` : item.emoji;
}

function button(text, callbackData, { style = null, icon = null } = {}) {
  const result = { text: icon?.emoji ? `${icon.emoji} ${text}` : text, callback_data: callbackData };
  if (style) result.style = style;
  return result;
}

function urlButton(text, url, look = {}) {
  const { callback_data, ...rest } = button(text, '', look);
  return { ...rest, url };
}

function customEmojisIn(message) {
  const text = message.text || message.caption || '';
  const entities = message.entities || message.caption_entities || [];
  return entities
    .filter((entity) => entity.type === 'custom_emoji')
    .map((entity) => ({ id: entity.custom_emoji_id, emoji: text.slice(entity.offset, entity.offset + entity.length) }));
}

module.exports = { EMOJI, TEMPLATE_BUTTONS, SHOP_COLORS, RESULT_BUTTONS, NAV, PACK_LABELS, escapeHtml, formatDate, e, button, urlButton, customEmojisIn };
