// The window that asks for the link of the data and the line that tells its state (js/link.js reads it). Loaded only when a link is used.
import { WORDS, why } from './link.js';
import { esc } from './chart.js';

export function ask(lang, url, use) { // use(url): reads it and goes on; what it throws is shown here
  const T = WORDS[lang]; document.querySelector('#link-box')?.remove();
  document.body.insertAdjacentHTML('beforeend', `<dialog id="link-box" class="box" aria-labelledby="link-h"><form novalidate><h2 id="link-h">${T.h}</h2><p class="hint">${T.lead}</p>
    <label class="field"><span>${T.url}</span><input id="link-url" type="url" inputmode="url" autocomplete="off" spellcheck="false" maxlength="2000" value="${esc(url)}" aria-describedby="link-bad"></label><p class="bad" id="link-bad" role="alert"></p>
    <div class="link-how"><h3>${T.formats}</h3><ul>${T.list.map(x => `<li>${x}</li>`).join('')}</ul></div>
    <div class="pair"><button type="submit" class="btn">${T.go}</button><button type="button" class="btn ghost">${T.cancel}</button></div></form></dialog>`);
  const box = document.querySelector('#link-box'), go = box.querySelector('[type=submit]'), input = box.querySelector('input');
  box.querySelector('.ghost').onclick = () => box.close(); box.onclose = () => box.remove();
  box.querySelector('form').onsubmit = async e => {
    e.preventDefault(); if (go.disabled) return; go.disabled = true; go.textContent = T.wait; box.querySelector('.bad').textContent = '';
    try { await use(input.value.trim(), () => box.isConnected); box.close(); } catch (x) { if (!box.isConnected) return; box.querySelector('.bad').textContent = T.err[why(x)]; go.disabled = false; go.textContent = T.go; input.focus(); }
  };
  box.showModal(); input.select();
}
export const state = (lang, { t, failed, mean }, clock) => { const T = WORDS[lang]; return `<p><b>${T.on}</b> ${t ? T.last(clock(t)) : T.never}</p>${mean ? `<p>${T.mean[mean]}</p>` : ''}${failed ? `<p class="bad" role="alert">${T.err[failed]}</p>` : ''}<p class="feed-acts">${['now', 'change', 'stop'].map(k => `<button type="button" class="link" data-feed="${k}">${T[k]}</button>`).join('')}</p>`; };
