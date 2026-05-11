// Body — weight, sleep, mood, resting HR. Line charts with 7-day moving avg.

import { el, uid, todayISO, formatNum, ymd } from '../lib/util.js';
import { commit } from '../lib/state.js';
import { lineChart, sparkline } from '../lib/charts.js';
import { openModal, closeModal, form } from '../lib/modal.js';

const movingAvg = (values, window = 7) => {
  const out = [];
  for (let i = 0; i < values.length; i++) {
    const s = Math.max(0, i - window + 1);
    const slice = values.slice(s, i + 1).filter((v) => v != null);
    out.push(slice.length ? slice.reduce((a, b) => a + b, 0) / slice.length : null);
  }
  return out;
};

export const render = (state) => {
  const card = el('div', { class: 'card', 'data-acc': 'body' });

  const sorted = [...state.body.metrics].sort((a, b) => a.date.localeCompare(b.date));
  const latest = sorted[sorted.length - 1] || {};

  card.append(el('div', { class: 'card-head' }, [
    el('div', {}, [
      el('h2', {}, 'Body'),
      el('div', { class: 'sub' }, `${sorted.length} entries · last ${latest.date || '—'}`),
    ]),
    el('div', { class: 'actions' }, [
      el('button', { class: 'btn tiny', onClick: () => openLog(latest) }, '＋ Today'),
    ]),
  ]));

  const body = el('div', { class: 'card-body' });

  body.append(el('div', { class: 'stats' }, [
    metricStat('Weight', latest.weight, 'kg', sorted.map((m) => m.weight), '#f472b6'),
    metricStat('Sleep', latest.sleepHours, 'h', sorted.map((m) => m.sleepHours), '#22d3ee'),
    metricStat('Mood', latest.mood, '/10', sorted.map((m) => m.mood), '#a3e635'),
    metricStat('Resting HR', latest.restingHr, 'bpm', sorted.map((m) => m.restingHr), '#fb923c'),
  ]));

  // Weight chart with 7-day MA
  const weights = sorted.filter((m) => m.weight != null);
  if (weights.length) {
    const pts = weights.map((m) => ({ x: m.date, y: m.weight }));
    body.append(el('div', { class: 'small muted', style: { marginTop: '4px' } }, 'Weight (kg)'));
    body.append(lineChart({ points: pts, color: '#f472b6', height: 150 }));
  }
  // Sleep chart
  const sleep = sorted.filter((m) => m.sleepHours != null);
  if (sleep.length) {
    const pts = sleep.map((m) => ({ x: m.date, y: m.sleepHours }));
    body.append(el('div', { class: 'small muted', style: { marginTop: '4px' } }, 'Sleep (hours)'));
    body.append(lineChart({ points: pts, color: '#22d3ee', height: 130 }));
  }

  card.append(body);
  return card;
};

const metricStat = (k, v, unit, series, color) => {
  const spark = series.filter((x) => x != null).slice(-30);
  const stat = el('div', { class: 'stat' }, [
    el('div', { class: 'k' }, k),
    el('div', { class: 'v acc' }, v != null ? `${formatNum(v, 1)} ${unit}` : '—'),
  ]);
  if (spark.length > 1) {
    const s = sparkline({ values: spark, width: 80, height: 22, color });
    s.style.marginTop = '6px';
    stat.append(s);
  }
  return stat;
};

const openLog = (latest) => {
  const f = form([
    { name: 'date', label: 'Date', type: 'date', value: todayISO() },
    { type: 'row', children: [
      { name: 'weight', label: 'Weight (kg)', type: 'number', step: '0.1', value: latest?.weight ?? '' },
      { name: 'sleepHours', label: 'Sleep (h)', type: 'number', step: '0.25', value: latest?.sleepHours ?? '' },
    ]},
    { type: 'row', children: [
      { name: 'mood', label: 'Mood 1-10', type: 'number', min: '1', max: '10', value: latest?.mood ?? '' },
      { name: 'restingHr', label: 'Resting HR', type: 'number', min: '0', value: latest?.restingHr ?? '' },
    ]},
    { name: 'note', label: 'Note', placeholder: 'optional', value: latest?.note || '' },
  ], {
    submitLabel: 'Save',
    onSubmit: (vals) => {
      commit((s) => {
        const idx = s.body.metrics.findIndex((m) => m.date === vals.date);
        if (idx >= 0) Object.assign(s.body.metrics[idx], vals);
        else s.body.metrics.push(vals);
      });
      closeModal();
    },
  });
  openModal({ title: 'Log body metrics', body: f });
};

export const quickAdd = () => openLog({});

export const pulse = (state) => {
  const sorted = [...state.body.metrics].sort((a, b) => a.date.localeCompare(b.date));
  if (sorted.length === 0) return null;
  const last = sorted[sorted.length - 1];
  const weights = sorted.filter((m) => m.weight != null).map((m) => m.weight);
  const avg = weights.length >= 7 ? weights.slice(-7).reduce((a, b) => a + b, 0) / 7 : null;
  const delta = (last.weight != null && avg != null) ? last.weight - avg : null;
  return {
    icon: '⚖️',
    label: 'Weight',
    value: last.weight != null ? `${formatNum(last.weight, 1)} kg` : '—',
    sub: delta != null ? `${delta >= 0 ? '+' : '−'}${formatNum(Math.abs(delta), 2)} vs 7d` : '',
    cls: delta != null ? (delta <= 0 ? 'up' : 'down') : '',
  };
};
