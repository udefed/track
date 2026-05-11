// Custom SVG chart primitives. No deps.
// All charts return a single SVG element you can append directly.

import { el, addDays, ymd, parseISO, clamp, niceDate } from './util.js';

const NS = 'http://www.w3.org/2000/svg';
const svg = (attrs = {}) => {
  const s = document.createElementNS(NS, 'svg');
  for (const [k, v] of Object.entries(attrs)) s.setAttribute(k, v);
  return s;
};
const node = (tag, attrs = {}) => {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v !== null && v !== undefined) n.setAttribute(k, v);
  return n;
};

// ─────────────────────────────────────────────────────────────
// Heatmap (GitHub-style). values: Map<dateISO, number>.
// days: how many days back from `end`. cellSize / gap optional.
// monochrome: alpha-graded; tooltipFmt optional for hover title.
// ─────────────────────────────────────────────────────────────
export const heatmap = ({
  values,
  end = ymd(new Date()),
  days = 182,
  cell = 12,
  gap = 3,
  color = '#a3e635',
  emptyColor = '#1b1b24',
  tooltipFmt = (date, v) => `${date}: ${v}`,
  maxOverride = null,
} = {}) => {
  // Align start to the week boundary (Sunday=0).
  const endDate = parseISO(end);
  const startDate = parseISO(end);
  startDate.setDate(endDate.getDate() - (days - 1));
  while (startDate.getDay() !== 0) startDate.setDate(startDate.getDate() - 1);

  const totalDays = Math.round((endDate - startDate) / 86400000) + 1;
  const cols = Math.ceil(totalDays / 7);

  const w = cols * (cell + gap);
  const h = 7 * (cell + gap) + 18;

  const max = maxOverride != null ? maxOverride : Math.max(1, ...Array.from(values?.values?.() || []));

  const root = svg({ width: w, height: h, viewBox: `0 0 ${w} ${h}`, class: 'heatmap' });
  // Month labels along top
  let lastMonth = -1;
  for (let i = 0; i < totalDays; i++) {
    const d = new Date(startDate);
    d.setDate(startDate.getDate() + i);
    if (d.getDate() <= 7) {
      const m = d.getMonth();
      if (m !== lastMonth) {
        const col = Math.floor(i / 7);
        const x = col * (cell + gap);
        const t = node('text', { x, y: 10, 'font-size': 10 });
        t.textContent = d.toLocaleDateString('en-US', { month: 'short' });
        root.append(t);
        lastMonth = m;
      }
    }
  }
  const yOff = 14;
  for (let i = 0; i < totalDays; i++) {
    const d = new Date(startDate);
    d.setDate(startDate.getDate() + i);
    const iso = ymd(d);
    const v = values?.get?.(iso) || 0;
    const col = Math.floor(i / 7);
    const row = d.getDay();
    const x = col * (cell + gap);
    const y = yOff + row * (cell + gap);
    const intensity = v <= 0 ? 0 : clamp(v / max, 0.15, 1);
    const fill = v <= 0 ? emptyColor : color;
    const rect = node('rect', {
      x, y, width: cell, height: cell, rx: 2,
      fill,
      'fill-opacity': v <= 0 ? 1 : intensity,
    });
    const title = node('title');
    title.textContent = tooltipFmt(iso, v);
    rect.append(title);
    root.append(rect);
  }
  return root;
};

// ─────────────────────────────────────────────────────────────
// Line/area chart. points: [{x: ISO, y: number}].
// ─────────────────────────────────────────────────────────────
export const lineChart = ({
  points,
  width = 600,
  height = 180,
  color = '#22d3ee',
  fill = true,
  showAxis = true,
  ySuffix = '',
  yPrefix = '',
} = {}) => {
  const pad = { l: 36, r: 10, t: 10, b: 22 };
  const W = width, H = height;
  const root = svg({ viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none', width: '100%', height });
  if (!points || points.length === 0) {
    const t = node('text', { x: W / 2, y: H / 2, 'text-anchor': 'middle', 'font-size': 12 });
    t.textContent = 'No data yet';
    root.append(t);
    return root;
  }
  const xs = points.map((_, i) => i);
  const ys = points.map((p) => p.y);
  const minY = Math.min(...ys), maxY = Math.max(...ys);
  const yRange = maxY - minY || 1;
  const yMin = minY - yRange * 0.08;
  const yMax = maxY + yRange * 0.08;
  const xScale = (i) => pad.l + (i / Math.max(1, xs.length - 1)) * (W - pad.l - pad.r);
  const yScale = (v) => pad.t + (1 - (v - yMin) / (yMax - yMin)) * (H - pad.t - pad.b);

  if (showAxis) {
    // Y gridlines (4 lines)
    for (let i = 0; i <= 3; i++) {
      const yv = yMin + (i / 3) * (yMax - yMin);
      const y = yScale(yv);
      const ln = node('line', { x1: pad.l, x2: W - pad.r, y1: y, y2: y, stroke: '#1f1f28', 'stroke-width': 1 });
      root.append(ln);
      const lbl = node('text', { x: pad.l - 6, y: y + 3, 'text-anchor': 'end', 'font-size': 10 });
      lbl.textContent = `${yPrefix}${formatTick(yv)}${ySuffix}`;
      root.append(lbl);
    }
    // X labels (first / mid / last)
    const idxs = points.length <= 1 ? [0] : [0, Math.floor(points.length / 2), points.length - 1];
    for (const i of idxs) {
      const t = node('text', { x: xScale(i), y: H - 6, 'text-anchor': 'middle', 'font-size': 10 });
      t.textContent = niceDate(points[i].x);
      root.append(t);
    }
  }

  const path = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${xScale(i)} ${yScale(p.y)}`).join(' ');
  if (fill) {
    const fp = `${path} L ${xScale(points.length - 1)} ${H - pad.b} L ${xScale(0)} ${H - pad.b} Z`;
    const grad = node('linearGradient', { id: `g-${Math.random().toString(36).slice(2)}`, x1: 0, x2: 0, y1: 0, y2: 1 });
    const id = grad.getAttribute('id');
    const s1 = node('stop', { offset: '0%', 'stop-color': color, 'stop-opacity': 0.4 });
    const s2 = node('stop', { offset: '100%', 'stop-color': color, 'stop-opacity': 0 });
    grad.append(s1, s2);
    const defs = node('defs');
    defs.append(grad);
    root.append(defs);
    root.append(node('path', { d: fp, fill: `url(#${id})` }));
  }
  root.append(node('path', { d: path, stroke: color, 'stroke-width': 2, fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));

  // Last-point dot
  const last = points[points.length - 1];
  root.append(node('circle', { cx: xScale(points.length - 1), cy: yScale(last.y), r: 3, fill: color }));

  return root;
};

// ─────────────────────────────────────────────────────────────
// Bar chart. points: [{x: label, y: number, color?}].
// ─────────────────────────────────────────────────────────────
export const barChart = ({
  points,
  width = 600,
  height = 160,
  color = '#a78bfa',
  positiveNegative = false,
} = {}) => {
  const pad = { l: 30, r: 8, t: 10, b: 22 };
  const W = width, H = height;
  const root = svg({ viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none', width: '100%', height });
  if (!points || points.length === 0) {
    const t = node('text', { x: W / 2, y: H / 2, 'text-anchor': 'middle', 'font-size': 12 });
    t.textContent = 'No data yet';
    root.append(t);
    return root;
  }
  const ys = points.map((p) => p.y);
  const minY = positiveNegative ? Math.min(0, ...ys) : 0;
  const maxY = Math.max(0, ...ys);
  const yRange = (maxY - minY) || 1;
  const yScale = (v) => pad.t + (1 - (v - minY) / yRange) * (H - pad.t - pad.b);
  const zeroY = yScale(0);

  const barW = (W - pad.l - pad.r) / points.length;
  const gap = Math.max(2, barW * 0.2);

  // Zero line
  root.append(node('line', { x1: pad.l, x2: W - pad.r, y1: zeroY, y2: zeroY, stroke: '#26262f' }));

  points.forEach((p, i) => {
    const x = pad.l + i * barW + gap / 2;
    const w = Math.max(1, barW - gap);
    const y0 = yScale(p.y);
    const y = p.y >= 0 ? y0 : zeroY;
    const h = Math.abs(zeroY - y0);
    const fill = p.color || (positiveNegative ? (p.y >= 0 ? '#34d399' : '#f87171') : color);
    const r = node('rect', { x, y, width: w, height: h, rx: 3, fill, 'fill-opacity': 0.9 });
    const title = node('title');
    title.textContent = `${p.x}: ${p.y}`;
    r.append(title);
    root.append(r);
  });

  // X labels (sparse if many bars)
  const stride = Math.max(1, Math.ceil(points.length / 6));
  points.forEach((p, i) => {
    if (i % stride !== 0 && i !== points.length - 1) return;
    const t = node('text', { x: pad.l + i * barW + barW / 2, y: H - 6, 'text-anchor': 'middle', 'font-size': 10 });
    t.textContent = p.x;
    root.append(t);
  });

  return root;
};

// ─────────────────────────────────────────────────────────────
// Donut chart. slices: [{label, value, color}].
// ─────────────────────────────────────────────────────────────
export const donut = ({
  slices,
  size = 140,
  thickness = 18,
  centerLabel = '',
  centerSub = '',
} = {}) => {
  const W = size, H = size;
  const root = svg({ viewBox: `0 0 ${W} ${H}`, width: size, height: size });
  const r = size / 2 - 4;
  const innerR = r - thickness;
  const cx = W / 2, cy = H / 2;
  const total = slices.reduce((s, x) => s + x.value, 0) || 1;
  let acc = -Math.PI / 2;
  // Background ring
  root.append(node('circle', { cx, cy, r: r - thickness / 2, fill: 'none', stroke: '#1b1b24', 'stroke-width': thickness }));
  for (const s of slices) {
    if (s.value <= 0) continue;
    const angle = (s.value / total) * Math.PI * 2;
    const x1 = cx + Math.cos(acc) * r;
    const y1 = cy + Math.sin(acc) * r;
    const x2 = cx + Math.cos(acc + angle) * r;
    const y2 = cy + Math.sin(acc + angle) * r;
    const xi2 = cx + Math.cos(acc + angle) * innerR;
    const yi2 = cy + Math.sin(acc + angle) * innerR;
    const xi1 = cx + Math.cos(acc) * innerR;
    const yi1 = cy + Math.sin(acc) * innerR;
    const large = angle > Math.PI ? 1 : 0;
    const d = `M ${x1} ${y1} A ${r} ${r} 0 ${large} 1 ${x2} ${y2} L ${xi2} ${yi2} A ${innerR} ${innerR} 0 ${large} 0 ${xi1} ${yi1} Z`;
    const path = node('path', { d, fill: s.color, 'fill-opacity': 0.95 });
    const title = node('title');
    title.textContent = `${s.label}: ${s.value.toLocaleString()}`;
    path.append(title);
    root.append(path);
    acc += angle;
  }
  if (centerLabel) {
    const t = node('text', { x: cx, y: cy - 2, 'text-anchor': 'middle', 'font-size': 18, 'font-weight': 700, fill: '#ececf2' });
    t.textContent = centerLabel;
    root.append(t);
  }
  if (centerSub) {
    const t = node('text', { x: cx, y: cy + 14, 'text-anchor': 'middle', 'font-size': 10 });
    t.textContent = centerSub;
    root.append(t);
  }
  return root;
};

// ─────────────────────────────────────────────────────────────
// Progress ring (single value 0..1).
// ─────────────────────────────────────────────────────────────
export const ring = ({ value = 0, size = 80, thickness = 8, color = '#22d3ee', label = '' } = {}) => {
  const W = size, H = size;
  const cx = W / 2, cy = H / 2;
  const r = size / 2 - thickness;
  const c = 2 * Math.PI * r;
  const v = clamp(value, 0, 1);
  const root = svg({ viewBox: `0 0 ${W} ${H}`, width: size, height: size });
  root.append(node('circle', { cx, cy, r, stroke: '#1f1f28', 'stroke-width': thickness, fill: 'none' }));
  root.append(node('circle', {
    cx, cy, r, stroke: color, 'stroke-width': thickness, fill: 'none',
    'stroke-dasharray': c,
    'stroke-dashoffset': c * (1 - v),
    'stroke-linecap': 'round',
    transform: `rotate(-90 ${cx} ${cy})`,
  }));
  const t = node('text', { x: cx, y: cy + 4, 'text-anchor': 'middle', 'font-size': 14, 'font-weight': 700, fill: '#ececf2' });
  t.textContent = label || `${Math.round(v * 100)}%`;
  root.append(t);
  return root;
};

// ─────────────────────────────────────────────────────────────
// Sparkline (tiny inline trend, no axis).
// ─────────────────────────────────────────────────────────────
export const sparkline = ({ values, width = 80, height = 24, color = '#22d3ee' } = {}) => {
  const root = svg({ viewBox: `0 0 ${width} ${height}`, width, height });
  if (!values || values.length < 2) return root;
  const min = Math.min(...values), max = Math.max(...values);
  const r = max - min || 1;
  const path = values.map((v, i) => {
    const x = (i / (values.length - 1)) * (width - 2) + 1;
    const y = height - 1 - ((v - min) / r) * (height - 2);
    return `${i === 0 ? 'M' : 'L'} ${x} ${y}`;
  }).join(' ');
  root.append(node('path', { d: path, stroke: color, 'stroke-width': 1.5, fill: 'none', 'stroke-linecap': 'round' }));
  return root;
};

// ─────────────────────────────────────────────────────────────
// Tick formatter — auto K/M abbreviations
// ─────────────────────────────────────────────────────────────
const formatTick = (v) => {
  const abs = Math.abs(v);
  if (abs >= 1_000_000) return (v / 1_000_000).toFixed(1).replace(/\.0$/, '') + 'M';
  if (abs >= 1_000) return (v / 1_000).toFixed(1).replace(/\.0$/, '') + 'k';
  if (Number.isInteger(v)) return String(v);
  return v.toFixed(2).replace(/\.?0+$/, '');
};
