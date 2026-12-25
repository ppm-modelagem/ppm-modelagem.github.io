// Test data, as in the sheet "Test Data Generator": x drawn evenly over the range, y = curve + even noise.
// `noise` is the full width of the noise band, in percent of the largest |y| of the curve over the range.
export function generate(f, lo, hi, n, noise, rnd = Math.random) {
  const top = Math.max(...Array.from({ length: 201 }, (_, i) => Math.abs(f(lo + (hi - lo) * i / 200))).filter(Number.isFinite)), r = v => Number(v.toPrecision(4));
  return Array.from({ length: n }, () => r(lo + (hi - lo) * rnd())).sort((a, b) => a - b).map(x => [x, r(f(x) + (rnd() - .5) * noise / 100 * top)]).filter(p => p.every(Number.isFinite));
}
