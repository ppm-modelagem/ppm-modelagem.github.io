// "Taxa por período", in Calcular: the mean change of the selected curve in each period, its relative rate, the chart and the table.
import { schedule, speed, stepFor, ROWS } from '../engine/calc.js';
import { rateChart, esc } from './chart.js';

export const RATE = {
  pt: {
    h: 'Taxa por período', step: X => `Mostrar a cada (${X})`, d: 'Cada barra é a variação média de y no período. A linha é a taxa relativa da curva (velocidade / y).', zero: ' Ela não é mostrada onde y está perto de zero.', bar: (Y, u) => `Variação média de ${Y}${u}`, to: 'a', each: 'por unidade de x',
    gain: Y => `Variação de ${Y}`, mean: 'Variação média', v: 'Velocidade', rgr: 'Taxa relativa', png: 'Gráfico em PNG', file: 'taxa-por-periodo', bad: 'Informe um valor maior que 0.', cut: n => `São mostradas as primeiras ${n} linhas. Aumente o intervalo para ver a curva toda.`,
    note: X => `A variação é contada desde a linha anterior, e a variação média é dividida pelo intervalo de ${X}. A velocidade e a taxa relativa são as do próprio ponto.`,
  },
  en: {
    h: 'Rate by period', step: X => `Show every (${X})`, d: 'Each bar is the average change in y over the period. The line is the relative rate of the curve (velocity / y).', zero: ' It is not shown where y is close to zero.', bar: (Y, u) => `Average change in ${Y}${u}`, to: 'to', each: 'per unit of x',
    gain: Y => `Change in ${Y}`, mean: 'Average change', v: 'Velocity', rgr: 'Relative rate', png: 'Chart as PNG', file: 'rate-by-period', bad: 'Enter a value above 0.', cut: n => `The first ${n} rows are shown. Increase the interval to see the whole curve.`,
    note: X => `The change is counted from the previous row, and the average change is divided by the interval of ${X}. The velocity and the relative rate are those of the point itself.`,
  },
  es: {
    h: 'Tasa por período', step: X => `Mostrar cada (${X})`, d: 'Cada barra es la variación media de y en el período. La línea es la tasa relativa de la curva (velocidad / y).', zero: ' No se muestra donde y está cerca de cero.', bar: (Y, u) => `Variación media de ${Y}${u}`, to: 'a', each: 'por unidad de x',
    gain: Y => `Variación de ${Y}`, mean: 'Variación media', v: 'Velocidad', rgr: 'Tasa relativa', png: 'Gráfico en PNG', file: 'tasa-por-periodo', bad: 'Indique un valor mayor que 0.', cut: n => `Se muestran las primeras ${n} filas. Aumente el intervalo para ver toda la curva.`,
    note: X => `La variación se cuenta desde la fila anterior, y la variación media se divide por el intervalo de ${X}. La velocidad y la tasa relativa son las del propio punto.`,
  },
};
// The unit written in the name of a column, "Peso (kg)", and the one of a rate, "kg/mês". A dose in % gives none: "g/%" would say nothing.
const ONE = { dias: 'dia', semanas: 'semana', meses: 'mês', anos: 'ano', horas: 'hora', minutos: 'minuto', days: 'day', weeks: 'week', months: 'month', years: 'year', hours: 'hour', minutes: 'minute', 'días': 'día', 'años': 'año' };
const plain = name => { const s = name.trim().toLowerCase(); return ONE[s] || Object.values(ONE).includes(s) ? s : ''; }, within = name => /\((?!\d+ )([^()]{1,16})\)\s*$/.exec(name)?.[1].trim() ?? plain(name), one = u => u.includes('%') ? '' : ONE[u.toLowerCase()] ?? u;

export { within }; export const several = u => Object.keys(ONE).find(k => ONE[k] === u) ?? u; // a column called Dia: 20 dias

// c: { m, r, lo, hi, step: what was typed, T, X, Y (names of the axes), number, fmt, pct, num, cellText }
export const stepOf = c => c.step.trim() ? c.number(c.step) : stepFor(c.hi - c.lo);
export const rowsOf = c => { const s = stepOf(c); return s > 0 ? schedule(c.m, c.r.p, c.lo, c.hi, s) : null; };
// The relative rate is left out where y is below 2% of its highest value: there it grows without limit and would flatten all the rest.
export function rateData(c) {
  const { T, m, r, lo } = c, rows = rowsOf(c) ?? [], end = rows.at(-1)?.x ?? c.hi, ux = one(within(c.X)), uy = within(c.Y), unit = within(c.X), rate = ux && uy ? `${uy}/${ux}` : '', v = speed(m, r.p, lo, c.hi);
  const bars = rows.slice(1).map((q, i) => ({ a: rows[i].x, b: q.x, v: q.mean, row: q })).filter(q => Number.isFinite(q.v)), P = Array.from({ length: 301 }, (_, i) => { const x = lo + (end - lo) * i / 300; return [x, m.f(x, r.p), v(x)]; });
  const most = Math.max(...P.map(p => Math.abs(p[1])).filter(Number.isFinite)), rel = P.map(([x, y, s]) => [x, y > .02 * most && Number.isFinite(s) ? s / y : null]), best = bars.reduce((a, q) => Math.abs(q.v) > Math.abs(a) ? q.v : a, 0);
  return { bars, rel, lo, hi: end, rate, ux: several(unit), names: [rate ? T.bar(c.Y.replace(/\s*\([^()]*\)\s*$/, '') || c.Y, ` (${rate})`) : T.bar(c.Y, ` ${T.each}`), T.rgr + (ux ? ` (%/${ux})` : '')], xName: c.X, num: c.num, pct: s => c.num(+(s * 100).toPrecision(6)) + '%', label: `${T.h}: ${c.X}, ${c.Y}`, top: c.num(+best.toPrecision(4)), cut: rel.some(p => p[1] === null) };
}
export const ratePart = c => `<div class="part"><h3>${c.T.h}</h3><div class="calc-in"><label class="field"><span>${esc(c.T.step(c.X))}</span><input id="calc-step" data-calc="step" value="${esc(c.step)}" placeholder="${esc(c.cellText(stepFor(c.hi - c.lo)))}" inputmode="decimal" class="short" autocomplete="off"></label></div>
  <figure id="calc-rate" hidden><div class="rateplot"></div><figcaption class="small"></figcaption><button type="button" class="btn ghost" id="rate-png">${c.T.png}</button></figure><div id="calc-tab" aria-live="polite"></div></div>`;
export function drawRate(root, c) {
  const { T, fmt, pct } = c, rows = rowsOf(c), box = root.querySelector('#calc-rate'), tab = root.querySelector('#calc-tab'), X = esc(c.X), Y = esc(c.Y), o = rateData(c), unit = o.ux ? ` ${esc(o.ux)}` : '', rate = o.rate ? ` ${esc(o.rate)}` : '';
  tab.innerHTML = !rows ? `<p class="bad">${T.bad}</p>` : `<div class="scroll obs" tabindex="0" role="region" aria-label="${T.h}"><table class="t"><thead><tr>${[X, Y, T.gain(Y), T.mean, T.v, T.rgr].map(h => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${rows.map((q, i) => `<tr><td>${fmt(q.x)}</td><td><b>${fmt(q.y)}</b></td><td>${i ? fmt(q.gain) : ''}</td><td>${i ? fmt(q.mean) : ''}</td><td>${fmt(q.v)}</td><td>${q.y > 0 && Number.isFinite(q.rgr) ? pct(q.rgr) : ''}</td></tr>`).join('')}</tbody></table></div><p class="small">${T.note(X)}</p>${rows.length > ROWS ? `<p class="small">${T.cut(rows.length)}</p>` : ''}`;
  box.hidden = o.bars.length < 2; if (box.hidden) return;
  const el = box.querySelector('.rateplot'), W = Math.max(320, Math.min(900, el.clientWidth || 700)), g = rateChart({ ...o, W, H: Math.round(Math.max(340, Math.min(430, W * .62))) });
  el.innerHTML = g.svg + '<div class="tip"></div>'; box.querySelector('figcaption').textContent = T.d + (o.cut ? T.zero : '');
  const svg = el.firstElementChild, tip = el.lastElementChild, hot = svg.querySelector('.hot'); svg.onpointerleave = () => { tip.classList.remove('on'); hot.innerHTML = ''; };
  svg.onpointermove = svg.onpointerdown = e => {
    const b = svg.getBoundingClientRect(), k = b.width / W, x = g.x0 + ((e.clientX - b.left) / k - g.left) / (g.right - g.left) * (g.x1 - g.x0), q = o.bars.find(z => x < z.b) ?? o.bars.at(-1), u = g.sx(q.a), v = g.sx(q.b), at = (u + v) / 2 * k;
    hot.innerHTML = `<rect x="${u}" y="${g.top}" width="${v - u}" height="${g.yC - g.top}" fill="#eef4f9"/>`;
    tip.innerHTML = `<b>${fmt(q.a)} ${T.to} ${fmt(q.b)}${unit}</b><br>${T.gain(Y)}: <b>${fmt(q.row.gain)}</b><br>${T.mean}: <b>${fmt(q.v)}${rate}</b>${q.row.y > 0 && Number.isFinite(q.row.rgr) ? `<br>${T.rgr} (${fmt(q.b)}${unit}): <b>${pct(q.row.rgr)}</b>` : ''}`; tip.classList.add('on');
    const w = tip.offsetWidth, h = tip.offsetHeight, l = at + 14 + w > b.width ? at - 14 - w : at + 14; tip.style.transform = `translate(${Math.max(0, Math.min(l, b.width - w))}px, ${Math.max(0, Math.min(g.top * k + 50 - h / 2, b.height - h))}px)`;
  };
}
export const rateSheet = c => { const { T } = c, rows = rowsOf(c); return rows ? [[T.h, c.X, c.Y, T.gain(c.Y), T.mean, T.v, `${T.rgr} (%)`], rows.map(q => ['', q.x, q.y, q.gain, q.mean, q.v, q.y > 0 && Number.isFinite(q.rgr) ? q.rgr * 100 : null])] : null; };
export const ratePaper = c => rateChart({ ...rateData(c), W: 900, H: 640 }, true).svg;
