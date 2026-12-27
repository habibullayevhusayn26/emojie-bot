// Lottie/TGS chizish yordamchilari: build-emoji-templates.js va banner.js uchun umumiy.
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
/** Qatlamlar ro'yxatini tayyor TGS animatsiyasiga yig'adi (parent — rig nomi). */
function compose(id, op, layers) {
  const list = layers.flat(Infinity).filter(Boolean);
  const ind = new Map();
  list.forEach((item, i) => { if (item.ty === 3) ind.set(item.nm, i + 1); });
  return {
    tgs: 1, v: '5.5.2', fr: 60, ip: 0, op, w: 512, h: 512, nm: id, ddd: 0, assets: [],
    layers: list.map(({ parent, ...item }, i) => {
      if (parent && !ind.has(parent)) throw new Error(`${id}: "${parent}" yo‘q`);
      return { ...item, ind: i + 1, ...(parent ? { parent: ind.get(parent) } : {}), ip: 0, op, st: 0 };
    })
  };
}
/** Chiziqli gradient: stops [[0..1, '#hex'], ...]. */
const gradient = (from, to, stops) => ({
  ty: 'gf', o: prop(100), r: 1, t: 1, s: prop(from), e: prop(to), nm: 'gf', hd: false,
  g: { p: stops.length, k: { a: 0, k: stops.flatMap(([at, hex]) => [at, ...color(hex).slice(0, 3)]) } }
});
const twinkle = (x, y, r, hex, off, op, extra = {}) => layer('spark', [group([sh(spark(x, y, r)), fill(hex)])], {
  at: [x, y], s: life([[0, [0, 0]], [0.18, [100, 100]], [0.36, [0, 0]], [1, [0, 0]]], off, op), r: wave((p) => 12 * sin(p), op), ...extra
});

module.exports = { C, TAU, r2, anim, prop, wave, sin, lerp, life, FADE, color, fill, stroke, trim, bez, sh, rect, oval, poly, svg, smooth, spark, heart, starPoints, group, text, layer, rig, twinkle, compose, gradient };
