// Workouts — log sessions, weekly volume bars + heatmap.

import { el, uid, todayISO, ymd, formatNum, niceDate } from '../lib/util.js';
import { commit } from '../lib/state.js';
import { heatmap, barChart } from '../lib/charts.js';
import { openModal, closeModal, form } from '../lib/modal.js';

export const render = (state) => {
  const w = state.workouts;
  const card = el('div', { class: 'card', 'data-acc': 'workout' });

  card.append(el('div', { class: 'card-head' }, [
    el('div', {}, [
      el('h2', {}, 'Workouts'),
      el('div', { class: 'sub' }, `${w.sessions.length} sessions logged`),
    ]),
    el('div', { class: 'actions' }, [
      el('button', { class: 'btn tiny', onClick: () => openLog(state) }, '＋ Workout'),
    ]),
  ]));

  const body = el('div', { class: 'card-body' });

  // Stats
  const thisWeek = w.sessions.filter((s) => {
    const t = new Date(); t.setDate(t.getDate() - 7);
    return s.date >= ymd(t);
  });
  const thisMonth = w.sessions.filter((s) => s.date.startsWith(todayISO().slice(0, 7)));
  const totalMin = thisMonth.reduce((a, s) => a + (s.durationMin || 0), 0);
  body.append(el('div', { class: 'stats' }, [
    el('div', { class: 'stat' }, [el('div', { class: 'k' }, 'This week'), el('div', { class: 'v acc' }, `${thisWeek.length} sessions`)]),
    el('div', { class: 'stat' }, [el('div', { class: 'k' }, 'Month minutes'), el('div', { class: 'v' }, formatNum(totalMin))]),
  ]));

  // Heatmap (intensity-weighted by duration)
  const dayMap = new Map();
  for (const s of w.sessions) dayMap.set(s.date, (dayMap.get(s.date) || 0) + (s.durationMin || 0));
  body.append(el('div', { class: 'heatmap-wrap' }, [
    heatmap({ values: dayMap, days: 168, color: '#fb923c', cell: 11, gap: 3, tooltipFmt: (d, v) => `${d} — ${v} min` }),
  ]));

  // Weekly bars (last 12 weeks)
  const weeks = [];
  const now = new Date(); now.setHours(0, 0, 0, 0);
  for (let i = 11; i >= 0; i--) {
    const end = new Date(now); end.setDate(end.getDate() - i * 7);
    const start = new Date(end); start.setDate(start.getDate() - 6);
    const sum = w.sessions.filter((s) => s.date >= ymd(start) && s.date <= ymd(end)).reduce((a, s) => a + (s.durationMin || 0), 0);
    const lbl = ymd(start).slice(5);
    weeks.push({ x: lbl, y: sum });
  }
  body.append(el('div', { class: 'small muted', style: { marginTop: '4px' } }, 'Minutes per week'));
  body.append(barChart({ points: weeks, color: '#fb923c', height: 120 }));

  // Recent list
  const recent = [...w.sessions].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5);
  if (recent.length) {
    body.append(el('h3', { style: { fontSize: '13px', color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.08em', marginTop: '6px' } }, 'Recent'));
    const list = el('div', { class: 'list' });
    for (const s of recent) {
      list.append(el('div', { class: 'item compact' }, [
        el('div', { class: 'row', style: { flex: 1, minWidth: 0 } }, [
          el('span', { class: 'tag' }, [el('span', { class: 'swatch', style: { background: '#fb923c' } }), s.type]),
          el('span', { class: 'small muted' }, `${niceDate(s.date)} · ${s.durationMin} min${s.intensity ? ' · int ' + s.intensity : ''}`),
        ]),
        el('button', { class: 'btn tiny ghost', onClick: () => remove(s.id) }, '✕'),
      ]));
    }
    body.append(list);
  }

  card.append(body);
  return card;
};

const openLog = (state) => {
  const f = form([
    { name: 'date', label: 'Date', type: 'date', value: todayISO() },
    { type: 'row', children: [
      { name: 'type', label: 'Type', type: 'select', options: state.workouts.types.map((t) => ({ value: t, label: t })), value: state.workouts.types[0] },
      { name: 'durationMin', label: 'Minutes', type: 'number', min: '0', step: '1', value: 30 },
    ]},
    { name: 'intensity', label: 'Intensity (1-10)', type: 'number', min: '1', max: '10', value: 6 },
    { name: 'note', label: 'Note', placeholder: 'optional' },
  ], {
    submitLabel: 'Log workout',
    onSubmit: (vals) => {
      if (!vals.durationMin) return;
      commit((s) => s.workouts.sessions.push({ id: uid(), ...vals }));
      closeModal();
    },
  });
  openModal({ title: 'New workout', body: f });
};

const remove = (id) => {
  commit((s) => { s.workouts.sessions = s.workouts.sessions.filter((x) => x.id !== id); });
};

export const quickAdd = (state) => openLog(state);

export const pulse = (state) => {
  const last = [...state.workouts.sessions].sort((a, b) => b.date.localeCompare(a.date))[0];
  if (!last) return null;
  const daysAgo = Math.max(0, Math.floor((Date.now() - new Date(last.date)) / 86400000));
  return {
    icon: '🏃',
    label: 'Last workout',
    value: `${last.type} · ${last.durationMin}m`,
    sub: daysAgo === 0 ? 'today' : `${daysAgo}d ago`,
  };
};
