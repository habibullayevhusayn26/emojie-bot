(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.EmojiEngine = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const clone = typeof structuredClone === 'function' ? structuredClone : (value) => JSON.parse(JSON.stringify(value));
  let GLYPHS = null;
  function useGlyphs(data) { GLYPHS = data; }

  const PALETTE_SOURCE = {
    base: [0.42, 0, 0.85, 1],
    highlight: [0.85, 0.5, 1, 1],
    light: [0.917, 0.725, 1, 1]
  };
  const DEFAULT_TEXT = 'Emoji';
  const SHOP_TEXT_LENGTH = 16;
  const SHOP_BRAND = { left: -419.747, maxWidth: 1052, height: 178.8, padding: 109.748 };
  const SHOP_WATERMARK = { height: 0.04, centerY: 0.975 };
  const SHOP_PHONE = { width: 536, height: 191.2, centerX: 2.3, centerY: 13.25 };
  const SHOP_TITLE = { maxLength: 40, maxCap: 130, maxLines: 4, width: 484, capHeight: 700, lineHeight: 936, space: 330, pad: 95, radius: 90 };
  function shopTemplate(id, name, { solo = false, phone = false, title = '' } = {}) {
    const white = { id: 'second', name: 'Oq qism', hint: 'Pastki yorliq va ramkalar', ref: '#ffffff', colors: ['#ffffff'] };
    return {
      id, name, file: `${id}.json`, shop: true, phone, title, maxTextLength: SHOP_TEXT_LENGTH, customColors: true,
      colorGroups: solo
        ? [{ ...white, id: 'main', name: 'Asosiy rang', hint: 'Yorliq' }]
        : [{ id: 'main', name: 'Asosiy rang', hint: 'Yozuv va belgi', ref: '#f61d32', colors: ['#f61d32'] }, white]
    };
  }
  const DEV_TITLE = { width: 470, height: 124, centerX: 256, centerY: 351, maxCap: 76 };
  function devTemplate(id, name, title, colors) {
    return {
      id, name, file: `${id}.json`, shop: true, pack: 'dev', phone: false, title, titleBox: DEV_TITLE, maxTextLength: SHOP_TEXT_LENGTH, customColors: true,
      colorGroups: [
        { id: 'main', name: 'Asosiy rang', hint: 'Yozuvlar va qo‘shimcha qismlar', ref: colors[0], colors },
        { id: 'second', name: 'Oq qism', hint: 'So‘z ramkasi', ref: '#ffffff', colors: ['#ffffff'] }
      ]
    };
  }
  // Koddan chizilgan emojilar (build-emoji-templates.js). Matn "text" guruhlariga sig'adigan eng katta o'lchamda, 1–2 qatorda yoziladi.
  const FIT_TEXT_LENGTH = 16;
  function fitTemplate(id, name, [width, height, centerX, centerY], main, second, text, lineSpacing = 0.95) {
    const group = (groupId, groupName, [hint, ...colors]) => ({ id: groupId, name: groupName, hint, ref: colors[0], colors });
    return {
      id, name, file: `${id}.json`, maxTextLength: FIT_TEXT_LENGTH, customColors: true,
      fitText: { width, height, centerX, centerY, lineSpacing }, textLayout: { width, height, centerX, centerY },
      colorGroups: [group('main', 'Asosiy rang', main), group('second', 'Ikkinchi rang', second), ...(text ? [group('text', 'Yozuv rangi', text)] : [])]
    };
  }
  function adaptiveFit(id, name, [width, height, centerX, centerY]) {
    const layout = { width, height, centerX, centerY };
    return { id, name, file: `${id}.json`, adaptive: true, maxTextLength: FIT_TEXT_LENGTH, fitText: { ...layout, lineSpacing: 0.95 }, textLayout: layout };
  }
  function monoTemplate(id, name, preview, [width, height, centerX, centerY], accent = [], shades = [], outline = true) {
    const layout = { width, height, centerX, centerY };
    const group = (groupId, groupName, hint, colors) => ({ id: groupId, name: groupName, hint, ref: colors[0], colors });
    return {
      id: `mn-${id}`, name, file: `mn-${id}.json`, mono: true, preview, maxTextLength: FIT_TEXT_LENGTH, customColors: true,
      fitText: { ...layout, lineSpacing: 0.95 }, textLayout: layout,
      colorGroups: [
        group('main', 'Asosiy rang', 'Emoji foni', ['#000000', ...shades]), ...(outline ? [group('second', 'Ikkinchi rang', 'Hoshiya va chiziqlar', ['#ffffff'])] : []),
        ...(accent.length ? [group('accent', 'Qo‘shimcha rang', 'Bezak qismlari', accent)] : []), group('text', 'Yozuv rangi', 'Emojidagi yozuv', ['#fefefe'])
      ]
    };
  }
  const TEMPLATES = [
    { id: 'husayn-original', name: 'Muz', file: 'husayn-template.json', textTarget: { assetId: 'comp_2', groupName: 't0', groupCount: 2 }, textLayout: { width: 182, height: 56, centerX: 0, centerY: -33 } },
    { id: 'purple-label', name: 'Binafsha', file: 'custom-emoji-template.json', colorPalette: { base: [0.42, 0, 0.85, 1], highlight: [0.85, 0.5, 1, 1], light: [0.917, 0.725, 1, 1] }, textTarget: { assetId: 'comp_1', layerIndex: 0, groupName: 'g', groupCount: 4, replaceGroups: true }, textLayout: { width: 370, height: 120, centerX: 0, centerY: 0 } },
    { id: 'red-label', name: 'Qizil', file: 'custom-emoji-template.json', colorPalette: { base: [0.65, 0.04, 0.08, 1], highlight: [1, 0.62, 0.65, 1], light: [0.9, 0.36, 0.4, 1] }, textTarget: { assetId: 'comp_1', layerIndex: 0, groupName: 'g', groupCount: 4, replaceGroups: true }, textLayout: { width: 370, height: 120, centerX: 0, centerY: 0 } },
    { id: 'blue-label', name: 'Ko‘k', file: 'custom-emoji-template.json', colorPalette: { base: [0.04, 0.22, 0.65, 1], highlight: [0.42, 0.62, 1, 1], light: [0.36, 0.56, 0.9, 1] }, textTarget: { assetId: 'comp_1', layerIndex: 0, groupName: 'g', groupCount: 4, replaceGroups: true }, textLayout: { width: 370, height: 120, centerX: 0, centerY: 0 } },
    { id: 'black-label', name: 'Qora', file: 'custom-emoji-template.json', colorPalette: { base: [0.08, 0.08, 0.1, 1], highlight: [0.32, 0.32, 0.36, 1], light: [0.42, 0.42, 0.46, 1] }, textTarget: { assetId: 'comp_1', layerIndex: 0, groupName: 'g', groupCount: 4, replaceGroups: true }, textLayout: { width: 370, height: 120, centerX: 0, centerY: 0 } },
    { id: 'username-template', name: 'Galaktika', file: 'username-template.json', textTarget: { rootLayerLayouts: [
      { layerIndex: 0, groupCount: 4, layout: { width: 370, height: 86, centerX: 256, centerY: 257 } },
      { layerIndex: 1, groupCount: 4, layout: { width: 82, height: 20, centerX: 257, centerY: 378 } }
    ] }, textLayout: { width: 370, height: 86, centerX: 256, centerY: 257 } },
    { id: 'username-template-2', name: 'Pushti ism', file: 'username-template-2.json', textTarget: { rootLayerLayouts: [
      { layerIndex: 0, groupCount: 4, layout: { width: 370, height: 86, centerX: 256, centerY: 257 } },
      { layerIndex: 1, groupCount: 4, layout: { width: 82, height: 20, centerX: 257, centerY: 378 } }
    ] }, textLayout: { width: 370, height: 86, centerX: 256, centerY: 257 } },
    { id: 'watch-name-template', name: 'Soat', file: 'custom-name-template.json', textTarget: { rootLayerLayouts: [
      { layerIndex: 18, groupName: 'custom_content', pathCount: 6, layout: { width: 2020, height: 630, centerX: 1040, centerY: -310 } }
    ] }, textLayout: { width: 2020, height: 630, centerX: 1040, centerY: -310 } },
    { id: 'emoji-card', name: 'Emoji karta', file: 'emoji-card-template.json', textLayout: { width: 276, height: 49, centerX: 75.5, centerY: -18.2 }, vectorTextTarget: {
      textTargets: [
        { layerIndex: 1, groupName: 'content', startPath: 21, pathCount: 9, layout: { width: 276, height: 49, centerX: 75.5, centerY: -18.2 } },
        { layerIndex: 2, groupName: 'content', startPath: 21, pathCount: 9, layout: { width: 276, height: 49, centerX: 75.5, centerY: -18.2 } }
      ],
      letterTargets: [
        { layerIndex: 1, groupName: 'content', startPath: 30, pathCount: 2, layout: { width: 128, height: 132, centerX: -146, centerY: -6.3 } },
        { layerIndex: 2, groupName: 'content', startPath: 30, pathCount: 2, layout: { width: 128, height: 132, centerX: -146, centerY: -6.3 } }
      ],
      originalLetter: 'A'
    } },
    { id: 'bank-card', name: 'Bank karta', file: 'bank-card-template.json', bankCardTarget: {
      nameTargets: [
        { layerIndex: 1, groupName: 'name', startPath: 0, pathCount: 16, layout: { width: 326, height: 21, centerX: 0, centerY: 82 } },
        { layerIndex: 2, groupName: 'name', startPath: 0, pathCount: 16, layout: { width: 326, height: 21, centerX: 0, centerY: 82 } }
      ],
      numberTargets: [
        { layerIndex: 1, groupName: 'number', startPath: 0, pathCount: 32, layout: { width: 399, height: 32, centerX: 0, centerY: 2.7 } },
        { layerIndex: 2, groupName: 'number', startPath: 0, pathCount: 32, layout: { width: 399, height: 32, centerX: 0, centerY: 2.7 } }
      ]
    } },
    { id: 'wrapped-text', name: 'Ko‘p qatorli', file: 'wrapped-text-template.json', textTarget: {}, textLayout: { width: 410, height: 150, centerX: 307.4, centerY: 396 }, maxTextLength: 24, wrappedTextTarget: {
      assetId: 'precomp_Shape Layer - SVG', layerIndex: 1, groupName: 'editable-text', maxLineAdvance: 5000, lineSpacing: 0.95,
      layout: { width: 410, height: 150, centerX: 307.4, centerY: 396 }
    } },
    { id: 'green-label', name: 'Yashil', file: 'custom-emoji-template.json', colorPalette: { base: [0.04, 0.5, 0.24, 1], highlight: [0.55, 1, 0.7, 1], light: [0.4, 0.85, 0.55, 1] }, textTarget: { assetId: 'comp_1', layerIndex: 0, groupName: 'g', groupCount: 4, replaceGroups: true }, textLayout: { width: 370, height: 120, centerX: 0, centerY: 0 } },
    { id: 'gold-label', name: 'Oltin', file: 'custom-emoji-template.json', colorPalette: { base: [0.8, 0.55, 0.02, 1], highlight: [1, 0.9, 0.5, 1], light: [0.98, 0.8, 0.35, 1] }, textTarget: { assetId: 'comp_1', layerIndex: 0, groupName: 'g', groupCount: 4, replaceGroups: true }, textLayout: { width: 370, height: 120, centerX: 0, centerY: 0 } },
    { id: 'pink-label', name: 'Pushti', file: 'custom-emoji-template.json', colorPalette: { base: [0.85, 0.15, 0.5, 1], highlight: [1, 0.72, 0.86, 1], light: [0.98, 0.55, 0.75, 1] }, textTarget: { assetId: 'comp_1', layerIndex: 0, groupName: 'g', groupCount: 4, replaceGroups: true }, textLayout: { width: 370, height: 120, centerX: 0, centerY: 0 } },
    { id: 'cyan-label', name: 'Moviy', file: 'custom-emoji-template.json', colorPalette: { base: [0.02, 0.52, 0.68, 1], highlight: [0.55, 0.95, 1, 1], light: [0.35, 0.85, 0.95, 1] }, textTarget: { assetId: 'comp_1', layerIndex: 0, groupName: 'g', groupCount: 4, replaceGroups: true }, textLayout: { width: 370, height: 120, centerX: 0, centerY: 0 } },
    { id: 'shield', name: 'Bayroq', file: 'bayroq.json', premium: true, textSizes: true, customColors: true, colorGroups: [
      { id: 'main', name: 'Asosiy rang', hint: 'Qalqon foni', ref: '#f7fbff', colors: ['#f7fbff', '#d3e6fb', '#b5d3f7'] },
      { id: 'second', name: 'Ikkinchi rang', hint: 'Hoshiya va buklanish izlari', ref: '#3aa6f0', colors: ['#3aa6f0', '#1b5ccf', '#6fa2ea', '#1a44a8', '#1f4fb8'] },
      { id: 'text', name: 'Yozuv rangi', hint: 'Markazdagi yozuv', ref: '#0b1f44', colors: ['#0b1f44'] }
    ], textTarget: { rootLayerLayouts: [
      { layerIndex: 0, groupName: 'ATS text', pathCount: 3, removeGroups: ['Star'], layout: { width: 700, height: 330, centerX: 456, centerY: 505 }, maxLayout: { width: 1000, height: 530 } }
    ] }, textLayout: { width: 700, height: 330, centerX: 456, centerY: 505 } },
    { id: 'key', name: 'Tugma', file: 'tugma.json', premium: true, textSizes: true, customColors: true, colorGroups: [
      { id: 'main', name: 'Asosiy rang', hint: 'Tugma yuzasi va devorlari', ref: '#d0dff7', colors: ['#d0dff7', '#ebf3fc', '#f7fbff', '#f0f6fd', '#d9e5f8', '#e0ebfa', '#e8f0fc', '#c4d6f4'] },
      { id: 'second', name: 'Ikkinchi rang', hint: 'Qirralar va soyalar', ref: '#366fd5', colors: ['#366fd5', '#1b5ccf', '#4379d8', '#2261d0', '#618fde', '#3aa6f0', '#4f81da', '#5787dc', '#467bd8', '#779ee3', '#9cb9eb'] },
      { id: 'text', name: 'Yozuv rangi', hint: 'Markazdagi yozuv', ref: '#0b1f44', colors: ['#0b1f44'] }
    ], textTarget: { rootLayerLayouts: [
      { layerIndex: 10, groupName: 'ATS text', pathCount: 3, removeGroups: ['Star'], layout: { width: 136, height: 62, centerX: 251, centerY: 189 }, maxLayout: { width: 190, height: 100 } }
    ] }, textLayout: { width: 136, height: 62, centerX: 251, centerY: 189 } },
    fitTemplate('em-fire', 'Olov', [420, 180, 256, 356], ['Alanga', '#f0300a', '#ff7a00', '#ffc21a'], ['Hoshiya', '#8a1500'], ['Markazdagi yozuv', '#ffffff']),
    fitTemplate('em-heart', 'Yurak', [336, 160, 256, 232], ['Yurak', '#ff2e6e', '#d6124f', '#ffb3c9', '#ff7ba5'], ['Hoshiya', '#a3083c'], ['Markazdagi yozuv', '#ffffff']),
    fitTemplate('em-crown', 'Toj', [456, 210, 256, 368], ['Toj va yozuv', '#ffbe1a', '#ffc933', '#ffe27a', '#fff3b0', '#d98a00'], ['Hoshiya', '#7a4300'], null),
    fitTemplate('em-neon', 'Neon', [356, 204, 256, 256], ['Neon ramka', '#19e3ff'], ['Fon', '#160a2e'], ['Yozuv nuri', '#ff2bd6']),
    fitTemplate('em-chat', 'Xabar', [392, 220, 256, 226], ['Xabar foni', '#1f8fff', '#8cc4ff', '#0a4fa8'], ['Bildirishnoma', '#ff3b4e'], ['Markazdagi yozuv', '#ffffff']),
    fitTemplate('em-badge', 'Nishon', [440, 116, 256, 256], ['Nishon', '#ffc22e', '#e09a00', '#a86400', '#fff0c2', '#fff6d6'], ['Lenta va yulduzlar', '#e0264b', '#7d0f2a'], ['Lentadagi yozuv', '#ffffff']),
    fitTemplate('em-gift', 'Sovg‘a', [452, 210, 256, 156], ['Quti', '#8a2be2', '#a24dff', '#5b1aa8'], ['Lenta', '#ffcf33'], ['Yozuv', '#ffffff']),
    fitTemplate('em-cloud', 'Bulut', [388, 142, 256, 286], ['Bulut va yomg‘ir', '#e4f2ff', '#5aa9f0', '#3d9bff'], ['Quyosh', '#ffc928', '#f08c00'], ['Markazdagi yozuv', '#1f5fae']),
    fitTemplate('em-wave', 'To‘lqin', [456, 260, 256, 270], ['Suv', '#0a7bff', '#4fc3ff'], ['Hoshiya', '#063a8c'], ['Yozuvning suvsiz qismi', '#e9f7ff']),
    fitTemplate('em-cat', 'Mushuk', [430, 146, 256, 386], ['Mushuk', '#ff9d2e', '#d96a0b'], ['Taxta va panjalar', '#fff4e4'], ['Taxtadagi yozuv', '#3b1c06']),
    fitTemplate('em-salute', 'Salyut', [456, 230, 256, 256], ['Birinchi rang', '#ff4d7e', '#8d5bff'], ['Hoshiya', '#2b1170'], ['Yozuv', '#ffffff']),
    fitTemplate('em-bolt', 'Chaqmoq', [456, 210, 256, 262], ['Chaqmoq', '#ffd000', '#fffbe0'], ['Hoshiya va uchqunlar', '#23104f', '#8f5bff'], ['Yozuv', '#ffffff']),
    fitTemplate('em-stamp', 'Muhr', [386, 164, 256, 256], ['Muhr va yozuv', '#e0202e', '#ff8a80'], ['Fon', '#fff5f0'], null),
    fitTemplate('em-newyear', 'Yangi yil', [452, 220, 256, 324], ['Qalpoq', '#e8222f', '#ff8b91'], ['Hoshiya', '#0f3a63'], ['Yozuv', '#ffffff']),
    fitTemplate('em-3d', '3D matn', [430, 300, 256, 246], ['Yozuv yuzi', '#ff5fae', '#ffd9ec'], ['Yon tomoni', '#b81f7c', '#6b0f4d'], null, 1.12),
    fitTemplate('em-glitch', 'Glitch', [420, 224, 256, 256], ['Birinchi soya', '#00f0ff'], ['Ikkinchi soya', '#ff2a5f'], ['Yozuv', '#ffffff']),
    { id: 'adaptive-text', name: 'Adaptiv matn', file: 'adaptive-text.json', adaptive: true, maxTextLength: 16, textTarget: {},
      adaptiveText: { layerIndex: 0, groupName: 'text', width: 492, height: 410, centerX: 256, centerY: 256, lineSpacing: 0.92 },
      textLayout: { width: 492, height: 410, centerX: 256, centerY: 256 } },
    adaptiveFit('adaptive-bubble', 'Adaptiv xabar', [416, 250, 256, 230]),
    adaptiveFit('adaptive-heart', 'Adaptiv yurak', [350, 190, 256, 226]),
    adaptiveFit('adaptive-frame', 'Adaptiv ramka', [390, 230, 256, 256]),
    monoTemplate('money-man', 'Pulli odam', 96, [247.5, 86, -1.5, -20]),
    monoTemplate('parachute', 'Parashut', 36, [247.5, 86, -1.5, -20]),
    monoTemplate('coin', 'Tanga', 0, [265.2, 106.3, -1.5, -20]),
    monoTemplate('rosette', 'Sovrin', 126, [209.9, 86, -1.5, -20]),
    monoTemplate('app', 'Ilova', 60, [331.5, 121.4, -1.5, -20]),
    monoTemplate('bear', 'Ayiqcha', 108, [198.9, 63.2, -1.5, -12.4], ['#b40020']),
    monoTemplate('watch', 'Qo‘l soati', 108, [247.5, 86, -1.5, -20]),
    monoTemplate('tile', 'Kvadrat', 120, [331.5, 121.4, -1.5, -20]),
    monoTemplate('perfume', 'Atir', 174, [247.5, 86, -1.5, -20]),
    monoTemplate('glasses', 'Ko‘zoynak', 84, [247.5, 86, -1.5, -20], ['#b40020']),
    monoTemplate('magnifier', 'Lupa', 0, [298.4, 106.3, -1.5, -20]),
    monoTemplate('shake', 'Titroq', 126, [247.5, 86, -1.5, -20]),
    monoTemplate('mask', 'Niqob', 144, [247.5, 86, -1.5, -20]),
    monoTemplate('computer', 'Kompyuter', 138, [247.5, 86, -1.5, -20], ['#b40020', '#5f0011', '#7b0016', '#5d0011', '#4c000e', '#af001f']),
    monoTemplate('island', 'Orol', 78, [247.5, 86, -1.5, -20], ['#b40020']),
    monoTemplate('verified', 'Tasdiq', 60, [331.5, 121.4, -1.5, -20]),
    monoTemplate('shaka', 'Shaka', 54, [247.5, 86, -1.5, -20]),
    monoTemplate('knife', 'Pichoq', 78, [265.2, 106.3, -1.5, -20]),
    monoTemplate('man', 'Odam', 45, [181.2, 75.9, -1.5, -20]),
    monoTemplate('cowboy', 'Kovboy', 54, [276.3, 111.3, -1.5, -20]),
    monoTemplate('cigar', 'Sigara', 168, [247.5, 86, -1.5, -20]),
    monoTemplate('poster', 'Plakat', 36, [276.3, 111.3, -1.5, -20]),
    monoTemplate('key', 'Kalit', 132, [247.5, 86, -1.5, -20]),
    monoTemplate('palm', 'Kaftda', 30, [247.5, 101.2, -1.5, -9.9], ['#b40020']),
    monoTemplate('clover', 'Beda', 90, [221, 65.8, -1.5, -20]),
    monoTemplate('heart-hands', 'Qo‘l-yurak', 138, [247.5, 58.2, -1.5, -12.4]),
    monoTemplate('shy', 'Uyatchan', 18, [209.9, 86, -1.5, -20]),
    monoTemplate('star-badge', 'Yulduzcha', 12, [247.5, 86, -1.5, -20], ['#b40020']),
    monoTemplate('rock', 'Rok', 162, [247.5, 86, -1.5, -20], ['#b40020']),
    monoTemplate('coffin', 'Tobut', 84, [247.5, 86, -1.5, -20]),
    monoTemplate('gesture', 'Imo-ishora', 156, [247.5, 86, -1.5, -20]),
    monoTemplate('phone', 'Telefon', 162, [265.2, 106.3, -1.5, -20]),
    monoTemplate('flag', 'Bayroqdor', 24, [247.5, 86, -1.5, -20]),
    monoTemplate('gold-crown', 'Oltin toj', 84, [247.5, 86, -1.5, -20], ['#b40020']),
    monoTemplate('tv', 'Televizor', 102, [309.4, 116.4, -1.5, -20]),
    monoTemplate('party', 'Bayram', 156, [247.5, 86, -1.5, -20]),
    monoTemplate('ring', 'Uzuk', 162, [247.5, 86, -1.5, -20]),
    monoTemplate('loser', 'L ishorasi', 120, [247.5, 86, -1.5, -7.4]),
    monoTemplate('cash-rain', 'Pul sochish', 114, [276.3, 111.3, -1.5, -20]),
    monoTemplate('explosion', 'Portlash', 0, [247.5, 86, -1.5, -20], ['#b40020']),
    monoTemplate('notice', 'E’lon', 114, [276.3, 111.3, -1.5, -20]),
    monoTemplate('salute', 'Chest berish', 84, [209.9, 86, 9.6, -20]),
    monoTemplate('shopping', 'Xaridlar', 114, [247.5, 86, -1.5, -20]),
    monoTemplate('chrono', 'Xronometr', 114, [247.5, 70.8, -1.5, -20]),
    monoTemplate('red-cigar', 'Sigara (qizil)', 102, [247.5, 86, -1.5, -20], ['#b40020', '#3f000b']),
    monoTemplate('bubble', 'Suhbat', 24, [276.3, 111.3, -1.5, -20]),
    monoTemplate('pennant', 'Vimpel', 132, [309.4, 116.4, -1.5, -20]),
    monoTemplate('handshake', 'Qo‘l siqish', 66, [247.5, 86, -1.5, -20]),
    monoTemplate('pulse', 'Puls', 48, [276.3, 111.3, -1.5, -20]),
    monoTemplate('crown', 'Qirol', 126, [247.5, 86, -1.5, -20], ['#b40020']),
    monoTemplate('torn-flag', 'Yirtiq bayroq', 12, [276.3, 111.3, -1.5, -20], ['#b40020']),
    monoTemplate('medal', 'Medal', 102, [209.9, 86, -1.5, -20]),
    monoTemplate('frog', 'Qurbaqa', 30, [198.9, 70.8, -1.5, -20]),
    monoTemplate('biceps', 'Kuchli', 18, [247.5, 86, -1.5, -20], ['#b40020']),
    monoTemplate('snake', 'Ilon', 78, [159.1, 70.8, -1.5, -20]),
    monoTemplate('shirt', 'Futbolka', 90, [247.5, 101.2, -1.5, -9.9], ['#b40020']),
    monoTemplate('smoke', 'Tutun', 6, [265.2, 106.3, -1.5, -20]),
    monoTemplate('handbag', 'Sumka', 138, [187.8, 70.8, 25, -20]),
    monoTemplate('muscle', 'Muskul', 168, [247.5, 86, -1.5, -20]),
    monoTemplate('smartwatch', 'Smart soat', 42, [247.5, 86, -1.5, -20]),
    monoTemplate('jail', 'Panjara', 12, [209.9, 86, -1.5, -20]),
    monoTemplate('ok', 'OK', 150, [247.5, 101.2, -1.5, -9.9]),
    monoTemplate('question', 'Savol', 96, [221, 73.4, -1.5, -20]),
    monoTemplate('deal', 'Kelishuv', 60, [247.5, 86, -1.5, -20], ['#b40020']),
    monoTemplate('sign', 'Lavha', 48, [309.4, 116.4, -1.5, -20], ['#b40020']),
    monoTemplate('matrix', 'Kod', 48, [331.5, 121.4, -1.5, -20], ['#b40020'], ['#474747']),
    monoTemplate('guru', 'Ustoz', 84, [198.9, 70.8, -1.5, -20], ['#b40020']),
    monoTemplate('hoodie', 'Kapyushon', 60, [247.5, 86, -1.5, -20], ['#b40020', '#42000c', '#56000f', '#6a0013', '#790016']),
    monoTemplate('flame', 'Qora olov', 0, [247.5, 86, -1.5, -20]),
    monoTemplate('angel', 'Farishta', 162, [247.5, 86, -1.5, -20]),
    monoTemplate('cap', 'Kepka', 54, [247.5, 70.8, -1.5, -20]),
    monoTemplate('cash-pile', 'Pul uyumi', 138, [247.5, 86, -1.5, -20], ['#b40020']),
    monoTemplate('heart', 'Qora yurak', 144, [298.4, 106.3, -1.5, -20]),
    monoTemplate('helmet', 'Shlem', 78, [247.5, 86, -1.5, -20], ['#b40020']),
    monoTemplate('imp', 'Shaytoncha', 18, [221, 73.4, -1.5, -20], ['#b40020']),
    monoTemplate('gift', 'Sovg‘a qutisi', 90, [247.5, 86, -1.5, -20]),
    monoTemplate('blush', 'Qizargan', 132, [247.5, 86, -1.5, -20]),
    monoTemplate('swords', 'Qilichlar', 126, [276.3, 111.3, -1.5, -20]),
    monoTemplate('kitty', 'Pishak', 48, [181.2, 75.9, -1.5, -20], ['#b40020', '#53000f', '#250007', '#2f0008', '#2e0008', '#f76f9d', '#170004'], ['#060001']),
    monoTemplate('board', 'Taxta', 36, [247.5, 75.9, -1.5, -30.1]),
    monoTemplate('student', 'Talaba', 30, [247.5, 86, -1.5, -20]),
    monoTemplate('like', 'Layk', 120, [247.5, 101.2, -1.5, -9.9], ['#b40020']),
    monoTemplate('flower', 'Gul', 150, [276.3, 111.3, -1.5, -20]),
    monoTemplate('offline', 'Offline', 60, [330.2, 127.4, 151, -39.5]),
    monoTemplate('car', 'Mashina', 102, [318.3, 102.1, -1.5, -19.5], ['#b40020']),
    monoTemplate('online', 'Online', 60, [330.2, 127.4, 151, -39.5]),
    monoTemplate('keycap', 'Klavish', 12, [278.9, 102.2, 158.4, -39.5]),
    monoTemplate('rabbit', 'Quyon', 84, [250.8, 80.2, 139, -42], ['#b40020', '#ff0000'], ['#474747'], false),
    monoTemplate('web-heart', 'To‘rdagi yurak', 120, [353.1, 129.6, 153, -34.5]),
    monoTemplate('flamingo', 'Flamingo', 24, [263.6, 91.8, 153, -34.5], ['#b40020', '#ff0000', '#ff4d62', '#d10600'], ['#020000']),
    monoTemplate('windows', 'Oynalar', 120, [282.5, 113.4, 153, -34.5], ['#b40020'], ['#010000']),
    monoTemplate('skull', 'Bosh suyagi', 6, [282.5, 113.4, 153, -34.5], ['#b40020']),
    monoTemplate('cards', 'Kartalar', 0, [353.1, 162, 153, -34.5]),
    monoTemplate('chart-down', 'Pasayish', 0, [263.6, 91.8, 153, -34.5], ['#b40020', '#d80000', '#ec3939', '#ff7171', '#ff4f4f', '#ff2c2c'], ['#333333', '#3a3a3a', '#424242'], false),
    monoTemplate('chart-up', 'O‘sish', 126, [263.6, 91.8, 153, -34.5], ['#b40020'], ['#4f4f4f', '#4b4b4b', '#484848'], false),
    monoTemplate('soldier', 'Kaska', 174, [317.8, 113.4, 153, -34.5], ['#b40020']),
    monoTemplate('melt', 'Erish', 150, [294.3, 118.8, 153, -34.5]),
    monoTemplate('shiny-heart', 'Yaltiroq yurak', 114, [317.8, 113.4, 153, -34.5]),
    monoTemplate('duck', 'O‘rdakcha', 72, [263.6, 91.8, 153, -34.5], ['#b40020']),
    monoTemplate('hug', 'Quchoq', 174, [376.6, 140.4, 153, -34.5], ['#b40020']),
    monoTemplate('spider', 'O‘rgimchak', 0, [263.6, 91.8, 153, -34.5]),
    monoTemplate('zip-bag', 'Paketcha', 84, [263.6, 91.8, 153, -34.5]),
    monoTemplate('jar', 'Yurakli banka', 66, [263.6, 108, 153, -23.7], ['#b40020']),
    shopTemplate('st-salom', 'Assalomu alaykum', { title: "Assalomu alaykum" }),
    shopTemplate('st-qancha', 'Qancha UC kerak?', { title: "Qancha *UC* kerak?" }),
    shopTemplate('st-id', 'ID va nick name yuboring', { title: "*ID* va nick *name* yuboring!" }),
    shopTemplate('st-check', 'To‘lov chekini yuboring', { title: "To'lov chekini yuboring" }),
    shopTemplate('st-pul', 'Pulingiz tushdi!', { title: "Pulingiz tushdi!" }),
    shopTemplate('st-uc', 'UC tushdi!', { title: "*UC* tushdi!" }),
    shopTemplate('st-premium', 'Telegram Premium', { title: "Telegramm premiumlik bo'ldiz" }),
    shopTemplate('st-phone', 'Telefon raqam', { phone: true }),
    shopTemplate('st-buy-ru', 'Купить UC', { title: "Купить *UC*" }),
    shopTemplate('st-id-ru', 'Отправьте ID и nick name', { title: "Отправьте *ID* и nick *name*!" }),
    shopTemplate('st-check-ru', 'Отправьте чек', { title: "Отправьте чек об оплате!" }),
    shopTemplate('st-wait-ru', 'Жду перевода!', { title: "Жду перевода!" }),
    shopTemplate('st-money-ru', 'Деньги пришли!', { title: "Деньги пришли!" }),
    shopTemplate('st-account-ru', 'UC на аккаунте!', { title: "*UC* на аккаунте!" }),
    shopTemplate('st-logo', 'Yorliq', { solo: true }),
    shopTemplate('st-logo-2', 'Yorliq (harakatli)', { solo: true }),
    devTemplate('dv-js', "JavaScript", "JavaScript *PRO*", ['#f0b400', '#765800', '#ffd148']),
    devTemplate('dv-python', "Python", "Python *bilan* oson", ['#2f7fd8', '#164476', '#78ace6']),
    devTemplate('dv-react', "React", "React *master*", ['#12a5c9', '#084959', '#43cdee']),
    devTemplate('dv-html', "HTML5", "HTML *ham* til!", ['#f0562b', '#96290b', '#f6977c']),
    devTemplate('dv-node', "Node.js", "npm *install*", ['#43a047', '#1f4a21', '#75c578']),
    devTemplate('dv-git', "Git", "git *push* qildim", ['#ee4e34', '#9b210d', '#f59484']),
    devTemplate('dv-github', "GitHub", "Kod *GitHub* da", ['#7c5cff', '#2c00e1', '#c2b3ff']),
    devTemplate('dv-docker', "Docker", "Menda *ishlayapti!*", ['#1d8ef0', '#094e89', '#6eb7f5']),
    devTemplate('dv-bot', "Telegram bot", "Bot *tayyor!*", ['#22a2e6', '#0e587f', '#70c3ef']),
    devTemplate('dv-cube', "Kod kubi", "Kod *yozyapman*", ['#8b5cf6', '#460bcc', '#c5aefb']),
    devTemplate('dv-laptop', "Noutbuk", "Ishdaman, *xalaqit* berma!", ['#0ea5a4', '#043434', '#1eeceb']),
    devTemplate('dv-bug', "Bug", "*Bug* topildi!", ['#ef4444', '#aa0f0f', '#f69494']),
    devTemplate('dv-rocket', "Deploy raketa", "Deploy *bo'ldi!*", ['#ff6b1a', '#9f3800', '#ffa371']),
    devTemplate('dv-coffee', "Kofe va kod", "Kofe + *kod*", ['#b9692e', '#573116', '#d99665']),
    devTemplate('dv-db', "Ma’lumotlar bazasi", "Backup *qildingmi?*", ['#10b981', '#064832', '#32edaf'])
  ];
  const SHOP_TEMPLATES = TEMPLATES.filter((template) => template.shop && !template.pack);
  const DEV_TEMPLATES = TEMPLATES.filter((template) => template.pack === 'dev');
  const MAX_BYTES = 64 * 1024;
  const MAX_LENGTH = 12;
  const TEXT_SIZES = [1, 1.2, 1.4, 1.6];
  function sizedLayout(layout, maxLayout, size) {
    if (!maxLayout || !TEXT_SIZES.includes(size) || size === 1) return layout;
    return { ...layout, width: Math.min(layout.width * size, maxLayout.width), height: Math.min(layout.height * size, maxLayout.height) };
  }
  const MIN_THICKNESS = 0.5;
  const MAX_THICKNESS = 1.2;
  const THICKNESSES = ['0.5', '0.6', '0.7', '0.8', '0.9', '1.0', '1.1', '1.2'];
  const VALID_TEXT = /^[A-Za-zЁёА-Яа-я0-9!?.,:+'";&^%$#@()*_\- ]*$/;
  const VALID_LETTER = /^[A-Za-zЁёА-Яа-я!?"';&^%$#@()*.,:+_\-]$/;
  const VALID_NAME = /^[A-Za-zЁёА-Яа-я '’ʼʻ!?";&^%$#@()*.,:+_\-]{0,20}$/;
  const VALID_CARD_NUMBER = /^[0-9 ]{0,23}$/;

  function phoneLines(text) {
    const value = String(text || '').trim();
    if (!/^\+?[0-9 ()-]+$/.test(value)) return null;
    const digits = value.replace(/\D/g, '');
    if (digits.length < 5 || digits.length > 15) return null;
    if (digits.length === 12 && digits.startsWith('998')) {
      return `+998 ${digits.slice(3, 5)}\n${digits.slice(5, 8)} ${digits.slice(8, 10)} ${digits.slice(10)}`;
    }
    if (digits.length === 9 && !value.startsWith('+')) return phoneLines(`998${digits}`);
    const half = Math.ceil(digits.length / 2);
    return `${value.startsWith('+') ? '+' : ''}${digits.slice(0, half)}\n${digits.slice(half)}`;
  }
  function getTemplate(id) { return TEMPLATES.find((template) => template.id === id); }
  // Toifalar: botdagi tanlov oynasi, undagi rasmlar va Studio bir xil tartibdan foydalanadi.
  const NAME_TEMPLATES = new Set(['username-template', 'username-template-2', 'watch-name-template', 'emoji-card', 'bank-card', 'wrapped-text']);
  const categoryOf = (template) => template.shop ? template.pack || 'shop' : template.adaptive ? 'adaptive' : template.mono ? 'mono'
    : template.id.startsWith('em-') ? 'anim' : NAME_TEMPLATES.has(template.id) ? 'name' : 'label';
  const CATEGORIES = [
    ['anim', '🔥', 'Animatsion'], ['mono', '🖤', 'Qora to‘plam'], ['label', '🏷', 'Belgilar'], ['name', '💳', 'Ism va karta'], ['adaptive', '🌗', 'Adaptiv'],
    ['shop', '🛍', 'Savdo'], ['dev', '👨‍💻', 'Dasturchi 3D']
  ].map(([id, icon, name]) => ({ id, icon, name, templates: TEMPLATES.filter((template) => categoryOf(template) === id) }));
  const PAGE_SIZE = 24;
  function categoryPages({ id, templates }) {
    const count = Math.ceil(templates.length / PAGE_SIZE);
    return Array.from({ length: count }, (_, index) => ({
      image: count > 1 ? `${id}-${index + 1}` : id, start: index * PAGE_SIZE, templates: templates.slice(index * PAGE_SIZE, (index + 1) * PAGE_SIZE)
    }));
  }
  function getCategory(id) { return CATEGORIES.find((category) => category.id === id); }

  function textLengthLimit(template) { return template.maxTextLength || MAX_LENGTH; }
  function normalizeText(template, text) {
    return template.wrappedTextTarget ? text.replace(/\r\n?/g, '\n') : text;
  }
  function validText(template, text) {
    const value = normalizeText(template, text);
    return [...value].length <= textLengthLimit(template) &&
      (template.wrappedTextTarget
        ? value.split('\n').length <= 2 && value.split('\n').every((line) => VALID_TEXT.test(line))
        : VALID_TEXT.test(value));
  }
  function normalizeTitle(text) {
    return String(text ?? '').replace(/\r\n?/g, '\n').replace(/[‘’ʻʼ`]/g, "'").split('\n').map((line) => line.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n').toUpperCase();
  }
  function validTitle(text) {
    const value = normalizeTitle(text).replace(/\*/g, '');
    const lines = value.split('\n');
    return Boolean(value.trim()) && [...value].length <= SHOP_TITLE.maxLength && lines.length <= SHOP_TITLE.maxLines && lines.every((line) => VALID_TEXT.test(line));
  }
  function validLetter(letter) { return letter === '' || VALID_LETTER.test(letter); }
  function validName(text) { return [...text].length <= 20 && VALID_NAME.test(text); }
  function validCardNumber(text) { return VALID_CARD_NUMBER.test(text) && [...text].filter((char) => /\d/.test(char)).length <= 19; }

  function applyPalette(animation, palette) {
    const replacements = new Map(Object.entries(PALETTE_SOURCE).map(([name, color]) => [color.join(','), palette[name]]));
    const visit = (value) => {
      if (Array.isArray(value)) { value.forEach(visit); return; }
      if (!value || typeof value !== 'object') return;
      for (const [key, nested] of Object.entries(value)) {
        if (key === 'c' && Array.isArray(nested?.k)) {
          const replacement = replacements.get(nested.k.join(','));
          if (replacement) { nested.k = [...replacement]; continue; }
        }
        visit(nested);
      }
    };
    visit(animation);
  }

  const HEX = /^#[0-9a-f]{6}$/;
  function toHex(r, g, b) {
    return '#' + [r, g, b].map((v) => Math.round(Math.min(1, Math.max(0, Number(v) || 0)) * 255).toString(16).padStart(2, '0')).join('');
  }
  function fromHex(hex) { return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255); }
  function eachColor(animation, fn) {
    const frames = (prop, each) => {
      if (!prop) return;
      if (prop.a) prop.k.forEach((kf) => { if (Array.isArray(kf.s)) each(kf.s); if (Array.isArray(kf.e)) each(kf.e); });
      else if (Array.isArray(prop.k)) each(prop.k);
    };
    const items = (list) => (list || []).forEach((item) => {
      if (item.ty === 'gr') items(item.it);
      else if (item.ty === 'fl' || item.ty === 'st') frames(item.c, (arr) => fn(arr, 0));
      else if ((item.ty === 'gf' || item.ty === 'gs') && item.g) frames(item.g.k, (arr) => { for (let i = 0; i < item.g.p; i++) fn(arr, i * 4 + 1); });
    });
    const layers = (list) => (list || []).forEach((layer) => items(layer.shapes));
    layers(animation.layers);
    (animation.assets || []).forEach((asset) => layers(asset.layers));
  }
  function colorKeys(animation, template) {
    const counts = new Map();
    eachColor(animation, (arr, o) => { const hex = toHex(arr[o], arr[o + 1], arr[o + 2]); counts.set(hex, (counts.get(hex) || 0) + 1); });
    const keys = [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([hex]) => hex);
    const text = textColor(animation, template);
    return text && keys.includes(text) ? [text, ...keys.filter((hex) => hex !== text)] : keys;
  }
  function textColor(animation, template) {
    const target = template?.textTarget?.rootLayerLayouts?.find((t) => t.groupName);
    const layer = target && animation.layers?.[target.layerIndex];
    const group = layer?.shapes?.find((shape) => shape.nm === target.groupName);
    const fill = group?.it?.find((item) => item.ty === 'fl');
    return fill && Array.isArray(fill.c?.k) ? toHex(...fill.c.k) : null;
  }
  function recolor(animation, colors) {
    if (!validColors(colors)) return animation;
    const map = new Map(Object.entries(colors).map(([from, to]) => [from.toLowerCase(), fromHex(to.toLowerCase())]));
    eachColor(animation, (arr, o) => {
      const next = map.get(toHex(arr[o], arr[o + 1], arr[o + 2]));
      if (next) { arr[o] = next[0]; arr[o + 1] = next[1]; arr[o + 2] = next[2]; }
    });
    return animation;
  }
  const HIGHLIGHT = [1, 0.12, 0.75];
  function highlightColor(animation, keys) {
    const targets = new Set([].concat(keys).map((key) => String(key).toLowerCase()));
    eachColor(animation, (arr, o) => {
      if (targets.has(toHex(arr[o], arr[o + 1], arr[o + 2]))) { arr[o] = HIGHLIGHT[0]; arr[o + 1] = HIGHLIGHT[1]; arr[o + 2] = HIGHLIGHT[2]; return; }
      const grey = 0.72 + 0.2 * (0.3 * arr[o] + 0.59 * arr[o + 1] + 0.11 * arr[o + 2]);
      arr[o] = grey; arr[o + 1] = grey; arr[o + 2] = grey;
    });
    return animation;
  }
  function hexToHsl(hex) {
    const [r, g, b] = fromHex(hex);
    const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2;
    if (max === min) return [0, 0, l];
    const d = max - min, s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return [h * 60, s, l];
  }
  function hslToHex(h, s, l) {
    const a = s * Math.min(l, 1 - l);
    const f = (n) => { const k = (n + h / 30) % 12; return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); };
    return toHex(f(0), f(8), f(4));
  }
  const clamp01 = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
  function groupColorMap(template, chosen) {
    const map = {};
    for (const group of template?.colorGroups || []) {
      const value = String(chosen?.[group.id] || '').toLowerCase();
      if (!HEX.test(value) || value === group.ref) continue;
      const [hc, sc, lc] = hexToHsl(value), [hr, sr, lr] = hexToHsl(group.ref);
      for (const color of group.colors) {
        if (color === group.ref) { map[color] = value; continue; }
        const [hm, sm, lm] = hexToHsl(color);
        const h = ((hc + (hm - hr)) % 360 + 360) % 360;
        const sat = sr < 0.05 ? sc : clamp01(sm * sc / sr);
        map[color] = hslToHex(h, sat, clamp01(lm + (lc - lr), 0.02, 0.98));
      }
    }
    return map;
  }
  function validColors(colors) {
    if (!colors || typeof colors !== 'object' || Array.isArray(colors)) return false;
    const entries = Object.entries(colors);
    return entries.length > 0 && entries.length <= 64 &&
      entries.every(([from, to]) => HEX.test(String(from).toLowerCase()) && typeof to === 'string' && HEX.test(to.toLowerCase()));
  }

  function round(value) { return Math.round(value * 1000) / 1000; }
  function glyphContour(points) {
    return points.map(([x, y]) => ({ v: [x, y], i: [0, 0], o: [0, 0] }));
  }
  function glyphSegment(x1, y1, x2, y2, width) {
    const length = Math.hypot(x2 - x1, y2 - y1);
    const nx = -(y2 - y1) / length * width / 2, ny = (x2 - x1) / length * width / 2;
    return glyphContour([[x1 + nx, y1 + ny], [x2 + nx, y2 + ny], [x2 - nx, y2 - ny], [x1 - nx, y1 - ny]]);
  }
  function transformGlyphContours(contours, scaleX, scaleY, offsetX, offsetY) {
    return contours.map((contour) => contour.map((point) => ({
      v: [point.v[0] * scaleX + offsetX, point.v[1] * scaleY + offsetY],
      i: [point.i[0] * scaleX, point.i[1] * scaleY],
      o: [point.o[0] * scaleX, point.o[1] * scaleY]
    })));
  }
  function glyphEllipse(centerX, centerY, radiusX, radiusY, start, end, steps) {
    return glyphContour(Array.from({ length: steps }, (_, index) => {
      const angle = (start + (end - start) * index / (steps - 1)) * Math.PI / 180;
      return [centerX + Math.cos(angle) * radiusX, centerY + Math.sin(angle) * radiusY];
    }));
  }
  function punctuationGlyph(font, char, thickness) {
    const stroke = Math.round(48 + (thickness - MIN_THICKNESS) * 55);
    const segment = (x1, y1, x2, y2) => glyphSegment(x1, y1, x2, y2, stroke);
    const g = font.glyphs;
    switch (char) {
      case "'": return { advance: 240, contours: [segment(105, 550, 150, 810)] };
      case '"': return { advance: 360, contours: [segment(95, 550, 135, 810), segment(225, 550, 265, 810)] };
      case ';': return { advance: 278, contours: [
        ...transformGlyphContours(g['.'].contours, 1, 1, 0, 430),
        ...transformGlyphContours(g[','].contours, 1, 1, 0, 0)
      ] };
      case '&': return { advance: 620, contours: [...transformGlyphContours(g.S.contours, 1, 1, 0, 0), segment(285, 340, 575, -100)] };
      case '^': return { advance: 480, contours: [segment(75, 540, 235, 810), segment(235, 810, 395, 540)] };
      case '%': return { advance: 650, contours: [
        glyphEllipse(160, 650, 78, 105, 0, 360, 16),
        glyphEllipse(475, 145, 78, 105, 0, 360, 16),
        segment(65, -20, 575, 800)
      ] };
      case '$': return { advance: 550, contours: [...transformGlyphContours(g.S.contours, 1, 1, 0, 0), segment(265, -60, 265, 870)] };
      case '#': return { advance: 620, contours: [
        glyphContour([[145, -10], [205, -10], [275, 820], [215, 820]]),
        glyphContour([[365, -10], [425, -10], [495, 820], [435, 820]]),
        glyphContour([[45, 230], [555, 230], [555, 300], [45, 300]]),
        glyphContour([[65, 510], [575, 510], [575, 580], [65, 580]])
      ] };
      case '@': {
        const outer = glyphEllipse(370, 405, 300, 330, 55, 305, 24);
        const inner = glyphEllipse(370, 405, 235, 265, 305, 55, 24);
        const lowercaseA = transformGlyphContours(g.a.contours, 0.75, 0.75, 225, 130);
        return { advance: 740, contours: [outer, inner.reverse(), ...lowercaseA] };
      }
      case '(':
      case ')': {
        const points = [[330, 810], [250, 660], [185, 520], [160, 405], [185, 290], [250, 140], [330, 0], [250, 0], [180, 140], [100, 290], [70, 405], [100, 520], [180, 660], [250, 810]];
        return { advance: 400, contours: [glyphContour(char === '(' ? points : points.map(([x, y]) => [400 - x, y]))] };
      }
      case '*': return { advance: 480, contours: [
        segment(240, 260, 240, 560),
        segment(110, 325, 370, 495),
        segment(110, 495, 370, 325)
      ] };
      default: return null;
    }
  }
  function getGlyph(font, char, thickness) {
    if (char !== '_') return font.glyphs[char] || punctuationGlyph(font, char, thickness);
    const h = Math.round(55 + (thickness - MIN_THICKNESS) * 60);
    return { advance: 560, contours: [[{ v: [25, -140], i: [0, 0], o: [0, 0] }, { v: [25, -140 + h], i: [0, 0], o: [0, 0] }, { v: [535, -140 + h], i: [0, 0], o: [0, 0] }, { v: [535, -140], i: [0, 0], o: [0, 0] }]] };
  }
  function fontFor(thickness) {
      if (!GLYPHS) throw new Error('Shrift ma’lumoti yuklanmagan (useGlyphs).');
      return GLYPHS.weights[thickness.toFixed(1)];
    }
  function buildTextPaths(text, layout, thickness, lineSpacing = 1, fontName = null) {
    if (!text.trim()) return [];
    const font = fontName ? GLYPHS.weights[fontName] : fontFor(thickness);
    const runs = [];
    const lineBounds = new Map();
    const lineHeight = font.unitsPerEm * lineSpacing;
    let x = 0, line = 0, minY = Infinity, maxY = -Infinity;
    for (const char of [...text]) {
      if (char === '\n') { line += 1; x = 0; continue; }
      if (char === ' ') { x += font.unitsPerEm * 0.32; continue; }
      const glyph = getGlyph(font, char, thickness);
      if (!glyph) throw new Error(`"${char}" belgisi qo‘llab-quvvatlanmaydi.`);
      runs.push({ glyph, x, line });
      if (!lineBounds.has(line)) lineBounds.set(line, { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity });
      for (const contour of glyph.contours) for (const point of contour) {
        const bounds = lineBounds.get(line);
        bounds.minX = Math.min(bounds.minX, x + point.v[0]);
        bounds.maxX = Math.max(bounds.maxX, x + point.v[0]);
        bounds.minY = Math.min(bounds.minY, point.v[1]);
        bounds.maxY = Math.max(bounds.maxY, point.v[1]);
        const y = point.v[1] - line * lineHeight;
        minY = Math.min(minY, y); maxY = Math.max(maxY, y);
      }
      x += glyph.advance;
    }
    const maxLineWidth = Math.max(...[...lineBounds.values()].map((bounds) => bounds.maxX - bounds.minX));
    const maxLineHeight = Math.max(...[...lineBounds.values()].map((bounds) => bounds.maxY - bounds.minY));
    if (!Number.isFinite(maxLineWidth) || maxLineWidth <= 0 || maxY <= minY) throw new Error('Kamida bitta harf yoki raqam kiriting.');
    const scale = Math.min(layout.height / maxLineHeight, layout.width / maxLineWidth);
    const left = layout.centerX - maxLineWidth * scale / 2, top = layout.centerY - (maxY - minY) * scale / 2;
    const paths = [];
    for (const run of runs) {
      const bounds = lineBounds.get(run.line);
      const lineOffset = (maxLineWidth - (bounds.maxX - bounds.minX)) / 2 - bounds.minX;
      for (const contour of run.glyph.contours) {
        const v = [], i = [], o = [];
        for (const point of contour) {
          const px = run.x + point.v[0] + lineOffset;
          const py = point.v[1] - run.line * lineHeight;
          v.push([round(left + px * scale), round(top + (maxY - py) * scale)]);
          i.push([round(point.i[0] * scale), round(-point.i[1] * scale)]);
          o.push([round(point.o[0] * scale), round(-point.o[1] * scale)]);
        }
        paths.push({ ty: 'sh', ks: { a: 0, k: { c: true, v, i, o } }, nm: 'p', mn: 'ADBE Vector Shape - Group', hd: false });
      }
    }
    return paths;
  }
  function measureTextAdvance(text, font, thickness) {
    return [...text].reduce((width, char) => {
      if (char === ' ') return width + font.unitsPerEm * 0.32;
      const glyph = getGlyph(font, char, thickness);
      if (!glyph) throw new Error(`"${char}" belgisi qo‘llab-quvvatlanmaydi.`);
      return width + glyph.advance;
    }, 0);
  }
  function wrapTemplateText(text, target, thickness) {
    const font = fontFor(thickness);
    const lines = [];
    for (const paragraph of text.replace(/\r\n?/g, '\n').split('\n')) {
      const words = paragraph.trim().split(/\s+/).filter(Boolean);
      if (!words.length) { lines.push(''); continue; }
      let line = '';
      for (const word of words) {
        const candidate = line ? `${line} ${word}` : word;
        if (line && measureTextAdvance(candidate, font, thickness) > target.maxLineAdvance) {
          lines.push(line);
          line = word;
        } else {
          line = candidate;
        }
      }
      lines.push(line);
    }
    return lines.join('\n');
  }

  function replaceVectorText(animation, target, text, thickness) {
    const layer = animation.layers?.[target.layerIndex];
    const group = layer?.shapes?.find((shape) => shape.ty === 'gr' && shape.nm === target.groupName);
    if (!group) throw new Error('TGS shablonida kerakli yozuv guruhi topilmadi.');
    const shapeItems = group.it.filter((item) => item.ty === 'sh');
    const selected = shapeItems.slice(target.startPath, target.startPath + target.pathCount);
    if (selected.length !== target.pathCount) throw new Error('TGS shablonida yozuv shakllari topilmadi.');
    const insertAt = group.it.indexOf(selected[0]);
    const selectedSet = new Set(selected);
    group.it = group.it.filter((item) => !selectedSet.has(item));
    group.it.splice(insertAt, 0, ...buildTextPaths(text, target.layout, thickness));
  }
  function replaceRootLayerText(animation, template, text, thickness, size = 1) {
    for (const target of template.textTarget.rootLayerLayouts) {
      const layer = animation.layers?.[target.layerIndex];
      if (target.groupName) {
        const groups = [];
        const findNamedGroups = (items) => {
          for (const item of items || []) {
            if (item.ty === 'gr' && item.nm === target.groupName) groups.push(item);
            findNamedGroups(item.it);
          }
        };
        findNamedGroups(layer?.shapes);
        if (groups.length !== 1) throw new Error('TGS shablonida ism yozuvi guruhi topilmadi.');
        const group = groups[0];
        const paths = group.it.filter((item) => item.ty === 'sh');
        if (paths.length !== target.pathCount) throw new Error('TGS shablonida ism yozuvi shakllari topilmadi.');
        group.it = [
          ...buildTextPaths(text, sizedLayout(target.layout, target.maxLayout, size), thickness),
          ...group.it.filter((item) => !['sh', 'mm'].includes(item.ty))
        ];
        if (target.removeGroups) layer.shapes = layer.shapes.filter((shape) => !target.removeGroups.includes(shape.nm));
        continue;
      }
      const groups = layer?.shapes?.filter((shape) => shape.ty === 'gr' && shape.it?.some((item) => item.ty === 'sh')) || [];
      if (groups.length !== target.groupCount) throw new Error('TGS shablonida ism yozuvi qatlamlari topilmadi.');
      const replacement = clone(groups[0]);
      replacement.nm = 'editable-text';
      replacement.it = [
        ...buildTextPaths(text, target.layout, thickness),
        ...replacement.it.filter((item) => !['sh', 'mm'].includes(item.ty))
      ];
      const groupSet = new Set(groups);
      const insertAt = layer.shapes.indexOf(groups[0]);
      layer.shapes = layer.shapes.filter((shape) => !groupSet.has(shape));
      layer.shapes.splice(insertAt, 0, replacement);
    }
  }
  function pathsBox(paths) {
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const p of paths) for (const [x, y] of p.ks.k.v) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
    return { width: maxX - minX, height: maxY - minY };
  }
  function fitBiggestText(text, box, thickness, lineSpacing = 1) {
    const clean = text.replace(/\s+/g, ' ').trim();
    const words = clean.split(' ');
    const candidates = [clean];
    for (let i = 1; i < words.length; i++) candidates.push(`${words.slice(0, i).join(' ')}\n${words.slice(i).join(' ')}`);
    const PROBE = 1000;
    let best = null;
    for (const candidate of candidates) {
      const probe = pathsBox(buildTextPaths(candidate, { width: 1e7, height: PROBE, centerX: 0, centerY: 0 }, thickness, lineSpacing));
      const k = Math.min(box.width / probe.width, box.height / probe.height);
      if (!best || k > best.k) best = { candidate, k };
    }
    return buildTextPaths(best.candidate, { width: 1e7, height: PROBE * best.k, centerX: box.centerX, centerY: box.centerY }, thickness, lineSpacing);
  }
  function textGroups(items) {
    return (items || []).flatMap((item) => item.ty !== 'gr' ? [] : item.nm === 'text' ? [item] : textGroups(item.it));
  }
  function namedLayers(animation, name) {
    return [animation, ...(animation.assets || [])].flatMap((comp) => (comp.layers || []).filter((layer) => layer.nm === name && layer.shapes));
  }
  function titleWords(text) {
    let marked = false;
    return normalizeTitle(text).split('\n').map((line) => line.split(' ').map((word) => {
      const chars = [];
      for (const char of word) {
        if (char === '*') marked = !marked;
        else chars.push({ char, marked });
      }
      return chars;
    }).filter((word) => word.length)).filter((line) => line.length);
  }
  function titleSplits(words, maxLines) {
    const result = [];
    const visit = (start, lines) => {
      if (start === words.length) { result.push(lines); return; }
      if (lines.length === maxLines) return;
      for (let end = start + 1; end <= words.length; end++) visit(end, [...lines, words.slice(start, end)]);
    };
    visit(0, []);
    return result;
  }
  function titleLine(words, font) {
    const { space, pad } = SHOP_TITLE;
    const glyphs = [], boxes = [];
    let x = 0, box = null, minX = Infinity, maxX = -Infinity;
    words.forEach((word, index) => {
      if (index) x += space;
      for (const { char, marked } of word) {
        const glyph = getGlyph(font, char, MAX_THICKNESS);
        if (!glyph) throw new Error(`"${char}" belgisi qo‘llab-quvvatlanmaydi.`);
        const xs = glyph.contours.flat().map((point) => point.v[0] + x);
        const left = Math.min(...xs), right = Math.max(...xs);
        if (!marked) box = null;
        else if (box) box.right = right + pad;
        else boxes.push(box = { left: left - pad, right: right + pad });
        glyphs.push({ glyph, x });
        minX = Math.min(minX, left - (marked ? pad : 0));
        maxX = Math.max(maxX, right + (marked ? pad : 0));
        x += glyph.advance;
      }
    });
    return { glyphs, boxes, minX, width: maxX - minX };
  }
  function buildTitle(text, area) {
    const font = GLYPHS?.weights.shop;
    if (!font) throw new Error('Shrift ma’lumoti yuklanmagan (useGlyphs).');
    const { capHeight, lineHeight, pad, radius, maxLines } = SHOP_TITLE;
    const given = titleWords(text);
    if (!given.length) throw new Error('Kamida bitta harf yoki raqam kiriting.');
    let best = null;
    for (const split of given.length > 1 ? [given] : titleSplits(given[0], maxLines)) {
      const lines = split.map((words) => titleLine(words, font));
      const height = capHeight + (lines.length - 1) * lineHeight;
      const scale = Math.min(area.width / Math.max(...lines.map((line) => line.width)), area.height / height, (area.maxCap || SHOP_TITLE.maxCap) / capHeight);
      if (!best || scale > best.scale) best = { lines, height, scale };
    }
    const { lines, height, scale } = best;
    const paths = [], boxes = [];
    lines.forEach((line, index) => {
      const left = area.centerX - line.width * scale / 2 - line.minX * scale;
      const baseline = area.centerY - height * scale / 2 + (capHeight + index * lineHeight) * scale;
      for (const { glyph, x } of line.glyphs) for (const contour of glyph.contours) {
        paths.push({ ty: 'sh', nm: 'p', hd: false, ks: { a: 0, k: {
          c: true,
          v: contour.map(({ v }) => [round(left + (x + v[0]) * scale), round(baseline - v[1] * scale)]),
          i: contour.map(({ i }) => [round(i[0] * scale), round(-i[1] * scale)]),
          o: contour.map(({ o }) => [round(o[0] * scale), round(-o[1] * scale)])
        } } });
      }
      for (const box of line.boxes) boxes.push({
        ty: 'rc', d: 1, nm: 'r', hd: false,
        s: { a: 0, k: [round((box.right - box.left) * scale), round((capHeight + 2 * pad) * scale)] },
        p: { a: 0, k: [round(left + (box.left + box.right) / 2 * scale), round(baseline - capHeight / 2 * scale)] },
        r: { a: 0, k: round(radius * scale) }
      });
    });
    return { paths, boxes };
  }
  function replaceShopTitle(animation, title) {
    const glyphCount = (layer) => (layer.shapes || []).filter((shape) => shape.ty === 'gr' && shape.it.some((item) => item.ty === 'sh')).length;
    const targets = animation.layers.filter((layer) => layer.ty === 4 && glyphCount(layer) > 5);
    const main = targets.find((layer) => !layer.td);
    if (!main || targets.length !== 2) throw new Error('Stiker shablonida asosiy matn topilmadi.');
    const box = { minY: Infinity, maxY: -Infinity };
    for (const shape of main.shapes) for (const item of shape.it) if (item.ty === 'sh') for (const [, y] of item.ks.k.v) {
      box.minY = Math.min(box.minY, y); box.maxY = Math.max(box.maxY, y);
    }
    let scale = 1;
    for (let layer = main; layer; layer = animation.layers.find((other) => other.ind === layer.parent)) scale *= (layer.ks.s?.k[0] ?? 100) / 100;
    const { paths, boxes } = buildTitle(title, {
      width: SHOP_TITLE.width / scale, height: box.maxY - box.minY, centerX: main.ks.a.k[0], centerY: (box.minY + box.maxY) / 2
    });
    animation.layers = animation.layers.filter((layer) => layer.parent !== main.ind);
    for (const layer of targets) {
      const style = layer.shapes[0].it.filter((item) => !['sh', 'mm'].includes(item.ty));
      style.find((item) => item.ty === 'tr').p = { a: 0, k: [0, 0] };
      layer.shapes = [{ ty: 'gr', nm: 'title', bm: 0, hd: false, it: [...clone(paths), ...style] }];
    }
    if (boxes.length) {
      const transform = clone(main.shapes[0].it.at(-1));
      main.shapes.push({ ty: 'gr', nm: 'frame', bm: 0, hd: false, it: [...boxes, { ty: 'fl', c: { a: 0, k: [1, 1, 1, 1] }, o: { a: 0, k: 100 }, r: 1, bm: 0, nm: 'f', hd: false }, transform] });
    }
  }
  function fillTitle(animation, title, area) {
    const { paths, boxes } = buildTitle(title, area);
    const layers = [...namedLayers(animation, 'title'), ...namedLayers(animation, 'title-side')];
    if (layers.length !== 2) throw new Error('Stiker shablonida asosiy matn topilmadi.');
    for (const layer of layers) {
      const [text, frame] = layer.shapes;
      text.it.unshift(...clone(paths));
      frame.it.unshift(...clone(boxes));
      if (!boxes.length) layer.shapes = [text];
    }
  }
  function replaceShopText(animation, template, text, phone, thickness, title) {
    if (template.titleBox) fillTitle(animation, title || template.title, template.titleBox);
    else if (title && template.title) replaceShopTitle(animation, title);
    const [layer] = namedLayers(animation, 'brand');
    const group = layer?.shapes.find((shape) => shape.nm === 'brand');
    if (!group) throw new Error('Stiker shablonida yorliq topilmadi.');
    const paths = buildTextPaths(text, { width: SHOP_BRAND.maxWidth, height: SHOP_BRAND.height, centerX: 0, centerY: 0 }, thickness);
    const width = pathsBox(paths).width;
    const shift = SHOP_BRAND.left + width / 2;
    for (const path of paths) path.ks.k.v = path.ks.k.v.map(([x, y]) => [round(x + shift), y]);
    const pill = group.it[0].ks.k;
    const right = Math.max(...pill.v.map(([x]) => x));
    const delta = SHOP_BRAND.left + width + SHOP_BRAND.padding - right;
    pill.v = pill.v.map(([x, y]) => [x > 0 ? round(x + delta) : x, y]);
    layer.ks.a.k = [round(layer.ks.a.k[0] + delta / 2), ...layer.ks.a.k.slice(1)];
    group.it.splice(2, 0, ...paths);
    if (!template.phone) return;
    const lines = phoneLines(phone);
    if (!lines) throw new Error('Telefon raqamni to‘g‘ri yozing.');
    for (const target of namedLayers(animation, 'phone')) target.shapes[0].it.unshift(...buildTextPaths(lines, SHOP_PHONE, thickness, 0.95));
  }
  function replaceText(animation, template, input) {
    const { text, letter, firstName, lastName, number, thickness, textSize } = input;
    if (template.shop) return replaceShopText(animation, template, text, input.phone, thickness, input.title);
    if (template.fitText) {
      const groups = template.mono
        ? [animation, ...(animation.assets || [])].flatMap((comp) => (comp.layers || []).flatMap((layer) => textGroups(layer.shapes)))
        : namedLayers(animation, 'text').flatMap((layer) => layer.shapes.filter((shape) => shape.nm === 'text'));
      if (!groups.length) throw new Error('TGS shablonida yozuv guruhi topilmadi.');
      const paths = fitBiggestText(text, template.fitText, thickness, template.fitText.lineSpacing);
      for (const group of groups) group.it.unshift(...clone(paths));
      return;
    }
    if (template.adaptiveText) {
      const target = template.adaptiveText;
      const group = animation.layers?.[target.layerIndex]?.shapes?.find((shape) => shape.ty === 'gr' && shape.nm === target.groupName);
      if (!group) throw new Error('TGS shablonida yozuv guruhi topilmadi.');
      group.it = [...fitBiggestText(text, target, thickness, target.lineSpacing), ...group.it.filter((item) => item.ty !== 'sh')];
      return;
    }
    if (template.bankCardTarget) {
      const target = template.bankCardTarget;
      const name = [firstName.trim(), lastName.trim()].filter(Boolean).join(' ');
      for (const t of target.nameTargets) replaceVectorText(animation, t, name, thickness);
      for (const t of target.numberTargets) replaceVectorText(animation, t, number, thickness);
      return;
    }
    if (template.wrappedTextTarget) {
      const target = template.wrappedTextTarget;
      const composition = animation.assets.find((asset) => asset.id === target.assetId);
      const group = composition?.layers?.[target.layerIndex]?.shapes?.find((shape) => shape.ty === 'gr' && shape.nm === target.groupName);
      if (!group) throw new Error('TGS shablonida tahrirlanadigan yozuv guruhi topilmadi.');
      const paths = buildTextPaths(wrapTemplateText(text, target, thickness), target.layout, thickness, target.lineSpacing);
      group.it = [...paths, ...group.it.filter((item) => item.ty !== 'sh')];
      return;
    }
    if (template.vectorTextTarget) {
      const target = template.vectorTextTarget;
      for (const t of target.letterTargets) replaceVectorText(animation, t, letter, thickness);
      for (const t of target.textTargets) replaceVectorText(animation, t, text, thickness);
      return;
    }
    if (template.textTarget.rootLayerLayouts) {
      replaceRootLayerText(animation, template, text, thickness, template.textSizes ? textSize : 1);
      return;
    }
    const target = template.textTarget;
    const comp = animation.assets.find((asset) => asset.id === target.assetId);
    if (!comp) throw new Error('TGS shablonida yozuv uchun kerakli composition topilmadi.');
    const layers = target.layerIndex === undefined ? comp.layers : [comp.layers[target.layerIndex]].filter(Boolean);
    const groups = layers.flatMap((layer) => layer.ty === 4 ? layer.shapes.filter((shape) => shape.ty === 'gr' && shape.nm === target.groupName) : []);
    if (groups.length !== target.groupCount) throw new Error('TGS shablonida yozuvning asl vector guruhlari topilmadi.');
    const paths = buildTextPaths(text, template.textLayout, thickness);
    if (target.replaceGroups) {
      const layer = layers[0];
      const index = layer.shapes.indexOf(groups[0]);
      const replacement = clone(groups[0]);
      replacement.it = [...paths.map((p) => clone(p)), ...replacement.it.filter((item) => !['sh', 'mm', 'st'].includes(item.ty))];
      layer.shapes = layer.shapes.filter((shape) => !groups.includes(shape));
      layer.shapes.splice(index, 0, replacement);
    } else {
      for (const group of groups) group.it = [...paths.map((p) => clone(p)), ...group.it.filter((item) => !['sh', 'st'].includes(item.ty))];
    }
  }

  function addWatermark(animation, text, { thickness = MAX_THICKNESS, height = 0.055, centerY = 0.94 } = {}) {
    const mark = String(text || '').trim();
    if (!mark) return animation;
    const w = animation.w || 512, h = animation.h || 512;
    const paths = buildTextPaths(mark, { width: w * 0.5, height: h * height, centerX: w / 2, centerY: h * centerY }, thickness);
    const ind = Math.max(0, ...animation.layers.map((layer) => layer.ind || 0)) + 1;
    const prop = (k) => ({ a: 0, k });
    animation.layers.unshift({
      ddd: 0, ind, ty: 4, nm: 'watermark', sr: 1, ao: 0, bm: 0, st: 0,
      ip: animation.ip || 0, op: animation.op,
      ks: { o: prop(85), r: prop(0), p: prop([0, 0, 0]), a: prop([0, 0, 0]), s: prop([100, 100, 100]) },
      shapes: [{
        ty: 'gr', nm: 'watermark', it: [
          ...paths,
          { ty: 'fl', c: prop([1, 1, 1, 1]), o: prop(100), r: 1, nm: 'f' },
          { ty: 'st', c: prop([0.05, 0.05, 0.1, 1]), o: prop(100), w: prop(h * 0.008), lc: 2, lj: 2, nm: 's' },
          { ty: 'tr', p: prop([0, 0]), a: prop([0, 0]), s: prop([100, 100]), r: prop(0), o: prop(100), sk: prop(0), sa: prop(0), nm: 't' }
        ]
      }]
    });
    return animation;
  }

  function validPalette(palette) {
    return Boolean(palette) && typeof palette === 'object' &&
      Object.keys(PALETTE_SOURCE).every((name) => Array.isArray(palette[name]) && palette[name].length === 4 &&
        palette[name].every((value) => typeof value === 'number' && value >= 0 && value <= 1));
  }

  return {
    TEMPLATES, SHOP_TEMPLATES, DEV_TEMPLATES, CATEGORIES, categoryPages, getCategory, categoryOf, SHOP_TEXT_LENGTH, SHOP_TITLE, SHOP_WATERMARK, normalizeTitle, validTitle, phoneLines, DEFAULT_TEXT, PALETTE_SOURCE, MAX_BYTES, MAX_LENGTH, TEXT_SIZES, MIN_THICKNESS, MAX_THICKNESS, THICKNESSES,
    useGlyphs, getTemplate, colorKeys, recolor, highlightColor, groupColorMap, validColors, textLengthLimit, normalizeText, validText, validLetter, validName, validCardNumber, validPalette,
    applyPalette, replaceText, addWatermark, buildTextPaths
  };
});
