// Growth analysis of a fitted curve, with the definitions and the grid of the PPM workbook (3000 steps over the data):
//   deceleration parameter -a/v^2, kinetic energy y v^2/2, metabolic force y a, growth force (y_i - y_(i-1)) a_i,
//   maintenance force = metabolic - growth. The growth force therefore depends on the size of the step.
import { fit } from './fit.js';
const { max, min } = Math;

const S = new Set(['sk', 'l3', 'l4', 'nm', 'r1', 'wb', 'r5', 'ri', 'gz', 'ns', 'nss', 'ga', 'vb', 'g4']); // sheets with points, phases and sums (and the two growth curves added on the site)
const FIRST = new Set(['sk', 'l3', 'l4', 'wb', 'r5', 'ri', 'gz', 'vb', 'g4']); // tables that start at the first x; the others start one step later
const PART_A = new Set(['gz', 'ri', 'wb', 'r5', 'vb']); // sheets with "Pi weight / a"

// y, velocity and acceleration at x, by eighth-order differences. Near the lowest x a model accepts, the step shrinks.
export function motion(m, p, lo, hi) {
  const H = 2e-3 * (hi - lo), floor = m.minX ?? -Infinity, f = x => m.f(x, p);
  return x => {
    const h = max(min(H, (x - floor) / 40), H / 50), c = max(x, floor + 4 * h), o = f(c), P = [1, 2, 3, 4].map(k => [f(c + k * h), f(c - k * h)]);
    const v = [4 / 5, -1 / 5, 4 / 105, -1 / 280].reduce((t, w, k) => t + w * (P[k][0] - P[k][1]), 0) / h;
    const a = [8 / 5, -1 / 5, 8 / 315, -1 / 560].reduce((t, w, k) => t + w * (P[k][0] + P[k][1] - 2 * o), 0) / (h * h);
    return { x, y: f(x), v, a };
  };
}
// Point of maximum curvature of y = c + a x^b, or null when the curve has none.
export function critical(a, b) {
  const q = (2 * b - 1) / (b - 2), x = q > 0 && b !== 1 ? (a * a * b * b * q) ** (1 / (2 - 2 * b)) : NaN;
  return Number.isFinite(x) && x > 0 ? x : null;
}
export function growth(m, p, lo, hi) {
  if (m.knot) return null; // two pieces joined at R have no acceleration to analyse
  const power = m.id === 'h2' || m.id === 'h3', step = (hi - lo) / (power ? 100 : 3000), from = power || FIRST.has(m.id) ? 0 : 1;
  const at = motion(m, p, lo, hi), G = Array.from({ length: power ? 103 : 3001 }, (_, i) => at(lo + step * (i + from))), N = G.length - 1;
  if (!G.every(q => Number.isFinite(q.y + q.v + q.a))) return null;
  G.forEach((q, i) => {
    q.dec = q.v ? -q.a / q.v ** 2 : null; q.ke = q.y * q.v ** 2 / 2; q.metabolic = q.y * q.a;
    q.growth = i ? (q.y - G[i - 1].y) * q.a : null; q.maintenance = i ? q.metabolic - q.growth : null;
  });
  const top = (k, s = 1) => { let b = null; for (const q of G) if (q[k] !== null && (b === null || s * q[k] > s * b[k])) b = q; return b; };
  const fast = top('v'), i = G.indexOf(fast), ke = top('ke');
  const r = { at, G, ke, fast, mean: m.id === 'ri' ? p[0] * p[2] / (2 * (p[1] + 1)) : G.reduce((t, q) => t + q.v, 0) / (N + 1), Pi: null, points: S.has(m.id) };
  if (power) {
    const [c, a, b] = m.id === 'h2' ? [0, ...p] : p, x = critical(a, b), w = fit(m, G.slice(1).map(q => [q.x, q.growth]));
    const [cw, aw, bw] = w.p ? (m.id === 'h2' ? [0, ...w.p] : w.p) : [], xw = w.p ? critical(aw, bw) : null;
    r.critical = [x && { x, y: c + a * x ** b }, xw && { x: xw, y: cw + aw * xw ** bw }];
    return r;
  }
  if (!S.has(m.id) || i === 0 || i === N || !(G[i - 1].a > 0 && G[i + 1].a < 0)) return r; // fastest at an end: no inflection inside the data
  if (FIRST.has(m.id)) { let a = G[i - 1].x, b = G[i + 1].x; for (let k = 0; k < 60; k++) { const c = (a + b) / 2; at(c).a > 0 ? a = c : b = c; } r.Pi = r.fast = at((a + b) / 2); }
  else r.Pi = fast; // those sheets take the row of the table where the velocity is highest
  const edge = q => q === G[0] || q === G[1] || q === G[N], pt = (q, k) => ({ x: q.x, y: q.y, v: q.v, value: q[k], edge: edge(q) });
  r.P1 = pt(top('a'), 'a'); r.P2 = pt(top('a', -1), 'a');
  if (PART_A.has(m.id)) r.share = r.Pi.y / p[0];
  for (const k of ['growth', 'maintenance', 'metabolic']) {
    const F1 = pt(top(k), k), F2 = pt(top(k, -1), k), F3 = pt(G[N], k), cut = [-Infinity, F1.x, r.Pi.x, F2.x, F3.x];
    const sum = [1, 1, -1, -1].map((s, j) => s * G.reduce((t, q) => q[k] !== null && q.x > cut[j] && q.x <= cut[j + 1] ? t + q[k] : t, 0)), all = sum.reduce((t, v) => t + v, 0);
    r[k] = { F1, F2, F3, sum, part: sum.map(v => v / all) };
  }
  const { F1, F2, F3 } = r.growth, W = [G[0], F1, r.Pi, F2, F3];
  r.weight = W.map((q, j) => ({ x: q.x, y: q.y, v: q.v, gain: j ? q.y - W[j - 1].y : 0, part: j ? (q.y - W[j - 1].y) / (F3.y - G[0].y) : 0 }));
  return r;
}
