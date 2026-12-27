// Banner emoji: bitta keng animatsiya 512×512 bo'laklarga bo'linadi, emojilar yonma-yon turganda yaxlit banner bo'ladi.
// Ko'rinishi — tugma: rangli fon, surilib turgan setka, bosayotgan qo'l, qiya ikki rangli yozuv va yaltirash.
// Matn ikkita bo'lsa ("birinchi | ikkinchi"), ular navbat bilan almashadi.
const zlib = require('zlib');
const core = require('./core');
const { anim, wave, sin, fill, stroke, poly, rect, oval, sh, svg, group, layer, rig, compose } = require('./lottie-kit');

const TILE = 512, OP = 180;
const MIN_TILES = 4, MAX_TILES = 8, MAX_TEXT = 24;
const LEFT = 450, RIGHT = 90, TEXT_HEIGHT = 214, MIN_HEIGHT = 118, SLANT = 0.2;
const FONT = 'shop';

const each = (count, fn) => Array.from({ length: count }, (_, i) => fn(i));
const split = (text) => String(text ?? '').replace(/[‘’ʻʼ`]/g, "'").split(/[|\n]/).map((part) => part.replace(/\s+/g, ' ').trim()).filter(Boolean);
const normalize = (text) => split(text).join('\n');
function validText(text) {
  const parts = split(text);
  return parts.length >= 1 && parts.length <= 2 && parts.every((part) => [...part].length <= MAX_TEXT && /[A-Za-zЁёА-Яа-я0-9]/.test(part) && core.validText({ maxTextLength: MAX_TEXT }, part));
}
function bounds(paths) {
  const xs = paths.flatMap((path) => path.ks.k.v.map(([x]) => x)), ys = paths.flatMap((path) => path.ks.k.v.map(([, y]) => y));
  return { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
}
const makePaths = (text, width, height, centerX) => core.buildTextPaths(text.toUpperCase(), { width, height, centerX, centerY: TILE / 2 }, core.MAX_THICKNESS, 1, FONT);
/** Yozuv kamida MIN_HEIGHT balandlikda chiqishi uchun nechta emoji kerak. */
function tilesFor(parts) {
  const widths = parts.map((part) => { const box = bounds(makePaths(part, 1e7, MIN_HEIGHT, 0)); return box.maxX - box.minX; });
  return Math.min(MAX_TILES, Math.max(MIN_TILES, Math.ceil((Math.max(...widths) + LEFT + RIGHT) / TILE)));
}
/** Birinchi so'z va qolgan so'zlar alohida — ikki xil rang uchun. */
function makeWords(text, W, margin = 0) {
  const paths = makePaths(text, W - LEFT - RIGHT - margin * 2, TEXT_HEIGHT, (LEFT + W - RIGHT) / 2);
  const lean = (points, base) => points.map(([x, y]) => [Math.round((x - (y - base) * SLANT) * 100) / 100, Math.round(y * 100) / 100]);
  for (const { ks: { k } } of paths) { k.v = lean(k.v, TILE / 2); k.i = lean(k.i, 0); k.o = lean(k.o, 0); }
  const [first] = text.split(' ');
  const count = makePaths(first, 1e7, 100, 0).length;
  return [paths.slice(0, count), paths.slice(count)].filter((part) => part.length);
}

// look: plate — so'zlar rangli taxtachada, line — tagida chiziq, dark — to'q qo'l va hoshiya (och fon uchun).
const style = (id, name, bg, first, second, look = {}) => ({ id, name, emoji: '👆', colors: [bg], first, second, ...look });
const STYLES = [
  style('blue', 'Ko‘k', '#00256e', '#ffffff', '#ffffff'),
  style('champagne', 'Shampan', '#1f1d1a', '#ffdd99', '#ececec'),
  style('teal', 'Feruza', '#003e44', '#ff5d62', '#ffffff'),
  style('ruby', 'Yoqut', '#0c0506', '#ec2b35', '#ffffff'),
  style('sun', 'Quyosh', '#1d1c18', '#ffab1f', '#fff029'),
  style('violet', 'Binafsha', '#8c00ff', '#ffffff', '#ffb400', { plate: true }),
  style('forest', 'O‘rmon', '#00422d', '#ffcf1a', '#ffffff'),
  style('rose', 'Atirgul', '#1b1519', '#ff3d73', '#ffffff'),
  style('lime', 'Laym', '#0a0d07', '#7fcb3f', '#ffffff'),
  style('grass', 'Maysa', '#1f600a', '#ffffff', '#ffffff', { line: true }),
  style('amber', 'Kahrabo', '#1c1a16', '#ffffff', '#ffb21f'),
  style('sea', 'Dengiz', '#052b52', '#ffb400', '#ffffff'),
  style('grape', 'Uzum', '#150f36', '#f0edff', '#8d78ea'),
  style('spark', 'Uchqun', '#0b0a0d', '#ffffff', '#ff3038', { line: true }),
  style('mango', 'Mango', '#17120f', '#ff4f2e', '#ffa82e'),
  style('ice', 'Muz', '#061018', '#35d2ff', '#ffffff'),
  style('acid', 'Neon yashil', '#3fdc2d', '#0a0a0a', '#0a0a0a', { dark: true })
];
const getStyle = (id) => STYLES.find((item) => item.id === id);

const HAND = 'M 206 296 L 206 126 C 206 90 260 90 260 126 L 260 224 C 268 202 308 204 312 234 C 326 214 358 222 360 250 C 374 236 402 246 402 276 L 402 330 C 402 378 374 404 332 404 L 268 404 C 236 404 218 390 200 364 L 152 296 C 134 268 166 244 188 270 Z';
function hand(color, bg) {
  const press = anim([[0, [100, 100]], [12, [100, 100]], [22, [88, 88]], [34, [103, 103]], [44, [100, 100]], [72, [100, 100]], [82, [88, 88]], [94, [103, 103]], [104, [100, 100]], [132, [100, 100]], [142, [88, 88]], [154, [103, 103]], [164, [100, 100]], [180, [100, 100]]]);
  const tilt = wave((p) => -8 + 5 * sin(p * 3), OP, 24);
  const rings = [22, 82, 142].map((at) => layer('tap', [group([oval(233, 132, 150), stroke(color, 12)])], {
    at: [233, 132], s: anim([[0, [30, 30]], [at, [30, 30]], [at + 24, [118, 118]], [OP, [118, 118]]], 'out'),
    o: anim([[0, 0], [at, 0], [at + 2, 90], [at + 24, 0], [OP, 0]], 'lin')
  }));
  return [
    layer('hand', [
      group([sh(svg('M 312 238 L 312 286')), sh(svg('M 360 254 L 360 296')), stroke(color, 15)]),
      group([rect(302, 432, 170, 46, 23), fill(bg), stroke(color, 18)]),
      group([sh(svg(HAND)), fill(bg), stroke(color, 18)])
    ], { at: [290, 430], s: press, r: tilt }),
    rings
  ];
}
function draw(look, parts, W) {
  const [bg] = look.colors, ink = look.dark ? '#0a0a0a' : '#ffffff';
  const centerX = (LEFT + W - RIGHT) / 2;
  const mask = () => layer('mask', [group([rect(W / 2, 256, W - 20, 492, 104), fill('#ffffff')])], { td: 1 });
  const inside = (item) => [mask(), { ...item, tt: 1 }];
  // Birinchi kadrda matn to'liq ko'rinadi (Telegram oldindan ko'rish uchun shu kadrni oladi).
  const swap = parts.length > 1;
  const motions = swap ? [
    anim([[0, [100, 100]], [40, [102, 102]], [76, [100, 100]], [86, [0, 0], 'in'], [168, [0, 0]], [177, [106, 106], 'out'], [180, [100, 100]]]),
    anim([[0, [0, 0]], [86, [0, 0]], [96, [107, 107], 'out'], [104, [100, 100]], [158, [100, 100]], [168, [0, 0], 'in'], [180, [0, 0]]])
  ] : [anim([[0, [100, 100]], [45, [102, 102]], [90, [100, 100]], [135, [102, 102]], [180, [100, 100]]])];
  const texts = parts.map((part, index) => {
    const words = makeWords(part, W, look.plate ? 50 : 0), colors = [look.first, look.second];
    const all = bounds(words.flat());
    const shapes = words.map((paths, i) => group([...paths, fill(look.plate ? bg : colors[i])], { nm: 'text' }));
    if (look.plate) {
      const boxes = words.map(bounds);
      boxes.forEach((box, i) => {
        const left = i ? (boxes[0].maxX + box.minX) / 2 : box.minX - 34, right = i || boxes.length === 1 ? box.maxX + 34 : (box.maxX + boxes[1].minX) / 2;
        shapes.push(group([rect((left + right) / 2, 256, right - left, all.maxY - all.minY + 76, 14), fill(colors[i])]));
      });
    }
    if (look.line) shapes.push(group([poly([[all.minX, all.maxY + 24], [all.maxX - 30, all.maxY + 24], [all.maxX - 36, all.maxY + 46], [all.minX - 6, all.maxY + 34]]), fill(look.second)]));
    return layer('text', shapes, { at: [centerX, 256], s: motions[index] });
  });
  const sheen = layer('sheen', [[230, 10], [150, 14], [60, 22]].map(([width, o]) => group([poly([[-width, 0], [width, 0], [width - 260, 512], [-width - 260, 512]]), fill('#ffffff', o)])), {
    shift: anim([[0, [-260, 0]], [98, [-260, 0]], [156, [W + 520, 0]], [OP, [W + 520, 0]]])
  });
  // Setka bir siklda bitta katakka suriladi.
  const cell = 170, lines = (from, to, make) => each(Math.ceil((to - from) / cell) + 1, (i) => make(from + i * cell));
  const grid = layer('grid', [group([
    ...lines(-cell, W, (x) => poly([[x, -cell], [x, 512 + cell]], false)), ...lines(-cell, 512, (y) => poly([[-cell, y], [W + cell, y]], false)), stroke(ink, 9, 15)
  ])], { shift: anim([[0, [0, 0]], [OP, [cell, cell]]], 'lin') });
  return [
    inside(sheen), texts, hand(ink, bg),
    layer('border', [group([rect(W / 2, 256, W - 56, 456, 88), stroke(ink, 7)])]),
    inside(grid),
    layer('panel', [group([rect(W / 2, 256, W - 12, 500, 108), fill(bg)])])
  ];
}

/** @returns {{ tiles: Buffer[], count: number }} chapdan o'ngga TGS bo'laklar */
function makeBanner({ styleId, text, color = null, watermark = null }) {
  const style = getStyle(styleId);
  if (!style) throw new Error('Banner uslubi topilmadi.');
  if (!validText(text)) throw new Error('Banner matni noto‘g‘ri.');
  const parts = split(text);
  const count = tilesFor(parts), W = count * TILE;
  const drawing = draw(style, parts, W).flat(Infinity).filter(Boolean);
  const colors = color ? core.groupColorMap({ colorGroups: [{ id: 'main', ref: style.colors[0], colors: style.colors }] }, { main: color }) : null;
  const tiles = each(count, (index) => {
    const x0 = index * TILE;
    const layers = structuredClone(drawing);
    if (watermark && index === count - 1) {
      const mark = core.buildTextPaths(`@${watermark}`, { width: 330, height: 26, centerX: W - 260, centerY: 448 }, core.MAX_THICKNESS);
      layers.unshift(layer('watermark', [group([...mark, fill('#ffffff'), stroke('#0d0d1a', 5)])], { o: 85 }));
    }
    const animation = compose(`banner-${style.id}-${index + 1}`, OP, [
      ...layers.map((item) => ({ ...item, parent: 'root' })), rig('root', { at: [0, 0], shift: [-x0, 0] })
    ]);
    if (colors && Object.keys(colors).length) core.recolor(animation, colors);
    const tgs = zlib.gzipSync(JSON.stringify(animation), { level: 9 });
    if (tgs.length > core.MAX_BYTES) throw new Error('Banner juda murakkab chiqdi. Qisqaroq matn yozing.');
    return tgs;
  });
  return { tiles, count };
}

module.exports = { STYLES, getStyle, makeBanner, validText, normalize, MAX_TEXT, MIN_TILES, MAX_TILES };
