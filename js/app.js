import { BY_ID, MODELS, USES } from '../engine/models.js';
import { rank, context } from '../engine/fit.js';
import { valueAt, extreme, whereIs, reach, schedule, speed, stepFor } from '../engine/calc.js';
import { projector, goal, sound, bigger } from '../engine/project.js';
import { slips, suspects, gaps, dates, serials, dateOf } from '../engine/check.js';
import { PROJ, CHECK, projPart, drawProj, projSheet } from './projview.js';
import { growth } from '../engine/growth.js';
import { pairs } from '../engine/versus.js';
import { generate } from '../engine/generate.js';
import { TEXT, UI, LANGS, GROW } from './text.js';
import { EXAMPLES } from './examples.js';
import { mainChart, residChart, paperChart, esc } from './chart.js';
import { RATE, ratePart, drawRate, rateSheet, ratePaper, within, several } from './rateview.js';
import { growthPart, forcePart, drawGrowth, growthRows, paperGrowth, refs } from './growthview.js';
import { mathml } from './mathml.js';
import { number as parse, rewrite, pasted, cells } from './parse.js';

const $ = s => document.querySelector(s), MAX = 1000, MIN = 5, KEY = 'ppm-data';
const CMP = [{ color: '#d9601a', dash: '9 6' }, { color: '#12a07a', dash: '2 6' }];
const S = { lang: 'pt', rows: [], x: '', y: '', sel: null, cmp: [], res: null, points: [], state: 'empty', done: 0, bad: 0, over: false, view: 'fit', force: 'growth', gen: null, out: [], use: 'all', final: null, all: [], band: { ci: false, pi: false }, calc: { x: '', y: '', part: '95', base: 'max', step: '' }, day0: null, proj: { at: '', aim: '' }, fitted: null };
// S.day0: the date of x = 0, as Excel counts it, when the dates were converted; S.proj: the target point and the goal typed; S.fitted: the points S.all was fitted to
// S.final: the curve the person chose as the final one, before or after the fit; null: the best by AICc. S.sel is the one on the screen
// S.points: the points of the fit; S.out: those left out of it, each [x, y, row]
const t = () => UI[S.lang], li = () => LANGS.indexOf(S.lang), name = id => TEXT[id].n[li()];
const axis = k => S[k].trim() || k, locale = () => ({ pt: 'pt-BR', en: 'en-US', es: 'es' })[S.lang];

const formats = {}, format = (k, o) => formats[locale() + k] ??= new Intl.NumberFormat(locale(), o); // building a number format is slow and the tables show thousands of numbers: keep each one
function fmt(v, d = 4) { // d significant digits; very large or small numbers in powers of ten
  if (v === null || v === undefined || !Number.isFinite(v)) return '';
  const a = Math.abs(v);
  if (a && (a < 1e-3 || a >= 1e7)) { const [m, e] = v.toExponential(d - 1).split('e'); return `${format('f' + (d - 1), { maximumFractionDigits: d - 1 }).format(Number(m))} × 10<sup>${Number(e)}</sup>`.replace(/-/g, '−'); }
  const n = a >= 1e4 ? 0 : 1; return (a >= 10 ** (d - 1) ? format('f' + n, { maximumFractionDigits: n }) : format('s' + d, { maximumSignificantDigits: d })).format(v).replace('-', '−');
}
const fixed = (v, n) => v === null ? '' : format('n' + n, { minimumFractionDigits: n, maximumFractionDigits: n }).format(v).replace('-', '−');
const tick = v => Math.abs(v) >= 1e7 || (v && Math.abs(v) < 1e-4) ? v.toExponential().replace('e+', 'e').replace('.', S.lang === 'en' ? '.' : ',').replace(/-/g, '−') : format('f8', { maximumFractionDigits: 8 }).format(v).replace('-', '−');
const pval = p => p < 1e-4 ? '< ' + (.0001).toLocaleString(locale(), { maximumFractionDigits: 4 }) : fixed(p, 4);
const r2 = v => fixed(v, v > .999 ? 6 : 4); // near 1, four decimals would hide the differences
const en = () => S.lang === 'en', number = s => parse(s, en());
const cellText = v => String(v).replace('.', S.lang === 'en' ? '.' : ',');

/* data table */
const rowHTML = (r, i) => `<tr${r.off ? ' class="off"' : ''}><th scope="row"><button type="button" tabindex="-1" data-off="${i}" aria-pressed="${!!r.off}" aria-label="${esc(t().offrow(i + 1))}">${i + 1}</button></th>${[0, 1].map(j => `<td><input inputmode="decimal" autocomplete="off" data-r="${i}" data-c="${j}" aria-label="${esc(axis(j ? 'y' : 'x'))}, ${t().row} ${i + 1}" value="${esc(r[j])}"${r[j].trim() && Number.isNaN(number(r[j])) ? ' aria-invalid="true"' : ''}${live() ? ' readonly' : ''}></td>`).join('')}</tr>`;
function drawRows() {
  while (S.rows.length < 12 || (S.rows.length < MAX && S.rows.at(-1).some(c => c.trim()))) S.rows.push(['', '']);
  $('#rows').innerHTML = S.rows.map(rowHTML).join('');
}
function read() {
  S.points = []; S.out = []; S.bad = 0;
  for (const [i, r] of S.rows.entries()) { const [a, b] = r.map(number); if (Number.isFinite(a) && Number.isFinite(b)) (r.off ? S.out : S.points).push([a, b, i]); else if (r.some(c => c.trim())) S.bad++; }
}
function count() {
  $('#count').innerHTML = `<b>${t().count(S.points.length)}</b>${S.bad ? ' ' + t().badcells(S.bad) : ''}${S.over ? ' ' + t().over : ''}${S.out.length ? ` ${t().outn(S.out.length)} <button type="button" class="link" id="keepall">${t().all}</button>` : ''}`; drawCheck();
}
// What the check of the data found (engine/check.js). Nothing is changed here. The points far from the curve only when the fit belongs to the points on the page.
let found = [];
function inspect() {
  const C = CHECK[S.lang], X = S.rows.map(r => r[0].trim()).filter(Boolean), out = [], when = v => new Intl.DateTimeFormat(locale(), { timeZone: 'UTC' }).format(dateOf(v)), nums = X.map(number), told = new Set(), times = f => tick(f >= 1 ? f : Math.round(1 / f)), P = S.points;
  if (X.length > 2 && dates(X, en())) out.push({ text: C.dates, days: true }); else if (serials(nums)) out.push({ text: C.serials(when(Math.min(...nums)), when(Math.max(...nums))), days: true });
  for (const q of slips(P)) { const i = P[q.i][2]; told.add(i); out.push({ text: C.slip(C.line(i + 1), esc(S.rows[i][1].trim()), times(q.by), q.by > 1), row: i }); }
  // not while a value looks 10 or 1000 times too large: it bends the curve, and good points would seem wrong
  if (!told.size && S.state === 'ok' && S.fitted === P) for (const q of suspects(rank(S.all).ranked, P)) { const i = P[q.i][2]; if (!told.has(i)) out.push({ text: C.stray(C.line(i + 1), esc(S.rows[i][1].trim()), fmt(Math.abs(q.e), 3), q.e > 0), row: i }); }
  for (const g of gaps([...P, ...S.out])) out.push({ text: C.gap(esc(axis('x')), fmt(g.a), fmt(g.b)) });
  return out;
}
const FEW = 6;
function drawCheck() {
  found = S.rows.filter(r => r[0].trim()).length > 2 ? inspect() : []; const C = CHECK[S.lang];
  $('#check').innerHTML = found.length ? `<h3>${C.h}</h3><ul>${found.slice(0, FEW).map(q => `<li>${q.text}${q.days ? ` <button type="button" class="link" data-days="1">${C.days}</button>` : ''}${q.row === undefined ? '' : ` <span><button type="button" class="link" data-see="${q.row}">${C.see}</button> <button type="button" class="link" data-out="${q.row}">${C.out}</button></span>`}</li>`).join('')}</ul>${found.length > FEW ? `<p>${C.more(found.length - FEW)}</p>` : ''}` : S.state === 'ok' && S.fitted === S.points ? `<p>${C.ok}</p>` : '';
}
const day = x => new Intl.DateTimeFormat(locale(), { timeZone: 'UTC', day: '2-digit', month: '2-digit', year: 'numeric' }).format(dateOf(S.day0 + x));
const snap = () => [S.rows.map(r => Object.assign(r.slice(), { off: r.off })), S.x, S.y, S.gen, extras()];
function toDays() { // the dates of x become days since the first one; the date itself is kept, for the projection
  const I = S.rows.flatMap((r, i) => r[0].trim() ? [i] : []), X = I.map(i => S.rows[i][0]), D = dates(X, en()) ?? X.map(number); if (!D.every(Number.isFinite)) return;
  const old = snap(), first = Math.min(...D), C = CHECK[S.lang]; I.forEach((i, k) => { S.rows[i][0] = cellText(+(D[k] - first).toFixed(6)); }); S.day0 = Math.floor(first);
  if (/^(x|data|datas|date|dates|fecha|fechas|dia|day|d[ií]a)?$/i.test(S.x.trim())) { S.x = C.dayname; $('#xname').value = S.x; names(); } S.sel = null; S.cmp = []; S.proj.at = ''; if (live()) { feed.days = true; keepFeed(); } drawRows(); changed(0); undo = live() ? null : old; toast(live() ? C.converted(day(0)).replace(/ Ctrl.*/, '') : C.converted(day(0)), 5000);
}
const extras = () => { const e = { ...(S.day0 !== null && { o: S.day0 }), ...(S.proj.at && { a: S.proj.at }), ...(S.proj.aim && { m: S.proj.aim }) }; return Object.keys(e).length ? e : undefined; };
function restore(e) { const text = v => typeof v === 'string' ? v.slice(0, 16) : ''; S.day0 = Number.isFinite(e?.o) ? e.o : null; S.proj = { at: text(e?.a), aim: text(e?.m) }; }
// leaves a point out of the fit, or brings it back; the data stay in the table
function toggle(i, off = !S.rows[i].off) {
  if (!S.rows[i].some(c => c.trim())) return; S.rows[i].off = off; undo = null;
  const tr = $('#rows').rows[i]; tr.classList.toggle('off', off); tr.querySelector('button').setAttribute('aria-pressed', off); changed(0);
}
const kept = () => { const rows = S.rows.filter(r => r.some(c => c.trim())); return { rows, o: rows.flatMap((r, i) => r.off ? [i] : []) }; };
let timer, source = null;
function changed(delay = 200) {
  read(); count(); clearTimeout(timer); keep();
  timer = setTimeout(run, delay);
}
function keep() { try { localStorage.setItem(KEY, JSON.stringify({ l: S.lang, x: S.x, y: S.y, g: S.gen, u: S.use, f: S.final ?? undefined, e: extras(), ...kept() })); } catch { /* private mode: the data stay on the page only */ } }
function load(rows, x = '', y = '', g = null, more = undefined) {
  if (live()) unlink(true); // other data take the place of those of the link
  restore(more);
  S.gen = TEXT[g] ? g : null; source = null; $('#ungen').hidden = true;
  S.over = rows.length > MAX; S.rows = rows.slice(0, MAX).map(r => Object.assign([String(r[0] ?? ''), String(r[1] ?? '')], { off: !!r.off })); S.x = x; S.y = y; S.sel = null; S.cmp = [];
  $('#xname').value = x; $('#yname').value = y; names(); drawRows(); changed(0);
}

// the names of the axes at the top of the table: smaller letters when they do not fit, and the whole name on hover
const names = () => { const both = [$('#xname'), $('#yname')], as = c => both.forEach(e => { e.className = c; e.title = e.value; }); as(''); for (const c of ['long', 'longer']) if (both.some(e => e.scrollWidth > e.clientWidth)) as(c); };
document.fonts?.ready.then(names);

/* fitting, in a few workers side by side, one model at a time each; typing again discards the run in progress */
const SLOW = ['r5', 's2', 'di', 'nss', 'nt', 'ri', 'cm', 'nm', 'l3', 'gz'], rankOf = i => (SLOW.indexOf(MODELS[i].id) + 1) || 99, ORDER = MODELS.map((_, i) => i).sort((a, b) => rankOf(a) - rankOf(b)); // the longest first, so no worker is left alone with one at the end
const CREW = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 4) - 1)), hire = () => Array.from({ length: CREW }, () => new Worker(new URL('../engine/worker.js', import.meta.url), { type: 'module' }));
let crew = hire(), fitting = false, job = 0;
function run() {
  const P = S.points, nx = new Set(P.map(p => p[0])).size; if (fitting) { crew.forEach(w => w.terminate()); crew = hire(); fitting = false; } job++;
  if (!P.length || P.length < MIN || nx < 3) { S.state = P.length ? 'few' : 'empty'; S.res = null; return render(); }
  if (P.every(p => p[1] === P[0][1])) { S.state = 'flat'; S.res = null; return render(); }
  const mine = job; S.done = 0; S.state = 'busy'; S.res ? $('#result').classList.add('busy') : render();
  const results = new Array(MODELS.length), queue = ORDER.slice(); let left = MODELS.length; fitting = true;
  const next = w => { if (queue.length) w.postMessage({ job, i: queue.shift(), points: P.map(p => [p[0], p[1]]) }); };
  const fail = () => { if (mine === job && fitting) { crew.forEach(w => w.terminate()); crew = hire(); fitting = false; S.state = 'fail'; S.res = null; render(); } };
  const got = (w, data) => {
    if (mine !== job || !fitting) return;
    if (data.error) return fail();
    results[data.i] = data.r; next(w);
    if (--left) { S.done = 1 - left / MODELS.length; const m = $('.meter i'); if (m) m.style.transform = `scaleX(${S.done})`; return; }
    fitting = false;
    S.all = results; S.fitted = P; choose(); render(true);
  };
  for (const w of crew) { w.onerror = fail; w.onmessage = e => got(w, e.data); next(w); }
}

// Ranks the fitted models of the chosen purpose. Nothing is fitted again.
function choose() {
  S.res = rank(S.use === 'all' ? S.all : S.all.filter(r => USES[S.use].includes(r.id))); S.state = S.res.ranked.length ? 'ok' : S.use === 'all' ? 'fail' : 'none';
  if (!S.res.ranked.some(r => r.id === S.sel)) S.sel = finalId();
  S.cmp = S.cmp.filter(c => c !== S.sel && S.res.ranked.some(r => r.id === c));
}
const finalId = () => S.res.ranked.some(r => r.id === S.final) ? S.final : S.res.ranked[0]?.id;
function setFinal(id) { // before the fit it is only kept; afterwards the result opens on it
  S.final = id || null; changedUse(); if (!S.res || S.state === 'busy') return drawFinal();
  if (S.final && S.use !== 'all' && !USES[S.use].includes(S.final)) { S.use = 'all'; changedUse(); }
  choose(); if (S.state === 'ok') { S.sel = finalId(); S.cmp = S.cmp.filter(c => c !== S.sel); } render();
}
function drawFinal() { // the choice in the data panel: by name before the fit, from the best to the worst afterwards
  const T = t().fin, by = L => L.slice().sort((a, b) => name(a).localeCompare(name(b), locale())), one = (id, label = name(id), off = false) => `<option value="${id}"${id === S.final ? ' selected' : ''}${off ? ' disabled' : ''}>${label}</option>`; let h = '';
  if (S.res && S.state !== 'fail') {
    const { ranked, rest } = S.res, seen = new Set([...ranked, ...rest].map(r => r.id)), more = by(S.all.filter(r => !seen.has(r.id) && !r.reason && r.aicc !== null).map(r => r.id)), none = by(MODELS.map(m => m.id).filter(id => !ranked.some(r => r.id === id) && !more.includes(id)));
    h = ranked.map(r => one(r.id, `${r.place}. ${name(r.id)}`)).join('') + (more.length ? `<optgroup label="${T.more}">${more.map(id => one(id)).join('')}</optgroup>` : '') + (none.length ? `<optgroup label="${T.none}">${none.map(id => one(id, name(id), true)).join('')}</optgroup>` : '');
  } else h = by(MODELS.map(m => m.id)).map(id => one(id)).join('');
  $('#final').innerHTML = `<option value="">${T.auto}</option>${h}`; $('#final').value = S.final ?? '';
}
function setUse(u) { S.use = u; S.sel = null; choose(); changedUse(); render(true); ($('#use') ?? $('[data-use]'))?.focus({ preventScroll: true }); }
const changedUse = () => { try { const d = JSON.parse(localStorage.getItem(KEY)); if (d) localStorage.setItem(KEY, JSON.stringify({ ...d, u: S.use, f: S.final ?? undefined })); } catch { /* private mode */ } };

/* result */
const get = id => S.res.ranked.find(r => r.id === id), curve = r => x => BY_ID[r.id].f(x, r.p);
const sym = tex => `<span class="sym">${mathml(tex)}</span>`;
function headline() {
  const F = t().fin, mine = S.final && get(S.final), back = `<button type="button" class="link" data-final="">${F.back}</button>`, extra = `${S.use === 'all' ? '' : ' ' + t().among(USES[S.use].length)}${S.out.length ? ` <b>${t().outn(S.out.length)}</b>` : ''}`;
  if (mine) return `<h1>${F.h(name(mine.id))}</h1><p class="lead">${S.gen ? `<b>${t().genlead(name(S.gen))}</b> ` : ''}${mine.place === 1 ? F.first : F.place(mine.place, S.res.ranked.length, fixed(mine.delta, 1), name(S.res.ranked[0].id))}${extra} ${mine.id === S.res.ranked[0].id ? '' : back}</p>`;
  const lost = !S.final ? '' : `<p class="warn">${F.lost(name(S.final), S.use !== 'all' && !USES[S.use].includes(S.final) ? F.outside : t().reason[S.all.find(r => r.id === S.final)?.reason ?? 'n'])}</p>`;
  const [a, ...rest] = S.res.ranked, twin = rest.find(r => r.place === 1), next = rest.find(r => r.place !== 1), d = next && fixed(next.delta, 1);
  return `<h1>${twin ? t().tie(name(a.id), name(twin.id)) : t().best(name(a.id))}</h1><p class="lead">${S.gen ? `<b>${t().genlead(name(S.gen))}</b> ` : ''}${next ? (next.delta < 2 ? t().close(name(next.id), d) : t().lead(name(next.id), d)) : ''}${extra}</p>${lost}`;
}
const grown = new WeakMap(); // growth analysis of each fitted model, worked out when it is first needed
const grow = r => { if (!grown.has(r)) { const xs = S.points.map(p => p[0]); grown.set(r, growth(BY_ID[r.id], r.p, Math.min(...xs), Math.max(...xs))); } return grown.get(r); };
const pct = v => fixed(v * 100, 1) + (S.lang === 'es' ? '\u00a0%' : '%');
function growCtx() {
  const r = get(S.sel), xs = S.points.map(p => p[0]);
  return { r: grow(r), two: !!BY_ID[r.id].knot, own: !BY_ID[r.id].sheet, T: GROW[S.lang], ref: t().ref, name: name(r.id), X: axis('x'), Y: axis('y'), force: S.force, fmt, pct, num: tick, lo: Math.min(...xs), hi: Math.max(...xs), cmp: S.cmp.map((id, i) => ({ r: grow(get(id)), name: name(id), ...CMP[i] })) };
}
// the 95% bands ticked below the chart, the wider one first
const bands = r => !r.root ? [] : ['pi', 'ci'].filter(k => S.band[k]).map(k => { const m = BY_ID[r.id], seen = new Map(), at = x => { if (!seen.has(x)) { const v = valueAt(m, r, x), w = k === 'ci' ? v.mean : v.one; seen.set(x, w === null ? [NaN, NaN] : [v.y - w, v.y + w]); } return seen.get(x); }; return { kind: k, name: t()[k + '95'], lo: x => at(x)[0], hi: x => at(x)[1] }; });
const chartBox = () => { const w = $('.plot')?.clientWidth || 760, W = Math.max(340, Math.min(1000, w)); return { W, H: Math.round(Math.max(300, Math.min(560, W * .64))) }; };
const chartData = () => {
  const r = get(S.sel); if (S.view === 'proj') return projData(r);
  return { points: S.points, main: curve(r), name: name(r.id), cmp: S.cmp.map((id, i) => ({ f: curve(get(id)), name: name(id), ...CMP[i] })), xName: axis('x'), yName: axis('y'), num: tick,
    out: S.out, bands: bands(r),
    refs: S.view === 'calc' ? calcRefs(r) : BY_ID[r.id].knot ? [{ x: r.p[BY_ID[r.id].knot], label: `${TEXT.bl.p[2][1 + li()]}: ${fmt(r.p[BY_ID[r.id].knot]).replace(/<\/?sup>/g, '')}` }] : S.view === 'growth' ? refs(grow(r)) : [] };
};
// The projection of the selected curve. The trial with the last points hidden runs in a worker of its own, once for each set of points, when the view is opened.
const trials = new WeakMap(), TO = .25, FAR = 2; let prober = null, probing = null; // trials: the result, or null when there are too few points
function probe() {
  const P = S.points; if (trials.has(P) || probing === P) return; prober?.terminate(); probing = P; prober = new Worker(new URL('../engine/trial.js', import.meta.url), { type: 'module' });
  const end = test => { trials.set(P, test ?? null); prober?.terminate(); prober = probing = null; if (P === S.points && S.state === 'ok' && S.view === 'proj') { drawChart(); drawProj($('.detail'), projCtx()); } };
  prober.onmessage = ({ data }) => end(data.test); prober.onerror = () => end(null); prober.postMessage({ points: P.map(p => [p[0], p[1]]) });
}
const ux = () => several(within(S.x)), uy = () => within(S.y), showX = x => (ux() ? `${fmt(x)} ${esc(ux())}` : `${esc(axis('x'))} = ${fmt(x)}`) + (S.day0 === null ? '' : ` (${day(x)})`); // "20 dias", or "x = 20" without a unit
// "7.800" typed in Portuguese or Spanish: a thousand mark when 7800 is of the size of the data and 7.8 is not. L: the values of the data.
function sized(s, L) {
  const v = number(s); if (en() || !/^[+-]?[1-9]\d{0,2}(\.\d{3})+$/.test(s.trim())) return v; const big = Number(s.trim().replace(/\./g, ''));
  return bigger(v, big, L) ? big : v;
}
let last = {};
function projection() {
  const r = get(S.sel), P = S.points, test = trials.get(P), { at: typed, aim: wish } = S.proj, key = [S.lang, typed, wish, S.day0, S.x].join('|'); if (last.r === r && last.P === P && last.test === test && last.key === key && last.all === S.all) return last.v;
  const T = PROJ[S.lang], m = BY_ID[r.id], c = context(P), end = c.hi, nice = stepFor(c.L) >= 2 ? 1 : stepFor(c.L) / 10, usual = +(Math.ceil((end + TO * c.L) / nice - 1e-9) * nice).toPrecision(10), when = typed.trim() && S.day0 !== null ? dates([typed], en()) : null;
  const own = !!typed.trim(), at = !own ? usual : when ? when[0] - S.day0 : sized(typed, P.map(p => p[0])), bad = Number.isNaN(at) ? T.nan : at <= end ? T.early(showX(end)) : at > end + FAR * c.L * 1.000001 ? T.far(showX(end + FAR * c.L)) : '', v = { usual, own, bad, end, test, ready: test !== undefined };
  if (!bad) {
    const L = rank(S.all).ranked, good = sound(L, P), go = projector(r, L, P, test, end), aim = wish.trim() ? sized(wish, P.map(p => p[1])) : null, R = reach(m, r, c, .95, 'max'), Q = P.slice().sort((a, b) => a[0] - b[0]), now = L.find(q => q.id === r.id), fits = good.some(q => q.id === r.id || q.place === now.place);
    const V = speed(m, r.p, c.lo, c.hi), fast = Math.max(...Array.from({ length: 401 }, (_, i) => Math.abs(V(c.lo + c.L * i / 400))).filter(Number.isFinite));
    Object.assign(v, { at, go, now: go(at), aim, badaim: Number.isNaN(aim), goal: aim === null || Number.isNaN(aim) ? null : goal(r, go, Q, c, end, aim, at), level: R.plateau ? R.end : null, growing: Math.abs(V(end)) > .5 * fast, long: at - end > c.L, rows: schedule(m, r.p, end, at, stepFor((at - end) * 1.6)).map(q => go(q.x)),
      loose: !fits, better: fits ? null : good.find(q => S.res.ranked.some(z => z.id === q.id))?.id ?? null, others: good.filter(q => q.id !== r.id && q.place !== now.place && q.aicc - L[0].aicc <= 4) });
  }
  last = { r, P, test, key, all: S.all, v }; return v;
}
const plain = v => fmt(v).replace(/ × 10<sup>(.*?)<\/sup>/, 'e$1');
const projCtx = () => ({ T: PROJ[S.lang], X: axis('x'), Y: axis('y'), form: S.proj, p: projection(), fmt, pct, show: showX, name, id: S.sel, ux: ux(), uy: uy(), dated: S.day0 !== null, day });
function projData(r) {
  const T = PROJ[S.lang], p = projection(), base = { points: S.points, out: S.out, bands: [], refs: [], main: curve(r), name: name(r.id), cmp: [], good: [], xName: axis('x'), yName: axis('y'), num: tick }; if (p.bad) return base;
  const q = p.now, w = p.ready && q.w !== null ? q.w : 0, ys = S.points.map(z => z[1]), a = Math.min(...ys), b = Math.max(...ys), most = .5 * (b - a), seen = new Map(), at = x => { if (!seen.has(x)) { const z = p.go(x); seen.set(x, [z.from, z.to]); } return seen.get(x); };
  return { ...base, end: p.end, to: p.at, dot: [p.at, q.y], goal: p.goal ? { y: p.aim, label: `${T.goal}: ${plain(p.aim)}` } : null, refs: [{ x: p.at, label: S.day0 === null ? tick(+p.at.toPrecision(6)) : day(p.at) }],
    frame: [[p.at, q.y], [p.at, Math.max(w ? q.from : q.y, Math.min(a, q.y) - most)], [p.at, Math.min(q.y + w, Math.max(b, q.y) + most)], ...(p.goal && Math.abs(p.aim - (a + b) / 2) < 2 * (b - a) ? [[p.end, p.aim]] : [])],
    bands: w ? [{ kind: 'pj', name: T.range, lo: x => x < p.end || x > p.at ? NaN : at(x)[0], hi: x => x < p.end || x > p.at ? NaN : at(x)[1] }] : [], good: p.others.map(z => ({ id: z.id, f: curve(z) })), line: T.line };
}
function projKey(c) {
  const T = PROJ[S.lang], key = (d, n) => `<li><svg viewBox="0 0 28 10" aria-hidden="true">${d}</svg>${esc(n)}</li>`, line = (c, w, d = '') => `<path d="M2 5h24" fill="none" stroke="${c}" stroke-width="${w}" stroke-dasharray="${d}"/>`; if (c.to === undefined) return legend(c);
  return key(line('var(--pen)', 4), c.name) + key(line('var(--pen)', 3, '6 4'), T.line) + (c.bands.length ? key('<path class="c-band pj" d="M0 0h28v10H0z"/>', T.range) : '') + (c.good.length ? key(line('var(--faint)', 1.5), T.good) : '');
}
function hoverProj(s, m) { // at any x: the curve within the data, and the projection with its range after them
  const svg = $('.plot svg'), tip = $('.tip'), cross = svg.querySelector('.cross'), [, , W, H] = svg.getAttribute('viewBox').split(' ').map(Number), p = projection(), f = curve(get(S.sel)), lo = Math.min(...S.points.map(q => q[0])); if (p.bad) return;
  svg.onpointerleave = () => { tip.classList.remove('on'); cross.innerHTML = ''; };
  svg.onpointerdown = svg.onpointermove = e => {
    const b = svg.getBoundingClientRect(), k = b.width / W, x = Math.max(lo, Math.min(p.at, s.x0 + ((e.clientX - b.left) / k - m.l) / (W - m.l - m.r) * (s.x1 - s.x0))), q = x > p.end ? p.go(x) : { y: f(x), w: null }, X = s.sx(x), Y = s.sy(q.y); if (!Number.isFinite(q.y)) return svg.onpointerleave();
    cross.innerHTML = `<line class="c-cross" x1="${X}" x2="${X}" y1="${m.t}" y2="${H - m.b}"/><circle cx="${X}" cy="${Y}" r="5" fill="#fff" stroke="var(--pen)" stroke-width="2.5"/>`;
    tip.innerHTML = `${showX(x)}<br>${esc(axis('y'))}: <b>${fmt(q.y)}</b>${p.ready && q.w !== null ? `<br>${PROJ[S.lang].range}: <b>${fmt(q.from)} ; ${fmt(q.to)}</b>` : ''}`; tip.classList.add('on');
    const w = tip.offsetWidth, h = tip.offsetHeight; tip.style.transform = `translate(${Math.max(0, X * k + 14 + w > b.width ? X * k - 14 - w : X * k + 14)}px, ${Math.max(0, Math.min(Y * k - h / 2, b.height - h))}px)`;
  };
}
function drawChart(first) {
  const r = get(S.sel), c = chartData(), out = mainChart({ ...c, ...chartBox(), others: c.good ?? S.res.ranked.filter(q => q.id !== S.sel && !S.cmp.includes(q.id)).map(q => ({ id: q.id, f: curve(q) })), label: (c.good ? PROJ[S.lang] : t()).chart(name(r.id)) });
  $('.plot').innerHTML = out.svg + '<div class="tip"></div>'; $('.plot').classList.toggle('draw', !!first);
  $('.legend').innerHTML = c.good ? projKey(c) : legend(c, true); $('.bands').hidden = !!c.good; $('.bands').innerHTML = ['ci', 'pi'].map(k => `<label><input type="checkbox" data-band="${k}"${S.band[k] ? ' checked' : ''}${r.root ? '' : ' disabled'}><svg viewBox="0 0 28 12" aria-hidden="true"><rect class="c-band ${k}" x="1" y="1" width="26" height="10"/>${k === 'pi' ? '<path class="c-edge" d="M1 1h26M1 11h26"/>' : ''}</svg>${t()[k + '95']}</label>`).join('') + (r.root ? S.band.ci || S.band.pi ? `<p class="small">${t().bandd}</p>` : '' : `<p class="small">${t().noband}</p>`);
  $('.now').innerHTML = S.sel === finalId() ? '' : `${t().fin.now(name(r.id))} <button type="button" class="btn ghost" data-final="${r.id}">${t().fin.set}</button>`; drawVersus();
  c.good ? hoverProj(out.s, out.m) : hover(out.s, out.m, r);
}
/* statistical comparison of the curves on the chart: the selected one and those ticked in Compare (engine/versus.js) */
let versusMemo = ['', null];
function versusNow() { const L = [S.sel, ...S.cmp].map(get), k = L.map(r => r.id).join(); if (versusMemo[0] !== k || versusMemo[1] !== S.points || versusMemo[2] !== S.all) versusMemo = [k, S.points, S.all, pairs(L, S.points)]; return versusMemo[3]; }
const versusP = q => q.p === null ? null : S.cmp.length > 1 ? q.holm : q.p, eqp = p => { const v = pval(p); return v.startsWith('<') ? `p ${v}` : `p = ${v}`; };
function versusSays(q) {
  const V = t().vs, a = name(q.small), b = name(q.large), p = versusP(q); if (q.kind === 'same') return V.same(a, b); if (p === null) return V.none(a, b);
  if (q.kind === 'F') return p < .05 ? V.fyes(b, a, eqp(p)) : V.fno(a, b, eqp(p)); const c = name(q.better), d = q.better === q.small ? b : a; return p < .05 ? V.yes(c, d, eqp(p)) : V.no(name(q.a), name(q.b), eqp(p));
}
const versusStat = (q, f = v => fixed(v, 2)) => q.p === null ? '' : q.kind === 'F' ? `F (${q.df.join('; ')}) = ${f(q.stat)}` : `t (${q.df[0]}) = ${f(Math.abs(q.stat))}`;
function drawVersus() {
  const e = $('.versus'); e.hidden = !S.cmp.length; if (!S.cmp.length) { e.innerHTML = ''; return; } const V = t().vs, L = versusNow(), many = S.cmp.length > 1, open = !!e.querySelector('details')?.open;
  const head = [V.pair, V.test, V.stat, 'p', ...(many ? [V.holm] : []), V.daicc, V.gap(esc(axis('y')))];
  e.innerHTML = `<h2>${V.h}</h2><ul>${L.map(q => `<li>${versusSays(q)}</li>`).join('')}</ul>${grid(head, L.map(q => [`${name(q.a)} × ${name(q.b)}`, q.p === null ? '–' : V.kinds[q.kind], `<span class="nw">${versusStat(q) || '–'}</span>`, q.p === null ? '–' : `<span class="nw">${pval(q.p)}</span>`, ...(many ? [q.p === null ? '–' : `<b class="nw">${pval(q.holm)}</b>`] : []), q.daicc === null ? '–' : fixed(Math.abs(q.daicc), 1), q.kind === 'same' ? '0' : `${fmt(q.gap.d, 3)} <span class="at">(${esc(axis('x'))} = ${fmt(q.gap.x, 3)})</span>`]))}
  <details class="all"${open ? ' open' : ''}><summary>${V.how}</summary><p>${V.howd}</p><p>${V.sense}</p><div class="refs">${V.refs.map(q => `<p>${q}</p>`).join('')}</div></details>`;
}
function legend(c, others) {
  const key = (st, n) => `<li><svg viewBox="0 0 28 10" aria-hidden="true"><path d="M2 5h24" fill="none" stroke-linecap="round" ${st}/></svg>${esc(n)}</li>`;
  return key('stroke="var(--pen)" stroke-width="5"', c.name) + c.cmp.map(q => key(`stroke="${q.color}" stroke-width="2.5" stroke-dasharray="${q.dash}"`, q.name)).join('') + (others ? key('stroke="var(--faint)" stroke-width="1.5"', t().others) + (S.out.length ? `<li><svg viewBox="0 0 28 12" aria-hidden="true"><circle class="c-out" cx="14" cy="6" r="5"/></svg>${t().isout}</li>` : '') : '');
}
function drawDetail() {
  if (S.view === 'fit') return drawResid(); if (S.view === 'calc') return drawCalc(); if (S.view === 'proj') { drawProj($('.detail'), projCtx()); return probe(); }
  const c = growCtx(), l = $('.detail .legend'); if (l) l.innerHTML = legend(chartData()); drawGrowth($('.detail'), c);
}
function showDetail() { $('.detail').innerHTML = detail(); drawDetail(); }
function drawResid() {
  const r = get(S.sel), e = $('.rplot'); e.innerHTML = residChart({ points: S.points.map((p, i) => [p[0], p[1] - r.pred[i]]), W: Math.max(320, Math.min(1000, e.clientWidth || 700)), H: 230, num: tick, label: t().resid });
}
function hover(s, m, r) {
  const svg = $('.plot svg'), tip = $('.tip'), cross = svg.querySelector('.cross'), [, , W, H] = svg.getAttribute('viewBox').split(' ').map(Number);
  const all = [...S.points, ...S.out], off = () => { tip.classList.remove('on'); cross.innerHTML = ''; near = null; svg.style.cursor = ''; }; let near = null;
  svg.onpointerleave = off; svg.onclick = () => { if (near !== null) toggle(near); };
  svg.onpointermove = e => {
    const b = svg.getBoundingClientRect(), k = b.width / W, mx = (e.clientX - b.left) / k, my = (e.clientY - b.top) / k; let best = 0, bd = 1e9;
    all.forEach((p, i) => { const d = Math.abs(s.sx(p[0]) - mx) + .15 * Math.abs(s.sy(p[1]) - my); if (d < bd) { bd = d; best = i; } });
    const p = all[best], out = best >= S.points.length, yhat = out ? BY_ID[r.id].f(p[0], r.p) : r.pred[best], x = s.sx(p[0]), y = s.sy(yhat);
    near = e.pointerType === 'mouse' && Math.hypot(x - mx, s.sy(p[1]) - my) < 14 ? p[2] : null; svg.style.cursor = near === null ? '' : 'pointer';
    cross.innerHTML = `<line class="c-cross" x1="${x}" x2="${x}" y1="${m.t}" y2="${H - m.b}"/><circle cx="${x}" cy="${y}" r="5" fill="var(--paper)" stroke="var(--pen)" stroke-width="2.5"/>`;
    tip.innerHTML = `${esc(axis('x'))}: <b>${fmt(p[0])}</b><br>${t().obs}: <b>${fmt(p[1])}</b><br>${t().pred}: <b>${fmt(yhat)}</b>${near !== null ? `<br>${out ? t().tapput : t().taptake}` : out ? `<br>${t().isout}` : ''}`; tip.classList.add('on');
    const w = tip.offsetWidth, left = x * k + 14 + w > b.width ? x * k - 14 - w : x * k + 14; tip.style.transform = `translate(${left}px, ${Math.max(0, Math.min(y * k - 34, b.height - 80))}px)`;
  };
}
function rankTable() {
  const T = t(), full = S.cmp.length >= CMP.length;
  return `<div class="rank-head"><h2>${T.models}</h2><label class="field"><span>${T.use}</span><select id="use">${['all', 'growth', 'dose', 'peak', 'gas', 'book'].map(k => `<option value="${k}"${k === S.use ? ' selected' : ''}>${T.uses[k]} (${k === 'all' ? MODELS.length : USES[k].length})</option>`).join('')}</select></label><p>${T.order}. ${T.cmphelp}</p></div><div class="scroll"><table class="t rank"><thead><tr><th scope="col"><span class="sr">#</span></th><th scope="col" class="l">${T.model}</th><th scope="col" class="opt2">${T.r2a}</th><th scope="col" class="opt">${T.aicc}</th><th scope="col">${T.delta}</th><th scope="col">${T.cmp}</th></tr></thead><tbody>${S.res.ranked.map(r => {
    const on = r.id === S.sel, ck = S.cmp.includes(r.id);
    return `<tr data-id="${r.id}" aria-selected="${on}"><td>${r.place}</td><th scope="row" class="l"><button type="button" aria-pressed="${on}">${name(r.id)}${r.id === S.final ? `<span class="note fin">${T.fin.tag}</span>` : ''}${r.flags.length ? `<span class="note">${T.care}</span>` : ''}</button></th><td class="opt2">${fixed(r.r2adj, 4)}</td><td class="opt">${fixed(r.aicc, 1)}</td><td>${r.delta ? fixed(r.delta, 1) : '0'}</td><td><input type="checkbox" aria-label="${esc(T.cmpone(name(r.id)))}"${ck ? ' checked' : ''}${on || (full && !ck) ? ' disabled' : ''}></td></tr>`;
  }).join('')}</tbody></table></div>${S.res.rest.length ? `<details class="all"><summary>${T.out} (${S.res.rest.length})</summary><ul>${S.res.rest.map(r => `<li><b>${name(r.id)}</b>: ${T.reason[r.reason ?? 'n']}</li>`).join('')}</ul></details>` : ''}`;
}
function detail() {
  const T = t(), r = get(S.sel), x = TEXT[r.id], l = li(), num = (v, d) => `<td>${fmt(v, d)}</td>`, tiny = 1e-6 * Math.max(...S.points.map(p => Math.abs(p[1]))); // below this a residual is rounding, shown as 0
  return `<h2>${name(r.id)}</h2><p>${x.d[l]}${r.twins.length ? ' ' + T.twin(r.twins.map(name).join(', ')) : ''}</p>${r.flags.map(f => `<p class="warn">${T.flag[f]}</p>`).join('')}
  <div class="eq"><div class="scroll">${mathml(x.tex, true)}</div><button type="button" class="btn ghost" id="latex">${T.latex}</button></div>
  <div class="seg main" role="group" aria-label="${GROW[S.lang].view}">${['fit', 'calc', 'proj', 'growth'].map(v => `<button type="button" data-view="${v}" aria-pressed="${v === S.view}">${v === 'calc' ? T.calc.tab : v === 'proj' ? PROJ[S.lang].tab : GROW[S.lang][v]}</button>`).join('')}</div>
  ${S.view === 'growth' ? growthPart(growCtx()) : S.view === 'calc' ? calcPart() : S.view === 'proj' ? projPart(projCtx()) : fitPart(r, x, l, num, tiny)}`;
}
/* "Calculate": values read from the selected curve, with their intervals (engine/calc.js) */
const span = (v, w) => w === null ? '' : `${fmt(v - w)} ; ${fmt(v + w)}`, share = v => fixed(v, Number.isInteger(v) ? 0 : 1) + (S.lang === 'es' ? '\u00a0%' : '%'), list = s => s.split(/[;\s]+/).map(v => v.replace(/,$/, '')).filter(Boolean).map(number).filter(Number.isFinite).slice(0, 50);
function calcData() { // everything the view shows, as numbers; also used by the Excel file
  const r = get(S.sel), m = BY_ID[r.id], c = context(S.points), q = number(S.calc.part), ok = q > 0 && q < 100;
  return { y: list(S.calc.x).filter(x => m.minX === undefined || x >= m.minX).map(x => ({ ...valueAt(m, r, x), out: x > c.hi || x < c.lo })), x: list(S.calc.y).map(y => ({ y, at: whereIs(m, r, c, y) })), top: extreme(m, r, c, 1), low: extreme(m, r, c, -1), q, reach: ok ? reach(m, r, c, q / 100, S.calc.base) : null };
}
let calcMemo = [null, '', null]; const calcNow = () => { const r = get(S.sel), k = JSON.stringify(S.calc) + S.lang; if (calcMemo[0] !== r || calcMemo[1] !== k) calcMemo = [r, k, calcData()]; return calcMemo[2]; };
const calcRefs = () => { const d = calcNow(), T = t().calc; return [...(d.reach?.at ?? []).map(q => ({ x: q.x, label: share(d.q) })), ...(d.top.edge ? [] : [{ x: d.top.x, label: T.mark }]), ...(d.low.edge ? [] : [{ x: d.low.x, label: T.marklow }])]; };
const grid = (head, rows) => `<div class="scroll"><table class="t gt calc" role="table"><thead role="rowgroup"><tr role="row" style="--n:${head.length - 1}">${head.map((h, i) => `<th role="columnheader" scope="col"${i ? '' : ' class="l"'}>${h}</th>`).join('')}</tr></thead><tbody role="rowgroup">${rows.map(r => `<tr role="row" style="--n:${head.length - 1}">${r.map((v, i) => i ? `<td role="cell">${v}</td>` : `<th role="rowheader" scope="row" class="l">${v}</th>`).join('')}</tr>`).join('')}</tbody></table></div>`;
const rateCtx = () => { const r = get(S.sel), c = context(S.points); return { m: BY_ID[r.id], r, lo: c.lo, hi: c.hi, step: S.calc.step, T: RATE[S.lang], X: axis('x'), Y: axis('y'), number, fmt, pct, num: tick, cellText }; };
function calcPart() {
  const C = t().calc, X = esc(axis('x')), Y = esc(axis('y')), field = (k, label, more = '') => `<label class="field"><span>${label}</span><input id="calc-${k}" data-calc="${k}" value="${esc(S.calc[k])}" autocomplete="off"${more}></label>`;
  return `<div class="part"><h3>${C.ext}</h3><div id="calc-ext"></div></div>
  ${ratePart(rateCtx())}
  <div class="part"><h3 id="calc-rh"></h3><div class="calc-in">${field('part', `${C.part} (%)`, ' inputmode="decimal" class="short"')}<label class="field"><span>${C.base}</span><select id="calc-base" data-calc="base">${['max', 'gain'].map(b => `<option value="${b}"${b === S.calc.base ? ' selected' : ''}>${C.bases[b]}</option>`).join('')}</select></label></div><div id="calc-reach" aria-live="polite"></div></div>
  <div class="part"><h3>${C.yx(X, Y)}</h3><div class="calc-in">${field('x', C.xs(X), ' aria-describedby="calc-many"')}</div><p class="small" id="calc-many">${C.many}</p><div id="calc-yx" aria-live="polite"></div></div>
  <div class="part"><h3>${C.xy(X, Y)}</h3><div class="calc-in">${field('y', C.ys(Y), ' aria-describedby="calc-many"')}</div><div id="calc-xy" aria-live="polite"></div></div>
  <p class="small calc-note">${C.note}</p>`;
}
function drawCalc() {
  const d = calcNow(), C = t().calc, X = esc(axis('x')), Y = esc(axis('y')), star = q => q.edge ? ' *' : q.out ? ' †' : '', foot = (on, s) => on ? `<p class="small">${s}</p>` : '', put = (id, h) => { $('#calc-' + id).innerHTML = h; };
  put('ext', grid(['', X, Y, C.ci(X)], [[C.top, d.top], [C.low, d.low]].map(([n, q]) => [n + star(q), fmt(q.x), fmt(q.y), span(q.x, q.se)])) + foot(d.top.edge || d.low.edge, C.edge));
  $('#calc-rh').innerHTML = C.reach(d.reach ? share(d.q) : '…', X);
  put('reach', !d.reach ? `<p class="bad">${C.badpart}</p>` : `<p class="small">${C.level[S.calc.base](share(d.q), fmt(d.reach.y), fmt(d.reach.end), d.reach.plateau)}</p>` + (d.reach.at.length ? grid([X, Y, C.ci(X)], d.reach.at.map(q => [`<b>${fmt(q.x)}</b>${star(q)}`, fmt(q.y), span(q.x, q.se)])) + foot(d.reach.at.some(q => q.out), C.beyond) : `<p>${C.noreach}</p>`));
  put('yx', d.y.length ? grid([X, `${Y} (${C.est.toLowerCase()})`, C.mean, C.one], d.y.map(q => [fmt(q.x) + star(q), `<b>${fmt(q.y)}</b>`, span(q.y, q.mean), span(q.y, q.one)])) + foot(d.y.some(q => q.out), C.beyond) : '');
  put('xy', d.x.length ? grid([Y, X, C.ci(X)], d.x.flatMap(q => q.at.length ? q.at.map(z => [fmt(q.y), `<b>${fmt(z.x)}</b>${star(z)}`, span(z.x, z.se)]) : [[fmt(q.y), C.nox, '']])) + foot(d.x.some(q => q.at.some(z => z.out)), C.beyond) : '');
  drawRate($('#result'), rateCtx());
}
function fitPart(r, x, l, num, tiny) {
  const T = t(), q = r.chi === null ? null : r.pred.every(v => v > 0) ? (r.qm <= r.chi ? 'yes' : 'no') : 'na';
  return `<div class="part"><h3>${T.params}</h3><div class="scroll"><table class="t pars" role="table"><thead role="rowgroup"><tr role="row"><th role="columnheader" scope="col" class="l">${T.par}</th><th role="columnheader" scope="col">${T.est}</th><th role="columnheader" scope="col">${T.se}</th><th role="columnheader" scope="col">${T.ci}</th><th role="columnheader" scope="col">${T.pv}</th></tr></thead><tbody role="rowgroup">${x.p.map((p, i) => `<tr role="row"><th role="rowheader" scope="row" class="l par"><span>${sym(p[0])}<span>${p[1 + l]}</span></span></th><td role="cell"><b>${fmt(r.p[i], 5)}</b></td>${r.se ? `<td role="cell">${fmt(r.se[i], 3)}</td><td role="cell">${fmt(r.lo[i])} ; ${fmt(r.hi[i])}</td><td role="cell">${pval(r.pv[i])}</td>` : '<td role="cell"></td><td role="cell"></td><td role="cell"></td>'}</tr>`).join('')}</tbody></table></div></div>
  <div class="part"><h3>${T.stats}</h3><dl class="stats">${[['r2adj', r2(r.r2adj)], ['r2', r2(r.r2)], ['rmse', fmt(r.rmse)], ['sse', fmt(r.sse)], ['aicc', fixed(r.aicc, 2)], ['bic', fixed(r.bic, 2)], ['n', r.n], ['np', r.np], ['qm', fmt(r.qm)], ['chi', fmt(r.chi)]].map(([k, v]) => `<div><dt>${T.st[k]}</dt><dd>${v}</dd></div>`).join('')}</dl>${q ? `<p class="small">${T.qm[q]}</p>` : ''}</div>
  <figure class="part"><h3>${T.resid}</h3><div class="rplot"></div><figcaption class="small">${T.residd}</figcaption></figure>
  <div class="part"><h3>${T.table}</h3><div class="obs" tabindex="0" role="region" aria-label="${T.table}"><table class="t"><thead><tr><th scope="col">${esc(axis('x'))}</th><th scope="col">${T.obs}</th><th scope="col">${T.pred}</th><th scope="col">${T.res}</th><th scope="col"><span class="sr">${T.state}</span></th></tr></thead><tbody>${[...S.points.map((p, i) => [p, r.pred[i], false]), ...S.out.map(p => [p, BY_ID[r.id].f(p[0], r.p), true])].map(([p, v, off]) => `<tr${off ? ' class="off"' : ''}>${num(p[0])}${num(p[1])}${num(v)}${num(Math.abs(p[1] - v) < tiny ? 0 : p[1] - v, 3)}<td><button type="button" class="link" data-off="${p[2]}" aria-label="${esc((off ? T.putone : T.takeone)(tick(p[0])))}">${off ? T.put : T.take}</button></td></tr>`).join('')}</tbody></table></div></div>
  ${x.r.length ? `<div class="refs"><h3>${T.ref}</h3>${x.r.map(q => `<p>${esc(q)}</p>`).join('')}</div>` : ''}`;
}
function render(first) {
  const el = $('#result'), T = t(); el.classList.remove('busy'); drawFinal(); $('#gen').disabled = !(source ?? S).res; $('#dl').disabled = S.state !== 'ok' && !(S.state === 'busy' && S.res);
  const say = (h, p) => { el.innerHTML = `<div class="blank"><h1>${h}</h1><p>${p}</p></div>`; };
  if (S.res && S.state !== 'fail' && S.state !== 'none') {
    el.innerHTML = `${headline()}<div class="top"><figure><div class="now"></div><div class="plot"></div><ul class="legend"></ul><div class="bands"></div></figure><div class="ranking">${rankTable()}</div><section class="versus" hidden></section><section class="detail">${detail()}</section></div>`; drawChart(first); drawDetail(); drawCheck();
    const L = $('.ranking'), at = L.querySelector('[aria-selected=true]'); if (at && L.scrollHeight > L.clientHeight && at.offsetTop + at.offsetHeight > L.clientHeight) L.scrollTop = at.offsetTop - L.clientHeight / 2; // a curve far down the list stays in sight
  } else if (S.state === 'busy') el.innerHTML = `<div aria-busy="true"><h1>${T.working}</h1><div class="meter"><i style="transform:scaleX(0)"></i></div><div class="top skel"><i style="height:420px"></i><i style="height:420px"></i></div></div>`;
  else if (S.state === 'none') say(T.usen, `${T.usend}</p><p><button type="button" class="btn" data-use="all">${T.showall}</button>`); else if (S.state === 'few') say(T.few, T.fewd(S.points.length)); else if (S.state === 'flat') say(T.flat, T.flatd); else if (S.state === 'fail') say(T.fail, T.faild); else say(T.empty, T.emptyd);
}
function pick(id) { // keeps the page where it is and the focus on the chosen row
  if (id === S.sel) return; S.sel = id; S.cmp = S.cmp.filter(c => c !== id);
  $('.ranking').innerHTML = rankTable(); drawChart(); showDetail(); $(`tr[data-id=${id}] button`).focus({ preventScroll: true });
}

/* output */
const toast = (m, ms = 2600) => { const e = $('#toast'); e.textContent = m; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), ms); };
const copy = s => navigator.clipboard.writeText(s).then(() => toast(t().copied), () => toast(t().nocopy));
function save(blob, file) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
const growing = () => S.view === 'growth' && !!grow(get(S.sel)), file = () => `ppm-${S.sel}${growing() ? '-' + { pt: 'crescimento', en: 'growth', es: 'crecimiento' }[S.lang] : S.view === 'proj' ? '-' + { pt: 'projecao', en: 'projection', es: 'proyeccion' }[S.lang] : ''}`;
const figure = () => growing() ? paperGrowth(growCtx()) : paperChart(chartData());
const png = () => savePng(figure(), `${file()}.png`);
function savePng(svg, to) {
  const img = new Image(), url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  img.onload = () => { const c = document.createElement('canvas'); c.width = 3200; c.height = Math.round(3200 * img.height / img.width); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); c.toBlob(b => save(b, to)); };
  img.src = url;
}
const versusRows = () => { const V = t().vs; return [[V.pair, V.test, V.stat, V.df1, V.df2, 'p', V.holm, V.daicc, V.gap(axis('y')), axis('x'), V.says], ...versusNow().map(q => [`${name(q.a)} × ${name(q.b)}`, q.p === null ? null : V.kinds[q.kind], q.p === null ? null : Math.abs(q.stat), q.df?.[0], q.df?.[1], q.p, q.holm, q.daicc === null ? null : Math.abs(q.daicc), q.gap.d, q.gap.x, versusSays(q).replace(/<[^>]+>/g, '')])]; };
function csv() { // semicolon and decimal comma in Portuguese and Spanish, as Excel expects there
  const T = t(), en = S.lang === 'en', q = v => v === null || v === undefined ? '' : typeof v === 'number' ? (en ? String(v) : String(v).replace('.', ',')) : `"${(/^[=+\-@]/.test(v) ? "'" : '') + v.replace(/"/g, '""')}"`, r = get(S.sel), l = li(), plain = s => s.replace(/[_{}]/g, '');
  const rows = growing() ? growthRows(growCtx()) : [['#', T.model, T.st.np, T.st.r2, T.st.r2adj, T.st.sse, T.st.rmse, T.st.aicc, T.delta, T.st.bic, T.st.qm, T.st.chi, T.fin.tag], ...S.res.ranked.map(m => [m.place, name(m.id), m.np, m.r2, m.r2adj, m.sse, m.rmse, m.aicc, m.delta, m.bic, m.qm, m.chi, m.id === finalId() ? T.fin.yes : null]), [],
    ...(S.cmp.length ? [...versusRows(), []] : []),
    [T.model, T.par, '', T.est, T.se, `${T.ci} (1)`, `${T.ci} (2)`, T.pv], ...S.res.ranked.flatMap(m => TEXT[m.id].p.map((p, i) => [name(m.id), plain(p[0]), p[1 + l], m.p[i], m.se?.[i], m.lo?.[i], m.hi?.[i], m.pv?.[i]])), [],
    [name(r.id)], [axis('x'), axis('y'), T.pred, T.res], ...S.points.map((p, i) => [p[0], p[1], r.pred[i], p[1] - r.pred[i]]), ...S.out.map(p => [p[0], p[1], null, null, T.isout])];
  return '\ufeff' + rows.map(a => a.map(q).join(en ? ',' : ';')).join('\r\n');
}
// Excel file: numbers as numbers, whatever the language of Excel
async function xlsx() {
  const T = t(), C = T.calc, N = T.names, r = get(S.sel), m = BY_ID[r.id], l = li(), X = axis('x'), Y = axis('y'), plain = s => s.replace(/[_{}]/g, ''), lim = (v, w) => w === null || w === undefined ? [null, null] : [v - w, v + w], ci = k => [`${k} (1)`, `${k} (2)`], c = context(S.points), d = calcNow(), g = grow(r);
  const calc = [[name(r.id)], [], [C.ext, X, Y, ...ci(C.ci(X))], ...[[C.top, d.top], [C.low, d.low]].map(([n, q]) => [n, q.x, q.y, ...lim(q.x, q.se), q.edge ? C.edge : null]), []], heads = [0, 2], block = (h, rows) => { heads.push(calc.length); calc.push(h, ...rows, []); };
  if (d.reach) { block([C.reach(share(d.q), X), X, Y, ...ci(C.ci(X))], d.reach.at.map(q => [C.bases[S.calc.base], q.x, q.y, ...lim(q.x, q.se), q.out ? C.beyond : null])); }
  if (d.y.length) block([C.yx(X, Y), X, Y, ...ci(C.mean), ...ci(C.one)], d.y.map(q => ['', q.x, q.y, ...lim(q.y, q.mean), ...lim(q.y, q.one), q.out ? C.beyond : null]));
  if (d.x.length) block([C.xy(X, Y), Y, X, ...ci(C.ci(X))], d.x.flatMap(q => q.at.length ? q.at.map(z => ['', q.y, z.x, ...lim(z.x, z.se), z.out ? C.beyond : null]) : [['', q.y, null, null, null, C.nox]]));
  const rate = rateSheet(rateCtx()); if (rate) block(...rate);
  calc.push([C.note]);
  const sheets = [
    { name: N.data, rows: [[X, Y, `${T.pred} (${name(r.id)})`, T.res, T.state], ...S.points.map((p, i) => [p[0], p[1], r.pred[i], p[1] - r.pred[i], T.isin]), ...S.out.map(p => [p[0], p[1], null, null, T.isout])] },
    { name: N.models, rows: [['#', T.model, T.st.np, T.st.r2, T.st.r2adj, T.st.sse, T.st.rmse, T.st.aicc, T.delta, T.st.bic, T.st.qm, T.st.chi, T.fin.tag], ...S.res.ranked.map(q => [q.place, name(q.id), q.np, q.r2, q.r2adj, q.sse, q.rmse, q.aicc, q.delta, q.bic, q.qm, q.chi, q.id === finalId() ? T.fin.yes : null])] },
    ...(S.cmp.length ? [{ name: N.versus, rows: [...versusRows(), [], [T.vs.howd], [T.vs.sense]] }] : []),
    { name: N.pars, rows: [[T.model, T.par, '', T.est, T.se, ...ci(T.ci), T.pv], ...S.res.ranked.flatMap(q => TEXT[q.id].p.map((p, i) => [name(q.id), plain(p[0]), p[1 + l], q.p[i], q.se?.[i], q.lo?.[i], q.hi?.[i], q.pv?.[i]]))] },
    { name: N.curve, rows: [[X, `${Y} (${name(r.id)})`, ...ci(T.ci95), ...ci(T.pi95)], ...Array.from({ length: 201 }, (_, i) => { const v = valueAt(m, r, c.lo + c.L * i / 200); return [v.x, v.y, ...lim(v.y, v.mean), ...lim(v.y, v.one)]; })] },
    { name: N.calc, rows: calc, heads }, ...(g ? [{ name: N.growth, rows: growthRows(growCtx()), heads: [] }] : []), ...(projection().bad ? [] : [{ name: PROJ[S.lang].sheet, ...projSheet(projCtx()) }]),
  ];
  save((await import('./planilha.js')).write(sheets), `ppm-${S.sel}.xlsx`);
}
const b64 = { enc: s => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), dec: s => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))) };
const ACTIONS = {
  png, svg: () => save(new Blob([figure()], { type: 'image/svg+xml' }), `${file()}.svg`), xlsx, csv: () => save(new Blob([csv()], { type: 'text/csv;charset=utf-8' }), growing() ? `${file()}.csv` : 'ppm.csv'), print: () => window.print(),
  link: () => copy(`${location.origin}${location.pathname}?lang=${S.lang}#d=${b64.enc(JSON.stringify({ x: S.x, y: S.y, g: S.gen ?? undefined, u: S.use === 'all' ? undefined : S.use, f: S.final ?? undefined, e: extras(), p: [...S.points, ...S.out].sort((a, b) => a[2] - b[2]).flatMap(p => [p[0], p[1]]), o: S.out.length ? [...S.points, ...S.out].sort((a, b) => a[2] - b[2]).flatMap((p, i) => S.out.includes(p) ? [i] : []) : undefined }))}`),
};

/* language and events */
function setLang(l, redraw = true) {
  const was = en(); S.lang = l; for (const rows of [S.rows, source?.back[0], undo?.[0]]) rows?.forEach(r => r.forEach((c, j) => { r[j] = rewrite(c, was, en()); })); for (const k of ['at', 'aim']) if (!Number.isNaN(parse(S.proj[k], was))) S.proj[k] = rewrite(S.proj[k], was, en()); // the numbers already in the table change their decimal mark too
  try { localStorage.setItem('ppm-lang', l); } catch { /* not kept in private mode */ }
  const T = t(); document.documentElement.lang = locale(); document.title = T.title; document.querySelectorAll('[data-t]').forEach(e => { e.textContent = e.dataset.t.split('.').reduce((o, k) => o[k], T); });
  $('#langs').setAttribute('aria-label', T.lang); document.querySelectorAll('[data-lang]').forEach(b => b.setAttribute('aria-pressed', b.dataset.lang === l)); $('#dl').textContent = T.dl; $('#a11y').href = `acessibilidade.html#${l}`;
  for (const k of ['x', 'y']) { const i = $(`#${k}name`); i.placeholder = k; i.setAttribute('aria-label', T[k + 'name']); }
  $('#examples').innerHTML = `<option value="">${T.choose}</option>` + [false, true].map(own => `<optgroup label="${T[own ? 'newex' : 'oldex']}">${EXAMPLES.map(([id, d, n], i) => !!n === own ? `<option value="${i}">${name(id)}, ${T.sheet(d.length)}</option>` : '').join('')}</optgroup>`).join('');
  menu();
  drawFinal(); if (redraw) { drawFeed(); drawRows(); count(); render(); }
}
function menu() { const T = t(), G = S.view === 'growth' ? { pngd: GROW[S.lang].pngd, csvd: GROW[S.lang].csvd } : {}; $('#menu').innerHTML = ['png', 'svg', 'xlsx', 'csv', 'print', 'link'].map(k => `<button type="button" data-do="${k}"><b>${T[k]}</b><span>${G[k + 'd'] ?? T[k + 'd']}</span></button>`).join(''); }
$('#final').onchange = e => setFinal(e.target.value);
const openExample = i => { const [id, d, n] = EXAMPLES[i]; if (S.use !== 'all' && !USES[S.use].includes(id)) S.use = 'all'; load(d.map(p => p.map(cellText)), n?.[0][li()], n?.[1][li()]); };
$('#langs').onclick = e => { const l = e.target.dataset.lang; if (l) setLang(l); };
$('#examples').onchange = e => { if (e.target.value) openExample(+e.target.value); };
$('#clear').onclick = () => { const old = snap(); $('#examples').value = ''; load([]); $('#rows input').focus(); undo = old; };
/* a file from the computer: straight to the table when it has only two columns of numbers, otherwise the person chooses */
let sheets = [], fileName = '';
const typed = v => typeof v === 'number' ? cellText(v) : v;
const pickColumns = (rows, a, b) => { if (coming) return startFeed(a, b); const from = rows.findIndex(r => typeof r[a.i] === 'number' && typeof r[b.i] === 'number'), d = rows.slice(from).map(r => [typed(r[a.i] ?? ''), typed(r[b.i] ?? '')]).filter(r => r.some(c => c.trim())); $('#examples').value = ''; undo = null; load(from < 0 ? [] : d, a.name.slice(0, 40), b.name.slice(0, 40)); toast(t().file.got(d.length, fileName)); };
function dated(rows) { // a column of dates written as text: in the number Excel uses for them, so that it can be x
  const w = Math.max(0, ...rows.map(r => r.length)), out = rows.map(r => r.slice());
  for (let c = 0; c < w; c++) { const I = rows.flatMap((r, i) => typeof r[c] === 'string' && dates([r[c]]) ? [i] : []), D = I.length > 2 && dates(I.map(i => rows[i][c]), en()); if (D) I.forEach((i, k) => { out[i][c] = D[k]; }); }
  return out;
}
async function showSheet(i, first) {
  const T = t().file, W = coming && Lk.WORDS[S.lang], { columns } = await import('./planilha.js'), rows = dated(await sheets[i].rows()), cols = columns(rows), from = cols.length > 2 && rows.filter(r => typeof r[cols[0].i] === 'number').every((r, k) => r[cols[0].i] === k + 1) ? 1 : 0; // a first column that only numbers the rows is not x
  $('#file-d').textContent = W ? W.cold : T.d; $('#file-dec').hidden = !W || coming.dec === null; if (W) { $('#file-dec span').textContent = W.dec; $('#file-dec select').innerHTML = [[',', W.comma], ['.', W.point]].map(([v, n]) => `<option value="${v}"${v === coming.dec ? ' selected' : ''}>${n}</option>`).join(''); }
  if (first && sheets.length === 1 && cols.length === 2 && !(W && coming.dec !== null)) { pickColumns(rows, ...cols); return true; }
  const opts = n => cols.map((c, k) => `<option value="${k}"${k === from + n ? ' selected' : ''}>${esc(c.name || T.col(c.letter))} (${c.name ? c.letter + ', ' : ''}${T.n(c.n)})</option>`).join('');
  $('#file-sheet').innerHTML = sheets.map((s, k) => `<option value="${k}"${k === i ? ' selected' : ''}>${esc(s.name)}</option>`).join(''); $('#file-sheet').parentElement.hidden = sheets.length < 2;
  $('#file-x').innerHTML = opts(0); $('#file-y').innerHTML = opts(1); const ok = cols.length > 1; $('#file-cols').hidden = !ok; $('#file-go').disabled = !ok; $('#file-bad').textContent = ok ? '' : T.none;
  showSheet.now = { rows, cols }; if (!$('#file-box').open) $('#file-box').showModal();
}
async function openFile(f) {
  if (!f) return; fileName = f.name; coming = null;
  try {
    const P = await import('./planilha.js'); sheets = await P.open(f, parse); let at = 0;
    for (let i = 0; i < Math.min(sheets.length, 30); i++) if (P.columns(dated(await sheets[i].rows())).length > 1) { at = i; break; } // the first sheet with data
    if (!sheets.length) throw Error('empty'); await showSheet(at, true);
  } catch (e) { toast(t().file[e.message === 'xls' ? 'xls' : 'bad'], 6000); }
}
$('#open').onclick = () => $('#file').click();
$('#file').onchange = e => { openFile(e.target.files[0]); e.target.value = ''; };
$('#file-sheet').onchange = e => showSheet(+e.target.value);
$('#file-no').onclick = () => $('#file-box').close();
const oneEach = () => { $('#file-go').disabled = $('#file-cols').hidden || $('#file-x').value === $('#file-y').value; }; $('#file-cols').onchange = oneEach; // x and y are not the same column
$('#file-box form').onsubmit = () => { const { rows, cols } = showSheet.now; pickColumns(rows, cols[$('#file-x').value], cols[$('#file-y').value]); };
$('#file-dec select').onchange = e => { const C = showSheet.now.cols, want = C.length > 1 ? ['x', 'y'].map(k => C[$(`#file-${k}`).value].i) : coming.want; coming = { ...coming, ...coming.again(e.target.value), want }; /* with the wrong mark there may be no columns to choose: the choice waits */ sheets = [{ name: '', rows: async () => coming.rows }]; showSheet(0).then(() => { const at = want?.map(i => showSheet.now.cols.findIndex(c => c.i === i)); if (at && !at.includes(-1)) { $('#file-x').value = at[0]; $('#file-y').value = at[1]; } oneEach(); $('#file-dec select').focus(); }); };
const pane = $('.data'); pane.addEventListener('dragover', e => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); pane.classList.add('drop'); } }); pane.addEventListener('dragleave', e => { if (!pane.contains(e.relatedTarget)) pane.classList.remove('drop'); });
pane.addEventListener('drop', e => { pane.classList.remove('drop'); if (e.dataTransfer.files[0]) { e.preventDefault(); openFile(e.dataTransfer.files[0]); } });
/* data read from a link again and again (js/link.js): the same window chooses the columns, and the table follows the link until it is turned off */
// feed: { url, dec, x, y: the two columns as { i, head }, days: x counts days since the first one, t: the last reading, mean }; coming: the answer of a link whose columns are being chosen
const FEED = 'ppm-link', EVERY = 6e4; let Lk = null, Box = null, feed = null, coming = null, reading = false, typedAt = 0;
function live() { return !!feed; }
const linked = async () => { [Lk, Box] = await Promise.all([import('./link.js'), import('./linkbox.js')]); }, home = () => en() ? '.' : ',';
function keepFeed() { try { if (feed) localStorage.setItem(FEED, JSON.stringify({ ...feed, failed: undefined })); else localStorage.removeItem(FEED); } catch { /* not kept in private mode */ } }
const clock = v => new Intl.DateTimeFormat(locale(), { ...(new Date(v).toDateString() === new Date().toDateString() ? {} : { day: '2-digit', month: '2-digit' }), hour: '2-digit', minute: '2-digit' }).format(v);
function drawFeed() { const on = live() && !!Box; $('.data').classList.toggle('live', on); $('#feed').hidden = !on; $('#live').hidden = on; $('#feed').innerHTML = on ? Box.state(S.lang, feed, clock) : ''; }
function feedRows(f, { rows, dated: D }) { // the chosen columns of an answer -> { rows: text of the cells, day0, mean }
  const at = [f.x, f.y].map(c => Lk.place(rows, c)), num = v => typeof v === 'number' ? v : null; if (at.some(i => i < 0)) throw Error('cols');
  let d = rows.map(r => at.map(i => num(r[i]))).filter(r => r[0] !== null && r[1] !== null), day0 = null; if (!d.length) throw Error('empty');
  const days = f.days || D.includes(at[0]), q = Lk.thin(d, MAX, days); d = q.rows;
  if (days) { const first = d.reduce((a, r) => Math.min(a, r[0]), Infinity); day0 = Math.floor(first); d = d.map(r => [+(r[0] - first).toFixed(6), r[1]]); }
  return { rows: d.map(r => r.map(cellText)), day0, mean: q.mean };
}
async function openLink(url = '') {
  try { await linked(); } catch (e) { console.error(e); return toast(t().file.bad, 6000); }
  Box.ask(S.lang, url, async (u, still) => {
    const got = await Lk.read(u, home()), { columns } = await import('./planilha.js'); if (!still()) return; if (columns(got.rows).length < 2) throw Error('empty');
    coming = { ...got, url: u }; fileName = ''; sheets = [{ name: '', rows: async () => coming.rows }]; await showSheet(0, true);
  });
}
function startFeed(a, c) {
  const col = q => ({ i: q.i, head: q.name.slice(0, 200) }), f = { url: coming.url, dec: coming.dec, x: col(a), y: col(c), days: coming.dated.includes(a.i), t: Date.now(), mean: null }, q = feedRows(f, coming); coming = null; f.mean = q.mean;
  $('#examples').value = ''; undo = null; load(q.rows, f.days ? CHECK[S.lang].dayname : a.name.slice(0, 40), c.name.slice(0, 40), null, q.day0 === null ? undefined : { o: q.day0 });
  feed = f; keepFeed(); drawFeed(); drawRows(); toast(Lk.WORDS[S.lang].started(q.rows.length), 4000);
}
function unlink(other) { if (!feed) return; feed = null; keepFeed(); drawFeed(); if (!other) drawRows(); if (Lk) toast(Lk.WORDS[S.lang][other ? 'left' : 'stopped'], 4000); }
async function poll(loud) {
  if (!feed || reading || (!loud && Date.now() - typedAt < 15e3)) return; reading = true; const f = feed; let q = null, bad = null; // not under the fingers of who is typing: the next time
  try { if (!Lk) await linked(); q = feedRows(f, await Lk.read(f.url, home(), f.dec ?? undefined)); } catch (e) { bad = Lk?.why(e) ?? 'net'; }
  reading = false; if (feed !== f) return; f.failed = bad; let news = false; if (q) { f.t = Date.now(); f.mean = q.mean; news = follow(q); }
  keepFeed(); if (Box) { drawFeed(); if (loud) { $('[data-feed="now"]')?.focus({ preventScroll: true }); if (!bad) toast(Lk.WORDS[S.lang][news ? 'fresh' : 'same']); } }
}
function follow(q) { // the new rows take the place of the old ones; the curve chosen, the names and the points left out stay. false: nothing new
  const { rows: was } = kept(), id = r => r[0] + '|' + r[1], flat = L => L.map(id).join('\n'), count = {}; if (flat(was) === flat(q.rows)) return false;
  for (const r of was) if (r.off) count[id(r)] = (count[id(r)] ?? 0) + 1;
  S.over = q.rows.length > MAX; S.rows = q.rows.slice(0, MAX).map(r => { const off = count[id(r)] > 0; if (off) count[id(r)]--; return Object.assign(r, { off }); });
  S.gen = null; S.day0 = q.day0; undo = null; drawRows(); changed(0); return true;
}
$('#live').onclick = () => openLink();
$('#feed').onclick = e => { const k = e.target.dataset.feed; if (k === 'now') poll(true); else if (k === 'change') openLink(feed.url); else if (k === 'stop') { unlink(); $('#live').focus(); } };
document.addEventListener('input', () => { typedAt = Date.now(); }, true);
setInterval(() => { if (!document.hidden) poll(); }, EVERY); document.addEventListener('visibilitychange', () => { if (!document.hidden && feed && Date.now() - feed.t > EVERY) poll(); });
/* test data: drawn from a fitted model; the fit and the data they came from are kept, to draw again or go back */
$('#gen').onclick = () => {
  const { res, sel, points } = source ?? S, xs = points.map(p => p[0]);
  $('#gen-model').innerHTML = res.ranked.map(r => `<option value="${r.id}"${r.id === sel ? ' selected' : ''}>${name(r.id)}</option>`).join('');
  $('#gen-lo').value = cellText(source?.lo ?? Math.min(...xs)); $('#gen-hi').value = cellText(source?.hi ?? Math.max(...xs)); $('#gen-bad').textContent = ''; $('#gen-box').showModal();
};
$('#gen-no').onclick = () => $('#gen-box').close();
$('#gen-box form').onsubmit = e => {
  const from = source ?? { res: S.res, points: S.points, back: snap() }, id = $('#gen-model').value, [lo, hi, n, noise] = ['lo', 'hi', 'n', 'noise'].map(k => number($(`#gen-${k}`).value)), r = from.res.ranked.find(q => q.id === id);
  const bad = !(hi > lo) ? 'range' : !(Number.isInteger(n) && n >= MIN && n <= MAX) ? 'n' : !(noise >= 0 && noise <= 100) ? 'noise' : null, pts = bad ? [] : generate(curve(r), lo, hi, n, noise);
  if (bad || pts.length < MIN) { e.preventDefault(); $('#gen-bad').textContent = t().genbad[bad ?? 'none']; return $(`#gen-${{ range: 'hi', none: 'lo' }[bad ?? 'none'] ?? bad}`).focus(); }
  $('#examples').value = ''; undo = null; load(pts.map(p => p.map(cellText)), S.x, S.y, id); source = { ...from, sel: id, lo, hi }; $('#ungen').hidden = false;
};
$('#ungen').onclick = () => { load(...source.back); $('#gen').focus(); };
let undo = null; // Ctrl+Z right after clearing brings the data back
document.addEventListener('keydown', e => { if (undo && (e.ctrlKey || e.metaKey) && e.key === 'z') { e.preventDefault(); const u = undo; undo = null; load(...u); } });
$('#menu').onclick = e => { const b = e.target.closest('[data-do]'); if (b) { $('#menu').hidePopover(); ACTIONS[b.dataset.do](); } };
for (const k of ['x', 'y']) $(`#${k}name`).oninput = e => { S[k] = e.target.value; names(); if (S.state === 'ok') { drawChart(); showDetail(); } };
$('#rows').addEventListener('click', e => { const i = e.target.dataset.off; if (i !== undefined) toggle(+i); });
$('#check').onclick = e => {
  const { see, out, days } = e.target.dataset; if (days) return toDays(); if (out) { toggle(+out); return $('#count').scrollIntoView({ block: 'nearest' }); } if (!see) return;
  const cell = $(`#rows input[data-r="${see}"][data-c="1"]`); cell?.scrollIntoView({ block: 'center', inline: 'nearest' }); cell?.focus({ preventScroll: true }); cell?.select();
};
$('#count').onclick = e => { if (e.target.id !== 'keepall') return; S.rows.forEach(r => { r.off = false; }); drawRows(); changed(0); };
$('#rows').addEventListener('input', e => {
  const { r, c } = e.target.dataset, v = e.target.value; undo = null; S.rows[r][c] = v; S.over = false;
  v.trim() && Number.isNaN(number(v)) ? e.target.setAttribute('aria-invalid', 'true') : e.target.removeAttribute('aria-invalid');
  if (+r === S.rows.length - 1 && S.rows.length < MAX) { S.rows.push(['', '']); $('#rows').insertAdjacentHTML('beforeend', rowHTML(S.rows.at(-1), S.rows.length - 1)); }
  changed();
});
$('#rows').addEventListener('keydown', e => {
  const d = { Enter: 1, ArrowDown: 1, ArrowUp: -1 }[e.key]; if (!d) return;
  const n = $(`#rows input[data-r="${+e.target.dataset.r + d}"][data-c="${e.target.dataset.c}"]`); if (n) { e.preventDefault(); n.focus(); n.select(); }
});
document.querySelector('.grid').addEventListener('paste', e => {
  const g = pasted(cells(e.clipboardData.getData('text')), en()); if (g.length < 2 && (g[0]?.length ?? 0) < 2 && !live()) return;
  if (live() && g.length < 2 && e.target.dataset.r === undefined) return; // a name pasted at the top
  e.preventDefault(); if (live()) return toast(Lk.WORDS[S.lang].lock, 5000); undo = null;
  let r = +(e.target.dataset.r ?? 0), c = +(e.target.dataset.c ?? 0); const wide = g.some(q => q.length > 1), first = g[0];
  if (wide) c = 0;
  if (first.every(v => v && Number.isNaN(number(v))) && g.length > 1) { g.shift(); if (wide) { [S.x, S.y] = first; $('#xname').value = S.x; $('#yname').value = S.y ?? ''; S.y ??= ''; } else { S[c ? 'y' : 'x'] = first[0]; $(c ? '#yname' : '#xname').value = first[0]; } names(); }
  if (wide && r === 0) { S.rows = []; S.gen = source = null; restore(); $('#ungen').hidden = true; } // a full paste at the top replaces what was there
  S.over = r + g.length > MAX;
  g.slice(0, MAX - r).forEach((q, i) => { const k = r + i; while (S.rows.length <= k) S.rows.push(['', '']); if (wide) S.rows[k] = Object.assign([q[0] ?? '', q[1] ?? ''], { off: S.rows[k].off }); else S.rows[k][c] = q[0]; });
  $('#examples').value = ''; drawRows(); changed(0);
});
$('#result').addEventListener('change', e => {
  const { band, calc } = e.target.dataset;
  if (e.target.id === 'use') setUse(e.target.value);
  else if (band) { S.band[band] = e.target.checked; drawChart(); $(`[data-band=${band}]`).focus({ preventScroll: true }); }
  else if (calc === 'base') { S.calc.base = e.target.value; drawCalc(); drawChart(); }
});
$('#result').addEventListener('input', e => { const q = e.target.dataset.proj; if (q) { S.proj[q] = e.target.value; keep(); drawProj($('.detail'), projCtx()); return drawChart(); } const k = e.target.dataset.calc; if (k && k !== 'base') { S.calc[k] = e.target.value; drawCalc(); if (k === 'part') drawChart(); } });
$('#result').addEventListener('click', e => {
  if (e.target.dataset.final !== undefined) { setFinal(e.target.dataset.final); return $('#final').focus({ preventScroll: true }); }
  if (e.target.dataset.better) { pick(e.target.dataset.better); return $('#proj-at')?.focus({ preventScroll: true }); }
  if (e.target.dataset.use) return setUse(e.target.dataset.use);
  if (e.target.dataset.off !== undefined) return toggle(+e.target.dataset.off);
  if (e.target.id === 'rate-png') return savePng(ratePaper(rateCtx()), `ppm-${S.sel}-${RATE[S.lang].file}.png`);
  if (e.target.id === 'latex') return copy(TEXT[S.sel].tex.replace(/\\cases\{(.*?)\}\{(x<R)\}\{(.*?)\}\{x≥R\}/, '\\begin{cases}$1 & x<R\\\\ $3 & x\\ge R\\end{cases}').replace(/β/g, '\\beta').replace(/λ/g, '\\lambda '));
  const { view, force } = e.target.dataset;
  if (view) { if (view !== S.view) { S.view = view; menu(); drawChart(); showDetail(); $(`[data-view=${view}]`).focus({ preventScroll: true }); } return; }
  if (force) { S.force = force; $('.force').innerHTML = forcePart(growCtx()); drawDetail(); return $(`[data-force=${force}]`).focus({ preventScroll: true }); }
  const tr = e.target.closest('.rank tbody tr'); if (!tr) return;
  if (e.target.type === 'checkbox') { const id = tr.dataset.id; S.cmp = e.target.checked ? [...S.cmp, id] : S.cmp.filter(c => c !== id); $('.ranking').innerHTML = rankTable(); drawChart(); if (S.view === 'growth') showDetail(); $(`tr[data-id=${id}] input`).focus({ preventScroll: true }); }
  else if (e.target.cellIndex !== 5) pick(tr.dataset.id);
});
const heat = (e, on) => { const id = e.target.closest?.('.rank tbody tr')?.dataset.id, p = id && document.querySelector(`.c-faint[data-id=${id}]`); if (p) p.classList.toggle('hot', on); };
$('#result').addEventListener('pointerover', e => heat(e, true)); $('#result').addEventListener('pointerout', e => heat(e, false));
$('#result').addEventListener('focusin', e => heat(e, true)); $('#result').addEventListener('focusout', e => heat(e, false));
let width = innerWidth; addEventListener('resize', () => { if (innerWidth !== width && S.res) { width = innerWidth; drawChart(); drawDetail(); } });

/* "Como usar": the step-by-step guide, loaded when asked for */
$('#howto')?.addEventListener('click', () => import('./guide.js').then(g => g.open(S.lang)));

/* start: shared link, then the last data on this device, then an example */
const saved = k => { try { return localStorage.getItem(k); } catch { return null; } };
const ask = new URLSearchParams(location.search).get('lang') ?? saved('ppm-lang') ?? navigator.language.slice(0, 2);
setLang(LANGS.includes(ask) ? ask : 'en', false);
const shared = location.hash.startsWith('#d='); let start = null;
try {
  if (location.hash.startsWith('#d=')) { const d = JSON.parse(b64.dec(location.hash.slice(3))), p = d.p.map(Number); if (p.every(Number.isFinite)) start = [Array.from({ length: p.length / 2 }, (_, i) => [cellText(p[2 * i]), cellText(p[2 * i + 1])]), String(d.x ?? ''), String(d.y ?? ''), d.g, d.e]; d.o?.forEach(i => { if (start?.[0][i]) start[0][i].off = true; }); if (USES[d.u]) S.use = d.u; if (BY_ID[d.f]) S.final = d.f; history.replaceState(null, '', location.pathname + location.search); }
  else { const d = JSON.parse(saved(KEY)); if (d?.rows?.length) start = [d.rows.map(r => r.map(c => rewrite(String(c ?? ''), d.l === 'en', en()))), d.x, d.y, d.g, d.e]; if (start) { d.o?.forEach(i => { if (start[0][i]) start[0][i].off = true; }); if (USES[d.u]) S.use = d.u; } if (BY_ID[d?.f]) S.final = d.f; }
} catch { /* broken link or storage: open the example */ }
if (start) load(...start); else { $('#examples').value = '0'; openExample(0); }
try { // the link in use the last time; the address of someone else's data, opened meanwhile, takes its place
  const f = JSON.parse(saved(FEED)); if (f && shared) localStorage.removeItem(FEED);
  else if (f) { await linked(); if (Lk.okFeed(f) && Lk.okCol(f.x) && Lk.okCol(f.y)) { feed = { url: f.url, dec: f.dec ?? null, x: f.x, y: f.y, days: f.days === true, t: Number.isFinite(f.t) ? f.t : 0, mean: null }; drawFeed(); drawRows(); poll(); } }
} catch { /* nothing kept, or unreadable */ }
