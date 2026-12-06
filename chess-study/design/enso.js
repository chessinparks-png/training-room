// Original ensō generator: a brush circle built from noise, never traced from existing artwork.
// enso(opts) → SVG path data (viewBox 0 0 100 100) for a filled brush stroke with an open gap.
function rnd(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
function noise1(seed, n) { const r = rnd(seed), ph = [...Array(n)].map(() => [r() * 6.283, 1 + r() * 5, r()]); return t => ph.reduce((a, [p, f, a0]) => a + Math.sin(t * f * 6.283 + p) * (0.4 + a0) / n, 0); }
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function stroke({ seed = 1, R = 33, W = 9, start = 200, sweep = 318, wob = 1.4, spiral = 2.2, rough = 0.5, taper = 0.72, press = 1.35, N = 260, off = 0, wmul = 1, endAt = 1 }) {
  const nr = noise1(seed, 4), nw = noise1(seed + 7, 5), ne = noise1(seed + 13, 9), ni = noise1(seed + 21, 9), pts = [];
  for (let i = 0; i <= N; i++) { const t = (i / N) * endAt, th = (start - sweep * t) * Math.PI / 180;
    const r = R + nr(t) * wob + spiral * t + off;
    let w = W * wmul * (t < 0.06 ? 0.55 + 0.45 * sm(0, 0.06, t) * press : 1 + (press - 1) * (1 - sm(0.06, 0.25, t))) * (1 + nw(t) * 0.25) * (1 - 0.92 * sm(taper, 1, t / endAt));
    const ro = r + w / 2 * (1 + ne(t * 3) * rough * 0.4), ri = r - w / 2 * (1 + ni(t * 3) * rough * 0.4);
    pts.push([50 + Math.cos(th) * ro, 50 + Math.sin(th) * ro, 50 + Math.cos(th) * ri, 50 + Math.sin(th) * ri]); }
  const f = v => v.toFixed(2);
  let d = 'M' + f(pts[0][0]) + ' ' + f(pts[0][1]);
  for (const p of pts.slice(1)) d += 'L' + f(p[0]) + ' ' + f(p[1]);
  for (const p of pts.slice().reverse()) d += 'L' + f(p[2]) + ' ' + f(p[3]);
  return d + 'Z'; }
// three versions
const V = {
  a: () => [stroke({ seed: 11, W: 9.5, start: 205, sweep: 322, wob: 1.2, spiral: 2, rough: 0.5, taper: 0.7, press: 1.4 })],
  b: () => { const out = [stroke({ seed: 31, W: 7.5, start: 215, sweep: 315, wob: 1.6, spiral: 2.6, rough: 0.7, taper: 0.62, press: 1.3 })];
    // dry-brush bristles: thin strokes across the width that run out at different points near the end
    const r = rnd(5); for (let k = 0; k < 7; k++) out.push(stroke({ seed: 40 + k, W: 1.3 + r() * 1.1, start: 215, sweep: 315, wob: 1.6, spiral: 2.6, rough: 0.9, taper: 0.8, press: 1, off: -2.9 + k * 0.95 + (r() - 0.5) * 0.4, endAt: 0.86 + r() * 0.14 }));
    return out; },
  c: () => [stroke({ seed: 77, W: 6.2, start: 250, sweep: 300, wob: 2.1, spiral: 3.2, rough: 0.8, taper: 0.55, press: 1.9 })],
};
// the centre line (for the slow drawing animation: a mask stroke drawn along it)
function centre({ R = 33, start = 205, sweep = 322, spiral = 2, N = 120 }) { let d = ''; for (let i = 0; i <= N; i++) { const t = i / N, th = (start - sweep * t) * Math.PI / 180, r = R + spiral * t; d += (i ? 'L' : 'M') + (50 + Math.cos(th) * r).toFixed(2) + ' ' + (50 + Math.sin(th) * r).toFixed(2); } return d; }
module.exports = { V, centre, stroke };
