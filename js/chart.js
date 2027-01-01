export const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const r1 = v => Math.round(v * 10) / 10;
export function ticks(a, b, n) {
  const raw = (b - a) / n, p = 10 ** Math.floor(Math.log10(raw)), s = [1, 2, 2.5, 5, 10].find(m => m * p >= raw * .999) * p, out = [];
  for (let v = Math.ceil(a / s - 1e-9) * s; v <= b + s * 1e-9; v += s) out.push(+v.toPrecision(12));
  return out;
}
const range = (a, b, pad) => { const d = (b - a) || Math.abs(a) || 1; return [a - d * pad, b + d * pad]; };

export function scales(points, curves, W, H, m) {
  const xs = points.map(p => p[0]), ys = points.map(p => p[1]), lo = Math.min(...xs), hi = Math.max(...xs), a = Math.min(...ys), b = Math.max(...ys), room = (b - a) * .3;
  const N = 320, X = Array.from({ length: N + 1 }, (_, i) => lo + (hi - lo) * i / N);
  const seen = curves.flatMap(f => X.map(f)).filter(v => Number.isFinite(v) && v > a - room && v < b + room);
  const [x0, x1] = range(lo, hi, .03); let [y0, y1] = range(Math.min(a, ...seen), Math.max(b, ...seen), .05);
  if (a >= 0 && y0 < 0) y0 = 0; // no negative axis for quantities that never go below zero
  return { X, x0, x1, y0, y1, sx: v => m.l + (v - x0) / (x1 - x0) * (W - m.l - m.r), sy: v => H - m.b - (v - y0) / (y1 - y0) * (H - m.t - m.b) };
}
export function path(f, s) { // breaks the line where the curve leaves the plot by far
  let d = '', on = false;
  for (const x of s.X) { const y = f(x), ok = Number.isFinite(y) && Math.abs(y - (s.y0 + s.y1) / 2) < 3 * (s.y1 - s.y0); if (ok) d += (on ? 'L' : 'M') + r1(s.sx(x)) + ' ' + r1(s.sy(y)); on = ok; }
  return d;
}
// The author's felt pen: the curve as a ribbon whose width breathes slightly. Its centre is the exact curve.
function pen(f, s) {
  const P = s.X.map(x => [s.sx(x), s.sy(f(x))]).filter(p => Number.isFinite(p[1]) && Math.abs(p[1]) < 5000), n = P.length - 1, L = [], Q = [];
  P.forEach((p, i) => {
    const a = P[Math.max(0, i - 1)], b = P[Math.min(n, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, t = i / n;
    const w = 2.35 + .45 * Math.sin(t * 9 + .6) + .25 * Math.sin(t * 23) - 1.1 * Math.max(0, (t - .94) / .06);
    L.push(`${r1(p[0] - dy / l * w)} ${r1(p[1] + dx / l * w)}`); Q.push(`${r1(p[0] + dy / l * w)} ${r1(p[1] - dx / l * w)}`);
  });
  return `<path class="c-pen" d="M${L.join('L')}A2.3 2.3 0 0 0 ${Q.at(-1)}L${Q.reverse().join('L')}A2.4 2.4 0 0 0 ${L[0]}Z"/>`;
}
const axes = (s, W, H, m, o) => {
  const tx = ticks(s.x0, s.x1, Math.max(3, Math.round((W - m.l) / 95))), ty = ticks(s.y0, s.y1, o.ny || Math.max(3, Math.round(H / 75)));
  return ty.map(v => `<line class="c-grid" x1="${m.l}" x2="${W - m.r}" y1="${r1(s.sy(v))}" y2="${r1(s.sy(v))}"/><text class="c-text" text-anchor="end" x="${m.l - 9}" y="${r1(s.sy(v)) + 4.5}">${esc(o.num(v))}</text>`).join('')
    + tx.map(v => `<line class="c-axis" x1="${r1(s.sx(v))}" x2="${r1(s.sx(v))}" y1="${H - m.b}" y2="${H - m.b + 5}"/><text class="c-text" text-anchor="middle" x="${r1(s.sx(v))}" y="${H - m.b + 21}">${esc(o.num(v))}</text>`).join('')
    + `<line class="c-axis" x1="${m.l}" x2="${W - m.r}" y1="${H - m.b}" y2="${H - m.b}"/>`;
};
const marks = (list, s, W, H, m) => list.filter(q => q.x >= s.x0 && q.x <= s.x1).map(q => { const x = r1(s.sx(q.x)), end = x + 10 + 7.2 * q.label.length > W - m.r; return `<line class="c-ref" x1="${x}" x2="${x}" y1="${m.t}" y2="${H - m.b}"/><text class="c-text" x="${x + (end ? -6 : 6)}" text-anchor="${end ? 'end' : 'start'}" y="${H - m.b - 8}">${esc(q.label)}</text>`; }).join('');
// Bands around the curve: [{ lo, hi, kind }], functions of x. The part far outside the plot is cut at a fixed distance, so the area stays closed.
function ribbon(b, s) {
  const far = 3 * (s.y1 - s.y0), y = v => r1(s.sy(Math.max(s.y0 - far, Math.min(s.y1 + far, v)))), P = s.X.map(x => [r1(s.sx(x)), b.lo(x), b.hi(x)]).filter(p => Number.isFinite(p[1]) && Number.isFinite(p[2])); if (P.length < 2) return ['', ''];
  const up = P.map(p => `${p[0]} ${y(p[2])}`), down = P.map(p => `${p[0]} ${y(p[1])}`); return [`M${up.join('L')}L${down.slice().reverse().join('L')}Z`, `M${up.join('L')}M${down.join('L')}`];
}
const holes = (points, s, r) => points.map(p => `<circle class="c-out" cx="${r1(s.sx(p[0]))}" cy="${r1(s.sy(p[1]))}" r="${r}"/>`).join('');
const dots = (points, s, r = 5) => points.map(p => `<circle class="c-dot" cx="${r1(s.sx(p[0]))}" cy="${r1(s.sy(p[1]))}" r="${r}"/>`).join('');

// Projection (o.to): the curve is solid up to the end of the data and dashed after it; the goal is a horizontal line; o.dot, the curve at the target point.
const ahead = (o, s) => o.to === undefined ? '' : path(x => x >= o.end - (s.X[1] - s.X[0]) && x <= o.to ? o.main(x) : NaN, s), within = o => o.to === undefined ? o.main : x => x <= o.end ? o.main(x) : NaN;
const GOAL = '#0a7a4f';
// The name of the goal goes along its line, above or below it, in the first place clear of the curve, the points and the vertical lines. size: of the letters; keep: the box of the legend, [left, top, right, bottom].
function room(o, s, W, H, m, size, keep) {
  const y = s.sy(o.goal.y), w = .6 * size * o.goal.label.length, all = x => [o.main, ...o.cmp.map(c => c.f)].map(g => s.sy(g(x))), X = v => s.x0 + (v - m.l) / (W - m.r - m.l) * (s.x1 - s.x0), P = [...o.points, ...o.out, ...(o.dot ? [o.dot] : [])].map(p => [s.sx(p[0]), s.sy(p[1])]), V = o.refs.map(q => s.sx(q.x));
  const clear = (a, top, low) => { const b = a + w; if (top < m.t || low > H - m.b || (keep && a < keep[2] && b > keep[0] && top < keep[3] && low > keep[1]) || P.some(p => p[0] > a - 8 && p[0] < b + 8 && p[1] > top - 8 && p[1] < low + 8) || V.some(v => v > a - 5 && v < b + 5)) return false;
    let was = null; for (let v = a - 4; v <= b + 4; v += 3) { const now = all(X(v)); if (now.some((z, i) => Number.isFinite(z) && Math.min(z, was?.[i] ?? z) < low + 4 && Math.max(z, was?.[i] ?? z) > top - 4)) return false; was = now; } return true; };
  for (let a = m.l + 8; a + w <= W - m.r - 4; a += 8) for (const base of [y - 7, y + size + 4]) if (clear(a, base - .8 * size, base + .2 * size)) return [a, base];
  return [m.l + 8, y - 7];
}
const target = (o, s, W, H, m, size, text, keep) => { if (!o.goal || o.goal.y < s.y0 || o.goal.y > s.y1) return ''; const [x, y] = room(o, s, W, H, m, size, keep); return `<path d="M${m.l} ${r1(s.sy(o.goal.y))}H${W - m.r}" fill="none" stroke="${GOAL}" stroke-width="1.8" stroke-dasharray="2 4"/><text ${text} fill="${GOAL}" x="${r1(x)}" y="${r1(y)}">${esc(o.goal.label)}</text>`; };
const spot = (o, s) => o.dot ? `<circle cx="${r1(s.sx(o.dot[0]))}" cy="${r1(s.sy(o.dot[1]))}" r="5.5" fill="#fff" stroke="#2f74b5" stroke-width="2.5"/>` : '';

export function mainChart(o) { // o: points, out (left out of the fit), bands, main, others [{id, f}], cmp [{f, color, dash}], refs [{x, label}], xName, yName, num, W, H, label
  const { W, H } = o, m = { l: 66, r: 16, t: 30, b: 52 }, s = scales([...o.points, ...o.out, ...(o.frame ?? [])], [o.main, ...o.cmp.map(c => c.f), ...o.bands.flatMap(b => [b.lo, b.hi])], W, H, m);
  const ref = marks(o.refs, s, W, H, m);
  return { s, m, svg: `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.label)}"><defs><clipPath id="area"><rect x="${m.l}" y="${m.t - 8}" width="${W - m.l - m.r}" height="${H - m.t - m.b + 8}"/></clipPath></defs>${axes(s, W, H, m, o)}
    <text class="c-name" x="${m.l}" y="14">${esc(o.yName)}</text><text class="c-name" text-anchor="end" x="${W - m.r}" y="${H - 6}">${esc(o.xName)}</text>
    <g clip-path="url(#area)">${o.bands.map(b => { const [a, l] = ribbon(b, s); return `<path class="c-band ${b.kind}" d="${a}"/>${b.kind === 'pi' ? `<path class="c-edge" d="${l}"/>` : ''}`; }).join('')}${o.others.map(c => `<path class="c-faint" data-id="${c.id}" d="${path(c.f, s)}"/>`).join('')}${ref}${o.cmp.map(c => `<path d="${path(c.f, s)}" fill="none" stroke="${c.color}" stroke-width="2.5" stroke-dasharray="${c.dash}" stroke-linecap="round"/>`).join('')}${pen(within(o), s)}${o.to === undefined ? '' : `<path class="c-ahead" d="${ahead(o, s)}"/>`}</g>${target(o, s, W, H, m, 13, 'class="c-goal"')}
    ${spot(o, s)}${dots(o.points, s, o.points.length > 150 ? 3 : 5)}${holes(o.out, s, 5)}<g class="cross"></g><rect class="c-hit" x="${m.l}" y="${m.t}" width="${W - m.l - m.r}" height="${H - m.t - m.b}"/></svg>` };
}
export function residChart(o) {
  const { W, H } = o, m = { l: 66, r: 16, t: 14, b: 30 }, s = scales(o.points, [], W, H, m), M = Math.max(...o.points.map(p => Math.abs(p[1]))) * 1.12 || 1;
  s.y0 = -M; s.y1 = M; s.sy = v => H - m.b - (v + M) / (2 * M) * (H - m.t - m.b); const z = r1(s.sy(0));
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.label)}">${axes(s, W, H, m, { ...o, ny: 5 })}<line class="c-axis" x1="${m.l}" x2="${W - m.r}" y1="${z}" y2="${z}"/>${o.points.map(p => `<line class="c-cross" x1="${r1(s.sx(p[0]))}" x2="${r1(s.sx(p[0]))}" y1="${z}" y2="${r1(s.sy(p[1]))}"/>`).join('')}${dots(o.points, s, 4)}</svg>`;
}
const TINT = { ci: '#c3d9ee', pi: '#eef4fa', pj: '#dcebd9' };
// Chart for a paper: black on white, thin uniform lines, Arial, no grid.
export function paperChart(o) {
  const W = 800, H = 560, m = { l: 88, r: 24, t: 24, b: 70 }, s = scales([...o.points, ...o.out, ...(o.frame ?? [])], [o.main, ...o.cmp.map(c => c.f), ...o.bands.flatMap(b => [b.lo, b.hi])], W, H, m), F = 'font-family="Arial, Helvetica, sans-serif"';
  const tx = ticks(s.x0, s.x1, 7), ty = ticks(s.y0, s.y1, 6), L = [{ n: o.name, c: '#2f74b5', d: '' }, ...(o.line ? [{ n: o.line, c: '#2f74b5', d: '9 7' }] : []), ...o.cmp.map(c => ({ n: c.name, c: c.color, d: c.dash })), ...o.bands.map(b => ({ n: b.name, b: b.kind }))];
  // The legend goes in the corner with the fewest points and the least curve under it; top left when they are equal.
  const lw = L.length > 1 ? 70 + 8.6 * Math.max(...L.map(l => String(l.n).length)) : 0, lh = L.length > 1 ? 25 * L.length + 4 : 0, under = ([a, b]) => { const hit = (x, y) => x > a - 6 && x < a + lw + 6 && y > b - 6 && y < b + lh + 6; let n = o.points.concat(o.out, o.dot ? [o.dot] : []).filter(q => hit(s.sx(q[0]), s.sy(q[1]))).length * 5 + o.refs.filter(q => s.sx(q.x) > a && s.sx(q.x) < a + lw).length * 5; if (o.goal && s.sy(o.goal.y) > b - 6 && s.sy(o.goal.y) < b + lh + 6) n += 20; for (const x of s.X) for (const f of [o.main, ...o.cmp.map(c => c.f)]) if (hit(s.sx(x), s.sy(f(x)))) n++; return n; };
  const [lx, ly] = [[m.l + 18, m.t + 4], [W - m.r - lw - 6, m.t + 4], [W - m.r - lw - 6, H - m.b - lh - 8], [m.l + 18, H - m.b - lh - 8]].map(c => [c, under(c)]).reduce((a, b) => b[1] < a[1] ? b : a)[0];
  const band = o.bands.map(b => { const [a, l] = ribbon(b, s); return `<g clip-path="url(#p)"><path d="${a}" fill="${TINT[b.kind]}"/>${b.kind === 'pi' ? `<path d="${l}" fill="none" stroke="#6f9cc6" stroke-width="1.2" stroke-dasharray="5 4"/>` : ''}</g>`; }).join('');
  const line = (f, c, d) => `<path d="${path(f, s)}" fill="none" stroke="${c}" stroke-width="2.4" stroke-dasharray="${d}" clip-path="url(#p)"/>`, y0 = H - m.b;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs><clipPath id="p"><rect x="${m.l}" y="${m.t}" width="${W - m.l - m.r}" height="${H - m.t - m.b}"/></clipPath></defs><rect width="${W}" height="${H}" fill="#fff"/>${band}
<g stroke="#000" stroke-width="1.3"><path d="M${m.l} ${m.t}V${y0}H${W - m.r}" fill="none"/>${ty.map(v => `<path d="M${m.l} ${r1(s.sy(v))}h-6"/>`).join('')}${tx.map(v => `<path d="M${r1(s.sx(v))} ${y0}v6"/>`).join('')}</g>
<g ${F} font-size="17" fill="#000">${ty.map(v => `<text text-anchor="end" x="${m.l - 11}" y="${r1(s.sy(v)) + 6}">${esc(o.num(v))}</text>`).join('')}${tx.map(v => `<text text-anchor="middle" x="${r1(s.sx(v))}" y="${y0 + 25}">${esc(o.num(v))}</text>`).join('')}
<text text-anchor="middle" font-size="19" x="${(m.l + W - m.r) / 2}" y="${H - 14}">${esc(o.xName)}</text><text text-anchor="middle" font-size="19" transform="translate(24 ${(m.t + y0) / 2}) rotate(-90)">${esc(o.yName)}</text>${L.length > 1 ? L.map((l, i) => `${l.b ? `<rect x="${lx}" y="${ly + 3 + i * 25}" width="34" height="14" fill="${TINT[l.b]}"${l.b === 'pi' ? ' stroke="#6f9cc6" stroke-dasharray="5 4"' : ''}/>` : `<path d="M${lx} ${ly + 10 + i * 25}h34" stroke="${l.c}" stroke-width="2.4" stroke-dasharray="${l.d}"/>`}<text x="${lx + 44}" y="${ly + 16 + i * 25}">${esc(l.n)}</text>`).join('') : ''}</g>
${o.cmp.map(c => line(c.f, c.color, c.dash)).join('')}${line(within(o), '#2f74b5', '')}${o.to === undefined ? '' : `<path d="${ahead(o, s)}" fill="none" stroke="#2f74b5" stroke-width="2.4" stroke-dasharray="9 7" clip-path="url(#p)"/>${target(o, s, W, H, m, 16, `${F} font-size="16"`, [lx - 10, ly - 10, lx + lw, ly + lh])}${o.refs.map(q => `<path d="M${r1(s.sx(q.x))} ${m.t}V${y0}" stroke="#7a8794" stroke-width="1.2"/>`).join('')}${spot(o, s)}`}${o.points.map(p => `<circle cx="${r1(s.sx(p[0]))}" cy="${r1(s.sy(p[1]))}" r="4.5" fill="#000" stroke="#fff"/>`).join('')}${o.out.map(p => `<circle cx="${r1(s.sx(p[0]))}" cy="${r1(s.sy(p[1]))}" r="4.5" fill="#fff" stroke="#000" stroke-width="1.3"/>`).join('')}</svg>`;
}

// One quantity along x (growth analysis). The left and right margins are those of the main chart, so the charts line up.
const line = (P, s) => { let d = '', on = false; const far = 3 * (s.y1 - s.y0); for (const [x, y] of P) { const ok = Number.isFinite(y) && Math.abs(y - (s.y0 + s.y1) / 2) < far; if (ok) d += (on ? 'L' : 'M') + r1(s.sx(x)) + ' ' + r1(s.sy(y)); on = ok; } return d; };
function plane(o, W, H, m) { // o: main [[x, y]], cmp [{P}], trim: leave out the most extreme 2% at each end
  const ys = o.main.map(p => p[1]).filter(Number.isFinite).sort((a, b) => a - b), k = o.trim ? Math.floor(ys.length * .02) : 0, more = o.trim ? [] : o.cmp.flatMap(c => c.P.map(p => p[1])).filter(Number.isFinite), room = (ys.at(-1) - ys[0]) * .5;
  const seen = [ys[k], ys[ys.length - 1 - k], ...more.filter(v => v > ys[0] - room && v < ys.at(-1) + room)];
  const [x0, x1] = range(o.lo, o.hi, .03), [y0, y1] = range(Math.min(0, ...seen), Math.max(0, ...seen), .07);
  return { x0, x1, y0, y1, sx: v => m.l + (v - x0) / (x1 - x0) * (W - m.l - m.r), sy: v => H - m.b - (v - y0) / (y1 - y0) * (H - m.t - m.b) };
}
export function lineChart(o) { // also id, refs, num, label, W, H
  const { W, H } = o, m = { l: 66, r: 16, t: o.refs.length ? 22 : 10, b: 28 }, s = plane(o, W, H, m), z = r1(s.sy(0));
  return { s, m, svg: `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.label)}"><defs><clipPath id="clip-${o.id}"><rect x="${m.l}" y="${m.t}" width="${W - m.l - m.r}" height="${H - m.t - m.b}"/></clipPath></defs>${axes(s, W, H, m, { ...o, ny: 4 })}<line class="c-axis" x1="${m.l}" x2="${W - m.r}" y1="${z}" y2="${z}"/>${o.refs.map(q => { const x = r1(s.sx(q.x)); return `<line class="c-ref" x1="${x}" x2="${x}" y1="${m.t}" y2="${H - m.b}"/><text class="c-text" text-anchor="middle" x="${x}" y="${m.t - 7}">${esc(q.label)}</text>`; }).join('')}
    <g clip-path="url(#clip-${o.id})" fill="none" stroke-linecap="round" stroke-linejoin="round">${o.cmp.map(c => `<path d="${line(c.P, s)}" stroke="${c.color}" stroke-width="2.5" stroke-dasharray="${c.dash}"/>`).join('')}<path class="c-line" d="${line(o.main, s)}"/></g><g class="cross"></g><rect class="c-hit" x="${m.l}" y="${m.t}" width="${W - m.l - m.r}" height="${H - m.t - m.b}"/></svg>` };
}
// The same quantities for a paper: panels one above the other on a shared x axis.
export function paperPanels(o) { // o: panels [{main, cmp, name}], lo, hi, refs, xName, name, num
  const W = 800, h = 290, H = h * o.panels.length + 50, m = { l: 104, r: 24, t: 30, b: 14 }, F = 'font-family="Arial, Helvetica, sans-serif"', leg = [{ name: o.name, color: '#2f74b5', dash: '' }, ...o.panels[0].cmp];
  const body = o.panels.map((p, i) => {
    const s = plane({ ...p, lo: o.lo, hi: o.hi }, W, h, m), y0 = h - m.b, last = i === o.panels.length - 1, X = ticks(s.x0, s.x1, 7), Y = ticks(s.y0, s.y1, 4), row = (P, c, d) => `<path d="${line(P, s)}" fill="none" stroke="${c}" stroke-width="2.4" stroke-dasharray="${d}" clip-path="url(#q${i})"/>`;
    return `<g transform="translate(0 ${i * h})"><defs><clipPath id="q${i}"><rect x="${m.l}" y="${m.t}" width="${W - m.l - m.r}" height="${h - m.t - m.b}"/></clipPath></defs><g stroke="#000" stroke-width="1.3" fill="none"><path d="M${m.l} ${m.t}V${y0}H${W - m.r}"/><path d="M${m.l} ${r1(s.sy(0))}H${W - m.r}" stroke-width=".7"/>${Y.map(v => `<path d="M${m.l} ${r1(s.sy(v))}h-6"/>`).join('')}${X.map(v => `<path d="M${r1(s.sx(v))} ${y0}v6"/>`).join('')}${o.refs.map(q => `<path d="M${r1(s.sx(q.x))} ${m.t}V${y0}" stroke-width=".9" stroke-dasharray="5 4"/>`).join('')}</g>
<g ${F} font-size="16" fill="#000">${Y.map(v => `<text text-anchor="end" x="${m.l - 11}" y="${r1(s.sy(v)) + 6}">${esc(o.num(v))}</text>`).join('')}${last ? X.map(v => `<text text-anchor="middle" x="${r1(s.sx(v))}" y="${y0 + 24}">${esc(o.num(v))}</text>`).join('') : ''}${i ? '' : o.refs.map(q => `<text text-anchor="middle" font-size="14" x="${r1(s.sx(q.x))}" y="${m.t - 6}">${esc(q.label)}</text>`).join('')}<text text-anchor="middle" font-size="17" transform="translate(20 ${(m.t + y0) / 2}) rotate(-90)">${esc(p.name)}</text></g>${p.cmp.map(c => row(c.P, c.color, c.dash)).join('')}${row(p.main, '#2f74b5', '')}</g>`;
  }).join('');
  const key = leg.length > 1 ? leg.map((l, i) => `<path d="M${W - 250} ${m.t + 14 + i * 22}h30" fill="none" stroke="${l.color}" stroke-width="2.4" stroke-dasharray="${l.dash}"/><text ${F} font-size="14" x="${W - 212}" y="${m.t + 19 + i * 22}">${esc(l.name)}</text>`).join('') : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="${W}" height="${H}" fill="#fff"/>${body}${key}<text ${F} text-anchor="middle" font-size="18" x="${(m.l + W - m.r) / 2}" y="${H - 12}">${esc(o.xName)}</text></svg>`;
}
// Change by period. Above, a bar for each period, as wide as it: the mean change in y, lighter beyond the data. Below, on the same x axis and with its own scale, the relative rate.
// o: bars [{ a, b, v, out }], rel [[x, y or null]], lo, hi, names [above, below], xName, num, pct, label, top: the value written at the largest bar, W, H. paper: the file to download.
export function rateChart(o, paper = false) {
  const { W, H } = o, F = `font-family="${paper ? 'Arial, Helvetica, sans-serif' : 'Libre Franklin, Segoe UI, sans-serif'}"`, fs = paper ? 16 : 13, ink = paper ? '#000' : '#15202b', soft = paper ? '#000' : '#465564', rule = '#e3e7eb', right = W - 18, foot = paper ? 62 : 48, head = fs + 16, R = o.rel.filter(p => p[1] !== null), two = R.length > 1;
  const lower = head + 12, free = H - foot - head - (two ? lower : 0), h1 = Math.round(free * (two ? .6 : 1)), yA = head + h1, yB = yA + lower, yC = two ? H - foot : yA, [x0, x1] = range(o.lo, o.hi, .01), V = o.bars.map(q => q.v);
  const [a0, a1] = [Math.min(0, ...V), Math.max(0, ...V)], pad = (a1 - a0 || 1) * .1, y0 = a0 < 0 ? a0 - pad * 1.4 : 0, y1 = a1 > 0 ? a1 + pad * 1.4 : 0, L = R.map(p => p[1]), [b0, b1] = two ? [Math.min(0, ...L) * 1.08, Math.max(0, ...L) * 1.08 || 1] : [0, 1];
  const Y = ticks(y0, y1, Math.max(4, Math.round(h1 / 42))), Z = ticks(b0, b1, 3), left = Math.max(paper ? 70 : 56, 20 + Math.max(...Y.map(v => o.num(v).length), ...(two ? Z.map(v => o.pct(v).length) : [])) * fs * .58), sx = v => left + (v - x0) / (x1 - x0) * (right - left), sy = v => yA - (v - y0) / (y1 - y0) * h1, sz = v => yC - (v - b0) / (b1 - b0) * (yC - yB);
  const T = (x, y, t, a = 'middle', more = '') => `<text ${F} font-size="${fs}" fill="${soft}" text-anchor="${a}" x="${r1(x)}" y="${r1(y)}" ${more}>${esc(t)}</text>`, grid = (L, f, n) => L.map(v => `<path d="M${left} ${r1(f(v))}H${right}" stroke="${rule}"/>${T(left - 9, f(v) + fs * .35, n(v), 'end')}`).join(''), name = (t, y) => T(left, y, t, 'start', `font-weight="600" style="fill:${ink}"`);
  const best = o.bars.reduce((a, q) => Math.abs(q.v) > Math.abs(a.v) ? q : a, o.bars[0]), bar = q => {
    const u = sx(q.a), v = sx(q.b), g = v - u > 7 ? 1 : v - u > 3 ? .5 : 0, w = Math.max(.6, v - u - 2 * g), z = sy(0), e = sy(q.v), r = Math.min(4, w / 2, Math.abs(z - e)), k = q.v < 0 ? 1 : -1, l = u + g;
    return `<path d="M${r1(l)} ${r1(z)}V${r1(e - k * r)}Q${r1(l)} ${r1(e)} ${r1(l + r)} ${r1(e)}H${r1(l + w - r)}Q${r1(l + w)} ${r1(e)} ${r1(l + w)} ${r1(e - k * r)}V${r1(z)}Z" fill="#2f74b5"${q.out ? ' fill-opacity=".4"' : ''}/>`;
  };
  let d = '', on = false; for (const [x, y] of o.rel) { if (y !== null) d += `${on ? 'L' : 'M'}${r1(sx(x))} ${r1(sz(y))}`; on = y !== null; }
  const X = ticks(x0, x1, Math.max(3, Math.round((W - left) / 95))).filter(v => v >= x0 && v <= x1);
  return { sx, left, right, top: head, yA, yC, x0, x1, svg: `<svg ${paper ? `xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" ` : ''}viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.label)}">${paper ? `<rect width="${W}" height="${H}" fill="#fff"/>` : ''}${name(o.names[0], fs + 1)}${grid(Y, sy, o.num)}<g class="hot"></g>${o.bars.map(bar).join('')}<path d="M${left} ${r1(sy(0))}H${right}" stroke="${ink}"/>${best?.v ? T(Math.max(left + o.top.length * fs * .3, Math.min(right - o.top.length * fs * .3, sx((best.a + best.b) / 2))), sy(best.v) + (best.v > 0 ? -6 : fs + 4), o.top, 'middle', `font-weight="600" style="fill:${ink}"`) : ''}
    ${two ? `${name(o.names[1], yA + fs + 15)}${grid(Z, sz, o.pct)}<path d="M${left} ${r1(sz(0))}H${right}" stroke="${ink}"/><path d="${d}" fill="none" stroke="#2f74b5" stroke-width="2.25" stroke-linejoin="round" stroke-linecap="round"/>` : ''}${X.map(v => `<path d="M${r1(sx(v))} ${yC}v5" stroke="${ink}"/>${T(sx(v), yC + fs + 8, o.num(v))}`).join('')}${T(right, H - 6, o.xName, 'end', `font-weight="600" style="fill:${ink}"`)}<g class="cross"></g>${paper ? '' : `<rect class="c-hit" x="${left}" y="${head}" width="${right - left}" height="${yC - head}"/>`}</svg>` };
}
