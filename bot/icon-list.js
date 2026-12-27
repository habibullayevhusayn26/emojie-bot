// Botning o'z ikonkalari: xabar va tugmalardagi oddiy emojilar o'rniga chiqadigan rangli "liquid" kvadratchalar.
// [emojilar, belgi, rang] — belgi nomlari Phosphor Icons (MIT) dan. O'zgartirsangiz: node build-icons.js
module.exports = [
  ['✨', 'sparkle', 'purple'], ['🖼', 'image', 'green'], ['🏞', 'panorama', 'cyan'], ['📸', 'camera', 'blue'], ['📦', 'package', 'orange'],
  ['💎', 'sketch-logo', 'cyan'], ['👥', 'users-three', 'green'], ['❓', 'question', 'teal'], ['🛠', 'gear-six', 'gray'], ['🎬', 'video-camera', 'red'],
  ['🎁', 'gift', 'pink'], ['🎨', 'palette', 'indigo'], ['✍️', 'pencil-simple-line', 'blue'], ['✏️', 'pencil-simple', 'indigo'], ['📝', 'note-pencil', 'yellow'],
  ['🔠', 'text-aa', 'purple'], ['🔢', 'hash', 'teal'], ['🅰️', 'text-t', 'red'], ['⌨️', 'keyboard', 'gray'], ['🌗', 'circle-half', 'dark'],
  ['✅', 'check', 'green'], ['✖️ ❌', 'x', 'red'], ['⬅️ ↩️', 'arrow-bend-up-left', 'cyan'], ['👇', 'caret-double-down', 'blue'], ['👆', 'cursor-click', 'blue'],
  ['⚠️ ❗', 'warning', 'red'], ['ℹ️', 'info', 'cyan'], ['⏳ ⌛', 'hourglass-medium', 'orange'], ['🕐 🕓 ⏰', 'clock', 'gray'], ['👋', 'hand-waving', 'yellow'],
  ['💳', 'credit-card', 'blue'], ['💰', 'coins', 'yellow'], ['💵', 'money', 'green'], ['🧾', 'receipt', 'gray'], ['📅', 'calendar-blank', 'cyan'],
  ['📥', 'arrow-circle-down', 'blue'], ['📤', 'share-fat', 'green'], ['🔗', 'link', 'indigo'], ['🔄 🔁', 'arrows-clockwise', 'blue'], ['📨', 'paper-plane-tilt', 'cyan'],
  ['💧', 'drop', 'cyan'], ['♾', 'infinity', 'purple'], ['🛡', 'shield-check', 'green'], ['👑', 'crown', 'yellow'], ['🎉', 'confetti', 'pink'],
  ['👤', 'user', 'blue'], ['🤖', 'robot', 'indigo'], ['📢', 'megaphone', 'blue'], ['📣', 'megaphone-simple', 'orange'], ['📌', 'push-pin', 'red'],
  ['🚫', 'prohibit', 'red'], ['🗑', 'trash', 'red'], ['➕', 'plus', 'green'], ['➖', 'minus', 'red'], ['🧪', 'flask', 'purple'],
  ['🔎', 'magnifying-glass', 'blue'], ['📊', 'chart-bar', 'purple'], ['🏆', 'trophy', 'yellow'], ['⭐', 'star', 'orange'], ['🆕', 'seal-check', 'green'],
  ['🔌', 'plug', 'gray'], ['🔑', 'key', 'gray'], ['🔐', 'lock-key', 'gray'], ['📱', 'device-mobile', 'blue'], ['📞', 'phone', 'teal'], ['📵', 'phone-slash', 'gray'],
  ['💾', 'floppy-disk', 'blue'], ['▶️', 'play', 'green'], ['🧹', 'broom', 'orange'], ['🪄', 'magic-wand', 'purple'], ['🙂', 'smiley', 'yellow'],
  ['🛍', 'shopping-bag', 'orange'], ['👨‍💻', 'code', 'dark'], ['🏷', 'tag', 'pink'],
  ['🔥', 'fire', 'red'], ['❤️', 'heart', 'red'], ['💡', 'lightbulb', 'yellow'], ['💬', 'chat-circle-dots', 'green'], ['🏅', 'medal', 'orange'], ['🌦', 'cloud-sun', 'cyan'],
  ['🌊', 'waves', 'blue'], ['🐱', 'cat', 'orange'], ['🎆', 'shooting-star', 'indigo'], ['⚡', 'lightning', 'yellow'], ['🔖', 'stamp', 'red'], ['🎅', 'snowflake', 'cyan'],
  ['📺', 'television', 'dark'], ['🧊', 'cube', 'cyan'], ['⌚', 'watch', 'dark'],
  ['💜', 'heart', 'purple'], ['💙', 'heart', 'blue'], ['🖤', 'heart', 'dark'], ['🩷', 'heart', 'pink'], ['💚', 'heart', 'green'], ['💛', 'heart', 'yellow'], ['🩵', 'heart', 'cyan'],
  ['🔵', 'circle', 'blue'], ['🟢', 'circle', 'green'], ['🟣', 'circle', 'purple'], ['🟠', 'circle', 'orange'], ['🟡', 'circle', 'yellow'], ['🔴', 'circle', 'red'], ['⚫', 'circle', 'dark'],
  ['⚪', 'circle', 'gray'], ['⭕', 'circle-dashed', 'blue'], ['⬛', 'square', 'dark'], ['🔲', 'rectangle', 'teal']
].map(([emojis, glyph, color]) => ({ emojis: emojis.split(' '), glyph, color, file: `${glyph}-${color}.png` }));
