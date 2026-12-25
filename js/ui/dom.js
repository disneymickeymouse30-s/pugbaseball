import { se } from '../core/audio.js';
// iOS 13 など古いブラウザ向け
if (!Element.prototype.replaceChildren) Element.prototype.replaceChildren = function (...k) { this.textContent = ''; this.append(...k); };
/** 小さな DOM 生成ヘルパー。文字は必ず textNode で入れる */
export function h(tag, props = {}, ...kids) {
  const [name, ...cls] = tag.split('.'), el = document.createElement(name || 'div'); if (cls.length) el.className = cls.join(' ');
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'on') for (const [e, f] of Object.entries(v)) el.addEventListener(e, f);
    else if (k === 'style') for (const [p, x] of Object.entries(v)) (p.startsWith('--') ? el.style.setProperty(p, x) : (el.style[p] = x));
    else if (k === 'class') el.className += ' ' + v; else if (k in el && k !== 'list') el[k] = v; else el.setAttribute(k, v);
  }
  el.append(...kids.flat(9).filter(x => x != null && x !== false).map(x => (x instanceof Node ? x : String(x)))); return el;
}
export function btn(label, fn, cls = '', props = {}) {
  return h('button.btn', { type: 'button', class: cls, ...props, on: { click: e => { se(cls.includes('back') ? 'tap' : 'ok'); fn(e); } } }, label);
}
/** キャンバスの絵を DOM に貼る */
export function pic(src, rem, cls = '') {
  const c = document.createElement('canvas'); c.width = src.width; c.height = src.height; c.getContext('2d').drawImage(src, 0, 0); c.className = 'pic ' + cls; c.style.width = c.style.height = rem + 'rem'; c.setAttribute('aria-hidden', 'true'); return c;
}
/** 選択肢ボタンの列 */
export function choice(opts, value, on, label) {
  const box = h('div.choice', { role: 'group', 'aria-label': label });
  const draw = v => box.replaceChildren(...opts.map(([k, t, dis]) => h('button.opt', { type: 'button', class: k === v ? 'on' : '', disabled: dis, 'aria-pressed': k === v, on: { click: () => { se('tap'); draw(k); on(k); } } }, t)));
  draw(value); return box;
}
export function dialog(root, title, body, buttons) {
  return new Promise(ok => {
    const close = v => { el.remove(); ok(v); };
    const el = h('div.modal', { role: 'dialog', 'aria-modal': 'true', 'aria-label': title }, h('div.panel.dlg', {}, h('h2', {}, title), h('div.dlg-body', {}, body), h('div.row.end', {}, buttons.map(([v, t, c]) => btn(t, () => close(v), c || '')))));
    root.append(el); el.querySelector('.dlg .row .btn:last-child')?.focus({ preventScroll: true });
  });
}
