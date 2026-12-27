// Emoji shablonlarini (templates/em-*.json, templates/adaptive-*.json) koddan yaratadi.
//   node build-emoji-templates.js   → keyin: node build-thumbs.js && node build-preview.js
// Matn shablon ichida yo'q: engine.js uni nomi "text" bo'lgan guruhlarga joylaydi (template.fitText).
// Ranglar engine.js dagi colorGroups bilan bir xil bo'lishi shart — bot/test.js buni tekshiradi.
const fs = require('fs');
const path = require('path');

const OUT = path.join(__dirname, 'templates');
const C = 256;
const TAU = Math.PI * 2;
const r2 = (v) => Math.round(v * 100) / 100;

// ------------------------------------------------------------ Animatsiya
const EASE = { lin: [0.333, 0.333, 0.667, 0.667], io: [0.42, 0, 0.58, 1], out: [0.2, 0.6, 0.35, 1], in: [0.6, 0, 0.85, 0.5] };
/** keys: [[kadr, qiymat, ease?], ...] */
const anim = (keys, ease = 'io') => ({ frames: keys, ease });
const arr = (v) => (Array.isArray(v) ? v.map((x) => (typeof x === 'number' ? r2(x) : x)) : typeof v === 'number' ? [r2(v)] : [v]);
function prop(value) {
  if (!value?.frames) return { a: 0, k: Array.isArray(value) ? arr(value) : typeof value === 'number' ? r2(value) : value };
  return {
    a: 1,
    k: value.frames.map(([t, v, own], index) => {
      const key = { t: r2(t), s: arr(v) };
      if (index === value.frames.length - 1) return key;
      const ease = own || value.ease;
      if (ease === 'hold') return { ...key, h: 1 };
      const [ox, oy, ix, iy] = EASE[ease];
      return { ...key, o: { x: ox, y: oy }, i: { x: ix, y: iy } };
    })
  };
}
/** Davriy funksiya (faza 0..1) — tikilgan joysiz takrorlanadi. */
const wave = (fn, op, n = 12) => anim(Array.from({ length: n + 1 }, (_, i) => [i / n * op, fn((i % n) / n)]), 'lin');
const sin = (phase) => Math.sin(phase * TAU);
const lerp = (a, b, t) => (Array.isArray(a) ? a.map((v, i) => v + (b[i] - v) * t) : a + (b - a) * t);
/** Zarracha hayoti: profile [[0,v],...,[1,v]] `off` fazadan boshlanadi; 1 → 0 sakrash bir kadrda (shaffof paytda). */
function life(profile, off, op) {
  const at = (p) => {
    const i = Math.max(1, profile.findIndex(([x]) => x >= p));
    const [p0, v0] = profile[i - 1], [p1, v1] = profile[i];
    return lerp(v0, v1, (p - p0) / (p1 - p0));
  };
  if (!off) return anim(profile.map(([p, v]) => [p * op, v]), 'lin');
  const keys = [[0, at(off)]];
  for (const [p, v] of profile) if (p > off) keys.push([(p - off) * op, v]);
  for (const [p, v] of profile) if (p < off) keys.push([(p - off + 1) * op + (p === 0 ? 1 : 0), v]);
  keys.push([op, at(off)]);
  return anim(keys, 'lin');
}
const FADE = [[0, 0], [0.15, 100], [0.7, 100], [1, 0]];

// ------------------------------------------------------------ Shakllar
const color = (hex) => [...[1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) / 255 * 10000) / 10000), 1];
const fill = (hex, o = 100, rule = 1) => ({ ty: 'fl', c: { a: 0, k: color(hex) }, o: prop(o), r: rule, bm: 0, nm: 'f', hd: false });
const stroke = (hex, w, o = 100) => ({ ty: 'st', c: { a: 0, k: color(hex) }, o: prop(o), w: prop(w), lc: 2, lj: 2, bm: 0, nm: 's', hd: false });
const trim = (s, e, o = 0) => ({ ty: 'tm', s: prop(s), e: prop(e), o: prop(o), m: 1, nm: 'tm', hd: false });
const bez = (points, closed = true) => ({
  c: closed, v: points.map((p) => arr(p.v)), i: points.map((p) => arr(p.i || [0, 0])), o: points.map((p) => arr(p.o || [0, 0]))
});
const sh = (data) => ({ ty: 'sh', ks: data?.frames ? prop(data) : { a: 0, k: data }, nm: 'p', hd: false });
const rect = (x, y, w, h, r = 0) => ({ ty: 'rc', d: 1, s: prop([w, h]), p: prop([x, y]), r: prop(r), nm: 'r', hd: false });
const oval = (x, y, w, h = w) => ({ ty: 'el', d: 1, s: prop([w, h]), p: prop([x, y]), nm: 'e', hd: false });
const poly = (points, closed = true) => sh(bez(points.map((v) => ({ v })), closed));
/** SVG yo'li: faqat absolyut M, L, C, Z. */
function svg(d) {
  const tokens = d.match(/[MLCZ]|-?\d+(?:\.\d+)?/g);
  const points = [];
  let closed = false, cmd = '';
  for (let i = 0; i < tokens.length;) {
    if (/[MLCZ]/.test(tokens[i])) { cmd = tokens[i++]; if (cmd === 'Z') closed = true; continue; }
    const take = () => [Number(tokens[i++]), Number(tokens[i++])];
    if (cmd === 'C') {
      const last = points.at(-1), c1 = take(), c2 = take(), v = take();
      last.o = [c1[0] - last.v[0], c1[1] - last.v[1]];
      points.push({ v, i: [c2[0] - v[0], c2[1] - v[1]] });
    } else points.push({ v: take() });
  }
  const first = points[0], last = points.at(-1);
  if (closed && points.length > 1 && first.v[0] === last.v[0] && first.v[1] === last.v[1]) { first.i = last.i; points.pop(); }
  return bez(points, closed);
}
/** Nuqtalar orqali silliq yopiq chiziq. */
function smooth(points, k = 0.18) {
  const n = points.length;
  return bez(points.map((v, i) => {
    const a = points[(i + n - 1) % n], b = points[(i + 1) % n];
    const t = [(b[0] - a[0]) * k, (b[1] - a[1]) * k];
    return { v, i: [-t[0], -t[1]], o: t };
  }));
}
const spark = (x, y, r) => svg(`M ${x} ${y - r} C ${x + r * 0.12} ${y - r * 0.25} ${x + r * 0.25} ${y - r * 0.12} ${x + r} ${y} C ${x + r * 0.25} ${y + r * 0.12} ${x + r * 0.12} ${y + r * 0.25} ${x} ${y + r} C ${x - r * 0.12} ${y + r * 0.25} ${x - r * 0.25} ${y + r * 0.12} ${x - r} ${y} C ${x - r * 0.25} ${y - r * 0.12} ${x - r * 0.12} ${y - r * 0.25} ${x} ${y - r} Z`);
const heart = (x, y, s) => {
  const p = (a, b) => `${r2(x + a * s)} ${r2(y + b * s)}`;
  return svg(`M ${p(0, 0.86)} C ${p(-0.4, 0.62)} ${p(-1, 0.2)} ${p(-1, -0.3)} C ${p(-1, -0.66)} ${p(-0.76, -0.86)} ${p(-0.5, -0.86)} C ${p(-0.26, -0.86)} ${p(-0.08, -0.72)} ${p(0, -0.52)} C ${p(0.08, -0.72)} ${p(0.26, -0.86)} ${p(0.5, -0.86)} C ${p(0.76, -0.86)} ${p(1, -0.66)} ${p(1, -0.3)} C ${p(1, 0.2)} ${p(0.4, 0.62)} ${p(0, 0.86)} Z`);
};
function starPoints(x, y, outer, inner, n, turn = -90) {
  return Array.from({ length: n * 2 }, (_, i) => {
    const a = (turn + i * 180 / n) * Math.PI / 180, r = i % 2 ? inner : outer;
    return [x + Math.cos(a) * r, y + Math.sin(a) * r];
  });
}
function group(items, { nm = 'g', p = [0, 0], a = [0, 0], s = [100, 100], r = 0, o = 100 } = {}) {
  return { ty: 'gr', nm, bm: 0, hd: false, it: [...items, { ty: 'tr', p: prop(p), a: prop(a), s: prop(s), r: prop(r), o: prop(o), sk: prop(0), sa: prop(0), nm: 't' }] };
}
/** Matn joyi: engine shu guruh boshiga harflarni qo'yadi. */
const text = (...style) => group(style, { nm: 'text' });

// ------------------------------------------------------------ Qatlamlar
/** at — aylanish/kattalashish markazi; shift — markazdan siljish. */
function layer(nm, shapes, { at = [C, C], shift = [0, 0], s = [100, 100], r = 0, o = 100, parent, td, tt, nul } = {}) {
  const move = (v) => [at[0] + v[0], at[1] + v[1], 0];
  const p = shift.frames ? anim(shift.frames.map(([t, v, e]) => [t, move(v), e]), shift.ease) : move(shift);
  const s3 = s.frames ? anim(s.frames.map(([t, v, e]) => [t, [...v, 100], e]), s.ease) : [...s, 100];
  return {
    ddd: 0, ty: nul ? 3 : 4, nm, sr: 1, ao: 0, bm: 0, parent, ...(td ? { td } : {}), ...(tt ? { tt } : {}),
    ks: { o: prop(o), r: prop(r), p: prop(p), a: prop([...at, 0]), s: prop(s3) },
    ...(nul ? {} : { shapes })
  };
}
const rig = (nm, options) => layer(nm, null, { ...options, nul: true, o: options.o ?? 100 });
function build(id, op, layers) {
  const list = layers.flat(Infinity).filter(Boolean);
  const ind = new Map();
  list.forEach((item, i) => { if (item.ty === 3) ind.set(item.nm, i + 1); });
  const animation = {
    tgs: 1, v: '5.5.2', fr: 60, ip: 0, op, w: 512, h: 512, nm: id, ddd: 0, assets: [],
    layers: list.map(({ parent, ...item }, i) => {
      if (parent && !ind.has(parent)) throw new Error(`${id}: "${parent}" yo‘q`);
      return { ...item, ind: i + 1, ...(parent ? { parent: ind.get(parent) } : {}), ip: 0, op, st: 0 };
    })
  };
  const file = path.join(OUT, `${id}.json`);
  fs.writeFileSync(file, JSON.stringify(animation));
  console.log(`${id}.json  ${(fs.statSync(file).size / 1024).toFixed(1)} KB, ${list.length} qatlam`);
}
const twinkle = (x, y, r, hex, off, op, extra = {}) => layer('spark', [group([sh(spark(x, y, r)), fill(hex)])], {
  at: [x, y], s: life([[0, [0, 0]], [0.18, [100, 100]], [0.36, [0, 0]], [1, [0, 0]]], off, op), r: wave((p) => 12 * sin(p), op), ...extra
});

// ============================================================ Shablonlar
// 🔥 Olov
{
  const op = 120;
  // Har bir til: asos markazi, balandlik, faza. Uchi o'tkir, vodiylari yumaloq.
  const flame = (tongues, base, left, right, amp, seed) => wave((phase) => {
    const points = [{ v: [left, base - 20], i: [0, 50], o: [0, -50] }];
    const step = (right - left) / tongues.length;
    tongues.forEach((height, i) => {
      const a = sin(phase * 2 + i * 0.37 + seed), b = sin(phase + i * 0.61 + seed);
      const x = left + step * (i + 0.5) + a * 13, y = base - height * (1 + amp * b);
      const lean = b * 16;
      points.push({ v: [x, y], i: [-step * 0.12 + lean, height * 0.34], o: [step * 0.12 + lean, height * 0.34] });
      if (i < tongues.length - 1) {
        const low = Math.min(height, tongues[i + 1]) * 0.6;
        points.push({ v: [left + step * (i + 1), base - low + a * 8], i: [-step * 0.2, 12], o: [step * 0.2, 12] });
      }
    });
    points.push({ v: [right, base - 20], i: [0, -50], o: [0, 50] });
    points.push({ v: [right - 70, base + 40], i: [40, 0], o: [-60, 0] }, { v: [left + 70, base + 40], i: [60, 0], o: [-40, 0] });
    return bez(points);
  }, op, 16);
  const body = (data, hex, edge) => group([sh(data), fill(hex), ...(edge ? [edge] : [])]);
  build('em-fire', op, [
    layer('text', [text(fill('#ffffff'), stroke('#8a1500', 26))], { s: wave((p) => [100 + 2.5 * sin(p * 2), 100 + 2.5 * sin(p * 2 + 0.25)], op) }),
    [[110, 0.1, 9], [398, 0.45, 8], [250, 0.75, 7], [330, 0.95, 6], [175, 0.6, 6]].map(([x, off, size]) => layer('ember', [group([oval(x, 200, size * 2), fill('#ffc21a')])], {
      at: [x, 200], shift: life([[0, [0, 60]], [0.5, [14, -60]], [1, [-6, -180]]], off, op), o: life(FADE, off, op)
    })),
    layer('flame', [
      body(flame([105, 170, 235, 180, 120], 430, 110, 402, 0.12, 0.5), '#ffc21a'),
      body(flame([170, 250, 330, 265, 185], 440, 70, 442, 0.1, 0.25), '#ff7a00'),
      body(flame([235, 330, 415, 345, 250], 448, 32, 480, 0.07, 0), '#f0300a', stroke('#8a1500', 10))
    ])
  ]);
}

// ❤️ Yurak
{
  const op = 120;
  const beat = anim([[0, [100, 100]], [10, [109, 109]], [22, [98, 98]], [32, [106, 106]], [50, [100, 100]], [60, [100, 100]], [70, [109, 109]], [82, [98, 98]], [92, [106, 106]], [110, [100, 100]], [120, [100, 100]]]);
  build('em-heart', op, [
    rig('beat', { s: beat }),
    layer('text', [text(fill('#ffffff'), stroke('#a3083c', 16))], { parent: 'beat' }),
    layer('gloss', [group([sh(svg('M 74 190 C 70 128 104 92 150 92')), stroke('#ffb3c9', 20)]), group([oval(196, 100, 20), fill('#ffb3c9')])], { parent: 'beat' }),
    layer('heart', [
      group([sh(svg('M 256 440 C 170 388 72 306 52 214 C 62 366 178 424 256 470 C 334 424 450 366 460 214 C 440 306 342 388 256 440 Z')), fill('#d6124f')]),
      group([sh(heart(C, 262, 220)), fill('#ff2e6e'), stroke('#a3083c', 14)])
    ], { parent: 'beat' }),
    [[60, 0.05, 20], [452, 0.4, 24], [256, 0.72, 18], [400, 0.88, 16], [110, 0.55, 16]].map(([x, off, size]) => layer('mini', [group([sh(heart(x, 120, size)), fill('#ff7ba5')])], {
      at: [x, 120], shift: life([[0, [0, 40]], [0.5, [10, -20]], [1, [-8, -96]]], off, op), o: life(FADE, off, op)
    }))
  ]);
}

// 👑 Toj
{
  const op = 150;
  const hop = anim([[0, [0, 0]], [40, [0, 0]], [58, [0, -26], 'in'], [76, [0, 0], 'out'], [88, [0, -10], 'in'], [100, [0, 0]], [150, [0, 0]]]);
  const squash = anim([[0, [100, 100]], [30, [100, 100]], [40, [108, 88]], [56, [96, 106]], [76, [110, 86]], [90, [98, 103]], [102, [100, 100]], [150, [100, 100]]]);
  build('em-crown', op, [
    twinkle(70, 110, 38, '#fff3b0', 0.1, op), twinkle(446, 80, 44, '#fff3b0', 0.5, op), twinkle(420, 210, 26, '#fff3b0', 0.8, op),
    rig('small', { at: [C, 222], s: [88, 88], shift: [0, 8] }),
    layer('crown', [
      group([oval(136, 66, 30), oval(376, 66, 30), oval(256, 34, 36), fill('#ffe27a'), stroke('#7a4300', 10)]),
      group([sh(svg('M 256 148 L 276 172 L 256 196 L 236 172 Z')), fill('#ff3b6b'), stroke('#7a4300', 6)]),
      group([oval(188, 174, 22), oval(324, 174, 22), fill('#35b6ff'), stroke('#7a4300', 6)]),
      group([sh(svg('M 156 206 L 356 206')), stroke('#d98a00', 14)]),
      group([sh(svg('M 150 222 L 132 82 L 198 138 L 256 50 L 314 138 L 380 82 L 362 222 Z')), fill('#ffbe1a'), stroke('#7a4300', 14)])
    ], { at: [C, 222], shift: hop, s: squash, parent: 'small' }),
    layer('text', [text(fill('#ffffff'))], { td: 1 }),
    layer('shine', [group([poly([[-60, 200], [10, 200], [-60, 512], [-130, 512]]), fill('#fff3b0', 90)])], {
      tt: 1, shift: anim([[0, [0, 0]], [92, [0, 0]], [138, [680, 0]], [150, [680, 0]]])
    }),
    layer('text', [text(fill('#ffc933'), stroke('#7a4300', 26))])
  ]);
}

// 💡 Neon
{
  const op = 180;
  const flicker = anim([[0, 100], [96, 100, 'hold'], [98, 35, 'hold'], [101, 100, 'hold'], [105, 25, 'hold'], [109, 100, 'hold'], [114, 60, 'hold'], [116, 100, 'hold'], [180, 100]], 'hold');
  const frame = () => rect(C, C, 436, 300, 64);
  build('em-neon', op, [
    layer('text', [text(fill('#ffffff'))], { o: flicker }),
    layer('text', [text(stroke('#ff2bd6', 12)), text(stroke('#ff2bd6', 30, 32)), text(stroke('#ff2bd6', 52, 16))], { o: flicker }),
    layer('run', [0, 50].map((offset) => group([frame(), trim(0, 12, anim([[0, offset * 3.6], [180, offset * 3.6 + 360]], 'lin')), stroke('#fdfdff', 12)]))),
    layer('tube', [group([frame(), stroke('#19e3ff', 14)]), group([frame(), stroke('#19e3ff', 34, 30)]), group([frame(), stroke('#19e3ff', 58, 14)])], {
      o: wave((p) => 92 + 8 * sin(p * 3), op, 18)
    }),
    layer('panel', [group([rect(C, C, 462, 326, 78), fill('#160a2e')])])
  ]);
}

// 💬 Xabar
{
  const op = 150;
  build('em-chat', op, [
    rig('pop', { at: [150, 440], s: anim([[0, [100, 100]], [14, [92, 94]], [30, [105, 104]], [44, [98, 99]], [56, [100, 100]], [150, [100, 100]]]), r: anim([[0, 0], [14, -4], [30, 3], [44, -1], [56, 0], [150, 0]]) }),
    layer('one', [group([sh(heart(430, 96, 24)), fill('#fffdfd')]), group([oval(430, 92, 92), fill('#ff3b4e'), stroke('#fffdfd', 10)])], {
      at: [430, 92], parent: 'pop', s: anim([[0, [100, 100]], [60, [100, 100]], [70, [128, 128]], [82, [92, 92]], [94, [108, 108]], [106, [100, 100]], [150, [100, 100]]]),
      r: anim([[0, 0], [60, 0], [70, -14], [82, 12], [94, -6], [106, 0], [150, 0]])
    }),
    layer('text', [text(fill('#ffffff'))], { parent: 'pop' }),
    layer('bubble', [
      group([sh(svg('M 66 150 C 74 112 100 98 138 98 L 300 98')), stroke('#8cc4ff', 14)]),
      group([sh(svg('M 116 66 L 396 66 C 450 66 486 102 486 156 L 486 292 C 486 346 450 382 396 382 L 232 382 L 116 470 C 128 440 132 412 128 382 L 116 382 C 62 382 26 346 26 292 L 26 156 C 26 102 62 66 116 66 Z')), fill('#1f8fff'), stroke('#0a4fa8', 14)])
    ], { parent: 'pop' })
  ]);
}

// 🏅 Nishon
{
  const op = 180;
  const scallop = (r) => smooth(starPoints(C, C, r, r - 22, 18), 0.2);
  build('em-badge', op, [
    twinkle(96, 100, 34, '#fff6d6', 0.2, op), twinkle(420, 410, 34, '#fff6d6', 0.65, op),
    rig('swing', { r: wave((p) => 3 * sin(p), op), s: wave((p) => [100 + 2 * sin(p * 2), 100 + 2 * sin(p * 2)], op) }),
    layer('text', [text(fill('#ffffff'))], { parent: 'swing' }),
    layer('band', [
      group([rect(C, C, 492, 164, 22), fill('#e0264b'), stroke('#7d0f2a', 12)])
    ], { parent: 'swing' }),
    layer('stars', [
      ...[[186, 132, 20], [256, 108, 28], [326, 132, 20], [186, 380, 20], [256, 404, 28], [326, 380, 20]].map(([x, y, r]) => group([poly(starPoints(x, y, r, r * 0.45, 5)), fill('#e0264b'), stroke('#e0264b', 5)]))
    ], { parent: 'swing' }),
    layer('inner', [group([oval(C, C, 376), fill('#fff0c2'), stroke('#e09a00', 10)])]),
    layer('seal', [group([sh(scallop(242)), fill('#ffc22e'), stroke('#a86400', 12)])], { r: anim([[0, 0], [180, 40]], 'lin') })
  ]);
}

// 🎁 Sovg'a
{
  const op = 180;
  const lift = anim([[0, [0, 0]], [24, [0, 6]], [44, [0, -26]], [62, [0, -16]], [130, [0, -20]], [150, [0, 0]], [180, [0, 0]]]);
  const tilt = anim([[0, 0], [24, 2], [44, -9], [62, -6], [130, -7], [150, 0], [180, 0]]);
  build('em-gift', op, [
    layer('text', [text(fill('#ffffff'), stroke('#5b1aa8', 26))], {
      at: [C, 250], s: anim([[0, [92, 92]], [24, [88, 88]], [48, [106, 106]], [62, [98, 98]], [76, [100, 100]], [130, [100, 100]], [152, [92, 92]], [180, [92, 92]]]),
      shift: anim([[0, [0, 14]], [24, [0, 18]], [48, [0, -8]], [62, [0, 0]], [130, [0, 0]], [152, [0, 14]], [180, [0, 14]]])
    }),
    [[120, 90, '#ffcf33', 0.12, -30], [390, 70, '#35d0ff', 0.3, 40], [256, 40, '#ff5c9a', 0.45, 20], [60, 170, '#35d0ff', 0.62, -20], [450, 180, '#ffcf33', 0.8, 30]].map(([x, y, hex, off, dx]) => layer('conf', [group([rect(x, y, 18, 30, 6), fill(hex)])], {
      at: [x, y], shift: life([[0, [-dx, -40]], [1, [dx, 90]]], off, op), r: life([[0, 0], [1, 320]], off, op), o: life(FADE, off, op)
    })),
    layer('lid', [
      group([sh(svg('M 256 330 C 200 326 158 306 172 278 C 186 252 240 282 256 330 C 272 282 326 252 340 278 C 354 306 312 326 256 330 Z')), fill('#ffcf33'), stroke('#5b1aa8', 10)]),
      group([rect(C, 354, 58, 56, 0), fill('#ffcf33')]),
      group([rect(C, 354, 400, 62, 18), fill('#a24dff'), stroke('#5b1aa8', 12)])
    ], { at: [420, 380], shift: lift, r: tilt }),
    layer('box', [
      group([rect(C, 432, 58, 124, 0), fill('#ffcf33')]),
      group([rect(C, 432, 352, 128, 20), fill('#8a2be2'), stroke('#5b1aa8', 12)])
    ])
  ]);
}

// ☁️ Bulut
{
  const op = 120;
  const cloud = 'M 118 372 C 58 372 20 332 20 282 C 20 234 54 200 98 194 C 104 128 160 84 222 84 C 278 84 322 114 342 158 C 354 152 368 150 382 150 C 442 150 492 198 492 262 C 492 326 446 372 386 372 Z';
  build('em-cloud', op, [
    layer('text', [text(fill('#1f5fae'))], { shift: wave((p) => [0, 5 * sin(p)], op) }),
    layer('cloud', [
      group([sh(svg('M 64 262 C 66 238 84 226 106 224')), sh(svg('M 142 172 C 156 142 184 124 216 122')), stroke('#fdfeff', 16)]),
      group([sh(svg(cloud)), fill('#e4f2ff'), stroke('#5aa9f0', 14)])
    ], { shift: wave((p) => [0, 5 * sin(p)], op), s: wave((p) => [100 + 1.2 * sin(p + 0.25), 100 - 1.2 * sin(p + 0.25)], op) }),
    [[110, 0], [182, 0.45], [256, 0.2], [330, 0.7], [402, 0.35]].map(([x, off]) => layer('drop', [group([sh(svg(`M ${x} 396 L ${x - 10} 430`)), stroke('#3d9bff', 15)])], {
      at: [x, 410], shift: life([[0, [6, -40]], [0.5, [-6, 20]], [1, [-18, 74]]], off, op), o: life([[0, 0], [0.25, 100], [0.75, 100], [1, 0]], off, op)
    })),
    layer('sun', [
      group([oval(388, 120, 150), fill('#ffc928'), stroke('#f08c00', 12)]),
      ...Array.from({ length: 10 }, (_, i) => {
        const a = i / 10 * TAU, at = (r) => `${r2(388 + Math.cos(a) * r)} ${r2(120 + Math.sin(a) * r)}`;
        return group([sh(svg(`M ${at(94)} L ${at(112)}`)), stroke('#f08c00', 15)]);
      })
    ], { at: [388, 120], r: anim([[0, 0], [120, 36]], 'lin') })
  ]);
}

// 🌊 To'lqin
{
  const op = 120, period = 256;
  const sea = (y, amp) => {
    const points = [];
    for (let i = 0; i <= 8; i++) {
      const x = -period * 1 + i * period / 2;
      points.push({ v: [x, y + (i % 2 ? amp : -amp)], i: i ? [-period * 0.18, 0] : [0, 0], o: [period * 0.18, 0] });
    }
    points.at(-1).o = [0, 0];
    points.push({ v: [period * 3, 620] }, { v: [-period, 620] });
    return sh(bez(points));
  };
  // wave() oxirgi kadrda boshiga qaytadi — to'liq bir davr siljish uchun chiziqli kalitlar kerak.
  const run = (dir, seed) => anim(Array.from({ length: 13 }, (_, i) => [i / 12 * op, [dir * period * i / 12, 26 * sin(i / 12 + seed)]]), 'lin');
  build('em-wave', op, [
    [[150, 0.1, 12], [352, 0.5, 14], [256, 0.8, 10]].map(([x, off, size]) => layer('drop', [group([oval(x, 120, size * 2, size * 2.4), fill('#4fc3ff')])], {
      at: [x, 120], shift: life([[0, [0, 20]], [0.5, [8, -52]], [1, [14, 20]]], off, op), o: life([[0, 0], [0.12, 100], [0.88, 100], [1, 0]], off, op)
    })),
    layer('text', [text(fill('#ffffff'))], { td: 1 }),
    layer('front', [group([sea(262, 24), fill('#0a7bff')])], { tt: 1, shift: run(-1, 0) }),
    layer('text', [text(fill('#ffffff'))], { td: 1 }),
    layer('back', [group([sea(236, 24), fill('#4fc3ff')])], { tt: 1, shift: run(1, 0.35) }),
    layer('text', [text(fill('#e9f7ff'), stroke('#063a8c', 30))])
  ]);
}

// 🐱 Mushuk
{
  const op = 180;
  const blink = anim([[0, [100, 100]], [60, [100, 100]], [65, [100, 8]], [71, [100, 100]], [140, [100, 100]], [145, [100, 8]], [150, [100, 100]], [155, [100, 8]], [161, [100, 100]], [180, [100, 100]]]);
  const bob = wave((p) => [0, 6 * sin(p * 2)], op, 24);
  const twitch = (dir) => anim([[0, 0], [90, 0], [96, 12 * dir], [102, -4 * dir], [108, 10 * dir], [116, 0], [180, 0]]);
  const ear = (side) => {
    const x = (v) => C + side * v;
    return layer('ear', [
      group([sh(svg(`M ${x(112)} 118 L ${x(116)} 66 L ${x(76)} 92 Z`)), fill('#ffb0bd'), stroke('#ffb0bd', 8)]),
      group([sh(svg(`M ${x(140)} 170 L ${x(136)} 34 L ${x(40)} 92 Z`)), fill('#ff9d2e'), stroke('#5a2a08', 14)])
    ], { at: [x(96), 130], r: twitch(side), parent: 'head' });
  };
  const paw = (x) => layer('paw', [
    group([sh(svg(`M ${x - 12} 272 L ${x - 12} 286`)), sh(svg(`M ${x + 12} 272 L ${x + 12} 286`)), stroke('#5a2a08', 8)]),
    group([rect(x, 258, 76, 66, 32), fill('#fff4e4'), stroke('#5a2a08', 12)])
  ]);
  build('em-cat', op, [
    rig('head', { at: [C, 240], shift: bob, r: wave((p) => 3 * sin(p), op) }),
    paw(116), paw(396),
    layer('text', [text(fill('#3b1c06'))]),
    layer('board', [group([rect(C, 374, 484, 220, 40), fill('#fff4e4'), stroke('#5a2a08', 14)])]),
    layer('eyes', [
      group([oval(208, 160, 11), oval(320, 160, 11), fill('#fffefe')]),
      group([oval(202, 168, 34, 42), oval(310, 168, 34, 42), fill('#2b1405')])
    ], { at: [C, 168], s: blink, parent: 'head' }),
    layer('face', [
      group([sh(svg('M 256 212 C 252 226 234 226 230 216')), sh(svg('M 256 212 C 260 226 278 226 282 216')), stroke('#5a2a08', 8)]),
      group([sh(svg('M 244 198 L 268 198 L 256 212 Z')), fill('#ff6f87'), stroke('#ff6f87', 6)]),
      group([oval(164, 206, 36, 22), oval(348, 206, 36, 22), fill('#ffb0bd')]),
      group([sh(svg('M 256 66 L 256 104')), sh(svg('M 224 74 L 230 100')), sh(svg('M 288 74 L 282 100')), stroke('#d96a0b', 14)]),
      group([sh(svg('M 130 186 L 70 176')), sh(svg('M 130 208 L 72 216')), sh(svg('M 382 186 L 442 176')), sh(svg('M 382 208 L 440 216')), stroke('#5a2a08', 7)])
    ], { parent: 'head' }),
    layer('skull', [group([sh(svg('M 256 60 C 344 60 404 110 404 190 C 404 260 344 300 256 300 C 168 300 108 260 108 190 C 108 110 168 60 256 60 Z')), fill('#ff9d2e'), stroke('#5a2a08', 14)])], { parent: 'head' }),
    ear(-1), ear(1),
    layer('tail', [group([sh(svg('M 420 300 C 478 250 464 184 434 156')), stroke('#ff9d2e', 32)]), group([sh(svg('M 420 300 C 478 250 464 184 434 156')), stroke('#5a2a08', 58)])], { at: [420, 300], r: wave((p) => 6 * sin(p * 2) - 2, op, 24) })
  ]);
}

// 🎆 Salyut
{
  const op = 150;
  const burst = (x, y, size, hexA, hexB, off) => {
    const ray = (i, from, to) => { const a = i / 12 * TAU; return poly([[x + Math.cos(a) * size * from, y + Math.sin(a) * size * from], [x + Math.cos(a) * size * to, y + Math.sin(a) * size * to]], false); };
    const pick = (odd) => Array.from({ length: 12 }, (_, i) => i).filter((i) => i % 2 === odd);
    return layer('burst', [
      group([...pick(0).map((i) => ray(i, 0.42, 0.98)), stroke(hexA, 15)]),
      group([...pick(1).map((i) => ray(i, 0.34, 0.7)), stroke(hexB, 13)])
    ], {
      at: [x, y], s: life([[0, [8, 8]], [0.16, [82, 82]], [0.34, [104, 104]], [0.5, [110, 110]], [1, [110, 110]]], off, op),
      o: life([[0, 0], [0.04, 100], [0.3, 100], [0.5, 0], [1, 0]], off, op), r: life([[0, 0], [0.5, 10], [1, 10]], off, op)
    });
  };
  build('em-salute', op, [
    layer('text', [text(fill('#ffffff'), stroke('#2b1170', 30))], { s: anim([[0, [100, 100]], [12, [106, 106]], [28, [99, 99]], [44, [100, 100]], [76, [100, 100]], [88, [105, 105]], [104, [99, 99]], [118, [100, 100]], [150, [100, 100]]]) }),
    burst(136, 122, 120, '#ff4d7e', '#ffd23f', 0), burst(384, 134, 124, '#37d6ff', '#ffd23f', 0.68), burst(266, 402, 108, '#8d5bff', '#ff4d7e', 0.36),
    burst(96, 396, 92, '#37d6ff', '#ffd23f', 0.82), burst(424, 392, 92, '#ffd23f', '#ff4d7e', 0.18), burst(262, 92, 88, '#ffd23f', '#8d5bff', 0.5)
  ]);
}

// ⚡ Chaqmoq
{
  const op = 120;
  const shake = anim([[0, [0, 0]], [30, [0, 0]], [33, [-9, 5]], [36, [8, -5]], [39, [-6, -3]], [42, [5, 4]], [46, [0, 0]], [84, [0, 0]], [87, [7, 4]], [90, [-7, -4]], [94, [0, 0]], [120, [0, 0]]], 'lin');
  const bolt = 'M 300 14 L 92 280 L 226 280 L 188 498 L 420 208 L 278 208 Z';
  build('em-bolt', op, [
    layer('text', [text(fill('#ffffff'), stroke('#23104f', 30))], { shift: shake, r: -5 }),
    layer('flash', [group([sh(svg(bolt)), fill('#fffbe0')])], { o: anim([[0, 0], [28, 0], [31, 100], [38, 10], [42, 85], [54, 0], [82, 0], [85, 80], [96, 0], [120, 0]], 'lin') }),
    layer('bolt', [group([sh(svg(bolt)), fill('#ffd000'), stroke('#23104f', 18)])], { s: anim([[0, [100, 100]], [28, [97, 97]], [33, [107, 107]], [50, [100, 100]], [82, [98, 98]], [87, [104, 104]], [100, [100, 100]], [120, [100, 100]]]) }),
    layer('sparks', [
      group([poly([[70, 120], [104, 146], [84, 160], [122, 190]], false), poly([[442, 330], [412, 352], [432, 368], [398, 402]], false), poly([[430, 92], [404, 122], [424, 130], [396, 160]], false), poly([[92, 356], [112, 384], [92, 394], [116, 424]], false), stroke('#8f5bff', 13)])
    ], { o: anim([[0, 0], [30, 0], [32, 100], [38, 0], [42, 100], [58, 0], [84, 0], [86, 100], [98, 0], [120, 0]], 'lin') })
  ]);
}

// 🔖 Muhr
{
  const op = 150;
  build('em-stamp', op, [
    rig('hit', { r: -10, s: anim([[0, [91, 91]], [96, [91, 91]], [114, [99, 99], 'in'], [127, [80, 80], 'out'], [138, [94, 94]], [150, [91, 91]]]) }),
    layer('text', [text(fill('#e0202e'))], { parent: 'hit' }),
    layer('frame', [
      group([poly(starPoints(C, 142, 21, 9, 5)), poly(starPoints(C - 62, 142, 14, 6, 5)), poly(starPoints(C + 62, 142, 14, 6, 5)), poly(starPoints(C, 370, 21, 9, 5)), poly(starPoints(C - 62, 370, 14, 6, 5)), poly(starPoints(C + 62, 370, 14, 6, 5)), fill('#e0202e')]),
      group([rect(C, C, 418, 280, 26), stroke('#e0202e', 7)]),
      group([rect(C, C, 460, 322, 42), fill('#fff5f0'), stroke('#e0202e', 20)])
    ], { parent: 'hit' }),
    layer('dust', Array.from({ length: 14 }, (_, i) => {
      const a = i / 14 * TAU, at = (r) => [C + Math.cos(a) * r * 1.12, C + Math.sin(a) * r * 0.86];
      return group([poly([at(204), at(226)], false), stroke('#ff8a80', 13)]);
    }), { s: anim([[0, [80, 80]], [126, [80, 80]], [144, [108, 108]], [150, [112, 112]]], 'out'), o: anim([[0, 0], [126, 0], [129, 100], [138, 100], [150, 0]], 'lin') })
  ]);
}

// 🎅 Yangi yil
{
  const op = 180;
  const flakes = [[60, 0], [140, 0.55], [214, 0.25], [300, 0.8], [372, 0.42], [452, 0.12], [100, 0.78], [262, 0.66], [420, 0.9]];
  build('em-newyear', op, [
    rig('sway', { at: [C, 460], r: wave((p) => 2.5 * sin(p), op) }),
    layer('pom', [group([oval(410, 128, 66), fill('#f8fcff'), stroke('#0f3a63', 10)])], { at: [330, 92], r: wave((p) => 9 * sin(p + 0.12), op), parent: 'sway' }),
    layer('hat', [
      group([rect(236, 196, 268, 62, 31), fill('#f8fcff'), stroke('#0f3a63', 12)]),
      group([sh(svg('M 162 120 C 182 78 214 60 250 58')), stroke('#ff8b91', 13)]),
      group([sh(svg('M 122 190 C 124 82 194 28 270 34 C 344 40 392 78 418 122 C 390 116 366 114 340 124 C 350 146 352 166 350 190 Z')), fill('#e8222f'), stroke('#0f3a63', 12)])
    ], { parent: 'sway' }),
    layer('text', [text(fill('#ffffff'), stroke('#0f3a63', 28))], { parent: 'sway' }),
    layer('snow', [
      group([sh(svg('M 22 470 C 60 424 118 432 152 446 C 196 414 268 414 306 442 C 350 416 440 414 490 470 C 494 488 482 494 470 494 L 42 494 C 28 494 18 486 22 470 Z')), fill('#d9f0ff'), stroke('#0f3a63', 10)])
    ]),
    flakes.map(([x, off], i) => flake(x, off, 8 + i % 3 * 2))
  ]);
  function flake(x, off, size) {
    return layer('flake', [group([oval(x, C, size * 2), fill('#f8fcff'), stroke('#7cc4f5', 4)])], {
      at: [x, C], shift: life([[0, [-10, -246]], [0.25, [12, -128]], [0.5, [-12, -10]], [0.75, [12, 108]], [1, [-10, 200]]], off, op), o: life([[0, 0], [0.08, 100], [0.88, 100], [1, 0]], off, op)
    });
  }
}

// 🧊 3D matn
{
  const op = 180, depth = 7;
  const swing = (i) => wave((p) => [i * 5.4 * sin(p), i * 5.4 * (0.75 + 0.25 * sin(p * 2 + 0.25))], op, 18);
  build('em-3d', op, [
    rig('turn', { r: wave((p) => 3 * sin(p + 0.08), op), s: wave((p) => [100 - 3 * (1 + sin(p * 2 - 0.25)), 100], op, 18), shift: [0, -16] }),
    twinkle(74, 120, 32, '#fff7fb', 0.15, op), twinkle(440, 130, 38, '#fff7fb', 0.6, op),
    layer('text', [text(fill('#ffffff'))], { td: 1, parent: 'turn' }),
    layer('shine', [group([poly([[-60, 0], [30, 0], [-90, 512], [-180, 512]]), fill('#ffd9ec', 85)])], { tt: 1, shift: anim([[0, [0, 0]], [40, [0, 0]], [96, [720, 0]], [180, [720, 0]]]) }),
    layer('text', [text(fill('#ff5fae'), stroke('#ff5fae', 8))], { parent: 'turn' }),
    Array.from({ length: depth }, (_, i) => layer('text', [text(fill(i === depth - 1 ? '#6b0f4d' : '#b81f7c'), stroke(i === depth - 1 ? '#6b0f4d' : '#b81f7c', i === depth - 1 ? 20 : 8))], { shift: swing(i + 1), parent: 'turn' }))
  ]);
}

// 📺 Glitch
{
  const op = 120;
  const jumps = (dx, dy) => anim([[0, [dx, dy]], [34, [dx * 4, -dy]], [37, [-dx * 3, dy * 2]], [40, [dx * 5, 0]], [43, [dx, dy]], [84, [-dx * 4, dy]], [87, [dx * 4, -dy * 2]], [91, [dx, dy]], [120, [dx, dy]]], 'hold');
  const main = anim([[0, [0, 0]], [34, [7, 0]], [37, [-9, 0]], [40, [4, 0]], [43, [0, 0]], [84, [-8, 0]], [87, [6, 0]], [91, [0, 0]], [120, [0, 0]]], 'hold');
  const bar = (y, h, w, x, from, hex) => layer('bar', [group([rect(x, y, w, h), fill(hex)])], { o: anim([[0, 0], [from, 100], [from + 3, 0], [from + 6, 100], [from + 8, 0], [120, 0]], 'hold') });
  build('em-glitch', op, [
    bar(196, 14, 180, 150, 34, '#00f0ff'), bar(318, 18, 220, 340, 35, '#ff2a5f'), bar(256, 10, 300, 280, 84, '#00f0ff'), bar(352, 12, 140, 130, 85, '#ff2a5f'),
    layer('text', [text(fill('#ffffff'))], { shift: main }),
    layer('text', [text(fill('#ff2a5f'))], { shift: jumps(8, 5) }),
    layer('text', [text(fill('#00f0ff'))], { shift: jumps(-8, -5) }),
    layer('corner', [
      group([poly([[52, 148], [52, 112], [92, 112]], false), poly([[460, 364], [460, 400], [420, 400]], false), stroke('#00f0ff', 10)]),
      group([oval(448, 126, 24), fill('#ff2a5f')])
    ], { o: anim([[0, 100], [60, 45], [120, 100]]) }),
    layer('screen', [group([rect(C, C, 488, 356, 46), fill('#12121c'), stroke('#34344a', 12)])])
  ]);
}

// ============================================================ 🌗 Adaptiv (bitta rang, muhim narsa — shakl)
const WHITE = '#ffffff';
/** Shakl ichidan harflar o'yib olinadi (juft-toq to'ldirish). */
const cutout = (shape) => group([shape, fill(WHITE, 100, 2)], { nm: 'text' });
build('adaptive-bubble', 120, [
  layer('text', [cutout(sh(svg('M 104 60 L 408 60 C 464 60 502 98 502 154 L 502 306 C 502 362 464 400 408 400 L 226 400 L 112 482 C 122 452 124 426 120 400 L 104 400 C 48 400 10 362 10 306 L 10 154 C 10 98 48 60 104 60 Z')))], {
    at: [120, 460], s: anim([[0, [100, 100]], [14, [93, 95]], [30, [101, 101]], [46, [100, 100]], [120, [100, 100]]]), r: anim([[0, 0], [14, -4], [30, 2], [46, 0], [120, 0]])
  })
]);
build('adaptive-heart', 120, [
  layer('text', [cutout(sh(heart(C, 266, 246)))], { s: anim([[0, [97, 97]], [10, [103, 103]], [22, [95, 95]], [32, [101, 101]], [50, [97, 97]], [120, [97, 97]]]) })
]);
build('adaptive-frame', 180, [
  rig('pulse', { s: wave((p) => [100 + 2.5 * sin(p * 2), 100 + 2.5 * sin(p * 2)], 180, 24) }),
  layer('text', [text(fill(WHITE))], { parent: 'pulse' }),
  layer('frame', [0, 50].map((offset) => group([rect(C, C, 480, 330, 84), trim(0, 40, anim([[0, offset * 3.6], [180, offset * 3.6 + 360]], 'lin')), stroke(WHITE, 24)])))
]);
