// Checks of the data: values that look like another unit or a misplaced decimal mark, points far from the curve, missing measurements and dates in the column of x.
// Nothing here changes the data or the fit: the page shows what was found and the person decides.
import { valueAt } from './calc.js';
import { tTwoTail } from './stats.js';
import { BY_ID } from './models.js';
const { abs, max, min, sqrt } = Math;
const mean = L => L.reduce((a, b) => a + b, 0) / L.length, mid = L => { const s = L.slice().sort((a, b) => a - b), k = s.length >> 1; return s.length % 2 ? s[k] : (s[k - 1] + s[k]) / 2; };
const byX = P => { const M = new Map(); P.forEach((p, i) => { M.has(p[0]) ? M.get(p[0]).push(i) : M.set(p[0], [i]); }); return [...M].sort((a, b) => a[0] - b[0]); };

// P: [[x, y]] of one column. -> [{ i, by }]: y of the point i is `by` times smaller (above 1) or larger (below 1) than its neighbours ask for, a power of ten.
// The value has to be far from both neighbours, on the same side, and to fit between them once corrected. At the end of the data there is only what comes before.
const POWERS = [1000, 100, 10, .1, .01, .001];
export function slips(P) {
  const G = byX(P).map(([x, I]) => ({ x, I, y: mid(I.map(i => P[i][1])) })), out = [];
  G.forEach((g, k) => {
    const a = G[k - 1], b = G[k + 1]; if (!a) return;
    for (const i of g.I) {
      const y = P[i][1], twins = g.I.filter(j => j !== i).map(j => P[j][1]), near = twins.length > 1 ? [mid(twins), mid(twins)] : b ? [a.y, b.y] : k > 1 && a.y / G[k - 2].y < 1.5 && a.y / G[k - 2].y > 1 / 1.5 ? [a.y, a.y] : null; // plots of the same x say more than the neighbours
      if (!near || !(y > 0) || !near.every(v => v > 0)) continue; const lo = min(...near), hi = max(...near), far = y < lo / 4 || y > hi * 4; if (!far || hi > 4 * lo) continue;
      const by = POWERS.find(f => y * f >= lo / 1.25 && y * f <= hi * 1.25); if (by) out.push({ i, by });
    }
  });
  return out;
}
// Points that leave the curve more than chance explains: the residual over its own standard error without the point (externally studentized), at 1% for the whole set (Bonferroni).
// Where the same x has five values or more, they are compared with each other, because the spread grows with the size. A distance below 3% of the range of y is never pointed out.
export function strays(m, r, P) {
  const n = P.length, ys = P.map(p => p[1]), wide = max(...ys) - min(...ys), G = new Map(byX(P)), out = []; if (!r.root || r.df < 4) return out;
  P.forEach((p, i) => {
    const I = G.get(p[0]); let t, df, e;
    if (I.length > 4) { const V = I.filter(j => j !== i).map(j => P[j][1]), c = mean(V), s = sqrt(V.reduce((a, v) => a + (v - c) ** 2, 0) / (V.length - 1)); df = V.length - 1; e = p[1] - c; t = e / (s * sqrt(1 + 1 / V.length)); }
    else { const h = min(.9999, (valueAt(m, r, p[0]).mean / r.tc / r.rmse) ** 2), s = (p[1] - r.pred[i]) / (r.rmse * sqrt(1 - h)), left = r.df - s * s; df = r.df - 1; e = p[1] - r.pred[i]; t = left > 0 ? s * sqrt(df / left) : Infinity; }
    if (abs(e) > .03 * wide && (t === Infinity || t === -Infinity || tTwoTail(abs(t), df) * n < .01)) out.push({ i, e });
  });
  return out.length > max(3, .1 * n) ? [] : out; // many at once: it is the curve that does not follow the data
}
// The same for the first of the ranking and for the best curve of up to four parameters, when that one is less than 4 units of AICc behind: a curve with more of them may bend to a single wrong value.
export function suspects(L, P) {
  const a = L[0], b = L.find(r => r.root && r.np < 5 && r.aicc - a.aicc < 4), out = new Map();
  for (const r of new Set([a, b])) if (r) for (const q of strays(BY_ID[r.id], r, P)) if (!out.has(q.i)) out.set(q.i, { ...q, id: r.id });
  return [...out.values()].sort((u, v) => u.i - v.i);
}
// Measurements that seem to be missing: between two regular intervals of the same size, one at least 1.9 times as long. -> [{ a, b }]
export function gaps(P) {
  const X = byX(P).map(g => g[0]), D = X.slice(1).map((v, i) => v - X[i]), out = [];
  for (let i = 1; i < D.length - 1; i++) { const u = D[i - 1], v = D[i + 1]; if (max(u, v) <= 1.25 * min(u, v) && D[i] >= 1.9 * max(u, v)) out.push({ a: X[i], b: X[i + 1] }); }
  return out;
}

// Dates. 15/02/2026, 15-2-26, 15.02.2026 or 2026-02-15 -> days as Excel counts them, for the whole column at once: one day above 12 tells the order of day and month of all the others.
// us: month first when nothing in the column tells.
const DAY = 864e5, ZERO = Date.UTC(1899, 11, 30);
const serial = (y, m, d) => { const t = new Date(Date.UTC(y, m - 1, d)); return t.getUTCMonth() === m - 1 && t.getUTCDate() === d && y > 1899 ? (t - ZERO) / DAY : null; };
export function dates(list, us = false) {
  const L = list.map(s => { s = String(s).trim(); let q = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(s); if (q) return { y: +q[1], m: +q[2], d: +q[3] }; q = /^(\d{1,2})([-/.])(\d{1,2})\2(\d{4}|\d{2})$/.exec(s); return q && { a: +q[1], b: +q[3], y: +q[4] + (q[4].length === 2 ? 2000 : 0) }; });
  if (!L.length || L.some(q => !q)) return null; const first = L.some(q => q.b > 12) || (us && !L.some(q => q.a > 12));
  const out = L.map(q => q.m ? serial(q.y, q.m, q.d) : first ? serial(q.y, q.a, q.b) : serial(q.y, q.b, q.a)); return out.includes(null) ? null : out;
}
// Numbers that are dates of Excel: whole column between 1990 and 2079, in a span of up to 20 years.
export const serials = list => list.length > 2 && list.every(v => v >= 32874 && v < 65746) && max(...list) - min(...list) <= 7305 && max(...list) > min(...list);
export const dateOf = v => new Date(ZERO + Math.round(v) * DAY); // for Intl, with timeZone: 'UTC'
