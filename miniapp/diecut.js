// Stiker varag'i uchun umumiy qism.
// Stiker ko'rinishi: rasm atrofiga oq "kesim" chizig'i. Studio (jonli rasm) va build-thumbs.js (tayyor rasm) bir xil ishlatadi.
(() => {
  'use strict';
  const root = globalThis;
  /** source — canvas yoki rasm; natija — size×size canvas. */
  root.dieCut = (source, size, color = '#ffffff') => {
    const border = size * (color === '#ffffff' ? 0.032 : 0.018); // to'q chiziq ingichkaroq — yozuv ravshan qoladi
    const make = () => { const canvas = document.createElement('canvas'); canvas.width = canvas.height = size; return canvas; };
    const inset = Math.ceil(border) + 1, inner = size - inset * 2;
    // 1) Shakl: yumshoq nurlar kesilib, faqat aniq joylar qoladi va chiziq rangiga bo'yaladi.
    const shape = make(), sctx = shape.getContext('2d', { willReadFrequently: true });
    sctx.drawImage(source, inset, inset, inner, inner);
    const pixels = sctx.getImageData(0, 0, size, size);
    for (let i = 0; i < pixels.data.length; i += 4) {
      pixels.data[i + 3] = Math.max(0, Math.min(255, (pixels.data[i + 3] - 110) * 4));
    }
    sctx.putImageData(pixels, 0, 0);
    sctx.globalCompositeOperation = 'source-in';
    sctx.fillStyle = color;
    sctx.fillRect(0, 0, size, size);
    // 2) Shaklni aylana bo'ylab surib, chiziq hosil qilamiz; ustiga — rasmning o'zi.
    const out = make(), ctx = out.getContext('2d');
    for (let i = 0; i < 24; i++) {
      const angle = (i / 24) * Math.PI * 2;
      ctx.drawImage(shape, Math.cos(angle) * border, Math.sin(angle) * border);
    }
    ctx.drawImage(source, inset, inset, inner, inner);
    return out;
  };
  /** Ichida oq qismlari bor shablonlar oq chiziqda yo'qolib qoladi — ularga to'q chiziq. */
  root.dieCut.colorFor = (template) => ((template.shop && !template.pack) || template.id === 'username-template' ? '#241a52' : '#ffffff');

  // Har bir shablonning eng chiroyli kadri (60 kadr = 1 soniya). Ko'rsatilmasa — o'rtadagi kadr.
  const FRAMES = {
    'husayn-original': 170, 'purple-label': 170, 'red-label': 170, 'blue-label': 170, 'black-label': 170,
    'username-template': 170, 'username-template-2': 170, 'watch-name-template': 100,
    'emoji-card': 170, 'bank-card': 140, 'wrapped-text': 140,
    'green-label': 170, 'gold-label': 170, 'pink-label': 170, 'cyan-label': 170,
    'shield': 0, 'key': 0, 'adaptive-text': 90, 'adaptive-bubble': 0, 'adaptive-heart': 0,
    'em-heart': 50, 'em-crown': 112, 'em-chat': 0, 'em-gift': 90, 'em-wave': 60, 'em-cat': 30, 'em-salute': 28, 'em-bolt': 33, 'em-stamp': 0, 'em-3d': 45, 'em-glitch': 0, 'dv-docker': 110, 'dv-laptop': 135, 'st-uc': 60, 'st-logo': 60, 'st-account-ru': 60, 'st-pul': 60, 'st-money-ru': 60
  };
  root.dieCut.frameFor = (template, json) => FRAMES[template.id] ?? template.preview ?? (template.pack === 'dev' ? 15 : template.shop ? 130 : Math.round((json.op - json.ip) * 0.5));
})();
