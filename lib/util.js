// Small utilities shared across modules.

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

export const el = (tag, attrs = {}, children = []) => {
  const node = tag.startsWith('svg:') || tag === 'svg' || tag === 'g' || tag === 'rect' ||
    tag === 'path' || tag === 'text' || tag === 'line' || tag === 'circle' ||
    tag === 'polyline' || tag === 'polygon'
    ? document.createElementNS('http://www.w3.org/2000/svg', tag.replace(/^svg:/, ''))
    : document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') node.setAttribute('class', v);
    else if (k === 'style' && typeof v === 'object') Object.assign(node.style, v);
    else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'html') node.innerHTML = v;
    else if (k in node && typeof node[k] !== 'function' && !(node instanceof SVGElement)) node[k] = v;
    else node.setAttribute(k, v);
  }
  for (const c of [].concat(children)) {
    if (c == null || c === false) continue;
    node.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return node;
};

export const uid = () => Math.random().toString(36).slice(2, 10);

export const todayISO = () => {
  const d = new Date();
  const tz = d.getTimezoneOffset() * 60000;
  return new Date(d - tz).toISOString().slice(0, 10);
};

export const ymd = (d) => {
  if (typeof d === 'string') return d.slice(0, 10);
  const tz = d.getTimezoneOffset() * 60000;
  return new Date(d - tz).toISOString().slice(0, 10);
};

export const parseISO = (s) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
};

export const daysBetween = (a, b) => Math.round((parseISO(b) - parseISO(a)) / 86400000);

export const addDays = (s, n) => {
  const d = parseISO(s);
  d.setDate(d.getDate() + n);
  return ymd(d);
};

export const formatMoney = (n, ccy = 'USD') => {
  const v = Number(n) || 0;
  if (ccy === 'KRW') return '₩' + Math.round(v).toLocaleString('en-US');
  return '$' + v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};

export const formatNum = (n, decimals = 0) => {
  const v = Number(n) || 0;
  return v.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
};

export const formatDelta = (n, ccy) => {
  const sign = n >= 0 ? '+' : '−';
  return sign + formatMoney(Math.abs(n), ccy);
};

export const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

export const debounce = (fn, ms) => {
  let t = null;
  const wrapped = (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), ms);
  };
  wrapped.flush = () => { clearTimeout(t); fn(); };
  return wrapped;
};

export const groupSum = (rows, keyFn, valFn) => {
  const m = new Map();
  for (const r of rows) {
    const k = keyFn(r);
    m.set(k, (m.get(k) || 0) + valFn(r));
  }
  return m;
};

export const niceDate = (s) => {
  const d = parseISO(s);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
};

export const longDate = (s) => {
  const d = parseISO(s);
  return d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
};

export const monthKey = (s) => s.slice(0, 7);
