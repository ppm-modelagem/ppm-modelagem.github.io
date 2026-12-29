import { MODELS, BY_ID } from './models.js';
import { tTwoTail, tCrit, chi2Crit } from './stats.js';
const BAD = 1e300;

// Least squares by QR (Gram-Schmidt, twice). Returns the coefficients and the sum of squares, or null when the
// columns cannot be told apart. `tol` is the smallest accepted share of a column that the others do not explain.
export function qr(A, y, tol = 1e-9) {
  const n = y.length, m = A[0].length, s = [], R = [], Q = [], b = [], r = y.slice();
  let worst = 1;
  for (let j = 0; j < m; j++) {
    const v = new Array(n); let q = 0;
    for (let i = 0; i < n; i++) { v[i] = A[i][j]; q += v[i] * v[i]; }
    q = Math.sqrt(q); if (!(q > 1e-150) || q === Infinity) return null;
    s[j] = q; for (let i = 0; i < n; i++) v[i] /= q;
    R[j] = new Array(m).fill(0);
    for (let k2 = 0; k2 < 2; k2++) for (let k = 0; k < j; k++) {
      let d = 0; for (let i = 0; i < n; i++) d += Q[k][i] * v[i];
      R[k][j] += d; for (let i = 0; i < n; i++) v[i] -= d * Q[k][i];
    }
    q = 0; for (let i = 0; i < n; i++) q += v[i] * v[i];
    q = Math.sqrt(q); worst = Math.min(worst, q); if (!(q > tol)) return null;
    for (let i = 0; i < n; i++) v[i] /= q;
    R[j][j] = q; Q[j] = v;
    let d = 0; for (let i = 0; i < n; i++) d += v[i] * r[i];
    b[j] = d; for (let i = 0; i < n; i++) r[i] -= d * v[i];
  }
  const x = new Array(m);
  for (let j = m - 1; j >= 0; j--) { let t = b[j]; for (let k = j + 1; k < m; k++) t -= R[j][k] * x[k]; x[j] = t / R[j][j]; }
  let sse = 0; for (let i = 0; i < n; i++) sse += r[i] * r[i];
  return { sse, beta: x.map((v, j) => v / s[j]), R, s, worst };
}

// The sum of squares of qr(A, y) alone, for the search: the same operations in the same order, so the same number to the
// last bit, on columns that are reused from one trial to the next. `row` gives the columns at x. Null where qr would be, or a column is not finite.
const pool = [];
function trial(row, X, y, tol = 1e-9) {
  const n = X.length; let m = 0;
  for (let i = 0; i < n; i++) {
    const a = row(X[i]);
    if (!i) for (m = a.length; pool.length <= m;) pool.push(new Float64Array(0));
    if (!i) for (let j = 0; j <= m; j++) if (pool[j].length < n) pool[j] = new Float64Array(n);
    for (let j = 0; j < m; j++) { const z = a[j]; if (z - z !== 0) return null; pool[j][i] = z; }
  }
  const r = pool[m]; for (let i = 0; i < n; i++) r[i] = y[i];
  let sse = 0;
  for (let j = 0; j < m; j++) {
    const v = pool[j]; let q = 0;
    for (let i = 0; i < n; i++) q += v[i] * v[i];
    q = Math.sqrt(q); if (!(q > 1e-150) || q === Infinity) return null;
    if (j) {
      let u = pool[0], d = 0; // each pass takes one column out of v and measures v against the next one
      for (let i = 0; i < n; i++) { const z = v[i] / q; v[i] = z; d += u[i] * z; }
      for (let s = 1; s < 2 * j; s++) { const w = pool[s % j]; let e = 0; for (let i = 0; i < n; i++) { const z = v[i] - d * u[i]; v[i] = z; e += w[i] * z; } u = w; d = e; }
      q = 0; for (let i = 0; i < n; i++) { const z = v[i] - d * u[i]; v[i] = z; q += z * z; }
    } else { const s = q; q = 0; for (let i = 0; i < n; i++) { const z = v[i] / s; v[i] = z; q += z * z; } }
    q = Math.sqrt(q); if (!(q > tol)) return null;
    let d = 0; for (let i = 0; i < n; i++) { const z = v[i] / q; v[i] = z; d += z * r[i]; }
    sse = 0; for (let i = 0; i < n; i++) { const z = r[i] - d * v[i]; r[i] = z; sse += z * z; }
  }
  return sse;
}

export function nelderMead(f, x0, step, iters = 1500) {
  const n = x0.length; let S = [x0, ...x0.map((_, i) => x0.map((v, j) => i === j ? v + step[j] : v))].map(x => [f(x), x]);
  let mark = null, since = 0, span = 1, whole = true; const c = new Array(n); // whole: every vertex is new, not only the last
  const at = (k, w) => { const x = new Array(n); for (let j = 0; j < n; j++) x[j] = c[j] + k * (w[j] - c[j]); return [f(x), x]; };
  for (let it = 0; it < iters; it++) {
    if (whole) { S.sort((a, b) => a[0] - b[0]); whole = false; }
    else { const v = S[n]; let i = n; while (i > 0 && S[i - 1][0] > v[0]) { S[i] = S[i - 1]; i--; } S[i] = v; } // only the last one changed: it goes where a sort would put it
    if (S[n][0] - S[0][0] <= 1e-14 * Math.abs(S[0][0]) && S[n][1].every((v, j) => Math.abs(v - S[0][1][j]) <= 1e-8 * (Math.abs(v) + 1e-8))) break;
    // At the limit of the arithmetic the simplex goes round the same positions for ever. Each step depends only on the one before,
    // so once a position comes back, the whole turns left to do are skipped: the answer is the one the last step would give.
    since++; if (mark && S.every((v, i) => v === mark[i] || (v[0] === mark[i][0] && v[1].every((u, j) => Object.is(u, mark[i][1][j]))))) { iters = it + (iters - it) % since; mark = null; span = Infinity; if (it === iters) break; } else if (since >= span) { mark = S.slice(); since = 0; span *= 2; }
    for (let j = 0; j < n; j++) { let t = 0; for (let i = 0; i < n; i++) t += S[i][1][j]; c[j] = t / n; }
    const w = S[n][1], r = at(-1, w);
    if (r[0] < S[0][0]) { const e = at(-2, w); S[n] = e[0] < r[0] ? e : r; }
    else if (r[0] < S[n - 1][0]) S[n] = r;
    else {
      const k = at(r[0] < S[n][0] ? -.5 : .5, w);
      if (k[0] < Math.min(r[0], S[n][0])) S[n] = k;
      else whole = true, S = S.map((v, i) => { if (!i) return v; const x = v[1].map((u, j) => (u + S[0][1][j]) / 2); return [f(x), x]; });
    }
  }
  return S.sort((a, b) => a[0] - b[0])[0];
}

export function context(data) {
  const xs = [...new Set(data.map(d => d[0]))].sort((a, b) => a - b), lo = xs[0], hi = xs.at(-1);
  const gaps = xs.slice(1).map((v, i) => v - xs[i]).sort((a, b) => a - b);
  return { lo, hi, L: hi - lo, mid: (lo + hi) / 2, gap: gaps[gaps.length >> 1], nx: xs.length, in: [xs[1] ?? lo, xs.at(-2) ?? hi] };
}

// Derivative of the curve at x with respect to each parameter.
export const slopes = (m, p, x) => m.jac ? m.jac(x) : p.map((v, j) => {
  const h = 6e-6 * (Math.abs(v) || 1e-3), q = p.slice(); q[j] = v + h; const u = m.f(x, q); q[j] = v - h; return (u - m.f(x, q)) / (2 * h);
});

// Statistics of a curve with given parameters; also used in the tests with the parameters Excel found.
export function statistics(m, p, data) {
  const n = data.length, k = m.np + 1, df = n - m.np, mean = data.reduce((a, d) => a + d[1], 0) / n;
  const pred = data.map(d => m.f(d[0], p));
  const sse = data.reduce((a, d, i) => a + (d[1] - pred[i]) ** 2, 0), sst = data.reduce((a, d) => a + (d[1] - mean) ** 2, 0);
  const ll = n * Math.log(Math.max(sse, 1e-24 * sst) / n);
  const r = {
    p, n, np: m.np, df, sse, sst, pred, r2: 1 - sse / sst, r2adj: df > 0 ? 1 - (sse / df) / (sst / (n - 1)) : null,
    rmse: df > 0 ? Math.sqrt(sse / df) : null, bic: ll + k * Math.log(n),
    aicc: n - k - 1 > 0 ? ll + 2 * k + 2 * k * (k + 1) / (n - k - 1) : null, se: null, lo: null, hi: null, t: null, pv: null,
  };
  // The workbook's adequacy test: Qm = sum of residual^2 / predicted, against chi-square with n - np - 1 degrees of freedom (never more than n - 4). It only means something when every predicted value is positive.
  const dq = n - Math.max(m.np, 3) - 1; r.qm = data.reduce((a, d, i) => a + (d[1] - pred[i]) ** 2 / pred[i], 0); r.chi = dq > 0 ? chi2Crit(dq) : null;
  if (df > 0) {
    const J = data.map(d => slopes(m, p, d[0]));
    const Q = J.every(r2 => r2.every(Number.isFinite)) ? qr(J, new Array(n).fill(0), m.jac ? 1e-11 : 1e-7) : null;
    if (Q) {
      const { R, s } = Q, np = m.np, inv = []; // inverse of R, one column at a time
      for (let c = 0; c < np; c++) { const v = new Array(np).fill(0); for (let i = c; i >= 0; i--) { let t = i === c ? 1 : 0; for (let q = i + 1; q <= c; q++) t -= R[i][q] * v[q]; v[i] = t / R[i][i]; } inv.push(v); }
      const tc = tCrit(df);
      r.se = p.map((_, i) => r.rmse * Math.hypot(...inv.map(v => v[i])) / s[i]);
      r.tc = tc; r.root = p.map((_, i) => inv.map(v => r.rmse * v[i] / s[i])); // root times its transpose is the covariance of the parameters
      r.t = p.map((v, i) => v / r.se[i]); r.pv = r.t.map(t => tTwoTail(t, df));
      r.lo = p.map((v, i) => v - tc * r.se[i]); r.hi = p.map((v, i) => v + tc * r.se[i]);
    }
  }
  return r;
}

// reason: why the model was not fitted. flags: what the reader should know about the curve that was.
export function fit(m, data) {
  const c = context(data), n = data.length;
  if (m.minX !== undefined && c.lo < m.minX) return { id: m.id, reason: 'negative' };
  if (n <= m.np || c.nx < m.np) return { id: m.id, reason: 'few' };
  const y = data.map(d => d[1]), stride = Math.max(1, Math.floor(n / 150));
  const small = data.filter((_, i) => i % stride === 0 || i === n - 1), ySmall = small.map(d => d[1]), x = data.map(d => d[0]), xSmall = small.map(d => d[0]);
  let best = null;
  for (const s of m.signs ?? [1]) {
    const V = m.vars(c, s);
    const solve = (t, X, Y) => {
      for (let j = 0; j < t.length; j++) if (!(t[j] >= V[j][1] && t[j] <= V[j][2])) return BAD;
      return trial(m.phi(t, s, c), X, Y) ?? BAD;
    };
    let grid = [[]]; for (const v of V) grid = grid.flatMap(g => v[0].map(z => [...g, z]));
    const step = V.map(v => (v[0].at(-1) - v[0][0]) / (v[0].length - 1) / 2), cost = t => solve(t, x, y);
    const starts = grid.map(t => [solve(t, xSmall, ySmall), t]).filter(g => g[0] < BAD).sort((a, b) => a[0] - b[0]);
    const chosen = []; // the best starts, kept apart from each other
    for (const g of starts) { if (chosen.length >= 7) break; if (chosen.every(q => q[1].some((v, j) => Math.abs(v - g[1][j]) > 2.5 * step[j]))) chosen.push(g); }
    if (starts[0] && !chosen.includes(starts[0])) chosen.unshift(starts[0]);
    // Long data sets are searched on a sample; the three best solutions are then finished on every point.
    const few = t => solve(t, xSmall, ySmall), fine = step.map(v => v / 20);
    const from = stride === 1 ? chosen.map(g => g[1]) : chosen.map(g => nelderMead(few, g[1], step)).sort((a, b) => a[0] - b[0]).slice(0, 3).map(g => g[1]);
    for (const t0 of from) {
      const a = nelderMead(cost, t0, stride === 1 ? step : fine), b = nelderMead(cost, a[1], fine);
      if (b[0] < BAD && (!best || b[0] < best.sse)) best = { sse: b[0], t: b[1], s, V, beta: qr(x.map(m.phi(b[1], s, c)), y).beta };
    }
  }
  if (!best) return { id: m.id, reason: 'fail' };
  const p = m.out(best.t, best.beta, best.s, c);
  if (!p.every(Number.isFinite) || (m.valid && !m.valid(p))) return { id: m.id, reason: 'fail' };
  const r = { id: m.id, ...statistics(m, p, data), flags: [] };
  if (!Number.isFinite(r.sse) || r.sse > best.sse * 1.001 + 1e-9 * r.sst) return { id: m.id, reason: 'fail' };
  const near = best.t.some((v, j) => { const [, a, b] = best.V[j], e = 1e-3 * (b - a); return v - a < e || b - v < e; });
  if (m.knot === 2) { if (p[2] >= c.hi - 1e-6 * c.L) r.flags.push('beyond'); }
  else if (near) r.flags.push('limit');
  if (r.df > 0 && !r.se) r.flags.push('singular');
  const ys = data.map(d => d[1]), a = Math.min(...ys), b = Math.max(...ys);
  for (let i = 0; i <= 400; i++) { const v = m.f(c.lo + c.L * i / 400, p); if (!Number.isFinite(v) || v > b + .35 * (b - a) || v < a - .35 * (b - a)) { if (n > 0 && Math.max(...r.pred) <= b + .3 * (b - a) && Math.min(...r.pred) >= a - .3 * (b - a)) r.flags.push('swing'); break; } }
  return r;
}

// Order by AICc. Models whose sum of squares coincides are the same curve written differently and share a place.
export function rank(results) {
  const ok = results.filter(r => !r.reason && r.aicc !== null).sort((a, b) => a.aicc - b.aicc || a.np - b.np), out = [];
  ok.forEach((r, i) => {
    const q = out[i - 1], same = q && q.np === r.np && Math.abs(q.sse - r.sse) <= 1e-6 * Math.max(r.sse, 1e-12 * r.sst);
    out.push({ ...r, place: same ? q.place : i + 1, delta: r.aicc - ok[0].aicc });
  });
  for (const r of out) r.twins = out.filter(q => q !== r && q.place === r.place).map(q => q.id);
  return { ranked: out, rest: results.filter(r => r.reason || r.aicc === null) };
}
export const fitAll = (data, done) => MODELS.map((m, i) => { const r = fit(m, data); done?.(i + 1, MODELS.length); return r; });
export { MODELS, BY_ID };
