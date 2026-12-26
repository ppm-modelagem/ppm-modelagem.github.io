import { BY_ID, MODELS } from '../engine/models.js';
import { rank } from '../engine/fit.js';
import { growth } from '../engine/growth.js';
import { generate } from '../engine/generate.js';
import { TEXT, UI, LANGS, GROW } from './text.js';
import { EXAMPLES } from './examples.js';
import { mainChart, residChart, paperChart, esc } from './chart.js';
import { growthPart, forcePart, drawGrowth, growthRows, paperGrowth, refs } from './growthview.js';
import { mathml } from './mathml.js';
import { number as parse, rewrite, pasted, cells } from './parse.js';

const $ = s => document.querySelector(s), MAX = 1000, MIN = 5, KEY = 'ppm-data';
const CMP = [{ color: '#d9601a', dash: '9 6' }, { color: '#12a07a', dash: '2 6' }];
const S = { lang: 'pt', rows: [], x: '', y: '', sel: null, cmp: [], res: null, points: [], state: 'empty', done: 0, bad: 0, over: false, view: 'fit', force: 'growth', gen: null };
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
const rowHTML = (r, i) => `<tr><th scope="row">${i + 1}</th>${[0, 1].map(j => `<td><input inputmode="decimal" autocomplete="off" data-r="${i}" data-c="${j}" aria-label="${esc(axis(j ? 'y' : 'x'))}, ${t().row} ${i + 1}" value="${esc(r[j])}"${r[j].trim() && Number.isNaN(number(r[j])) ? ' aria-invalid="true"' : ''}></td>`).join('')}</tr>`;
function drawRows() {
  while (S.rows.length < 12 || (S.rows.length < MAX && S.rows.at(-1).some(c => c.trim()))) S.rows.push(['', '']);
  $('#rows').innerHTML = S.rows.map(rowHTML).join('');
}
function read() {
  S.points = []; S.bad = 0;
  for (const r of S.rows) { const [a, b] = r.map(number); if (Number.isFinite(a) && Number.isFinite(b)) S.points.push([a, b]); else if (r.some(c => c.trim())) S.bad++; }
}
function count() {
  $('#count').innerHTML = `<b>${t().count(S.points.length)}</b>${S.bad ? ' ' + t().badcells(S.bad) : ''}${S.over ? ' ' + t().over : ''}`;
}
let timer, source = null;
function changed(delay = 350) {
  read(); count(); clearTimeout(timer);
  try { localStorage.setItem(KEY, JSON.stringify({ l: S.lang, x: S.x, y: S.y, g: S.gen, rows: S.rows.filter(r => r.some(c => c.trim())) })); } catch { /* private mode: the data stay on the page only */ }
  timer = setTimeout(run, delay);
}
function load(rows, x = '', y = '', g = null) {
  S.gen = TEXT[g] ? g : null; source = null; $('#ungen').hidden = true;
  S.over = rows.length > MAX; S.rows = rows.slice(0, MAX).map(r => [String(r[0] ?? ''), String(r[1] ?? '')]); S.x = x; S.y = y; S.sel = null; S.cmp = [];
  $('#xname').value = x; $('#yname').value = y; drawRows(); changed(0);
}

/* fitting, in a few workers side by side, one model at a time each; typing again discards the run in progress */
const SLOW = ['r5', 'nss', 'nt', 'ri', 'cm', 'nm', 'l3', 'gz'], rankOf = i => (SLOW.indexOf(MODELS[i].id) + 1) || 99, ORDER = MODELS.map((_, i) => i).sort((a, b) => rankOf(a) - rankOf(b)); // the longest first, so no worker is left alone with one at the end
const CREW = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 4) - 1)), hire = () => Array.from({ length: CREW }, () => new Worker(new URL('../engine/worker.js', import.meta.url), { type: 'module' }));
let crew = hire(), fitting = false, job = 0;
function run() {
  const P = S.points, nx = new Set(P.map(p => p[0])).size; if (fitting) { crew.forEach(w => w.terminate()); crew = hire(); fitting = false; } job++;
  if (!P.length || P.length < MIN || nx < 3) { S.state = P.length ? 'few' : 'empty'; S.res = null; return render(); }
  if (P.every(p => p[1] === P[0][1])) { S.state = 'flat'; S.res = null; return render(); }
  const mine = job; S.done = 0; S.state = 'busy'; S.res ? $('#result').classList.add('busy') : render();
  const results = new Array(MODELS.length), queue = ORDER.slice(); let left = MODELS.length; fitting = true;
  const next = w => { if (queue.length) w.postMessage({ job, i: queue.shift(), points: P }); };
  const fail = () => { if (mine === job && fitting) { crew.forEach(w => w.terminate()); crew = hire(); fitting = false; S.state = 'fail'; S.res = null; render(); } };
  const got = (w, data) => {
    if (mine !== job || !fitting) return;
    if (data.error) return fail();
    results[data.i] = data.r; next(w);
    if (--left) { S.done = 1 - left / MODELS.length; const m = $('.meter i'); if (m) m.style.transform = `scaleX(${S.done})`; return; }
    fitting = false;
    S.res = rank(results); S.state = S.res.ranked.length ? 'ok' : 'fail';
    if (!S.res.ranked.some(r => r.id === S.sel)) S.sel = S.res.ranked[0]?.id;
    S.cmp = S.cmp.filter(c => c !== S.sel && S.res.ranked.some(r => r.id === c)); render(true);
  };
  for (const w of crew) { w.onerror = fail; w.onmessage = e => got(w, e.data); next(w); }
}

/* result */
const get = id => S.res.ranked.find(r => r.id === id), curve = r => x => BY_ID[r.id].f(x, r.p);
const sym = tex => `<span class="sym">${mathml(tex)}</span>`;
function headline() {
  const [a, ...rest] = S.res.ranked, twin = rest.find(r => r.place === 1), next = rest.find(r => r.place !== 1), d = next && fixed(next.delta, 1);
  return `<h1>${twin ? t().tie(name(a.id), name(twin.id)) : t().best(name(a.id))}</h1><p class="lead">${S.gen ? `<b>${t().genlead(name(S.gen))}</b> ` : ''}${next ? (next.delta < 2 ? t().close(name(next.id), d) : t().lead(name(next.id), d)) : ''}</p>`;
}
const grown = new WeakMap(); // growth analysis of each fitted model, worked out when it is first needed
const grow = r => { if (!grown.has(r)) { const xs = S.points.map(p => p[0]); grown.set(r, growth(BY_ID[r.id], r.p, Math.min(...xs), Math.max(...xs))); } return grown.get(r); };
const pct = v => fixed(v * 100, 1) + (S.lang === 'es' ? '\u00a0%' : '%');
function growCtx() {
  const r = get(S.sel), xs = S.points.map(p => p[0]);
  return { r: grow(r), two: r.id === 'bl' || r.id === 'bq', T: GROW[S.lang], ref: t().ref, name: name(r.id), X: axis('x'), Y: axis('y'), force: S.force, fmt, pct, num: tick, lo: Math.min(...xs), hi: Math.max(...xs), cmp: S.cmp.map((id, i) => ({ r: grow(get(id)), name: name(id), ...CMP[i] })) };
}
const chartBox = () => { const w = $('.plot')?.clientWidth || 760, W = Math.max(340, Math.min(1000, w)); return { W, H: Math.round(Math.max(300, Math.min(560, W * .64))) }; };
const chartData = () => {
  const r = get(S.sel);
  return { points: S.points, main: curve(r), name: name(r.id), cmp: S.cmp.map((id, i) => ({ f: curve(get(id)), name: name(id), ...CMP[i] })), xName: axis('x'), yName: axis('y'), num: tick,
    refs: r.id === 'bl' || r.id === 'bq' ? [{ x: r.p[2], label: `${TEXT.bl.p[2][1 + li()]}: ${fmt(r.p[2]).replace(/<\/?sup>/g, '')}` }] : S.view === 'growth' ? refs(grow(r)) : [] };
};
function drawChart(first) {
  const r = get(S.sel), c = chartData(), out = mainChart({ ...c, ...chartBox(), others: S.res.ranked.filter(q => q.id !== S.sel && !S.cmp.includes(q.id)).map(q => ({ id: q.id, f: curve(q) })), label: t().chart(name(r.id)) });
  $('.plot').innerHTML = out.svg + '<div class="tip"></div>'; $('.plot').classList.toggle('draw', !!first);
  $('.legend').innerHTML = legend(c, true);
  hover(out.s, out.m, r);
}
function legend(c, others) {
  const key = (st, n) => `<li><svg viewBox="0 0 28 10" aria-hidden="true"><path d="M2 5h24" fill="none" stroke-linecap="round" ${st}/></svg>${esc(n)}</li>`;
  return key('stroke="var(--pen)" stroke-width="5"', c.name) + c.cmp.map(q => key(`stroke="${q.color}" stroke-width="2.5" stroke-dasharray="${q.dash}"`, q.name)).join('') + (others ? key('stroke="var(--faint)" stroke-width="1.5"', t().others) : '');
}
function drawDetail() {
  if (S.view === 'fit') return drawResid();
  const c = growCtx(), l = $('.detail .legend'); if (l) l.innerHTML = legend(chartData()); drawGrowth($('.detail'), c);
}
function showDetail() { $('.detail').innerHTML = detail(); drawDetail(); }
function drawResid() {
  const r = get(S.sel), e = $('.rplot'); e.innerHTML = residChart({ points: S.points.map((p, i) => [p[0], p[1] - r.pred[i]]), W: Math.max(320, Math.min(1000, e.clientWidth || 700)), H: 230, num: tick, label: t().resid });
}
function hover(s, m, r) {
  const svg = $('.plot svg'), tip = $('.tip'), cross = svg.querySelector('.cross'), [, , W, H] = svg.getAttribute('viewBox').split(' ').map(Number);
  const off = () => { tip.classList.remove('on'); cross.innerHTML = ''; };
  svg.onpointerleave = off;
  svg.onpointermove = e => {
    const b = svg.getBoundingClientRect(), k = b.width / W, mx = (e.clientX - b.left) / k, my = (e.clientY - b.top) / k; let best = 0, bd = 1e9;
    S.points.forEach((p, i) => { const d = Math.abs(s.sx(p[0]) - mx) + .15 * Math.abs(s.sy(p[1]) - my); if (d < bd) { bd = d; best = i; } });
    const p = S.points[best], x = s.sx(p[0]), y = s.sy(r.pred[best]);
    cross.innerHTML = `<line class="c-cross" x1="${x}" x2="${x}" y1="${m.t}" y2="${H - m.b}"/><circle cx="${x}" cy="${y}" r="5" fill="var(--paper)" stroke="var(--pen)" stroke-width="2.5"/>`;
    tip.innerHTML = `${esc(axis('x'))}: <b>${fmt(p[0])}</b><br>${t().obs}: <b>${fmt(p[1])}</b><br>${t().pred}: <b>${fmt(r.pred[best])}</b>`; tip.classList.add('on');
    const w = tip.offsetWidth, left = x * k + 14 + w > b.width ? x * k - 14 - w : x * k + 14; tip.style.transform = `translate(${left}px, ${Math.max(0, Math.min(y * k - 34, b.height - 80))}px)`;
  };
}
function rankTable() {
  const T = t(), full = S.cmp.length >= CMP.length;
  return `<div class="rank-head"><h2>${T.models}</h2><p>${T.order}. ${T.cmphelp}</p></div><div class="scroll"><table class="t rank"><thead><tr><th scope="col"><span class="sr">#</span></th><th scope="col" class="l">${T.model}</th><th scope="col" class="opt2">${T.r2a}</th><th scope="col" class="opt">${T.aicc}</th><th scope="col">${T.delta}</th><th scope="col">${T.cmp}</th></tr></thead><tbody>${S.res.ranked.map(r => {
    const on = r.id === S.sel, ck = S.cmp.includes(r.id);
    return `<tr data-id="${r.id}" aria-selected="${on}"><td>${r.place}</td><th scope="row" class="l"><button type="button" aria-pressed="${on}">${name(r.id)}${r.flags.length ? `<span class="note">${T.care}</span>` : ''}</button></th><td class="opt2">${fixed(r.r2adj, 4)}</td><td class="opt">${fixed(r.aicc, 1)}</td><td>${r.delta ? fixed(r.delta, 1) : '0'}</td><td><input type="checkbox" aria-label="${esc(T.cmpone(name(r.id)))}"${ck ? ' checked' : ''}${on || (full && !ck) ? ' disabled' : ''}></td></tr>`;
  }).join('')}</tbody></table></div>${S.res.rest.length ? `<details class="all"><summary>${T.out} (${S.res.rest.length})</summary><ul>${S.res.rest.map(r => `<li><b>${name(r.id)}</b>: ${T.reason[r.reason ?? 'n']}</li>`).join('')}</ul></details>` : ''}`;
}
function detail() {
  const T = t(), r = get(S.sel), x = TEXT[r.id], l = li(), num = (v, d) => `<td>${fmt(v, d)}</td>`, tiny = 1e-6 * Math.max(...S.points.map(p => Math.abs(p[1]))); // below this a residual is rounding, shown as 0
  return `<h2>${name(r.id)}</h2><p>${x.d[l]}${r.twins.length ? ' ' + T.twin(r.twins.map(name).join(', ')) : ''}</p>${r.flags.map(f => `<p class="warn">${T.flag[f]}</p>`).join('')}
  <div class="eq"><div class="scroll">${mathml(x.tex, true)}</div><button type="button" class="btn ghost" id="latex">${T.latex}</button></div>
  <div class="seg main" role="group" aria-label="${GROW[S.lang].view}">${['fit', 'growth'].map(v => `<button type="button" data-view="${v}" aria-pressed="${v === S.view}">${GROW[S.lang][v]}</button>`).join('')}</div>
  ${S.view === 'growth' ? growthPart(growCtx()) : fitPart(r, x, l, num, tiny)}`;
}
function fitPart(r, x, l, num, tiny) {
  const T = t(), q = r.chi === null ? null : r.pred.every(v => v > 0) ? (r.qm <= r.chi ? 'yes' : 'no') : 'na';
  return `<div class="part"><h3>${T.params}</h3><div class="scroll"><table class="t pars" role="table"><thead role="rowgroup"><tr role="row"><th role="columnheader" scope="col" class="l">${T.par}</th><th role="columnheader" scope="col">${T.est}</th><th role="columnheader" scope="col">${T.se}</th><th role="columnheader" scope="col">${T.ci}</th><th role="columnheader" scope="col">${T.pv}</th></tr></thead><tbody role="rowgroup">${x.p.map((p, i) => `<tr role="row"><th role="rowheader" scope="row" class="l par"><span>${sym(p[0])}<span>${p[1 + l]}</span></span></th><td role="cell"><b>${fmt(r.p[i], 5)}</b></td>${r.se ? `<td role="cell">${fmt(r.se[i], 3)}</td><td role="cell">${fmt(r.lo[i])} ; ${fmt(r.hi[i])}</td><td role="cell">${pval(r.pv[i])}</td>` : '<td role="cell"></td><td role="cell"></td><td role="cell"></td>'}</tr>`).join('')}</tbody></table></div></div>
  <div class="part"><h3>${T.stats}</h3><dl class="stats">${[['r2adj', r2(r.r2adj)], ['r2', r2(r.r2)], ['rmse', fmt(r.rmse)], ['sse', fmt(r.sse)], ['aicc', fixed(r.aicc, 2)], ['bic', fixed(r.bic, 2)], ['n', r.n], ['np', r.np], ['qm', fmt(r.qm)], ['chi', fmt(r.chi)]].map(([k, v]) => `<div><dt>${T.st[k]}</dt><dd>${v}</dd></div>`).join('')}</dl>${q ? `<p class="small">${T.qm[q]}</p>` : ''}</div>
  <figure class="part"><h3>${T.resid}</h3><div class="rplot"></div><figcaption class="small">${T.residd}</figcaption></figure>
  <div class="part"><h3>${T.table}</h3><div class="obs" tabindex="0" role="region" aria-label="${T.table}"><table class="t"><thead><tr><th scope="col">${esc(axis('x'))}</th><th scope="col">${T.obs}</th><th scope="col">${T.pred}</th><th scope="col">${T.res}</th></tr></thead><tbody>${S.points.map((p, i) => `<tr>${num(p[0])}${num(p[1])}${num(r.pred[i])}${num(Math.abs(p[1] - r.pred[i]) < tiny ? 0 : p[1] - r.pred[i], 3)}</tr>`).join('')}</tbody></table></div></div>
  ${x.r.length ? `<div class="refs"><h3>${T.ref}</h3>${x.r.map(q => `<p>${esc(q)}</p>`).join('')}</div>` : ''}`;
}
function render(first) {
  const el = $('#result'), T = t(); el.classList.remove('busy'); $('#gen').disabled = !(source ?? S).res; $('#dl').disabled = S.state !== 'ok' && !(S.state === 'busy' && S.res);
  const say = (h, p) => { el.innerHTML = `<div class="blank"><h1>${h}</h1><p>${p}</p></div>`; };
  if (S.res && S.state !== 'fail') {
    el.innerHTML = `${headline()}<div class="top"><figure><div class="plot"></div><ul class="legend"></ul></figure><div class="ranking">${rankTable()}</div><section class="detail">${detail()}</section></div>`; drawChart(first); drawDetail();
  } else if (S.state === 'busy') el.innerHTML = `<div aria-busy="true"><h1>${T.working}</h1><div class="meter"><i style="transform:scaleX(0)"></i></div><div class="top skel"><i style="height:420px"></i><i style="height:420px"></i></div></div>`;
  else if (S.state === 'few') say(T.few, T.fewd(S.points.length)); else if (S.state === 'flat') say(T.flat, T.flatd); else if (S.state === 'fail') say(T.fail, T.faild); else say(T.empty, T.emptyd);
}
function pick(id) { // keeps the page where it is and the focus on the chosen row
  if (id === S.sel) return; S.sel = id; S.cmp = S.cmp.filter(c => c !== id);
  $('.ranking').innerHTML = rankTable(); drawChart(); showDetail(); $(`tr[data-id=${id}] button`).focus({ preventScroll: true });
}

/* output */
const toast = m => { const e = $('#toast'); e.textContent = m; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), 2600); };
const copy = s => navigator.clipboard.writeText(s).then(() => toast(t().copied), () => toast(t().nocopy));
function save(blob, file) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
const growing = () => S.view === 'growth' && !!grow(get(S.sel)), file = () => `ppm-${S.sel}${growing() ? '-' + { pt: 'crescimento', en: 'growth', es: 'crecimiento' }[S.lang] : ''}`;
const figure = () => growing() ? paperGrowth(growCtx()) : paperChart(chartData());
function png() {
  const img = new Image(), url = URL.createObjectURL(new Blob([figure()], { type: 'image/svg+xml' }));
  img.onload = () => { const c = document.createElement('canvas'); c.width = 3200; c.height = Math.round(3200 * img.height / img.width); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); c.toBlob(b => save(b, `${file()}.png`)); };
  img.src = url;
}
function csv() { // semicolon and decimal comma in Portuguese and Spanish, as Excel expects there
  const T = t(), en = S.lang === 'en', q = v => v === null || v === undefined ? '' : typeof v === 'number' ? (en ? String(v) : String(v).replace('.', ',')) : `"${(/^[=+\-@]/.test(v) ? "'" : '') + v.replace(/"/g, '""')}"`, r = get(S.sel), l = li(), plain = s => s.replace(/[_{}]/g, '');
  const rows = growing() ? growthRows(growCtx()) : [['#', T.model, T.st.np, T.st.r2, T.st.r2adj, T.st.sse, T.st.rmse, T.st.aicc, T.delta, T.st.bic, T.st.qm, T.st.chi], ...S.res.ranked.map(m => [m.place, name(m.id), m.np, m.r2, m.r2adj, m.sse, m.rmse, m.aicc, m.delta, m.bic, m.qm, m.chi]), [],
    [T.model, T.par, '', T.est, T.se, `${T.ci} (1)`, `${T.ci} (2)`, T.pv], ...S.res.ranked.flatMap(m => TEXT[m.id].p.map((p, i) => [name(m.id), plain(p[0]), p[1 + l], m.p[i], m.se?.[i], m.lo?.[i], m.hi?.[i], m.pv?.[i]])), [],
    [name(r.id)], [axis('x'), axis('y'), T.pred, T.res], ...S.points.map((p, i) => [p[0], p[1], r.pred[i], p[1] - r.pred[i]])];
  return '\ufeff' + rows.map(a => a.map(q).join(en ? ',' : ';')).join('\r\n');
}
const b64 = { enc: s => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), dec: s => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))) };
const ACTIONS = {
  png, svg: () => save(new Blob([figure()], { type: 'image/svg+xml' }), `${file()}.svg`), csv: () => save(new Blob([csv()], { type: 'text/csv;charset=utf-8' }), growing() ? `${file()}.csv` : 'ppm.csv'), print: () => window.print(),
  link: () => copy(`${location.origin}${location.pathname}?lang=${S.lang}#d=${b64.enc(JSON.stringify({ x: S.x, y: S.y, g: S.gen ?? undefined, p: S.points.flat() }))}`),
};

/* language and events */
function setLang(l, redraw = true) {
  const was = en(); S.lang = l; for (const rows of [S.rows, source?.back[0], undo?.[0]]) rows?.forEach(r => r.forEach((c, j) => { r[j] = rewrite(c, was, en()); })); // the numbers already in the table change their decimal mark too
  try { localStorage.setItem('ppm-lang', l); } catch { /* not kept in private mode */ }
  const T = t(); document.documentElement.lang = locale(); document.title = T.title; document.querySelectorAll('[data-t]').forEach(e => { e.textContent = T[e.dataset.t]; });
  $('#langs').setAttribute('aria-label', T.lang); document.querySelectorAll('[data-lang]').forEach(b => b.setAttribute('aria-pressed', b.dataset.lang === l)); $('#dl').textContent = T.dl; $('#a11y').href = `acessibilidade.html#${l}`;
  for (const k of ['x', 'y']) { const i = $(`#${k}name`); i.placeholder = k; i.setAttribute('aria-label', T[k + 'name']); }
  $('#examples').innerHTML = `<option value="">${T.choose}</option>` + EXAMPLES.map(([id, d], i) => `<option value="${i}">${name(id)}, ${T.sheet(d.length)}</option>`).join('');
  menu();
  if (redraw) { drawRows(); count(); render(); }
}
function menu() { const T = t(), G = S.view === 'growth' ? { pngd: GROW[S.lang].pngd, csvd: GROW[S.lang].csvd } : {}; $('#menu').innerHTML = ['png', 'svg', 'csv', 'print', 'link'].map(k => `<button type="button" data-do="${k}"><b>${T[k]}</b><span>${G[k + 'd'] ?? T[k + 'd']}</span></button>`).join(''); }
const openExample = i => load(EXAMPLES[i][1].map(p => p.map(cellText)));
$('#langs').onclick = e => { const l = e.target.dataset.lang; if (l) setLang(l); };
$('#examples').onchange = e => { if (e.target.value) openExample(+e.target.value); };
$('#clear').onclick = () => { const old = [S.rows, S.x, S.y, S.gen]; $('#examples').value = ''; load([]); $('#rows input').focus(); undo = old; };
/* test data: drawn from a fitted model; the fit and the data they came from are kept, to draw again or go back */
$('#gen').onclick = () => {
  const { res, sel, points } = source ?? S, xs = points.map(p => p[0]);
  $('#gen-model').innerHTML = res.ranked.map(r => `<option value="${r.id}"${r.id === sel ? ' selected' : ''}>${name(r.id)}</option>`).join('');
  $('#gen-lo').value = cellText(source?.lo ?? Math.min(...xs)); $('#gen-hi').value = cellText(source?.hi ?? Math.max(...xs)); $('#gen-bad').textContent = ''; $('#gen-box').showModal();
};
$('#gen-no').onclick = () => $('#gen-box').close();
$('#gen-box form').onsubmit = e => {
  const from = source ?? { res: S.res, points: S.points, back: [S.rows, S.x, S.y, S.gen] }, id = $('#gen-model').value, [lo, hi, n, noise] = ['lo', 'hi', 'n', 'noise'].map(k => number($(`#gen-${k}`).value)), r = from.res.ranked.find(q => q.id === id);
  const bad = !(hi > lo) ? 'range' : !(Number.isInteger(n) && n >= MIN && n <= MAX) ? 'n' : !(noise >= 0 && noise <= 100) ? 'noise' : null, pts = bad ? [] : generate(curve(r), lo, hi, n, noise);
  if (bad || pts.length < MIN) { e.preventDefault(); $('#gen-bad').textContent = t().genbad[bad ?? 'none']; return $(`#gen-${{ range: 'hi', none: 'lo' }[bad ?? 'none'] ?? bad}`).focus(); }
  $('#examples').value = ''; undo = null; load(pts.map(p => p.map(cellText)), S.x, S.y, id); source = { ...from, sel: id, lo, hi }; $('#ungen').hidden = false;
};
$('#ungen').onclick = () => { load(...source.back); $('#gen').focus(); };
let undo = null; // Ctrl+Z right after clearing brings the data back
document.addEventListener('keydown', e => { if (undo && (e.ctrlKey || e.metaKey) && e.key === 'z') { e.preventDefault(); const u = undo; undo = null; load(...u); } });
$('#menu').onclick = e => { const b = e.target.closest('[data-do]'); if (b) { $('#menu').hidePopover(); ACTIONS[b.dataset.do](); } };
for (const k of ['x', 'y']) $(`#${k}name`).oninput = e => { S[k] = e.target.value; if (S.state === 'ok') { drawChart(); showDetail(); } };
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
  const g = pasted(cells(e.clipboardData.getData('text')), en()); if (g.length < 2 && (g[0]?.length ?? 0) < 2) return;
  e.preventDefault(); undo = null;
  let r = +(e.target.dataset.r ?? 0), c = +(e.target.dataset.c ?? 0); const wide = g.some(q => q.length > 1), first = g[0];
  if (wide) c = 0;
  if (first.every(v => v && Number.isNaN(number(v))) && g.length > 1) { g.shift(); if (wide) { [S.x, S.y] = first; $('#xname').value = S.x; $('#yname').value = S.y ?? ''; S.y ??= ''; } else { S[c ? 'y' : 'x'] = first[0]; $(c ? '#yname' : '#xname').value = first[0]; } }
  if (wide && r === 0) { S.rows = []; S.gen = source = null; $('#ungen').hidden = true; } // a full paste at the top replaces what was there
  S.over = r + g.length > MAX;
  g.slice(0, MAX - r).forEach((q, i) => { const k = r + i; while (S.rows.length <= k) S.rows.push(['', '']); if (wide) S.rows[k] = [q[0] ?? '', q[1] ?? '']; else S.rows[k][c] = q[0]; });
  $('#examples').value = ''; drawRows(); changed(0);
});
$('#result').addEventListener('click', e => {
  if (e.target.id === 'latex') return copy(TEXT[S.sel].tex.replace(/\\cases\{(.*?)\}\{(x<R)\}\{M\}\{x≥R\}/, '\\begin{cases}$1 & x<R\\\\ M & x\\ge R\\end{cases}').replace(/β/g, '\\beta').replace(/λ/g, '\\lambda '));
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
let start = null;
try {
  if (location.hash.startsWith('#d=')) { const d = JSON.parse(b64.dec(location.hash.slice(3))), p = d.p.map(Number); if (p.every(Number.isFinite)) start = [Array.from({ length: p.length / 2 }, (_, i) => [cellText(p[2 * i]), cellText(p[2 * i + 1])]), String(d.x ?? ''), String(d.y ?? ''), d.g]; history.replaceState(null, '', location.pathname + location.search); }
  else { const d = JSON.parse(saved(KEY)); if (d?.rows?.length) start = [d.rows.map(r => r.map(c => rewrite(String(c ?? ''), d.l === 'en', en()))), d.x, d.y, d.g]; }
} catch { /* broken link or storage: open the example */ }
if (start) load(...start); else { $('#examples').value = '0'; openExample(0); }
