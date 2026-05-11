// Study — hours per subject per day, growth + heatmap + progress bars.

import { el, uid, todayISO, ymd, formatNum, addDays } from '../lib/util.js';
import { commit } from '../lib/state.js';
import { heatmap, lineChart } from '../lib/charts.js';
import { openModal, closeModal, form } from '../lib/modal.js';

const totalsBySubject = (sessions) => {
  const m = new Map();
  for (const s of sessions) m.set(s.subjectId, (m.get(s.subjectId) || 0) + (s.hours || 0));
  return m;
};
const totalsByDate = (sessions) => {
  const m = new Map();
  for (const s of sessions) m.set(s.date, (m.get(s.date) || 0) + (s.hours || 0));
  return m;
};

export const render = (state) => {
  const { subjects, sessions } = state.study;
  const card = el('div', { class: 'card', 'data-acc': 'study' });

  const totalHours = sessions.reduce((a, s) => a + (s.hours || 0), 0);
  const todayHours = sessions.filter((s) => s.date === todayISO()).reduce((a, s) => a + s.hours, 0);
  const weekHours = sessions.filter((s) => {
    const t = new Date(); t.setDate(t.getDate() - 7);
    return s.date >= ymd(t);
  }).reduce((a, s) => a + s.hours, 0);

  card.append(el('div', { class: 'card-head' }, [
    el('div', {}, [
      el('h2', {}, 'Study'),
      el('div', { class: 'sub' }, `${subjects.length} subjects · ${formatNum(totalHours, 1)} h logged`),
    ]),
    el('div', { class: 'actions' }, [
      el('button', { class: 'btn tiny', onClick: () => openLog(state) }, '＋ Log'),
      el('button', { class: 'btn tiny ghost', onClick: () => openSubject() }, 'Subjects'),
    ]),
  ]));

  const body = el('div', { class: 'card-body' });

  body.append(el('div', { class: 'stats' }, [
    el('div', { class: 'stat' }, [el('div', { class: 'k' }, 'Today'), el('div', { class: 'v acc' }, formatNum(todayHours, 1) + ' h')]),
    el('div', { class: 'stat' }, [el('div', { class: 'k' }, '7-day'), el('div', { class: 'v' }, formatNum(weekHours, 1) + ' h')]),
    el('div', { class: 'stat' }, [el('div', { class: 'k' }, 'Total'), el('div', { class: 'v' }, formatNum(totalHours, 0) + ' h')]),
  ]));

  // Per-subject progress
  const sums = totalsBySubject(sessions);
  const sublist = el('div', { class: 'list' });
  for (const sub of subjects) {
    const cur = sums.get(sub.id) || 0;
    const pct = sub.goalHours ? Math.min(1, cur / sub.goalHours) : 0;
    sublist.append(el('div', { class: 'item compact' }, [
      el('div', { class: 'row', style: { flex: '1', minWidth: 0 } }, [
        el('span', { class: 'tag' }, [el('span', { class: 'swatch', style: { background: sub.color } }), sub.name]),
      ]),
      el('div', { style: { flex: '2', minWidth: '100px' } }, [
        el('div', { class: 'bar', style: { '--accent': sub.color } }, [
          el('span', { style: { width: `${pct * 100}%`, background: sub.color } }),
        ]),
        el('div', { class: 'small muted', style: { marginTop: '4px' } }, `${formatNum(cur, 1)} / ${sub.goalHours || '—'} h`),
      ]),
    ]));
  }
  body.append(sublist);

  // Heatmap of daily hours
  const dayMap = totalsByDate(sessions);
  body.append(el('div', { class: 'heatmap-wrap' }, [
    heatmap({ values: dayMap, days: 168, color: '#22d3ee', cell: 11, gap: 3, tooltipFmt: (d, v) => `${d} — ${formatNum(v, 1)} h` }),
  ]));

  // Growth (cumulative hours)
  const sorted = [...sessions].sort((a, b) => a.date.localeCompare(b.date));
  let cum = 0;
  const points = sorted.map((s) => ({ x: s.date, y: (cum += s.hours) }));
  if (points.length) body.append(lineChart({ points, color: '#22d3ee', ySuffix: 'h', height: 160 }));

  card.append(body);
  return card;
};

const openLog = (state) => {
  if (state.study.subjects.length === 0) { alert('Add a subject first.'); openSubject(); return; }
  const f = form([
    { name: 'date', label: 'Date', type: 'date', value: todayISO() },
    {
      name: 'subjectId', label: 'Subject', type: 'select',
      options: state.study.subjects.map((s) => ({ value: s.id, label: s.name })),
      value: state.study.subjects[0].id,
    },
    { name: 'hours', label: 'Hours', type: 'number', step: '0.25', min: '0', placeholder: '1.5' },
    { name: 'note', label: 'Note', type: 'text', placeholder: 'optional' },
  ], {
    submitLabel: 'Log session',
    onSubmit: ({ date, subjectId, hours, note }) => {
      if (!hours || hours <= 0) return;
      commit((s) => s.study.sessions.push({ id: uid(), date, subjectId, hours, note: note || '' }));
      closeModal();
    },
  });
  openModal({ title: 'Log study hours', body: f });
};

const openSubject = () => {
  const f = form([
    { name: 'name', label: 'Subject', placeholder: 'e.g. Physics' },
    { name: 'goalHours', label: 'Goal hours', type: 'number', min: '0', value: 100 },
    { name: 'color', label: 'Color', type: 'color', value: '#22d3ee' },
  ], {
    submitLabel: 'Add subject',
    onSubmit: ({ name, goalHours, color }) => {
      if (!name) return;
      commit((s) => s.study.subjects.push({ id: uid(), name, goalHours: goalHours || 0, color }));
      closeModal();
    },
  });
  openModal({ title: 'New subject', body: f });
};

export const quickAdd = (state) => openLog(state);

export const pulse = (state) => {
  const today = state.study.sessions
    .filter((s) => s.date === todayISO())
    .reduce((a, s) => a + s.hours, 0);
  return {
    icon: '📚',
    label: 'Study today',
    value: `${formatNum(today, 1)} h`,
  };
};
