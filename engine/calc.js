// Values read from a fitted curve, each with its 95% interval (delta method: the covariance of the parameters carried to the value).
import { slopes } from './fit.js';
import { motion } from './growth.js';
const { abs, max, min, hypot, sqrt } = Math;

// Standard error of a quantity whose derivatives with respect to the parameters are g.
const carry = (r, g) => { let t = 0; for (let c = 0; c < g.length; c++) { let q = 0; for (let i = 0; i < g.length; i++) q += g[i] * r.root[i][c]; t += q * q; } return sqrt(t); };

// y at x: mean = half-width of the confidence interval of the curve; one = the same for a new observation (prediction).
export function valueAt(m, r, x) {
  const y = m.f(x, r.p); if (!r.root) return { x, y, mean: null, one: null };
  const se = carry(r, slopes(m, r.p, x)); return Number.isFinite(se) ? { x, y, mean: r.tc * se, one: r.tc * hypot(se, r.rmse) } : { x, y, mean: null, one: null };
}

// Every x in [a, b] where g changes sign. Jumps through infinity are not crossings.
export function crossings(g, a, b, n = 2000) {
  const out = []; let u = a, gu = g(a); if (gu === 0) out.push(a);
  for (let i = 1; i <= n; i++) {
    const v = a + (b - a) * i / n, gv = g(v);
    if (gv === 0) { if (gu !== 0) out.push(v); }
    else if (gu * gv < 0) { let p = u, q = v; for (let k = 0; k < 80; k++) { const c = (p + q) / 2; g(c) * gu > 0 ? p = c : q = c; } const x = (p + q) / 2; if (abs(g(x)) <= abs(gu) + abs(gv)) out.push(x); }
    u = v; gu = gv;
  }
  return out;
}

const far = (c, m) => [c.hi + 1e9 * c.L, c.hi + 1e11 * c.L].map(x => p => m.f(x, p));
// The level the curve tends to as x grows, as a function of the parameters, or null when there is none.
function plateau(m, p, c) {
  if (m.asym) return m.asym; if (m.jac) return null;
  const [u, v] = far(c, m), a = u(p), b = v(p); return Number.isFinite(a) && Number.isFinite(b) && abs(a - b) <= 1e-6 * max(abs(a), abs(b), 1e-300) ? v : null;
}

// c: { lo, hi, L } of the data. Highest (s = 1) or lowest (s = -1) point of the curve inside the data.
export function extreme(m, r, c, s = 1) {
  const f = x => s * m.f(x, r.p), N = 2000, at = i => c.lo + c.L * i / N; let best = 0, top = -Infinity;
  for (let i = 0; i <= N; i++) { const v = f(at(i)); if (v > top) { top = v; best = i; } }
  if (m.knot) { const R = r.p[m.knot]; if (R > c.lo && R < c.hi && f(R) >= top - 1e-12 * abs(top)) return { x: R, y: s * f(R), edge: false, se: r.se ? r.tc * r.se[m.knot] : null }; }
  let a = at(max(best - 1, 0)), b = at(min(best + 1, N));
  for (let k = 0; k < 90; k++) { const u = a + (b - a) * .381966, v = b - (b - a) * .381966; f(u) >= f(v) ? b = v : a = u; }
  let x = (a + b) / 2; const edge = x - c.lo < 1e-6 * c.L || c.hi - x < 1e-6 * c.L; if (edge) x = x - c.lo < c.hi - x ? c.lo : c.hi;
  if (edge || !r.root) return { x, y: m.f(x, r.p), edge, se: null };
  // At the top the slope is zero for any parameters: dx/dp = -(d slope/dp) / curvature.
  const h = 2e-3 * c.L, d = p => (m.f(x + h, p) - m.f(x - h, p)) / (2 * h), bend = (m.f(x + h, r.p) - 2 * m.f(x, r.p) + m.f(x - h, r.p)) / (h * h);
  const se = r.tc * carry(r, slopes({ f: (_, p) => d(p) }, r.p, 0).map(v => -v / bend));
  return { x, y: m.f(x, r.p), edge, se: Number.isFinite(se) ? se : null };
}

// Interval of x where the curve meets `level(p)`: dx/dp = (d level/dp - d curve/dp) / slope of the curve.
function meet(m, r, c, x, level) {
  const h = 1e-5 * c.L, v = (m.f(x + h, r.p) - m.f(x - h, r.p)) / (2 * h), out = x > c.hi + 1e-9 * c.L;
  if (!r.root || !v) return { x, y: m.f(x, r.p), se: null, out };
  const g = slopes(m, r.p, x), l = slopes({ f: (_, p) => level(p) }, r.p, 0), se = r.tc * carry(r, g.map((q, j) => (l[j] - q) / v));
  return { x, y: m.f(x, r.p), se: Number.isFinite(se) ? se : null, out };
}
const REACH = 2; // looks this many times the range of the data beyond its end

// x values where the curve is equal to y.
export const whereIs = (m, r, c, y) => crossings(x => m.f(x, r.p) - y, c.lo, c.hi + REACH * c.L, 6000).map(x => meet(m, r, c, x, () => y));

// x where the curve reaches `part` of its highest value (base 'max') or of its whole change since the start of the data (base 'gain').
// The highest value is the plateau, when the curve rises to one, or the maximum inside the data.
export function reach(m, r, c, part, base) {
  const flat = plateau(m, r.p, c), y0 = p => m.f(c.lo, p), hi = extreme(m, r, c, 1), lo = extreme(m, r, c, -1), at = q => p => m.f(q.x, p), v = flat ? flat(r.p) : NaN;
  const top = v > hi.y - 1e-9 * abs(hi.y) ? flat : at(hi), low = v < lo.y + 1e-9 * abs(lo.y) ? flat : at(lo), start = y0(r.p);
  const down = base === 'gain' && start - low(r.p) > top(r.p) - start, end = down ? low : top;
  const level = base === 'gain' ? p => y0(p) + part * (end(p) - y0(p)) : p => part * end(p), y = level(r.p);
  return { y, end: end(r.p), plateau: end === flat, down, at: crossings(x => m.f(x, r.p) - y, c.lo, c.hi + REACH * c.L, 6000).map(x => meet(m, r, c, x, level)) };
}

// Change by period: the curve every `step`, at round values of x, with the change since the row before, its mean per unit of x and the velocity at the point.
export const ROWS = 200;
export function schedule(m, p, lo, hi, step) {
  const k = Math.floor(lo / step + 1e-9), n = min(ROWS, max(0, Math.floor(hi / step + 1e-9) - k)), xs = [lo, ...Array.from({ length: n }, (_, i) => +((k + 1 + i) * step).toPrecision(12))]; if (n < ROWS && hi - xs.at(-1) > 1e-9 * (hi - lo)) xs.push(hi);
  const v = speed(m, p, lo, hi); return xs.map((x, i) => { const y = m.f(x, p), gain = i ? y - m.f(xs[i - 1], p) : null, q = v(x); return { x, y, gain, mean: i ? gain / (x - xs[i - 1]) : null, v: q, rgr: q / y }; });
}
// Velocity of the curve: as in the growth analysis, or, for two pieces joined at R, by a step too short to mix them.
export function speed(m, p, lo, hi) { if (!m.knot) { const at = motion(m, p, lo, hi); return x => at(x).v; } const h = 1e-6 * (hi - lo); return x => (m.f(x + h, p) - m.f(x - h, p)) / (2 * h); }
// About ten rows, by a round number.
export function stepFor(L) { const raw = L / 10, k = 10 ** Math.floor(Math.log10(raw)); return +([1, 2, 5, 10].find(s => s * k >= raw * .999) * k).toPrecision(6); }
