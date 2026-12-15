const PALETTE_SOURCE = {
  base: [0.42, 0, 0.85, 1],
  highlight: [0.85, 0.5, 1, 1],
  light: [0.917, 0.725, 1, 1]
};
const DEFAULT_TEXT = 'Emoji';
const LEGACY_DEFAULT_TEXTS = new Set(['Yozing', "Emojie bo'slin!", "Emoji bo'lsin!"]);
const TEMPLATES = [
  { id: 'husayn-original', name: 'Original Template', badge: 'TGS template', animationUrl: 'templates/husayn-template.json', textTarget: { assetId: 'comp_2', groupName: 't0', groupCount: 2 }, textLayout: { width: 182, height: 56, centerX: 0, centerY: -33 }, originalText: DEFAULT_TEXT },
  { id: 'purple-label', name: 'Purple Template', badge: 'Binafsha TGS', animationUrl: 'templates/custom-emoji-template.json', colorPalette: { base: [0.42, 0, 0.85, 1], highlight: [0.85, 0.5, 1, 1], light: [0.917, 0.725, 1, 1] }, textTarget: { assetId: 'comp_1', layerIndex: 0, groupName: 'g', groupCount: 4, replaceGroups: true }, textLayout: { width: 370, height: 120, centerX: 0, centerY: 0 }, originalText: DEFAULT_TEXT },
  { id: 'red-label', name: 'Red Template', badge: 'Qizil TGS', animationUrl: 'templates/custom-emoji-template.json', colorPalette: { base: [0.65, 0.04, 0.08, 1], highlight: [1, 0.62, 0.65, 1], light: [0.9, 0.36, 0.4, 1] }, textTarget: { assetId: 'comp_1', layerIndex: 0, groupName: 'g', groupCount: 4, replaceGroups: true }, textLayout: { width: 370, height: 120, centerX: 0, centerY: 0 }, originalText: DEFAULT_TEXT },
  { id: 'blue-label', name: 'Blue Template', badge: 'Ko‘k TGS', animationUrl: 'templates/custom-emoji-template.json', colorPalette: { base: [0.04, 0.22, 0.65, 1], highlight: [0.42, 0.62, 1, 1], light: [0.36, 0.56, 0.9, 1] }, textTarget: { assetId: 'comp_1', layerIndex: 0, groupName: 'g', groupCount: 4, replaceGroups: true }, textLayout: { width: 370, height: 120, centerX: 0, centerY: 0 }, originalText: DEFAULT_TEXT },
  { id: 'black-label', name: 'Black Template', badge: 'Qora TGS', animationUrl: 'templates/custom-emoji-template.json', colorPalette: { base: [0.08, 0.08, 0.1, 1], highlight: [0.32, 0.32, 0.36, 1], light: [0.42, 0.42, 0.46, 1] }, textTarget: { assetId: 'comp_1', layerIndex: 0, groupName: 'g', groupCount: 4, replaceGroups: true }, textLayout: { width: 370, height: 120, centerX: 0, centerY: 0 }, originalText: DEFAULT_TEXT },
  { id: 'username-template', name: 'Name Template', badge: 'Ism yozuvi', animationUrl: 'templates/username-template.json', textTarget: { rootLayerLayouts: [
    { layerIndex: 0, groupCount: 4, layout: { width: 370, height: 86, centerX: 256, centerY: 257 } },
    { layerIndex: 1, groupCount: 4, layout: { width: 82, height: 20, centerX: 257, centerY: 378 } }
  ] }, textLayout: { width: 370, height: 86, centerX: 256, centerY: 257 }, originalText: DEFAULT_TEXT },
  { id: 'username-template-2', name: 'Name Template 2', badge: 'Ism yozuvi', animationUrl: 'templates/username-template-2.json', textTarget: { rootLayerLayouts: [
    { layerIndex: 0, groupCount: 4, layout: { width: 370, height: 86, centerX: 256, centerY: 257 } },
    { layerIndex: 1, groupCount: 4, layout: { width: 82, height: 20, centerX: 257, centerY: 378 } }
  ] }, textLayout: { width: 370, height: 86, centerX: 256, centerY: 257 }, originalText: DEFAULT_TEXT },
  { id: 'watch-name-template', name: 'Watch Template', badge: 'Ism yozuvi', animationUrl: 'templates/custom-name-template.json', textTarget: { rootLayerLayouts: [
    { layerIndex: 18, groupName: 'custom_content', pathCount: 6, layout: { width: 2020, height: 630, centerX: 1040, centerY: -310 } }
  ] }, textLayout: { width: 2020, height: 630, centerX: 1040, centerY: -310 }, originalText: DEFAULT_TEXT },
  { id: 'emoji-card', name: 'Emoji Card', badge: 'TGS template', animationUrl: 'templates/emoji-card-template.json', textLayout: { width: 276, height: 49, centerX: 75.5, centerY: -18.2 }, originalText: DEFAULT_TEXT, vectorTextTarget: {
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
  { id: 'bank-card', name: 'Bank Card Template', badge: 'Karta shabloni', animationUrl: 'templates/bank-card-template.json', renderer: 'canvas', originalText: DEFAULT_TEXT, bankCardTarget: {
    original: { firstName: DEFAULT_TEXT, lastName: '', number: '0000 0000 0000 0000' },
    nameTargets: [
      { layerIndex: 1, groupName: 'name', startPath: 0, pathCount: 16, layout: { width: 326, height: 21, centerX: 0, centerY: 82 } },
      { layerIndex: 2, groupName: 'name', startPath: 0, pathCount: 16, layout: { width: 326, height: 21, centerX: 0, centerY: 82 } }
    ],
    numberTargets: [
      { layerIndex: 1, groupName: 'number', startPath: 0, pathCount: 32, layout: { width: 399, height: 32, centerX: 0, centerY: 2.7 } },
      { layerIndex: 2, groupName: 'number', startPath: 0, pathCount: 32, layout: { width: 399, height: 32, centerX: 0, centerY: 2.7 } }
    ]
  } },
  { id: 'wrapped-text', name: 'Wrapped Text Template', badge: 'Matn qatorlarga bo‘linadi', animationUrl: 'templates/wrapped-text-template.json', textTarget: {}, textLayout: { width: 410, height: 150, centerX: 307.4, centerY: 396 }, maxTextLength: 24, originalText: DEFAULT_TEXT, wrappedTextTarget: {
    assetId: 'precomp_Shape Layer - SVG', layerIndex: 1, groupName: 'editable-text', maxLineAdvance: 5000, lineSpacing: 0.95,
    layout: { width: 410, height: 150, centerX: 307.4, centerY: 396 }
  } }
];
const MAX_BYTES = 64 * 1024;
const MAX_LENGTH = 12;
const MIN_THICKNESS = 0.5;
const MAX_THICKNESS = 1.2;
const VALID_TEXT = /^[A-Za-zЁёА-Яа-я0-9!?.,:+'";&^%$#@()*_\- ]*$/;
const VALID_LETTER = /^[A-Za-zЁёА-Яа-я!?"';&^%$#@()*.,:+_\-]$/;
const VALID_NAME = /^[A-Za-zЁёА-Яа-я '’ʼʻ!?";&^%$#@()*.,:+_\-]{0,20}$/;
const VALID_CARD_NUMBER = /^[0-9 ]{0,23}$/;
const BASE_KEY = 'husaynTgsEditorV4';
// Telegram Mini App sifatida ochilganmi? (bot menyusidagi "Studio" tugmasi orqali)
const tg = window.Telegram?.WebApp;
const IN_TELEGRAM = Boolean(tg?.initData);
const $ = (id) => document.getElementById(id);
const els = {
  templateList: $('templateList'), container: $('lottieContainer'), panel: $('canvasPanel'),
  text: $('mainTextInput'), count: $('charCount'), letter: $('letterInput'), letterCount: $('letterCount'), status: $('editorStatus'),
  firstName: $('firstNameInput'), firstNameCount: $('firstNameCount'), lastName: $('lastNameInput'), lastNameCount: $('lastNameCount'),
  cardNumber: $('cardNumberInput'), cardNumberCount: $('cardNumberCount'),
  download: $('downloadBtn'), thickness: $('thicknessInput'), range: $('thicknessRange'),
  thicknessOut: $('thicknessOut'), colors: $('colorControls'), size: $('sizeText'),
  sizeBar: $('sizeBar'), loader: $('loader'), toast: $('toast')
};
const colorInputs = { base: $('emojiBaseColor'), highlight: $('emojiHighlightColor'), light: $('emojiLightColor') };
const state = { template: TEMPLATES[0], source: null, original: null, animation: null, glyphs: null, lottie: null, text: DEFAULT_TEXT, letter: '', cardDetails: { firstName: '', lastName: '', number: '' }, thickness: 1.2, palette: null, cache: new Map(), previewAnimations: new Map(), previewLoads: new Map(), previewReady: new Set(), playing: true };

function storageGet(key) { try { return localStorage.getItem(key); } catch { return null; } }
function storageSet(key, value) { try { localStorage.setItem(key, value); return true; } catch { return false; } }
function storageRemove(key) { try { localStorage.removeItem(key); } catch {} }
function editorKey() { return state.template === TEMPLATES[0] ? BASE_KEY : `${BASE_KEY}:${state.template.id}`; }
function textLengthLimit() { return state.template.maxTextLength || MAX_LENGTH; }
function round(value) { return Math.round(value * 1000) / 1000; }
function status(message, error = false) { els.status.textContent = message; els.status.classList.toggle('error', error); }
function toast(message, error = false) {
  els.toast.textContent = message; els.toast.classList.toggle('error', error); els.toast.hidden = false;
  clearTimeout(toast.timer); toast.timer = setTimeout(() => { els.toast.hidden = true; }, 2500);
}
function setLoading(value) { els.loader.hidden = !value; }
function validText(text) {
  const value = state.template.wrappedTextTarget ? text.replace(/\r\n?/g, '\n') : text;
  return [...value].length <= textLengthLimit() &&
    (state.template.wrappedTextTarget
      ? value.split('\n').length <= 2 && value.split('\n').every((line) => VALID_TEXT.test(line))
      : VALID_TEXT.test(value));
}
function validLetter(letter) { return letter === '' || VALID_LETTER.test(letter); }
function validName(text) { return [...text].length <= 20 && VALID_NAME.test(text); }
function validCardNumber(text) { return VALID_CARD_NUMBER.test(text) && [...text].filter((char) => /\d/.test(char)).length <= 19; }
function readCardDetails() {
  return { firstName: els.firstName.value, lastName: els.lastName.value, number: els.cardNumber.value };
}
function validCardDetails(details) {
  return Boolean(details) && typeof details === 'object' &&
    typeof details.firstName === 'string' && typeof details.lastName === 'string' &&
    typeof details.number === 'string' && validName(details.firstName) &&
    validName(details.lastName) && validCardNumber(details.number);
}

function colorToHex(color) {
  return `#${color.slice(0, 3).map((channel) => Math.round(channel * 255).toString(16).padStart(2, '0')).join('')}`;
}
function hexToColor(hex) {
  return hex.match(/.{2}/g).map((part) => parseInt(part, 16) / 255);
}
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
function syncColors() {
  els.colors.hidden = !state.palette;
  if (state.palette) Object.entries(colorInputs).forEach(([name, input]) => { input.value = colorToHex(state.palette[name]); });
}

function findGroups(animation) {
  const target = state.template.textTarget;
  const comp = animation.assets.find((asset) => asset.id === target.assetId);
  if (!comp) throw new Error('TGS shablonida yozuv uchun kerakli composition topilmadi.');
  const layers = target.layerIndex === undefined ? comp.layers : [comp.layers[target.layerIndex]].filter(Boolean);
  const groups = layers.flatMap((layer) => layer.ty === 4 ? layer.shapes.filter((shape) => shape.ty === 'gr' && shape.nm === target.groupName) : []);
  if (groups.length !== target.groupCount) throw new Error('TGS shablonida yozuvning asl vector guruhlari topilmadi.');
  return { groups, layer: target.replaceGroups ? layers[0] : null };
}
function replaceVectorText(animation, target, text) {
  const layer = animation.layers?.[target.layerIndex];
  const group = layer?.shapes?.find((shape) => shape.ty === 'gr' && shape.nm === target.groupName);
  if (!group) throw new Error('TGS shablonida kerakli yozuv guruhi topilmadi.');
  const shapeItems = group.it.filter((item) => item.ty === 'sh');
  const selected = shapeItems.slice(target.startPath, target.startPath + target.pathCount);
  if (selected.length !== target.pathCount) throw new Error('TGS shablonida yozuv shakllari topilmadi.');
  const insertAt = group.it.indexOf(selected[0]);
  const selectedSet = new Set(selected);
  group.it = group.it.filter((item) => !selectedSet.has(item));
  group.it.splice(insertAt, 0, ...buildTextPaths(text, target.layout).map((path) => structuredClone(path)));
}
function replaceRootLayerText(animation, text) {
  for (const target of state.template.textTarget.rootLayerLayouts) {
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
        ...buildTextPaths(text, target.layout).map((path) => structuredClone(path)),
        ...group.it.filter((item) => !['sh', 'mm'].includes(item.ty))
      ];
      continue;
    }
    const groups = layer?.shapes?.filter((shape) => shape.ty === 'gr' && shape.it?.some((item) => item.ty === 'sh')) || [];
    if (groups.length !== target.groupCount) throw new Error('TGS shablonida ism yozuvi qatlamlari topilmadi.');
    const replacement = structuredClone(groups[0]);
    replacement.nm = 'editable-text';
    replacement.it = [
      ...buildTextPaths(text, target.layout).map((path) => structuredClone(path)),
      ...replacement.it.filter((item) => !['sh', 'mm'].includes(item.ty))
    ];
    const groupSet = new Set(groups);
    const insertAt = layer.shapes.indexOf(groups[0]);
    layer.shapes = layer.shapes.filter((shape) => !groupSet.has(shape));
    layer.shapes.splice(insertAt, 0, replacement);
  }
}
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
function punctuationGlyph(font, char) {
  const stroke = Math.round(48 + (state.thickness - MIN_THICKNESS) * 55);
  const segment = (x1, y1, x2, y2) => glyphSegment(x1, y1, x2, y2, stroke);
  const glyphs = font.glyphs;
  switch (char) {
    case "'":
      return { advance: 240, contours: [segment(105, 550, 150, 810)] };
    case '"':
      return { advance: 360, contours: [segment(95, 550, 135, 810), segment(225, 550, 265, 810)] };
    case ';':
      return { advance: 278, contours: [
        ...transformGlyphContours(glyphs['.'].contours, 1, 1, 0, 430),
        ...transformGlyphContours(glyphs[','].contours, 1, 1, 0, 0)
      ] };
    case '&':
      return { advance: 620, contours: [...transformGlyphContours(glyphs.S.contours, 1, 1, 0, 0), segment(285, 340, 575, -100)] };
    case '^':
      return { advance: 480, contours: [segment(75, 540, 235, 810), segment(235, 810, 395, 540)] };
    case '%':
      return { advance: 650, contours: [
        glyphEllipse(160, 650, 78, 105, 0, 360, 16),
        glyphEllipse(475, 145, 78, 105, 0, 360, 16),
        segment(65, -20, 575, 800)
      ] };
    case '$':
      return { advance: 550, contours: [...transformGlyphContours(glyphs.S.contours, 1, 1, 0, 0), segment(265, -60, 265, 870)] };
    case '#':
      return { advance: 620, contours: [
        glyphContour([[145, -10], [205, -10], [275, 820], [215, 820]]),
        glyphContour([[365, -10], [425, -10], [495, 820], [435, 820]]),
        glyphContour([[45, 230], [555, 230], [555, 300], [45, 300]]),
        glyphContour([[65, 510], [575, 510], [575, 580], [65, 580]])
      ] };
    case '@': {
      const outer = glyphEllipse(370, 405, 300, 330, 55, 305, 24);
      const inner = glyphEllipse(370, 405, 235, 265, 305, 55, 24);
      const lowercaseA = transformGlyphContours(glyphs.a.contours, 0.75, 0.75, 225, 130);
      return { advance: 740, contours: [outer, inner.reverse(), ...lowercaseA] };
    }
    case '(':
    case ')': {
      const points = [[330, 810], [250, 660], [185, 520], [160, 405], [185, 290], [250, 140], [330, 0], [250, 0], [180, 140], [100, 290], [70, 405], [100, 520], [180, 660], [250, 810]];
      return { advance: 400, contours: [glyphContour(char === '(' ? points : points.map(([x, y]) => [400 - x, y]))] };
    }
    case '*':
      return { advance: 480, contours: [
        segment(240, 260, 240, 560),
        segment(110, 325, 370, 495),
        segment(110, 495, 370, 325)
      ] };
    default:
      return null;
  }
}
function getGlyph(font, char) {
  if (char !== '_') return font.glyphs[char] || punctuationGlyph(font, char);
  const h = Math.round(55 + (state.thickness - MIN_THICKNESS) * 60);
  return { advance: 560, contours: [[{ v: [25, -140], i: [0, 0], o: [0, 0] }, { v: [25, -140 + h], i: [0, 0], o: [0, 0] }, { v: [535, -140 + h], i: [0, 0], o: [0, 0] }, { v: [535, -140], i: [0, 0], o: [0, 0] }]] };
}
function buildTextPaths(text, layout = state.template.textLayout, lineSpacing = 1) {
  if (!text.trim()) return [];
  const font = state.glyphs.weights[state.thickness.toFixed(1)];
  const runs = [];
  const lineBounds = new Map();
  const lineHeight = font.unitsPerEm * lineSpacing;
  let x = 0, line = 0, minY = Infinity, maxY = -Infinity;
  for (const char of [...text]) {
    if (char === '\n') { line += 1; x = 0; continue; }
    if (char === ' ') { x += font.unitsPerEm * 0.32; continue; }
    const glyph = getGlyph(font, char);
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
    if (!run.glyph) continue;
    const bounds = lineBounds.get(run.line);
    const lineOffset = (maxLineWidth - (bounds.maxX - bounds.minX)) / 2 - bounds.minX;
    for (const contour of run.glyph.contours) {
      const v = [], i = [], o = [];
      for (const point of contour) {
        const x = run.x + point.v[0] + lineOffset;
        const y = point.v[1] - run.line * lineHeight;
        v.push([round(left + x * scale), round(top + (maxY - y) * scale)]);
        i.push([round(point.i[0] * scale), round(-point.i[1] * scale)]);
        o.push([round(point.o[0] * scale), round(-point.o[1] * scale)]);
      }
      paths.push({ ty: 'sh', ks: { a: 0, k: { c: true, v, i, o } }, nm: 'p', mn: 'ADBE Vector Shape - Group', hd: false });
    }
  }
  return paths;
}
function measureTextAdvance(text, font) {
  return [...text].reduce((width, char) => {
    if (char === ' ') return width + font.unitsPerEm * 0.32;
    const glyph = getGlyph(font, char);
    if (!glyph) throw new Error(`"${char}" belgisi qo‘llab-quvvatlanmaydi.`);
    return width + glyph.advance;
  }, 0);
}
function wrapTemplateText(text, target) {
  const font = state.glyphs.weights[state.thickness.toFixed(1)];
  const lines = [];
  for (const paragraph of text.replace(/\r\n?/g, '\n').split('\n')) {
    const words = paragraph.trim().split(/\s+/).filter(Boolean);
    if (!words.length) { lines.push(''); continue; }
    let line = '';
    for (const word of words) {
      const candidate = line ? `${line} ${word}` : word;
      if (line && measureTextAdvance(candidate, font) > target.maxLineAdvance) {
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
function replaceWrappedText(animation, text) {
  const target = state.template.wrappedTextTarget;
  const composition = animation.assets.find((asset) => asset.id === target.assetId);
  const group = composition?.layers?.[target.layerIndex]?.shapes?.find((shape) => shape.ty === 'gr' && shape.nm === target.groupName);
  if (!group) throw new Error('TGS shablonida tahrirlanadigan yozuv guruhi topilmadi.');
  const paths = buildTextPaths(wrapTemplateText(text, target), target.layout, target.lineSpacing);
  group.it = [...paths.map((path) => structuredClone(path)), ...group.it.filter((item) => item.ty !== 'sh')];
}
function replaceText(animation, text) {
  if (state.template.bankCardTarget) {
    const target = state.template.bankCardTarget;
    const name = [state.cardDetails.firstName.trim(), state.cardDetails.lastName.trim()].filter(Boolean).join(' ');
    for (const nameTarget of target.nameTargets) replaceVectorText(animation, nameTarget, name);
    for (const numberTarget of target.numberTargets) replaceVectorText(animation, numberTarget, state.cardDetails.number);
    return;
  }
  if (state.template.wrappedTextTarget) {
    replaceWrappedText(animation, text);
    return;
  }
  if (state.template.vectorTextTarget) {
    const target = state.template.vectorTextTarget;
    for (const letterTarget of target.letterTargets) replaceVectorText(animation, letterTarget, state.letter);
    for (const textTarget of target.textTargets) replaceVectorText(animation, textTarget, text);
    return;
  }
  if (state.template.textTarget.rootLayerLayouts) {
    replaceRootLayerText(animation, text);
    return;
  }
  const { groups, layer } = findGroups(animation);
  const paths = buildTextPaths(text);
  if (state.template.textTarget.replaceGroups) {
    const index = layer.shapes.indexOf(groups[0]);
    const replacement = structuredClone(groups[0]);
    replacement.it = [...paths.map((path) => structuredClone(path)), ...replacement.it.filter((item) => !['sh', 'mm', 'st'].includes(item.ty))];
    layer.shapes = layer.shapes.filter((shape) => !groups.includes(shape));
    layer.shapes.splice(index, 0, replacement);
  } else {
    for (const group of groups) group.it = [...paths.map((path) => structuredClone(path)), ...group.it.filter((item) => !['sh', 'st'].includes(item.ty))];
  }
}
function replacePreviewText(animation, template) {
  const previous = {
    template: state.template,
    text: state.text,
    letter: state.letter,
    cardDetails: state.cardDetails,
    thickness: state.thickness
  };
  try {
    state.template = template;
    state.text = template.originalText;
    state.letter = template.vectorTextTarget?.originalLetter || '';
    state.cardDetails = template.bankCardTarget ? structuredClone(template.bankCardTarget.original) : { firstName: '', lastName: '', number: '' };
    state.thickness = MAX_THICKNESS;
    replaceText(animation, template.originalText);
  } finally {
    Object.assign(state, previous);
  }
}
function render(animation) {
  const frame = state.lottie?.currentFrame || 0;
  state.lottie?.destroy();
  els.container.textContent = '';
  state.lottie = lottie.loadAnimation({ container: els.container, renderer: state.template.renderer || 'svg', loop: true, autoplay: false, animationData: structuredClone(animation), rendererSettings: { preserveAspectRatio: 'xMidYMid meet' } });
  if (state.playing) state.lottie.goToAndPlay(frame, true); else state.lottie.goToAndStop(frame, true);
}
async function loadJson(url) {
  const embedded = window.EMBEDDED_DATA?.[url];
  if (embedded) return structuredClone(embedded);
  const response = await fetch(url);
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${url}`);
  return response.json();
}
function loadTemplateAnimation(template) {
  const cached = state.cache.get(template.animationUrl);
  if (cached) return Promise.resolve(cached);
  const request = loadJson(template.animationUrl);
  state.cache.set(template.animationUrl, request);
  request.then(
    (animation) => { if (state.cache.get(template.animationUrl) === request) state.cache.set(template.animationUrl, animation); },
    () => { if (state.cache.get(template.animationUrl) === request) state.cache.delete(template.animationUrl); }
  );
  return request;
}
function prefersReducedMotion() {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || false;
}
async function loadTemplatePreview(template, container) {
  const existing = state.previewAnimations.get(template.id);
  if (existing) return existing;
  const pending = state.previewLoads.get(template.id);
  if (pending) return pending;
  const loading = (async () => {
    const source = await loadTemplateAnimation(template);
    const animationData = structuredClone(source);
    if (template.colorPalette) applyPalette(animationData, template.colorPalette);
    replacePreviewText(animationData, template);
    const animation = lottie.loadAnimation({
      container,
      renderer: template.renderer || 'svg',
      loop: true,
      autoplay: false,
      animationData,
      rendererSettings: { preserveAspectRatio: 'xMidYMid meet' }
    });
    state.previewAnimations.set(template.id, animation);
    animation.addEventListener('DOMLoaded', () => {
      state.previewReady.add(template.id);
      const frame = template.previewFrame || 0;
      if (container.parentElement?.dataset.playing === 'true' && !prefersReducedMotion()) {
        container.parentElement.classList.add('live'); // rasm o'rniga jonli animatsiya
        animation.goToAndPlay(frame, true);
      } else animation.goToAndStop(frame, true);
    });
    return animation;
  })();
  state.previewLoads.set(template.id, loading);
  try { return await loading; }
  finally { if (state.previewLoads.get(template.id) === loading) state.previewLoads.delete(template.id); }
}
function prepareTemplatePreview(template, preview) {
  loadTemplatePreview(template, preview.querySelector('.template-preview-media')).catch((error) => {
    preview.classList.add('failed');
    console.error(`Could not load the ${template.id} template preview.`, error);
  });
}
function setTemplatePreviewPlaying(template, preview, playing) {
  preview.dataset.playing = String(playing);
  const animation = state.previewAnimations.get(template.id);
  const frame = template.previewFrame || 0;
  if (!playing) {
    preview.classList.remove('live'); // yana statik rasm ko'rinadi
    if (animation) animation.goToAndStop(frame, true);
    return;
  }
  if (prefersReducedMotion()) return;
  if (animation && state.previewReady.has(template.id)) {
    preview.classList.add('live');
    animation.goToAndPlay(frame, true);
    return;
  }
  prepareTemplatePreview(template, preview);
}
function updateSize() {
  if (!state.animation) return;
  const bytes = pako.gzip(JSON.stringify(state.animation), { level: 9 }).byteLength;
  els.size.title = '';
  els.size.textContent = `${(bytes / 1024).toFixed(1)} / 64 KB`;
  els.sizeBar.style.width = `${Math.min(100, bytes / MAX_BYTES * 100)}%`;
  els.sizeBar.dataset.level = bytes > MAX_BYTES ? 'over' : bytes / MAX_BYTES > 0.8 ? 'warn' : 'ok';
  els.download.disabled = bytes > MAX_BYTES;
  syncMainButton();
}
function updateText(text) {
  if (state.template.bankCardTarget) {
    const details = readCardDetails();
    els.firstName.toggleAttribute('aria-invalid', !validName(details.firstName));
    els.lastName.toggleAttribute('aria-invalid', !validName(details.lastName));
    els.cardNumber.toggleAttribute('aria-invalid', !validCardNumber(details.number));
    if (!validCardDetails(details)) {
      status('Ism va familiyada harflar, bo‘shliq va tinish belgilari; karta raqamida esa faqat 0–9 va bo‘shliqdan foydalaning.', true);
      return false;
    }
    state.cardDetails = details;
  } else if (!validText(text)) {
    els.text.setAttribute('aria-invalid', 'true');
    status(`Matnda qo‘llab-quvvatlanmaydigan belgi bor yoki uzunligi ${textLengthLimit()} belgidan oshdi.`, true);
    return false;
  }
  if (state.template.vectorTextTarget && !validLetter(els.letter.value)) {
    els.letter.setAttribute('aria-invalid', 'true'); status('Kvadrat uchun bitta lotin yoki rus harfini kiriting.', true); return false;
  }
  if (!state.original || !state.glyphs) return false;
  try {
    const animation = structuredClone(state.original);
    replaceText(animation, text);
    state.animation = animation; state.text = text; state.letter = els.letter.value; render(animation);
    els.text.removeAttribute('aria-invalid');
    els.letter.removeAttribute('aria-invalid');
    status(state.template.bankCardTarget ? 'Ism, familiya va karta raqami yangilandi.' : state.template.vectorTextTarget ? 'Matn va katta harf yangilandi.' : 'Yozuv tanlangan TGS shablonining ichida yangilandi.');
    requestAnimationFrame(updateSize);
    return true;
  } catch (error) { status(error.message, true); console.error(error); return false; }
}
function updateCount() { els.count.textContent = `${[...els.text.value].length}/${textLengthLimit()}`; }
function updateLetterCount() { els.letterCount.textContent = `${[...els.letter.value].length}/1`; }
function updateCardCounts() {
  els.firstNameCount.textContent = `${[...els.firstName.value].length}/20`;
  els.lastNameCount.textContent = `${[...els.lastName.value].length}/20`;
  els.cardNumberCount.textContent = `${[...els.cardNumber.value].filter((char) => /\d/.test(char)).length}/19`;
}
function setLetter(letter) {
  updateLetterCount();
  if (!validLetter(letter)) {
    els.letter.setAttribute('aria-invalid', 'true'); status('Faqat bitta lotin yoki rus harfini kiriting.', true); return false;
  }
  els.letter.removeAttribute('aria-invalid');
  if (!validText(els.text.value)) { status('Avval matndagi xatolikni tuzating.', true); return false; }
  return updateText(els.text.value);
}
function setThickness(value) {
  const number = Number(value), normalized = Math.round(number * 10) / 10;
  if (!Number.isFinite(number) || Math.abs(number - normalized) > 1e-6 || normalized < MIN_THICKNESS || normalized > MAX_THICKNESS) {
    els.thickness.setAttribute('aria-invalid', 'true'); status('Qalinlikni 0.5 dan 1.2 px gacha, 0.1 qadam bilan kiriting.', true); return;
  }
  state.thickness = normalized; els.thickness.value = normalized.toFixed(1); els.range.value = normalized; $('thicknessOut').textContent = normalized.toFixed(1);
  updateText(validText(els.text.value) && els.text.value ? els.text.value : state.text);
}
function save() {
  if (state.template.bankCardTarget && !validCardDetails(readCardDetails())) { toast('Ism, familiya yoki karta raqamidagi xatoni tuzating.', true); return; }
  if (!state.template.bankCardTarget && (!validText(els.text.value) || (state.template.vectorTextTarget && !validLetter(els.letter.value)))) { toast('Avval matn va harfdagi xatolikni tuzating.', true); return; }
  if (!updateText(els.text.value)) return;
  const palette = state.palette ? Object.fromEntries(Object.entries(state.palette).map(([name, value]) => [name, colorToHex(value)])) : null;
  const savedSettings = { text: state.text, letter: state.letter, thickness: state.thickness, palette };
  if (state.template.bankCardTarget) savedSettings.cardholder = { firstName: state.cardDetails.firstName, lastName: state.cardDetails.lastName };
  if (storageSet(editorKey(), JSON.stringify(savedSettings))) {
    status(state.template.bankCardTarget ? 'Ism va familiya saqlandi; karta raqami saqlanmadi.' : state.template.vectorTextTarget ? 'Matn va katta harf ushbu brauzerda saqlandi.' : 'Matn, qalinlik va emoji ranglari ushbu brauzerda saqlandi.'); toast('Saqlandi ✓');
  } else { status('Brauzerda saqlab bo‘lmadi.', true); toast('Saqlab bo‘lmadi', true); }
}
function restore(template) {
  state.text = template.originalText; state.letter = template.vectorTextTarget?.originalLetter || ''; state.thickness = MAX_THICKNESS;
  state.cardDetails = template.bankCardTarget ? structuredClone(template.bankCardTarget.original) : { firstName: '', lastName: '', number: '' };
  state.palette = template.colorPalette ? structuredClone(template.colorPalette) : null;
  const raw = storageGet(editorKey());
  if (raw) {
    try {
      const saved = JSON.parse(raw);
      if (Number.isFinite(saved.thickness) && saved.thickness >= MIN_THICKNESS && saved.thickness <= MAX_THICKNESS) state.thickness = saved.thickness;
      if (typeof saved.text === 'string' && !LEGACY_DEFAULT_TEXTS.has(saved.text) && validText(saved.text)) state.text = saved.text;
      if (template.vectorTextTarget && validLetter(saved.letter)) state.letter = saved.letter;
      if (template.bankCardTarget && typeof saved.cardholder?.firstName === 'string' &&
        typeof saved.cardholder?.lastName === 'string' && validName(saved.cardholder.firstName) &&
        validName(saved.cardholder.lastName) &&
        !(saved.cardholder.firstName === 'CARD' && saved.cardholder.lastName === 'HOLDER') &&
        !(saved.cardholder.firstName === 'Emojie' && saved.cardholder.lastName === "bo'slin!") &&
        !(saved.cardholder.firstName === 'Emoji' && saved.cardholder.lastName === "bo'lsin!")) {
        state.cardDetails.firstName = saved.cardholder.firstName;
        state.cardDetails.lastName = saved.cardholder.lastName;
      }
      if (state.palette && saved.palette) for (const name of Object.keys(state.palette)) {
        if (/^#[\da-f]{6}$/i.test(saved.palette[name] || '')) state.palette[name] = [...hexToColor(saved.palette[name]), 1];
      }
    } catch (error) { console.warn('Saved settings are corrupted.', error); storageRemove(editorKey()); }
  }
  els.text.value = state.text; els.letter.value = state.letter; els.thickness.value = state.thickness.toFixed(1); els.range.value = state.thickness;
  els.firstName.value = state.cardDetails.firstName; els.lastName.value = state.cardDetails.lastName; els.cardNumber.value = state.cardDetails.number;
  updateCardCounts();
  $('thicknessOut').textContent = state.thickness.toFixed(1); updateCount(); updateLetterCount(); syncColors();
}
function setTemplateUi(template) {
  const hasLargeLetter = Boolean(template.vectorTextTarget);
  const hasCardDetails = Boolean(template.bankCardTarget);
  els.text.maxLength = template.maxTextLength || MAX_LENGTH;
  els.text.rows = template.wrappedTextTarget ? 2 : 1;
  $('textField').hidden = hasCardDetails;
  $('cardFields').hidden = !hasCardDetails;
  $('saveBtn').textContent = hasCardDetails ? 'Ism va familiyani saqlash' : 'Matnni saqlash';
  $('mainTextInput').placeholder = DEFAULT_TEXT;
  document.querySelector('label[for="mainTextInput"]').textContent = hasLargeLetter ? 'Kartadagi matn' : 'Sticker ichidagi yozuv';
  $('textFieldNote').textContent = template.wrappedTextTarget
    ? 'Ikkinchi qatorga o‘tish uchun Enter bosing; yozuv kichraymaydi. Uzun matn ham avtomatik qatorlarga bo‘linadi.'
    : 'Harflar, raqamlar va turli tinish belgilaridan foydalaning.';
  $('letterField').hidden = !hasLargeLetter;
  $('sizeLabel').textContent = 'Fayl hajmi';
  $('step3Label').textContent = IN_TELEGRAM ? 'Emoji paketingizga qo‘shing' : 'Saqlang va yuklab oling';
  $('editorHint').textContent = IN_TELEGRAM
    ? 'Emoji shaxsiy emoji paketingizga qo‘shiladi, natija botga ham yuboriladi.'
    : 'Tezkor tugmalar: Ctrl/⌘+S saqlash · Ctrl/⌘+Enter yuklab olish';
  els.download.querySelector('.lbl').textContent = IN_TELEGRAM ? '✨ Emoji paketga qo‘shish' : 'TGS yuklab olish';
  els.panel.dataset.template = template.id;
}
async function selectTemplate(template) {
  setLoading(true); status('Shablon yuklanmoqda…');
  try {
    const animation = await loadTemplateAnimation(template);
    state.template = template; setTemplateUi(template); state.source = structuredClone(animation);
    restore(template);
    state.original = structuredClone(state.source);
    if (state.palette) applyPalette(state.original, state.palette);
    document.querySelectorAll('.template-item').forEach((button) => {
      const active = button.dataset.templateId === template.id;
      button.classList.toggle('active', active); button.setAttribute('aria-selected', String(active));
    });
    storageSet('husaynTgsLastTemplate', template.id);
    updateText(state.text);
  } catch (error) { status('Shablonni yuklab bo‘lmadi. Qayta urinib ko‘ring.', true); console.error(error); }
  finally { setLoading(false); }
}
// Kartochkalarda yengil statik rasm (thumbs/<id>.webp). Jonli animatsiya faqat sichqoncha olib borilganda
// (kompyuterda) yuklanadi — telefonda va Telegram'da og'ir animatsiyalar umuman yuklanmaydi.
const CAN_HOVER = window.matchMedia?.('(hover: hover) and (pointer: fine)').matches && !IN_TELEGRAM;
function populateTemplates() {
  TEMPLATES.forEach((template, index) => {
    const button = document.createElement('button'); button.type = 'button'; button.className = 'template-item';
    button.setAttribute('role', 'option'); button.setAttribute('aria-selected', 'false'); button.dataset.templateId = template.id;
    const preview = document.createElement('span'); preview.className = 'template-preview'; preview.dataset.templateId = template.id; preview.dataset.playing = 'false'; preview.setAttribute('aria-hidden', 'true');
    const thumb = document.createElement('img'); thumb.className = 'template-thumb'; thumb.src = `thumbs/${template.id}.webp`;
    thumb.alt = ''; thumb.width = 72; thumb.height = 72; thumb.loading = 'lazy'; thumb.decoding = 'async';
    const previewMedia = document.createElement('span'); previewMedia.className = 'template-preview-media'; preview.append(thumb, previewMedia);
    // Raqam — botdagi tugmalar va rasmdagi raqamlar bilan bir xil (1–11).
    const number = document.createElement('span'); number.className = 'template-no'; number.textContent = String(index + 1); preview.append(number);
    const label = document.createElement('span'); label.className = 'template-label';
    const name = document.createElement('strong'); name.textContent = template.name.replace(/ Template$/, '');
    const badge = document.createElement('small'); badge.textContent = template.badge;
    label.append(name, badge); const check = document.createElement('span'); check.className = 'template-check'; check.setAttribute('aria-hidden', 'true'); check.textContent = '✓';
    button.append(preview, label, check);
    button.addEventListener('click', () => {
      if (state.template === template) return;
      haptic('selection');
      button.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', inline: 'center', block: 'nearest' });
      selectTemplate(template);
    });
    if (CAN_HOVER) {
      button.addEventListener('mouseenter', () => setTemplatePreviewPlaying(template, preview, true));
      button.addEventListener('mouseleave', () => setTemplatePreviewPlaying(template, preview, false));
      button.addEventListener('focusin', () => setTemplatePreviewPlaying(template, preview, true));
      button.addEventListener('focusout', (event) => {
        if (!button.contains(event.relatedTarget)) setTemplatePreviewPlaying(template, preview, false);
      });
    }
    els.templateList.append(button);
  });
}
function setBg(value) {
  els.panel.dataset.bg = value;
  document.querySelectorAll('.chip[data-bg]').forEach((chip) => chip.setAttribute('aria-pressed', String(chip.dataset.bg === value)));
  storageSet('husaynTgsBackground', value);
}
function reset() {
  state.thickness = MAX_THICKNESS; state.palette = state.template.colorPalette ? structuredClone(state.template.colorPalette) : null;
  state.letter = state.template.vectorTextTarget?.originalLetter || '';
  state.cardDetails = state.template.bankCardTarget ? structuredClone(state.template.bankCardTarget.original) : { firstName: '', lastName: '', number: '' };
  syncColors(); els.text.value = state.template.originalText; els.letter.value = state.letter; els.thickness.value = MAX_THICKNESS; els.range.value = MAX_THICKNESS;
  els.firstName.value = state.cardDetails.firstName; els.lastName.value = state.cardDetails.lastName; els.cardNumber.value = state.cardDetails.number;
  updateCardCounts();
  $('thicknessOut').textContent = MAX_THICKNESS; updateCount(); updateLetterCount();
  state.original = structuredClone(state.source); if (state.palette) applyPalette(state.original, state.palette);
  updateText(els.text.value); storageRemove(editorKey()); toast('Asl holatga qaytarildi');
}
// Mini App: emojini bot serveriga yuborib, foydalanuvchining emoji paketiga qo'shadi.
// --- Telegram yordamchilari ---
/** Telefonni yengil tebratish: 'selection' | 'success' | 'error' | 'light'. */
function haptic(type) {
  if (!IN_TELEGRAM) return;
  try {
    if (type === 'selection') tg.HapticFeedback?.selectionChanged();
    else if (type === 'light') tg.HapticFeedback?.impactOccurred('light');
    else tg.HapticFeedback?.notificationOccurred(type);
  } catch {}
}
const MAIN_TEXT = '✨ Emoji paketga qo‘shish';
let packBusy = false;
/** Telegram'ning pastki asosiy tugmasi: fayl hajmi oshsa yoki so'rov ketayotgan bo'lsa — o'chiq. */
function syncMainButton() {
  if (!IN_TELEGRAM || !tg.MainButton) return;
  const ready = Boolean(state.animation) && !els.download.disabled && !packBusy;
  tg.MainButton.setText(els.download.disabled && !packBusy ? 'Hajm 64 KB dan oshdi' : MAIN_TEXT);
  if (ready) tg.MainButton.enable(); else tg.MainButton.disable();
}

// Mini App: emojini bot serveriga yuborib, foydalanuvchining emoji paketiga qo'shadi.
async function addToPack() {
  if (packBusy || !state.animation || els.download.disabled) return;
  if (!updateText(els.text.value)) { haptic('error'); return; }
  packBusy = true;
  els.download.disabled = true;
  tg.MainButton?.showProgress?.(false);
  syncMainButton();
  status('Emoji paketga qo‘shilmoqda…');
  try {
    const response = await fetch('api/emoji', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        initData: tg.initData,
        templateId: state.template.id,
        text: state.text,
        letter: state.letter,
        firstName: state.cardDetails.firstName,
        lastName: state.cardDetails.lastName,
        number: state.cardDetails.number,
        thickness: state.thickness,
        palette: state.palette
      })
    });
    const result = await response.json().catch(() => ({ ok: false, error: 'Server javob bermadi. Internetni tekshiring.' }));
    if (!result.ok) throw new Error(result.error || 'Xatolik yuz berdi.');
    haptic('success');
    status(`Qo‘shildi! Paketda ${result.count}/${result.max} ta emoji.`);
    const message = `«${result.title}» paketida endi ${result.count} ta emoji bor. Natija botga ham yuborildi.`;
    try {
      tg.showPopup({ title: result.created ? 'Paket yaratildi ✨' : 'Qo‘shildi ✨', message,
        buttons: [{ id: 'open', type: 'default', text: 'Paketni ochish' }, { type: 'close' }] },
        (id) => { if (id === 'open') tg.openTelegramLink(result.link); });
    } catch { toast(result.created ? 'Emoji paketingiz yaratildi ✨' : 'Emoji paketga qo‘shildi ✨'); }
  } catch (error) {
    haptic('error');
    status(error.message, true);
    try { tg.showAlert(error.message); } catch { toast(error.message, true); }
  } finally {
    packBusy = false;
    tg.MainButton?.hideProgress?.();
    els.download.disabled = false;
    updateSize();
  }
}
function download() {
  if (IN_TELEGRAM) { addToPack(); return; }
  if (!state.animation) return;
  const data = pako.gzip(JSON.stringify(state.animation), { level: 9 });
  if (data.byteLength > MAX_BYTES) { status('TGS hajmi 64 KB limitdan oshdi.', true); return; }
  const url = URL.createObjectURL(new Blob([data], { type: 'application/gzip' }));
  const link = document.createElement('a'); link.href = url; link.download = `${state.text.trim().replace(/\s+/g, '-') || 'sticker'}-${state.template.id}.tgs`;
  link.click(); URL.revokeObjectURL(url); toast(`TGS tayyor — ${(data.byteLength / 1024).toFixed(1)} KB.`);
}
async function init() {
  const theme = storageGet('husaynTgsTheme');
  if (theme) document.documentElement.dataset.theme = theme;
  if (IN_TELEGRAM) {
    // Mini App: to'liq ekran va Telegram mavzusi (yorug'/qorong'i).
    tg.ready();
    tg.expand();
    // Varaqlaganda Mini App tasodifan yopilib ketmasin; sarlavha va fon — Telegram ranglarida.
    try { tg.disableVerticalSwipes?.(); } catch {}
    try { tg.setHeaderColor?.('secondary_bg_color'); tg.setBackgroundColor?.('secondary_bg_color'); } catch {}
    // Asosiy amal — Telegram'ning pastki tugmasi.
    if (tg.MainButton) {
      tg.MainButton.setParams({ text: MAIN_TEXT, is_visible: true, has_shine_effect: true });
      tg.MainButton.onClick(addToPack);
      syncMainButton();
    }
    // Klaviaturada "Enter" — klaviaturani yopish (bir qatorli matnda).
    els.text.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && !state.template.wrappedTextTarget) els.text.blur();
    });
    // Telegram ichida mavzu doim Telegram'niki (o'z mavzu tugmasi yashirilgan).
    const applyTelegramTheme = () => { document.documentElement.dataset.theme = tg.colorScheme === 'dark' ? 'dark' : 'light'; };
    applyTelegramTheme();
    tg.onEvent?.('themeChanged', applyTelegramTheme);
    document.documentElement.classList.add('in-telegram');
    const lead = document.querySelector('.intro .lead');
    if (lead) lead.textContent = 'Shablonni tanlang, matn kiriting va emojini shaxsiy emoji paketingizga qo‘shing.';
    const lastStep = document.querySelector('.intro .steps li:last-child span');
    if (lastStep) lastStep.textContent = 'Paketga qo‘shing';
  }
  $('themeBtn').addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next; storageSet('husaynTgsTheme', next);
  });
  setBg(['dark', 'light', 'checker'].includes(storageGet('husaynTgsBackground')) ? storageGet('husaynTgsBackground') : 'dark');
  document.querySelectorAll('.chip[data-bg]').forEach((chip) => chip.addEventListener('click', () => setBg(chip.dataset.bg)));
  els.text.addEventListener('input', () => { updateCount(); clearTimeout(init.textTimer); init.textTimer = setTimeout(() => updateText(els.text.value), 90); });
  els.text.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !state.template.wrappedTextTarget) event.preventDefault();
  });
  els.letter.addEventListener('input', () => setLetter(els.letter.value));
  [els.firstName, els.lastName, els.cardNumber].forEach((input) => input.addEventListener('input', () => {
    updateCardCounts();
    updateText(els.text.value);
  }));
  els.thickness.addEventListener('input', () => setThickness(els.thickness.value));
  els.range.addEventListener('input', () => setThickness(els.range.value));
  Object.entries(colorInputs).forEach(([name, input]) => input.addEventListener('input', () => {
    if (!state.source || !state.palette) return;
    state.palette[name] = [...hexToColor(input.value), 1];
    state.original = structuredClone(state.source); applyPalette(state.original, state.palette); updateText(els.text.value);
  }));
  $('saveBtn').addEventListener('click', save); $('resetBtn').addEventListener('click', reset); els.download.addEventListener('click', download);
  $('playBtn').addEventListener('click', () => {
    state.playing = !state.playing; $('playBtn').setAttribute('aria-pressed', String(state.playing));
    $('playIcon').textContent = state.playing ? '❚❚' : '▶'; $('playLabel').textContent = state.playing ? 'Pauza' : 'Ijro';
    if (state.playing) state.lottie?.play(); else state.lottie?.pause();
  });
  document.addEventListener('keydown', (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
      event.preventDefault();
      save();
    }
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') { event.preventDefault(); download(); }
    if (event.code === 'Space' && !/^(INPUT|TEXTAREA|BUTTON)$/.test(document.activeElement?.tagName || '')) {
      event.preventDefault(); $('playBtn').click();
    }
  });
  try {
    state.glyphs = await loadJson('templates/glyphs.json');
    populateTemplates();
    const savedId = storageGet('husaynTgsLastTemplate');
    await selectTemplate(TEMPLATES.find((template) => template.id === savedId) || TEMPLATES[0]);
  } catch (error) { setLoading(false); status('Shablon ma’lumotlari topilmadi. templates/data.js borligini tekshiring (node build-data.js).', true); console.error(error); }
}
init();
