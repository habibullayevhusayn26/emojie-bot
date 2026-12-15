// Botdagi emojilar va tugma ranglari shu yerda sozlanadi.
//
// PREMIUM EMOJI:
//   Telegram qoidasi: premium (custom) emoji faqat bot egasida Telegram Premium bo'lsa
//   (yoki bot Fragment'da qo'shimcha username sotib olgan bo'lsa) ishlaydi.
//   ID olish: botga premium emojini yuboring — u ID va tayyor qatorni qaytaradi.
//   Keyin pastdagi "id" maydoniga qo'ying. id bo'sh bo'lsa — oddiy emoji ishlatiladi.
//
// TUGMA RANGLARI (style): 'primary' — ko'k, 'success' — yashil, 'danger' — qizil, null — oddiy.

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

// Shablon tugmalari: rang va (ixtiyoriy) premium emoji belgisi. Kalit — shablon id si.
const TEMPLATE_BUTTONS = {
  // emoji — premium ishlamasa ko'rinadigan oddiy emoji; id — premium emoji (1–11 tartibda).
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
  // 12–15: yangi rangli belgilar (premium emoji id — botga premium emoji yuborib oling va shu yerga qo'ying)
  'green-label':         { style: 'success', icon: { emoji: '💚', id: '' } },
  'gold-label':          { style: null,      icon: { emoji: '💛', id: '' } },
  'pink-label':          { style: 'danger',  icon: { emoji: '🩷', id: '' } },
  'cyan-label':          { style: 'primary', icon: { emoji: '🩵', id: '' } },
  'shield':              { style: 'primary', icon: { emoji: '🛡', id: '' } },
  'key':                 { style: null, icon: { emoji: '⌨️', id: '' } }
};

// Stiker tagidagi tugmalar.
const RESULT_BUTTONS = {
  open:  { style: 'success', icon: { emoji: '📦', id: '' } },
  again: { style: 'primary', icon: EMOJI.again },
  list:  { style: 'danger',  icon: EMOJI.palette },
  tgs:   { style: 'primary', icon: { emoji: '📥', id: '' } }   // premium: .tgs fayl
};

// ---------------------------------------------------------------------------

function escapeHtml(text) {
  return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** HTML xabar uchun emoji: premium bo'lsa <tg-emoji>, aks holda oddiy emoji. */
function e(name) {
  const item = EMOJI[name];
  if (!item) throw new Error(`ui.js: "${name}" emoji topilmadi`);
  return item.id ? `<tg-emoji emoji-id="${item.id}">${item.emoji}</tg-emoji>` : item.emoji;
}

/** Inline tugma: rang + premium belgi (bo'lsa), aks holda emoji matn boshida. */
const fallbackEmoji = new Map(); // premium id -> oddiy emoji (premium rad etilganda kerak)
function button(text, callbackData, { style = null, icon = null } = {}) {
  const result = { text, callback_data: callbackData };
  if (icon?.id) { result.icon_custom_emoji_id = icon.id; fallbackEmoji.set(icon.id, icon.emoji); }
  else if (icon?.emoji) result.text = `${icon.emoji} ${text}`;
  if (style) result.style = style;
  return result;
}

/** Havola tugmasi (masalan, emoji paketni ochish). */
function urlButton(text, url, look = {}) {
  const { callback_data, ...rest } = button(text, '', look);
  return { ...rest, url };
}

/**
 * Premium emoji rad etilsa (bot egasida Premium yo'q bo'lsa), so'rovni premium emojisiz qayta yuboradi.
 * Bir marta rad etilgach, bot qayta ishga tushguncha premium emoji ishlatilmaydi.
 */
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

/** Foydalanuvchi yuborgan xabardagi premium emojilar ro'yxati: [{ id, emoji }]. */
function customEmojisIn(message) {
  const text = message.text || message.caption || '';
  const entities = message.entities || message.caption_entities || [];
  return entities
    .filter((entity) => entity.type === 'custom_emoji')
    .map((entity) => ({ id: entity.custom_emoji_id, emoji: text.slice(entity.offset, entity.offset + entity.length) }));
}

module.exports = { EMOJI, TEMPLATE_BUTTONS, RESULT_BUTTONS, escapeHtml, e, button, urlButton, premiumFallback, customEmojisIn };
