// Habits — daily yes/no checkboxes, streaks, year heatmap per habit.

import { el, uid, todayISO, ymd, parseISO } from '../lib/util.js';
import { commit } from '../lib/state.js';
import { heatmap } from '../lib/charts.js';
import { openModal, closeModal, form } from '../lib/modal.js';

const computeStreak = (log) => {
  let cur = 0, best = 0, last = todayISO();
  // Walk back from today; allow today missing (streak counts up to yesterday if today not yet ticked).
  let d = new Date();
  let streak = 0;
  if (log[todayISO()]) {
    streak = 1;
    d.setDate(d.getDate() - 1);
  } else {
    d.setDate(d.getDate() - 1);
  }
  while (log[ymd(d)]) {
    streak += 1;
    d.setDate(d.getDate() - 1);
  }
  // Best streak — naive scan of all logged days
  const days = Object.keys(log).filter((k) => log[k]).sort();
  let run = 0, prev = null;
  for (const day of days) {
    if (prev && (parseISO(day) - parseISO(prev)) === 86400000) run += 1;
    else run = 1;
    best = Math.max(best, run);
    prev = day;
  }
  return { current: streak, best };
};

const last30 = (log) => {
  let n = 0;
  for (let i = 0; i < 30; i++) {
    const d = new Date(); d.setDate(d.getDate() - i);
    if (log[ymd(d)]) n += 1;
  }
  return n;
};

export const render = (state) => {
  const card = el('div', { class: 'card wide', 'data-acc': 'habits' });
  card.append(el('div', { class: 'card-head' }, [
    el('div', {}, [
      el('h2', {}, 'Habits'),
      el('div', { class: 'sub' }, `${state.habits.length} tracked`),
    ]),
    el('div', { class: 'actions' }, [
      el('button', { class: 'btn tiny', onClick: () => openAdd() }, '＋ New habit'),
    ]),
  ]));

  const body = el('div', { class: 'card-body' });
  if (state.habits.length === 0) {
    body.append(el('p', { class: 'muted small' }, 'No habits yet. Add one to start tracking.'));
  }
  for (const h of state.habits) {
    body.append(renderHabit(h, state));
  }
  card.append(body);
  return card;
};

const renderHabit = (h, state) => {
  const log = h.log || {};
  const { current, best } = computeStreak(log);
  const completed30 = last30(log);
  const tickedToday = !!log[todayISO()];

  const row = el('div', { class: 'habit-row' });
  row.style.display = 'grid';
  row.style.gap = '10px';
  row.style.padding = '12px';
  row.style.border = '1px solid var(--border)';
  row.style.borderRadius = 'var(--radius-sm)';
  row.style.background = 'var(--surface)';

  const top = el('div', { class: 'spread' });
  top.append(el('div', { class: 'row' }, [
    el('span', { class: 'tag' }, [el('span', { class: 'swatch', style: { background: h.color } }), h.name]),
    el('span', { class: 'small muted' }, `🔥 ${current} day streak · best ${best} · 30d: ${completed30}/30`),
  ]));
  top.append(el('div', { class: 'row' }, [
    el('button', {
      class: tickedToday ? 'btn tiny primary' : 'btn tiny',
      onClick: () => commit((s) => {
        const h2 = s.habits.find((x) => x.id === h.id);
        h2.log = h2.log || {};
        if (h2.log[todayISO()]) delete h2.log[todayISO()];
        else h2.log[todayISO()] = true;
      }),
    }, tickedToday ? '✓ Done today' : 'Mark today'),
    el('button', { class: 'btn tiny ghost', onClick: () => openEdit(h) }, 'Edit'),
  ]));
  row.append(top);

  // Heatmap
  const values = new Map(Object.entries(log).filter(([_, v]) => v).map(([k]) => [k, 1]));
  const wrap = el('div', { class: 'heatmap-wrap' });
  wrap.append(heatmap({ values, days: 168, color: h.color, cell: 11, gap: 3, tooltipFmt: (d, v) => `${d} — ${v ? '✓' : '–'}` }));
  row.append(wrap);

  return row;
};

const openAdd = () => {
  const f = form([
    { name: 'name', label: 'Habit name', placeholder: 'e.g. Meditate' },
    { name: 'color', label: 'Color', type: 'color', value: '#a3e635' },
  ], {
    submitLabel: 'Add habit',
    onSubmit: ({ name, color }) => {
      if (!name) return;
      commit((s) => s.habits.push({ id: uid(), name, color: color || '#a3e635', log: {} }));
      closeModal();
    },
  });
  openModal({ title: 'New habit', body: f });
};

const openEdit = (h) => {
  const f = form([
    { name: 'name', label: 'Habit name', value: h.name },
    { name: 'color', label: 'Color', type: 'color', value: h.color },
  ], {
    submitLabel: 'Save',
    onSubmit: ({ name, color }) => {
      commit((s) => {
        const h2 = s.habits.find((x) => x.id === h.id);
        h2.name = name; h2.color = color;
      });
      closeModal();
    },
  });
  const del = el('button', { class: 'btn tiny ghost', style: { color: 'var(--c-trading-down)' }, onClick: () => {
    if (!confirm(`Delete habit "${h.name}"? This removes its history.`)) return;
    commit((s) => { s.habits = s.habits.filter((x) => x.id !== h.id); });
    closeModal();
  } }, 'Delete habit');
  const wrap = el('div', {}, [f, el('div', { class: 'divider' }), del]);
  openModal({ title: `Edit: ${h.name}`, body: wrap });
};

export const quickAdd = (state) => {
  // Toggle today's tick on the first habit if one exists, else open add.
  if (state.habits.length === 0) { openAdd(); return; }
  const f = form([
    {
      name: 'id', label: 'Habit', type: 'select',
      options: state.habits.map((h) => ({ value: h.id, label: h.name })),
      value: state.habits[0].id,
    },
  ], {
    submitLabel: 'Toggle today',
    onSubmit: ({ id }) => {
      commit((s) => {
        const h = s.habits.find((x) => x.id === id);
        if (!h) return;
        h.log = h.log || {};
        if (h.log[todayISO()]) delete h.log[todayISO()];
        else h.log[todayISO()] = true;
      });
      closeModal();
    },
  });
  openModal({ title: 'Habit tick', body: f });
};

export const pulse = (state) => {
  if (state.habits.length === 0) return null;
  const today = todayISO();
  const done = state.habits.filter((h) => h.log?.[today]).length;
  const totals = state.habits.map((h) => computeStreak(h.log || {}).current);
  const longest = Math.max(0, ...totals);
  return {
    icon: '🔥',
    label: 'Habits today',
    value: `${done}/${state.habits.length}`,
    sub: longest ? `${longest}-day streak` : '',
  };
};
