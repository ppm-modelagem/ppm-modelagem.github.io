// The "Growth" view: texts, tables, charts and the table for Excel of the growth analysis.
import { lineChart, paperPanels, esc } from './chart.js';
import { GROWREF, CRITREF } from './text.js';
export const FORCES = ['growth', 'maintenance', 'metabolic'];

// c: { r (engine/growth.js), T (texts), name, X, Y (axis names), cmp [{r, name, color, dash}], force, fmt, pct, num, box }
const part = (h, body) => `<div class="part"><h3>${h}</h3>${body}</div>`;
const table = (head, rows) => { // explicit roles: on a phone the rows become grids and would lose them
  const tr = c => `<tr role="row" style="--n:${head.length - 1}">${c}</tr>`;
  return `<div class="scroll"><table class="t gt" role="table"><thead role="rowgroup">${tr(head.map((h, i) => `<th role="columnheader" scope="col"${i ? '' : ' class="l"'}>${h}</th>`).join(''))}</thead><tbody role="rowgroup">${rows.map(r => tr(r.map((v, i) => i ? `<td role="cell">${v}</td>` : `<th role="rowheader" scope="row" class="l">${v}</th>`).join(''))).join('')}</tbody></table></div>`;
};
const chart = (id, name, note = '') => `<figure class="gc" data-k="${id}"><div class="ct"><h4>${name}</h4><p></p></div>${note ? `<p class="small">${note}</p>` : ''}<div class="gplot"></div></figure>`;
const tag = (s, name) => `<b>${s}</b> ${name}`;
const spans = (c, k) => { const f = c.r[k], a = [c.r.G[0].x, f.F1.x, c.r.Pi.x, f.F2.x, f.F3.x]; return [0, 1, 2, 3].map(i => [a[i], a[i + 1]]); };
const three = c => { const s = c.r.growth.sum, p = c.r.growth.part, w = c.r.weight, g = i => w[i].gain, a = spans(c, 'growth'), all = w.slice(1).reduce((t, q) => t + q.gain, 0); return [[a[0], g(1), s[0], p[0]], [[a[1][0], a[2][1]], g(2) + g(3), s[1] + s[2], p[1] + p[2]], [a[3], g(4), s[3], p[3]]].map(q => [q[0], q[1], q[1] / all, q[2], q[3]]); };
const at = c => [['', c.T.start], ['F1', c.T.F1], ['Pi', c.T.Pi], ['F2', c.T.F2], ['F3', c.T.F3]];

export function forcePart(c) {
  const { r, T, fmt, pct, force: k } = c, star = q => q.edge ? ' *' : '', f = r.Pi && r[k], edge = f && (f.F1.edge || f.F2.edge);
  return `<div class="seg" role="group" aria-label="${T.h.force}">${FORCES.map(q => `<button type="button" data-force="${q}" aria-pressed="${q === k}">${T.force[q]}</button>`).join('')}</div>${chart('force', T.forceOf[k])}${f ? table([T.point, esc(c.X), esc(c.Y), T.value], [
    [tag('F1', T.F1) + star(f.F1), fmt(f.F1.x), fmt(f.F1.y), fmt(f.F1.value)], [tag('Pi', T.Fi), fmt(r.Pi.x), fmt(r.Pi.y), '0'], [tag('F2', T.F2) + star(f.F2), fmt(f.F2.x), fmt(f.F2.y), fmt(f.F2.value)], [tag('F3', T.F3), fmt(f.F3.x), fmt(f.F3.y), fmt(f.F3.value)]])
    + (edge ? `<p class="small">${T.edge}</p>` : '') + table([T.phase, T.range(esc(c.X)), T.sum, T.part], [...spans(c, k).map((s, i) => [T.sums[i], `${fmt(s[0])} ${T.to} ${fmt(s[1])}`, fmt(f.sum[i]), pct(f.part[i])]), [T.total, '', fmt(f.sum.reduce((a, b) => a + b)), pct(1)]])
    + `<p class="small">${T.half(pct(f.part[0] + f.part[1]), pct(f.part[2] + f.part[3]))}</p>` : ''}`;
}
export function growthPart(c) {
  const { r, T, fmt, pct } = c; if (!r) return `<p class="note-box">${c.two ? T.two : T.bad}</p>`;
  const star = q => q.edge ? ' *' : '', X = esc(c.X), Y = esc(c.Y), P = r.Pi;
  const rates = `<dl class="stats">${[[T.vmax, fmt(r.fast.v)], [T.vmean, fmt(r.mean)], ...(r.share ? [[T.share, pct(r.share)]] : []), [T.kemax, `${fmt(r.ke.ke)}<span>${T.kex(fmt(r.ke.x), fmt(r.ke.y), X, Y)}</span>`]].map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`;
  return `<p class="lead2">${P ? T.peak(fmt(P.x), fmt(P.y), fmt(P.v), X, Y) : r.critical || !r.points ? (c.own ? T.nb : T.na) : T.none}</p>`
    + part(T.h.va, (c.cmp.length ? '<ul class="legend"></ul>' : '') + chart('v', T.v) + chart('a', T.a) + (P ? table([T.point, X, Y, T.a], [[tag('P1', T.P1) + star(r.P1), fmt(r.P1.x), fmt(r.P1.y), fmt(r.P1.value)], [tag('Pi', T.Pi), fmt(P.x), fmt(P.y), '0'], [tag('P2', T.P2) + star(r.P2), fmt(r.P2.x), fmt(r.P2.y), fmt(r.P2.value)]]) + (r.P1.edge || r.P2.edge ? `<p class="small">${T.edge}</p>` : '') : '') + rates)
    + (r.critical ? part(T.h.crit, `<p class="small">${T.critd}</p>` + table([T.point, X, Y], r.critical.map((q, j) => q ? [T.critof[j], fmt(q.x), fmt(q.y)] : [T.critof[j], T.nocrit, '']))) : '')
    + part(T.h.force, `<p class="small">${T.def(r.critical ? 100 : 3000)}</p><div class="force">${forcePart(c)}</div>`)
    + (P ? part(T.h.phases, `<p class="small">${T.threed}</p>` + table([T.phase, T.range(X), T.gain(Y), T.gainp, T.forcep], three(c).map((q, j) => [T.three[j], `${fmt(q[0][0])} ${T.to} ${fmt(q[0][1])}`, fmt(q[1]), pct(q[2]), pct(q[4])]))
      + `<h4>${T.at}</h4>` + table([T.point, X, Y, T.v, T.gainb, T.part], r.weight.map((q, j) => [j ? tag(...at(c)[j]) : T.start, fmt(q.x), fmt(q.y), fmt(q.v), j ? fmt(q.gain) : '', j ? pct(q.part) : '']))) : '')
    + part(T.h.energy, chart('ke', T.ke, T.ked) + chart('dec', T.dec, T.decd))
    + `<div class="refs"><h3>${c.ref}</h3>${[...GROWREF, ...(r.critical ? [CRITREF] : [])].map(q => `<p>${esc(q)}</p>`).join('')}</div>`;
}
const field = (c, id) => id === 'force' ? c.force : id;
const series = (r, k) => r.G.filter((_, i) => r.G.length < 500 || i % 10 === 0).map(q => [q.x, q[k] ?? NaN]);
export const refs = r => r?.Pi ? [{ x: r.P1.x, label: 'P1' }, { x: r.Pi.x, label: 'Pi' }, { x: r.P2.x, label: 'P2' }] : [];
export function drawGrowth(root, c) {
  if (!c.r) return; const list = [];
  for (const e of root.querySelectorAll('.gc')) {
    const id = e.dataset.k, k = field(c, id), box = e.querySelector('.gplot'), f = c.r.Pi && FORCES.includes(k) ? c.r[k] : null;
    const o = lineChart({ id, main: series(c.r, k), cmp: c.cmp.filter(q => q.r).map(q => ({ ...q, P: series(q.r, k) })), lo: c.lo, hi: c.hi, trim: k === 'dec', refs: f ? [{ x: f.F1.x, label: 'F1' }, { x: c.r.Pi.x, label: 'Pi' }, { x: f.F2.x, label: 'F2' }] : id === 'v' || id === 'a' ? refs(c.r) : [], num: c.num, label: c.T.chart(id === 'force' ? c.T.forceOf[k] : c.T[id], c.name), W: Math.max(320, Math.min(1000, box.clientWidth || 700)), H: 190 });
    box.innerHTML = o.svg; list.push({ ...o, k, svg: box.firstChild, out: e.querySelector('.ct p') });
  }
  const G = c.r.G, step = G[1].x - G[0].x, off = () => list.forEach(q => { q.svg.querySelector('.cross').innerHTML = ''; q.out.innerHTML = ''; });
  for (const q of list) { // one reading for all the charts at the same x
    q.svg.onpointerleave = off;
    q.svg.onpointermove = e => {
      const b = q.svg.getBoundingClientRect(), { s, m } = q, [, , W, H] = q.svg.getAttribute('viewBox').split(' ').map(Number), x = s.x0 + ((e.clientX - b.left) * W / b.width - m.l) / (W - m.l - m.r) * (s.x1 - s.x0);
      const g = G[Math.max(0, Math.min(G.length - 1, Math.round((x - G[0].x) / step)))];
      list.forEach(z => { const v = g[z.k], X = z.s.sx(g.x), y = z.s.sy(v), into = v !== null && y >= m.t && y <= H - m.b; z.out.innerHTML = `${esc(c.X)} = ${c.fmt(g.x)}: <b>${c.fmt(v)}</b>`; z.svg.querySelector('.cross').innerHTML = `<line class="c-cross" x1="${X}" x2="${X}" y1="${m.t}" y2="${H - m.b}"/>${into ? `<circle cx="${X}" cy="${y}" r="4.5" fill="var(--paper)" stroke="var(--pen)" stroke-width="2.5"/>` : ''}`; });
    };
  }
}
export const paperGrowth = c => paperPanels({ panels: ['v', 'a', c.force].map(k => ({ name: FORCES.includes(k) ? c.T.forceOf[k] : c.T[k], main: series(c.r, k), cmp: c.cmp.filter(q => q.r).map(q => ({ ...q, P: series(q.r, k) })) })), lo: c.lo, hi: c.hi, refs: refs(c.r), xName: c.X, name: c.name, num: c.num });
export function growthRows(c) { // for the CSV: everything, then the full columns of the workbook
  const { r, T } = c, X = c.X, Y = c.Y, mark = q => q.edge ? '*' : null, out = [[c.name], []];
  out.push([T.vmax, r.fast.v], [T.vmean, r.mean]); if (r.share) out.push([T.share, r.share]); out.push([], [T.kemax, X, Y], [r.ke.ke, r.ke.x, r.ke.y], []);
  if (r.critical) out.push([T.h.crit, X, Y], ...r.critical.map((q, i) => [T.critof[i], q?.x, q?.y]), []);
  if (r.Pi) {
    out.push([T.h.va, '', X, Y, T.a], ['P1', T.P1, r.P1.x, r.P1.y, r.P1.value, mark(r.P1)], ['Pi', T.Pi, r.Pi.x, r.Pi.y, 0], ['P2', T.P2, r.P2.x, r.P2.y, r.P2.value, mark(r.P2)], []);
    for (const k of FORCES) { const f = r[k]; out.push([T.forceOf[k], '', X, Y, T.value], ['F1', T.F1, f.F1.x, f.F1.y, f.F1.value, mark(f.F1)], ['Pi', T.Fi, r.Pi.x, r.Pi.y, 0], ['F2', T.F2, f.F2.x, f.F2.y, f.F2.value, mark(f.F2)], ['F3', T.F3, f.F3.x, f.F3.y, f.F3.value], [T.phase, '', T.range(X), '', T.sum, T.part], ...spans(c, k).map((s, i) => [T.sums[i], '', s[0], s[1], f.sum[i], f.part[i] * 100]), []); }
    out.push([T.h.phases, T.range(X), '', T.gain(Y), T.gainp, T.sum, T.forcep], ...three(c).map((q, i) => [T.three[i], q[0][0], q[0][1], q[1], q[2] * 100, q[3], q[4] * 100]), []);
    out.push([T.at, '', X, Y, T.v, T.gainb, T.part], ...r.weight.map((q, i) => [...at(c)[i], q.x, q.y, q.v, i ? q.gain : null, i ? q.part * 100 : null]), [T.edge], []);
  }
  out.push([X, Y, T.v, T.a, T.dec, T.ke, ...['metabolic', 'growth', 'maintenance'].map(k => T.forceOf[k])], ...r.G.map(q => [q.x, q.y, q.v, q.a, q.dec, q.ke, q.metabolic, q.growth, q.maintenance]));
  return out;
}
