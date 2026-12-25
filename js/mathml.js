// Small LaTeX subset -> MathML, enough for the equations in text.js.
export function mathml(tex, block = false) {
  let i = 0;
  const group = () => { if (tex[i] !== '{') return atom(); i++; const r = row('}'); i++; return r; };
  const atom = () => {
    const c = tex[i];
    if (c === '\\') {
      const w = /^\\([a-z]+)/.exec(tex.slice(i))[1]; i += w.length + 1;
      if (w === 'frac') return `<mfrac>${group()}${group()}</mfrac>`;
      if (w === 'quad') return '<mspace width="1em"/>';
      if (w === 'cases') { const g = [group(), group(), group(), group()]; const td = v => `<mtd style="text-align:left;padding-right:.9em">${v}</mtd>`; return `<mrow><mo stretchy="true">{</mo><mtable><mtr>${td(g[0])}${td(g[1])}</mtr><mtr>${td(g[2])}${td(g[3])}</mtr></mtable></mrow>`; }
      return `<mi mathvariant="normal">${w}</mi>`;
    }
    i++;
    if (/\d/.test(c)) { let n = c; while (/\d/.test(tex[i] ?? '')) n += tex[i++]; return `<mn>${n}</mn>`; }
    if (/\p{L}/u.test(c)) return `<mi>${c}</mi>`;
    return `<mo${/[()[\]]/.test(c) ? ' stretchy="false"' : ''}>${{ '-': '−', '<': '&lt;' }[c] ?? c}</mo>`;
  };
  const row = end => {
    let out = '';
    while (i < tex.length && tex[i] !== end) {
      let a = atom();
      if (tex[i] === '_') { i++; const s = group(); if (tex[i] === '^') { i++; a = `<msubsup>${a}${s}${group()}</msubsup>`; } else a = `<msub>${a}${s}</msub>`; }
      else if (tex[i] === '^') { i++; a = `<msup>${a}${group()}</msup>`; }
      out += a;
    }
    return `<mrow>${out}</mrow>`;
  };
  return `<math${block ? ' display="block"' : ''}>${row()}</math>`;
}
