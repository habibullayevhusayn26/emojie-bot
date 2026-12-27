// Banner emoji: bitta keng animatsiya 512×512 bo'laklarga bo'linadi, emojilar yonma-yon turganda yaxlit banner bo'ladi.
// Yozuv qimirlamaydi: emojilar bir vaqtda boshlanmasa ham harflar choklarda uzilmaydi.
const zlib = require('zlib');
const core = require('./core');
const kit = require('./lottie-kit');
const { anim, wave, sin, life, FADE, fill, stroke, gradient, trim, bez, sh, rect, oval, poly, svg, spark, group, layer, rig, compose } = kit;

const TILE = 512, OP = 180;
const MIN_TILES = 3, MAX_TILES = 8, MAX_TEXT = 24;
const PAD = 170, TEXT_HEIGHT = 270, EDGE = 14, RADIUS = 120;

const normalize = (text) => String(text ?? '').replace(/[‘’ʻʼ`]/g, "'").replace(/\s+/g, ' ').trim();
function validText(text) {
  const value = normalize(text);
  return [...value].length <= MAX_TEXT && /[A-Za-zЁёА-Яа-я0-9]/.test(value) && core.validText({ maxTextLength: MAX_TEXT }, value);
}
function bounds(path) {
  const xs = path.ks.k.v.map(([x]) => x);
  return [Math.min(...xs), Math.max(...xs)];
}
/** Matn uzunligiga qarab banner nechta emojidan iborat bo'lishini tanlaydi. */
function layoutText(text) {
  const make = (width, centerX) => core.buildTextPaths(text, { width, height: TEXT_HEIGHT, centerX, centerY: TILE / 2 }, core.MAX_THICKNESS);
  const boxes = make(1e7, 0).map(bounds);
  const width = Math.max(...boxes.map(([, x]) => x)) - Math.min(...boxes.map(([x]) => x));
  const tiles = Math.min(MAX_TILES, Math.max(MIN_TILES, Math.ceil((width + PAD * 2) / TILE)));
  return { tiles, paths: make(tiles * TILE - PAD * 2, tiles * TILE / 2) };
}

/** Bir xil tartibsizlik: har safar bir xil "tasodifiy" son. */
const noise = (i, seed) => { const v = Math.sin(i * 127.1 + seed * 311.7) * 43758.5453; return v - Math.floor(v); };
const each = (count, fn) => Array.from({ length: count }, (_, i) => fn(i));

// Har bir uslub: draw({ W, near, words, x0 }) → qatlamlar (birinchisi — eng ustida).
//   near(x, r) — element shu bo'lakda ko'rinadimi; words(...uslub) — yozuv guruhi.
const panel = (W, r = RADIUS) => rect(W / 2, 256, W - EDGE * 2, TILE - EDGE * 2, r);
const back = (W, stops, border, width = 16, vertical = false) => layer('panel', [
  group([panel(W), gradient([0, 0], vertical ? [0, 512] : [W, 512], stops), stroke(border, width)])
]);
const inside = (W, item) => [layer('mask', [group([rect(W / 2, 256, W - EDGE * 2 - 16, TILE - EDGE * 2 - 16, RADIUS - 8), fill('#ffffff')])], { td: 1 }), { ...item, tt: 1 }];
const sheen = (W, width, hex, o, [from, to]) => layer('sheen', [group([poly([[-width - 200, 0], [-200, 0], [-400, 512], [-width - 400, 512]]), fill(hex, o)])], {
  shift: anim([[0, [0, 0]], [from, [0, 0]], [to, [W + width + 500, 0]], [OP, [W + width + 500, 0]]])
});
const star = (x, y, r, hex, off, near) => near(x, r) && layer('star', [group([sh(spark(x, y, r)), fill(hex)])], {
  at: [x, y], s: life([[0, [0, 0]], [0.2, [100, 100]], [0.4, [0, 0]], [1, [0, 0]]], off, OP)
});

const STYLES = [
  {
    id: 'gold', name: 'Oltin', emoji: '🏆', colors: ['#f5b921', '#ffe27a', '#fff6cf', '#b87400', '#8a5200', '#3d2200'],
    draw: ({ W, near, words }) => [
      each(Math.round(W / 256), (i) => star(130 + i * 256, i % 2 ? 78 : 436, 44, '#fff6cf', noise(i, 1), near)),
      layer('text', [words(fill('#3d2200'), stroke('#ffe27a', 14))]),
      inside(W, sheen(W, 240, '#fff6cf', 70, [20, 130])),
      back(W, [[0, '#b87400'], [0.2, '#f5b921'], [0.4, '#ffe27a'], [0.6, '#f5b921'], [0.8, '#ffe27a'], [1, '#b87400']], '#8a5200', 20)
    ]
  },
  {
    id: 'emerald', name: 'Zumrad', emoji: '💚', colors: ['#0fa968', '#0b7a4d', '#04402a', '#3df0a4', '#022b1c'],
    draw: ({ W, x0, words }) => {
      // To'lqin davri 512: bir siklda bir davr siljiydi.
      const line = (y, amp) => sh(bez(each(9, (i) => ({
        v: [x0 - 768 + i * 256, y + (i % 2 ? amp : -amp)], i: i ? [-94, 0] : [0, 0], o: i < 8 ? [94, 0] : [0, 0]
      })), false));
      const run = (dir) => anim([[0, [0, 0]], [OP, [dir * 512, 0]]], 'lin');
      return [
        layer('text', [words(fill('#ffffff'), stroke('#022b1c', 26))]),
        inside(W, layer('w1', [group([line(150, 60), stroke('#3df0a4', 12)]), group([line(150, 60), stroke('#3df0a4', 44, 18)])], { shift: run(1) })),
        inside(W, layer('w2', [group([line(364, 56), stroke('#3df0a4', 12)]), group([line(364, 56), stroke('#3df0a4', 44, 18)])], { shift: run(-1) })),
        inside(W, layer('w3', [group([line(256, 110), stroke('#0fa968', 90, 45)])], { shift: run(1) })),
        back(W, [[0, '#0b7a4d'], [0.5, '#04402a'], [1, '#0b7a4d']], '#0fa968')
      ];
    }
  },
  {
    id: 'chrome', name: 'Xrom', emoji: '🩶', colors: ['#aab4c6', '#5c6678', '#f4f7fc'],
    draw: ({ W, near, words }) => [
      each(Math.round(W / 420), (i) => star(180 + i * 420, i % 2 ? 420 : 92, 56, '#f4f7fc', noise(i, 4), near)),
      layer('mask', [words(fill('#ffffff'))], { td: 1 }),
      { ...sheen(W, 160, '#ffffff', 85, [30, 125]), tt: 1 },
      layer('text', [words(gradient([0, 121], [0, 391], [[0, '#f4f7fc'], [0.42, '#aab4c6'], [0.5, '#5c6678'], [0.56, '#f4f7fc'], [1, '#aab4c6']]), stroke('#07080c', 30))]),
      layer('glow', [words(stroke('#5c6678', 44))]),
      layer('edge', [group([panel(W), stroke('#aab4c6', 14)])]),
      back(W, [[0, '#2a2e3a'], [0.5, '#0e1016'], [1, '#2a2e3a']], '#5c6678', 28, true)
    ]
  },
  {
    id: 'neon', name: 'Neon', emoji: '💡', colors: ['#ff2bd6'],
    draw: ({ W, words }) => {
      const tube = () => rect(W / 2, 256, W - 84, 428, 92), length = 100 * 420 / (2 * W + 700);
      return [
        layer('text', [words(fill('#ffffff'))]),
        layer('text', [words(stroke('#ff2bd6', 16)), words(stroke('#ff2bd6', 36, 32)), words(stroke('#ff2bd6', 60, 16))], { o: wave((p) => 88 + 12 * sin(p * 2), OP, 24) }),
        layer('run', each(4, (i) => group([tube(), trim(0, length, anim([[0, i * 90], [OP, i * 90 + 90]], 'lin')), stroke('#ffffff', 12)]))),
        layer('tube', [group([tube(), stroke('#19e3ff', 16)]), group([tube(), stroke('#19e3ff', 40, 30)]), group([tube(), stroke('#19e3ff', 66, 14)])]),
        back(W, [[0, '#1d0b3d'], [0.5, '#0c0620'], [1, '#1d0b3d']], '#0c0620', 8)
      ];
    }
  },
  {
    id: 'fire', name: 'Olov', emoji: '🔥', colors: ['#ff4a0a', '#ff9a00', '#ffd23a', '#7a1000'],
    draw: ({ W, x0, near, words }) => {
      const flames = (base, step, seed) => {
        const first = Math.floor((x0 - step) / step), count = Math.ceil((TILE + step * 2) / step) + 1;
        return sh(wave((phase) => {
          const points = [{ v: [first * step, 560] }];
          for (let i = first; i < first + count; i++) {
            const height = base * (0.65 + 0.35 * noise(i, seed)), turn = noise(i, seed + 1), next = noise(i + 1, seed + 1);
            points.push({ v: [i * step, 512 - base * 0.42 + 8 * sin(phase * 2 + turn)], i: [-step * 0.2, 10], o: [step * 0.2, 10] });
            const lean = 16 * sin(phase + turn);
            points.push({ v: [(i + 0.5) * step + 12 * sin(phase * 2 + next), 512 - height * (1 + 0.14 * sin(phase * 2 + turn))], i: [-step * 0.12 + lean, height * 0.34], o: [step * 0.12 + lean, height * 0.34] });
          }
          points.push({ v: [(first + count) * step, 512 - base * 0.42], i: [-step * 0.2, 10] }, { v: [(first + count) * step, 560] });
          return bez(points);
        }, OP, 18));
      };
      return [
        layer('text', [words(fill('#ffffff'), stroke('#7a1000', 28))]),
        each(Math.round(W / 130), (i) => near(60 + i * 130, 40) && layer('ember', [group([oval(60 + i * 130, 256, 12 + 12 * noise(i, 3)), fill('#ffd23a')])], {
          shift: life([[0, [0, 180]], [0.5, [18, 0]], [1, [-10, -200]]], noise(i, 5), OP), o: life(FADE, noise(i, 5), OP)
        })),
        inside(W, layer('f1', [group([flames(170, 128, 1), fill('#ffd23a')])])),
        inside(W, layer('f2', [group([flames(290, 128, 4), fill('#ff9a00')])])),
        inside(W, layer('f3', [group([flames(430, 128, 7), fill('#ff4a0a')])])),
        back(W, [[0, '#2b0905'], [1, '#7a1000']], '#ff4a0a', 16, true)
      ];
    }
  },
  {
    id: 'galaxy', name: 'Galaktika', emoji: '🌌', colors: ['#7b3ff2', '#3a1b8f', '#c9a6ff'],
    draw: ({ W, near, words }) => [
      layer('text', [words(fill('#ffffff'), stroke('#160a45', 28))]),
      inside(W, layer('comet', [group([svgLine(-420, 330, -40, 110), stroke('#c9a6ff', 26, 35)]), group([svgLine(-200, 203, -40, 110), stroke('#ffffff', 12)])], {
        shift: anim([[0, [0, 0]], [30, [0, 0]], [110, [W + 700, -(W + 700) * 0.12]], [OP, [W + 700, -(W + 700) * 0.12]]], 'lin')
      })),
      each(Math.round(W / 110), (i) => star(70 + i * 110, 60 + 392 * noise(i, 2), 18 + 26 * noise(i, 6), i % 3 ? '#ffffff' : '#c9a6ff', noise(i, 8), near)),
      layer('dust', [group([...each(Math.round(W / 36), (i) => { const x = 40 + i * 36; return near(x, 8) && x < W - 40 && oval(x, 50 + 412 * noise(i, 9), 5 + 6 * noise(i, 10)); }).filter(Boolean), fill('#c9a6ff', 70)])]),
      back(W, [[0, '#160a45'], [0.35, '#7b3ff2'], [0.6, '#3a1b8f'], [0.85, '#7b3ff2'], [1, '#160a45']], '#c9a6ff', 12)
    ]
  },
  {
    id: 'newyear', name: 'Yangi yil', emoji: '🎄', colors: ['#d61f2c', '#8f0d18', '#ff7a80', '#5e0710'],
    draw: ({ W, near, words }) => {
      const LIGHTS = ['#ffd23f', '#46e08a', '#5cc8ff', '#ff8ad1'], step = 128;
      const bulbs = each(Math.floor((W - 160) / step) + 1, (i) => {
        const x = 80 + i * step + ((W - 160) % step) / 2, y = i % 2 ? 100 : 76;
        return near(x, 60) && layer('bulb', [group([oval(x, y + 14, 34, 46), fill(LIGHTS[i % 4])]), group([oval(x, y + 14, 74, 86), fill(LIGHTS[i % 4], 28)])], { o: wave((p) => 68 + 32 * sin(p * 3 + (i % 2) / 2), OP, 24) });
      });
      return [
        layer('text', [words(fill('#ffffff'), stroke('#5e0710', 28))]),
        bulbs,
        inside(W, layer('wire', [group([sh(bez(each(Math.ceil(W / step) + 2, (i) => ({ v: [(i - 1) * step + step / 2, i % 2 ? 50 : 72], i: [-44, 0], o: [44, 0] })), false)), stroke('#0b4a2c', 9)])])),
        each(Math.round(W / 90), (i) => near(50 + i * 90, 60) && layer('flake', [group([oval(50 + i * 90, 256, 12 + 14 * noise(i, 2)), fill('#ffffff')])], {
          shift: life([[0, [-14, -216]], [0.33, [16, -80]], [0.66, [-16, 70]], [1, [12, 200]]], noise(i, 3), OP), o: life([[0, 0], [0.08, 100], [0.9, 100], [1, 0]], noise(i, 3), OP)
        })),
        inside(W, layer('snow', [group([sh(bez([{ v: [0, 560] }, ...each(Math.ceil(W / 256) + 1, (i) => ({ v: [i * 256, i % 2 ? 420 : 448], i: [-100, 0], o: [100, 0] })), { v: [W + 256, 560] }])), fill('#eaf6ff')])])),
        back(W, [[0, '#d61f2c'], [1, '#8f0d18']], '#ff7a80', 14, true)
      ];
    }
  },
  {
    id: 'sale', name: 'Aksiya', emoji: '🛍', colors: ['#ff2442', '#d30a2c', '#7a0018'],
    draw: ({ W, x0, words }) => [
      layer('text', [words(fill('#ffe14a'), stroke('#7a0018', 30))]),
      layer('dash', [group([rect(W / 2, 256, W - 92, 420, 86), stroke('#ffe14a', 10)])], { o: wave((p) => 70 + 30 * sin(p * 3), OP, 24) }),
      inside(W, layer('stripes', [group([...each(7, (i) => { const x = Math.floor(x0 / 180) * 180 - 180 + i * 180; return poly([[x, 0], [x + 90, 0], [x - 70, 512], [x - 160, 512]]); }), fill('#d30a2c')])], {
        shift: anim([[0, [0, 0]], [OP, [180, 0]]], 'lin')
      })),
      back(W, [[0, '#ff2442'], [1, '#ff2442']], '#7a0018', 14)
    ]
  }
];
function svgLine(x1, y1, x2, y2) { return sh(svg(`M ${x1} ${y1} L ${x2} ${y2}`)); }
const getStyle = (id) => STYLES.find((style) => style.id === id);

/** @returns {{ tiles: Buffer[], count: number }} chapdan o'ngga TGS bo'laklar */
function makeBanner({ styleId, text, color = null, watermark = null }) {
  const style = getStyle(styleId);
  if (!style) throw new Error('Banner uslubi topilmadi.');
  if (!validText(text)) throw new Error('Banner matni noto‘g‘ri.');
  const { tiles: count, paths } = layoutText(normalize(text));
  const W = count * TILE;
  const boxes = paths.map(bounds);
  const colors = color ? core.groupColorMap({ colorGroups: [{ id: 'main', ref: style.colors[0], colors: style.colors }] }, { main: color }) : null;
  const tiles = each(count, (index) => {
    const x0 = index * TILE;
    const near = (x, r) => x + r > x0 && x - r < x0 + TILE;
    // Boshqa bo'lakdagi harflar tashlab yuboriladi — fayl kichik bo'ladi (60 — hoshiya uchun zaxira).
    const visible = paths.filter((_, i) => boxes[i][1] > x0 - 60 && boxes[i][0] < x0 + TILE + 60);
    const words = (...look) => group([...visible, ...look], { nm: 'text' });
    const layers = style.draw({ W, x0, near, words }).flat(Infinity).filter(Boolean);
    if (watermark && index === count - 1) {
      const mark = core.buildTextPaths(`@${watermark}`, { width: 330, height: 30, centerX: W - 290, centerY: 462 }, core.MAX_THICKNESS);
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
