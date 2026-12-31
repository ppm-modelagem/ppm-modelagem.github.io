// Statistical comparison of two curves fitted to the same points.
//   One curve is a particular case of the other (a straight line of a quadratic, Gompertz of Richards): extra sum of squares F test.
//   Otherwise: test of Williams and Kloot. The residuals half way between the two curves are regressed on the difference between them; the slope is zero
//   when both are equally close to the points. The term of `half` takes out the advantage that extra parameters give by themselves
//   (each one lowers the expected sum of squares by the residual variance). In simulations its error rate stays nearer 5% than that of Vuong's test with 10 to 60 points.
import { BY_ID } from './models.js';
import { tTwoTail, fTail } from './stats.js';
const { abs, exp, log, max, min, sqrt } = Math;

// For the smaller model, its parameters written as those of the larger one, which then gives the same curve. NaN where that is not possible.
const decay = { r2: ([H, I, J]) => [H + I, -I, -J], or: ([a, b, c]) => [a + b, -b, c], du: ([H, I, J]) => [I, H - I, J] }; // the three as A + B e^(-kx)
const up = v => v > 0 ? v : NaN, fromDecay = {
  wi: ([A, B, k]) => [A, B, 0, up(k)], ri: ([A, B, k]) => [A, 0, k, log(-B / A) / k], wb: ([A, B, k]) => [A, A + B, up(k), 1], ns: ([A, B, k]) => [A, B, -B, 1 / up(k)],
  cm: ([A, B, k]) => [A, 0, up(k), log(-B / A) / k], bi: ([A, B, k]) => [B, up(k), A, 0],
};
const rise = f => p => p[2] > 0 && p[0] / p[1] > 1 ? f(p, p[0] / p[1] - 1) : [NaN]; // logistic of 3 parameters, written with q = H/I - 1
const INTO = {
  li: { qu: p => [...p, 0], cu: p => [...p, 0, 0], h3: p => [...p, 1] }, qu: { cu: p => [...p, 0] },
  bl: { b2: ([H, I, J]) => [H, I, 0, J] }, h2: { h3: p => [0, ...p], wo: p => [...p, 0] }, mm: { sk: ([M, K]) => [M, K, 0, 1] },
  d2: { r2: ([H, I]) => [H, -H, I], or: ([H, I]) => [H, -H, -I], du: ([H, I]) => [H, 0, -I], wo: ([H, I]) => [H, 0, -I], wi: ([H, I]) => [0, H, 0, up(-I)], wb: ([H, I]) => [0, H, up(-I), 1], ns: ([H, I]) => [0, H, -H, 1 / up(-I)] },
  ...Object.fromEntries(Object.entries(decay).map(([id, as]) => [id, Object.fromEntries(Object.entries(fromDecay).map(([big, f]) => [big, p => f(as(p))]))])),
  gz: { g4: p => [0, ...p], ri: ([a, b, c]) => [a, 1, b, c], r5: ([a, b, c]) => [a, 0, b, c, 1e-7], di: ([A, B, C]) => { const g = exp(B * C); return [A * exp(-g), up(B) * g, B, 0]; } },
  g4: { r5: ([b, a, c, d]) => [a, b, c, d, 1e-7] }, ri: { r5: ([a, b, c, d]) => [a, 0, c, d, up(b - 1)] }, vb: { ri: ([A, B, k]) => [A, 2 / 3, k, log(3 * B) / k] },
  l3: { l4: rise(([H, I, J], q) => [H, I, q, J]), r1: rise(([H, , J], q) => [0, H, log(q), -J]), ri: rise(([H, , J], q) => [H, 2, J, log(q) / J]), r5: rise(([H, , J], q) => [H, 0, J, log(q) / J, 1]), nm: rise(([H, , J], q) => [H, 0, J, log(q) / J]) },
  l4: { r5: ([H, I, J, K]) => { const low = (I * (1 + J) - H) / J; return [H - low, low, K, log(J) / K, 1]; } }, r1: { r5: ([H, I, J, K]) => [I, H, -K, -J / K, 1] },
  ga: { sb: ([H, I, J]) => [I, H - I, 0, 1 / sqrt(2 * up(J))], wb: ([H, I, J]) => [I, H, sqrt(up(J)), 2] },
};
const range = data => { const y = data.map(d => d[1]); return max(...y) - min(...y); };
// True when the fitted curve a is one of the curves of model b. Checked on the curve itself, at every x of the data.
export function nested(a, b, data) {
  const p = INTO[a.id]?.[b.id]?.(a.p); if (!p?.every(Number.isFinite)) return false; const e = 1e-5 * range(data);
  return data.every((d, i) => abs(BY_ID[b.id].f(d[0], p) - a.pred[i]) <= e);
}

// a, b: results of fit() for the same data. kind: 'same' (one curve written in two ways), 'F', 'WK', or null when the points are too few or both pass through all of them.
// better: id of the curve closer to the points, whether or not the difference is significant. gap: where the curves are furthest apart inside the data.
export function versus(a, b, data) {
  if (a.np > b.np) [a, b] = [b, a];
  const n = data.length, xs = data.map(d => d[0]), lo = min(...xs), L = max(...xs) - lo, gap = { x: lo, d: 0 }, f = BY_ID[a.id].f, g = BY_ID[b.id].f;
  for (let i = 0; i <= 1000; i++) { const x = lo + L * i / 1000, d = abs(f(x, a.p) - g(x, b.p)); if (d > gap.d) { gap.d = d; gap.x = x; } }
  const out = { small: a.id, large: b.id, gap, daicc: a.aicc === null || b.aicc === null ? null : b.aicc - a.aicc, kind: null, stat: null, df: null, p: null, better: null };
  if (gap.d <= 1e-5 * range(data)) return { ...out, kind: 'same' };
  const tiny = 1e-20 * a.sst, df = n - b.np;
  if (df < 1 || max(a.sse, b.sse) <= tiny) return out;
  if (nested(a, b, data)) {
    const k = b.np - a.np, F = max(0, (a.sse - b.sse) / k) / max(b.sse / df, tiny); return { ...out, kind: 'F', stat: F, df: [k, df], p: fTail(F, k, df), better: b.sse < a.sse ? b.id : a.id };
  }
  const d = a.pred.map((v, i) => v - b.pred[i]), m = data.map((q, i) => q[1] - (a.pred[i] + b.pred[i]) / 2), dd = d.reduce((s, v) => s + v * v, 0), md = m.reduce((s, v, i) => s + v * d[i], 0);
  if (!(dd > tiny)) return out;
  const slope = md / dd, s2 = m.reduce((s, v, i) => s + (v - slope * d[i]) ** 2, 0) / df, half = (b.np - a.np) * (a.sse + b.sse) / (2 * n - a.np - b.np) / 2, t = (md + half) / sqrt(max(s2, tiny) * dd);
  return { ...out, kind: 'WK', stat: t, df: [df], p: tTwoTail(t, df), better: t > 0 ? a.id : b.id };
}
// Every pair of up to three curves, with the p of Holm.
export function pairs(list, data) {
  const L = list.flatMap((a, i) => list.slice(i + 1).map(b => ({ a: a.id, b: b.id, ...versus(a, b, data) }))), T = L.filter(q => q.p !== null).sort((u, v) => u.p - v.p); let top = 0;
  T.forEach((q, i) => { q.holm = top = max(top, min(1, q.p * (T.length - i))); }); return L;
}
