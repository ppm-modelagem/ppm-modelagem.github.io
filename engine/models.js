// The 23 models of the PPM workbook. Parameters keep the workbook's order (columns H, I, J... of row 8).
//
// Every model is linear in some of its parameters. The fit searches only the others (theta) and solves the
// linear ones exactly at each step, so nobody has to guess starting values as Excel's Solver requires.
//   f(x, p)            the workbook's equation
//   vars(c)            for each theta: [grid, lowest, highest]; c describes the data (see context() in fit.js)
//   phi(t, s, c)(x)    columns that multiply the linear coefficients; what depends on theta alone is worked out once, before the points
//   out(t, b, s, c)    theta + linear coefficients -> the workbook's parameters
//   signs              variants of the curve (rising or falling rate...) searched separately
const { exp, log, max, min, cos, sin, sqrt, abs, hypot, atan2, PI } = Math;
const pow = Math.pow;

export const lin = (a, b, n) => Array.from({ length: n }, (_, i) => a + (b - a) * i / (n - 1));
const lg = (a, b, n) => lin(log(a), log(b), n);
const rate = (c, n) => [lg(.05 / c.L, 60 / c.L, n), log(1e-3 / c.L), log(1e3 / c.L)];
const place = (c, n, a = .5, b = .5) => [lin(c.lo - a * c.L, c.hi + b * c.L, n), c.lo - 3 * c.L, c.hi + 3 * c.L];
const free = (c, n, m) => [lin(-m / c.L, m / c.L, n), -200 / c.L, 200 / c.L];
const sig = u => 1 / (1 + exp(-u));
const nsH = u => u === 0 ? 1 : -Math.expm1(-u) / u;

// b is the Richards shape; at b = 1 the curve is the Gompertz one.
const rich = (x, b, c, d) => {
  const e = exp(-c * (x - d));
  if (abs(b - 1) < 1e-7) return exp(-e);
  const u = 1 + (b - 1) * e;
  return u <= 0 ? NaN : pow(u, 1 / (1 - b));
};

const powerX = { grid: [-3, -2, -1.5, -1, -.7, -.4, -.2, .2, .4, .7, 1, 1.5, 2, 3], lo: -12, hi: 12 };
const expo = { // y = A + B e^(-r (x - lo)); the same curve serves RNB 2, Orskov and Ducatti
  vars: c => [rate(c, 20)],
  phi: ([r], s, c) => { const k = -s * exp(r), lo = c.lo; return x => [1, exp(k * (x - lo))]; },
  coef: ([r], [A, B], s, c) => { const k = s * exp(r); return [A, B * exp(k * c.lo), k]; },
};

export const MODELS = [
  { id: 'bl', sheet: 'Broken Line', np: 3,
    f: (x, [H, I, J]) => x < J ? H + I * (J - x) : H,
    vars: c => [[lin(c.lo, c.hi, 60), c.lo, c.hi]],
    phi: ([j]) => x => [1, max(j - x, 0)],
    out: ([j], [a, b]) => [a, b, j] },
  { id: 'bq', sheet: 'Broken Quadratic', np: 3,
    f: (x, [H, I, J]) => x < J ? H + I * (J - x) ** 2 : H,
    vars: c => [[lin(c.lo, c.hi + c.L, 60), c.lo, c.hi + 10 * c.L]],
    phi: ([j]) => x => [1, max(j - x, 0) ** 2],
    out: ([j], [a, b]) => [a, b, j] },
  { id: 'sk', sheet: 'Saturation Kinetics', np: 4, minX: 0,
    f: (x, [H, I, J, K]) => { const u = pow(x, K); return (J * I + H * u) / (I + u); },
    vars: c => [[lg(max(c.lo, c.hi / 50), c.hi * 2, 10), log(c.hi / 1e3), log(c.hi * 1e3)], [lin(.5, 8, 10), .05, 40]],
    phi: ([a, k]) => { const A = exp(a); return x => { const u = pow(x / A, k); return u === Infinity ? [0, 1] : [1 / (1 + u), u / (1 + u)]; }; },
    out: ([a, k], [J, H]) => [H, exp(a * k), J, k] },
  { id: 'l3', sheet: 'Logistics, 3 Parameters', np: 3,
    f: (x, [H, I, J]) => H / (1 + (H / I - 1) * exp(-J * x)),
    signs: [[1, 1], [-1, 1], [1, -1]],
    vars: (c, s) => [s[0] < 0 ? [lin(c.lo - c.L, c.lo - .01 * c.L, 10), c.lo - 5 * c.L, c.lo] : place(c, 12), rate(c, 12)],
    phi: ([m, r], [q, j]) => { const k = -j * exp(r); return x => { const d = 1 + q * exp(k * (x - m)); return [d <= 0 ? NaN : 1 / d]; }; },
    out: ([m, r], [H], [q, j]) => { const k = j * exp(r); return [H, H / (1 + q * exp(k * m)), k]; } },
  { id: 'l4', sheet: 'Logistics, 4 Parameters', np: 4,
    f: (x, [H, I, J, K]) => { const e = exp(-K * x); return (H + (I * (1 + J) - H) * e) / (1 + J * e); },
    vars: c => [place(c, 12), rate(c, 12)],
    phi: ([m, r]) => { const k = exp(r); return x => [1, sig(k * (x - m))]; },
    out: ([m, r], [A, B]) => { const k = exp(r), J = exp(k * m); return [A + B, A + B / (1 + J), J, k]; } },
  { id: 'cm', sheet: 'Compartmental Model', np: 4, signs: [1, -1],
    f: (x, [a, b, c, d]) => a * exp(-b * x) * (1 - exp(-c * (x - d))),
    vars: c => [rate(c, 6), rate(c, 8), place(c, 9, .3, 0)],
    phi: ([b, k, d], s, c) => { const B = -s * exp(b), K = -exp(k), lo = c.lo; return x => [exp(B * (x - lo)) * -Math.expm1(K * (x - d))]; },
    out: ([b, k, d], [a], s, c) => { const B = s * exp(b); return [a * exp(B * c.lo), B, exp(k), d]; } },
  { id: 'nm', sheet: 'New Mathematical Model', np: 4, signs: [1, -1],
    f: (x, [a, b, c, d]) => a * exp(-b * x) / (1 + exp(-c * (x - d))),
    vars: c => [rate(c, 6), rate(c, 8), place(c, 9, .3, 0)],
    phi: ([b, k, d], s, c) => { const B = -s * exp(b), K = exp(k), lo = c.lo; return x => [exp(B * (x - lo)) * sig(K * (x - d))]; },
    out: ([b, k, d], [a], s, c) => { const B = s * exp(b); return [a * exp(B * c.lo), B, exp(k), d]; } },
  { id: 'r1', sheet: 'RNB, Model 1', np: 4,
    f: (x, [H, I, J, K]) => H + I / (1 + exp(J + K * x)),
    vars: c => [place(c, 12), rate(c, 12)],
    phi: ([m, r]) => { const k = exp(r); return x => [1, sig(k * (x - m))]; },
    // The range is kept positive so that the first parameter is the lower asymptote.
    out: ([m, r], [A, B]) => { const k = exp(r); return B >= 0 ? [A, B, k * m, -k] : [A + B, -B, -k * m, k]; } },
  { id: 'r2', sheet: 'RNB, Model 2', np: 3, signs: [1, -1], ...expo,
    f: (x, [H, I, J]) => H + I * (1 - exp(J * x)),
    out: (t, b, s, c) => { const [A, B, k] = expo.coef(t, b, s, c); return [A + B, -B, -k]; } },
  { id: 'gz', sheet: 'Gompertz', np: 3, signs: [1, -1],
    f: (x, [a, b, c]) => a * exp(-exp(-b * (x - c))),
    vars: c => [rate(c, 12), place(c, 12)],
    phi: ([r, d], s) => { const k = -s * exp(r); return x => [exp(-exp(k * (x - d)))]; },
    out: ([r, d], [a], s) => [a, s * exp(r), d] },
  { id: 'or', sheet: 'ORSKOV', np: 3, ...expo,
    f: (x, [a, b, c]) => a + b * (1 - exp(-c * x)),
    out: (t, b, s, c) => { const [A, B, k] = expo.coef(t, b, s, c); return [A + B, -B, k]; } },
  { id: 'du', sheet: 'Ducatti', np: 3, ...expo,
    f: (x, [H, I, J]) => I + (H - I) * exp(-J * x),
    out: (t, b, s, c) => { const [A, B, k] = expo.coef(t, b, s, c); return [A + B, A, k]; } },
  { id: 'd2', sheet: 'Ducatti (2)', np: 2,
    f: (x, [H, I]) => H * exp(I * x),
    vars: c => [free(c, 41, 10)],
    phi: ([k], s, c) => x => [exp(k * (x - c.lo))],
    out: ([k], [a], s, c) => [a * exp(-k * c.lo), k] },
  { id: 'ga', sheet: 'Gaussian', np: 3,
    f: (x, [H, I, J]) => H + (I - H) * (1 - exp(-J * x * x)),
    vars: c => { const q = max(c.lo ** 2, c.hi ** 2); return [[lg(.05 / q, 60 / q, 20), log(1e-3 / q), log(1e3 / q)]]; },
    phi: ([r]) => { const k = -exp(r); return x => [1, exp(k * x * x)]; },
    out: ([r], [A, B]) => [A + B, A, exp(r)] },
  { id: 'nt', sheet: 'NarushinTakma(NT2)', np: 6, signs: [1, -1],
    f: (x, [a, b, c, d, f, g]) => (a * x ** 3 + b * x * x + c * x + d) / (x * x + f * x + g),
    // Denominator written as (x - u)^2 +- w^2 and never allowed to reach zero inside the data.
    vars: c => [place(c, 12, 1, 1), [lg(.05 * c.L, 5 * c.L, 10), log(max(.02 * c.L, c.gap / 2)), log(50 * c.L)]],
    phi: ([u, w], s, c) => {
      const W = s * exp(2 * w), den = v => (v - u) ** 2 + W, mid = c.mid;
      if (s < 0) { const v = min(max(u, c.lo), c.hi); const q = [den(c.lo), den(c.hi), den(v)]; if (max(...q) >= 0 && min(...q) <= 0) return () => [NaN]; }
      return x => { const D = (x - u) ** 2 + W, z = x - mid; return [z ** 3 / D, z * z / D, z / D, 1 / D]; };
    },
    out: ([u, w], [a, b, k, d], s, { mid: m }) => [a, b - 3 * a * m, k - 2 * b * m + 3 * a * m * m, d - k * m + b * m * m - a * m ** 3, -2 * u, u * u + s * exp(2 * w)] },
  { id: 'ns', sheet: 'NelsonSiegel', np: 4, minX: 0,
    f: (x, [a, b, c, l]) => a + (b + c) * nsH(x / l) - c * exp(-x / l),
    vars: c => [[lg(c.hi / 100, c.hi * 3, 24), log(c.hi / 1e3), log(c.hi * 30)]],
    phi: ([l]) => { const L = exp(l); return x => { const u = x / L, h = nsH(u); return [1, h, h - exp(-u)]; }; },
    out: ([l], [a, b, c]) => [a, b, c, exp(l)] },
  { id: 'nss', sheet: 'NelsonSiegelSvensson', np: 6, minX: 0,
    f: (x, [a, b, c, d, l, m]) => { const h = nsH(x / l), k = nsH(x / m); return a + b * h + c * (h - exp(-x / l)) + d * (k - exp(-x / m)); },
    vars: c => { const v = [lg(c.hi / 100, c.hi * 3, 12), log(c.hi / 1e3), log(c.hi * 30)]; return [v, v]; },
    phi: ([l, m]) => { const L = exp(l), M = exp(m); return x => { const u = x / L, v = x / M, h = nsH(u), k = nsH(v); return [1, h, h - exp(-u), k - exp(-v)]; }; },
    out: ([l, m], b) => [...b, exp(l), exp(m)] },
  { id: 'os', sheet: 'Oscillatory Model', np: 4,
    f: (x, [A, b, w, l]) => A * exp(-b * x) * cos(w * x + l),
    // Above half a turn between neighbouring points the data can no longer tell one frequency from another.
    vars: c => { const top = PI / c.gap; return [free(c, 7, 3), [lg(min(.3 / c.L, top / 2), top, 40), log(.02 / c.L), log(top)]]; },
    phi: ([b, w], s, c) => { const W = exp(w), lo = c.lo; return x => { const e = exp(-b * (x - lo)), a = W * x; return [e * cos(a), e * sin(a)]; }; },
    out: ([b, w], [C, S], s, c) => [hypot(C, S) * exp(b * c.lo), b, exp(w), atan2(-S, C)] },
  { id: 'ri', sheet: 'Richards', np: 4, signs: [1, -1],
    f: (x, [a, b, c, d]) => a * rich(x, b, c, d),
    vars: c => [[[.01, .4, .8, 1.3, 2, 4], -20, 60], rate(c, 8), place(c, 9)],
    phi: ([b, r, d], s) => { const k = s * exp(r); return x => [rich(x, b, k, d)]; },
    out: ([b, r, d], [a], s) => [a, b, s * exp(r), d] },
  { id: 'r5', sheet: 'Richards5', np: 5, signs: [1, -1],
    f: (x, [a, b, c, d, f]) => b + a / pow(1 + f * exp(-c * (x - d)), 1 / f),
    vars: c => [rate(c, 8), place(c, 9), [lg(.05, 20, 6), log(1e-3), log(200)]],
    phi: ([r, d, f], s) => { const k = s * exp(r), F = exp(f); return x => [1, exp(-Math.log1p(exp(f - k * (x - d))) / F)]; },
    out: ([r, d, f], [b, a], s) => [a, b, s * exp(r), d, exp(f)] },
  { id: 'wb', sheet: 'Weibull', np: 4, minX: 0,
    f: (x, [a, b, c, d]) => a - (a - b) * exp(-pow(c * x, d)),
    vars: c => [[lg(c.hi / 20, c.hi * 2, 10), log(c.hi / 1e3), log(c.hi * 1e3)], [lin(.5, 8, 10), .05, 60]],
    phi: ([a, k]) => { const A = exp(a); return x => { const e = exp(-pow(x / A, k)); return [1 - e, e]; }; },
    out: ([a, k], [A, B]) => [A, B, exp(-a), k] },
  { id: 'h2', sheet: 'Huxley', np: 2, minX: 0,
    f: (x, [a, b]) => a * pow(x, b),
    vars: () => [[powerX.grid, powerX.lo, powerX.hi]],
    phi: ([b], s, c) => x => [pow(x / c.hi, b)],
    out: ([b], [a], s, c) => [a * pow(c.hi, -b), b] },
  { id: 'h3', sheet: 'Huxley Three-parameter', np: 3, minX: 0,
    f: (x, [y, a, b]) => y + a * pow(x, b),
    vars: () => [[powerX.grid, powerX.lo, powerX.hi]],
    phi: ([b], s, c) => x => [1, pow(x / c.hi, b)],
    out: ([b], [y, a], s, c) => [y, a * pow(c.hi, -b), b] },
];
export const BY_ID = Object.fromEntries(MODELS.map(m => [m.id, m]));
