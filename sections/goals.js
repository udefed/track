// Goals & custom counters.

import { el, uid, todayISO, formatNum, parseISO, daysBetween, ymd } from '../lib/util.js';
import { commit } from '../lib/state.js';
import { heatmap } from '../lib/charts.js';
import { openModal, closeModal, form } from '../lib/modal.js';

export const render = (state) => {
  const card = el('div', { class: 'card', 'data-acc': 'goals' });
  card.append(el('div', { class: 'card-head' }, [
    el('div', {}, [
      el('h2', {}, 'Goals & counters'),
      el('div', { class: 'sub' }, `${state.goals.length} goals · ${state.counters.length} counters`),
    ]),
    el('div', { class: 'actions' }, [
      el('button', { class: 'btn tiny', onClick: () => openGoal() }, '＋ Goal'),
      el('button', { class: 'btn tiny ghost', onClick: () => openCounter() }, '＋ Counter'),
    ]),
  ]));

  const body = el('div', { class: 'card-body' });

  // Goals
  if (state.goals.length === 0) {
    body.append(el('p', { class: 'small muted' }, 'No goals yet — add a long-running target.'));
  } else {
    const list = el('div', { class: 'list' });
    for (const g of state.goals) {
      const pct = g.target ? Math.min(1, (g.current || 0) / g.target) : 0;
      const daysLeft = g.deadline ? daysBetween(todayISO(), g.deadline) : null;
      list.append(el('div', { class: 'item' }, [
        el('div', { style: { flex: 1, minWidth: 0 } }, [
          el('div', { class: 'row' }, [
            el('span', { class: 'tag' }, [el('span', { class: 'swatch', style: { background: g.color } }), g.name]),
            el('span', { class: 'small muted' }, daysLeft != null ? (daysLeft >= 0 ? `${daysLeft}d left` : `${-daysLeft}d overdue`) : ''),
          ]),
          el('div', { class: 'bar', style: { marginTop: '6px', '--accent': g.color } }, [
            el('span', { style: { width: `${pct * 100}%`, background: g.color } }),
          ]),
          el('div', { class: 'small muted', style: { marginTop: '4px' } }, `${formatNum(g.current || 0)} / ${formatNum(g.target)} ${g.unit || ''}`),
        ]),
        el('div', { class: 'right' }, [
          el('button', { class: 'btn tiny', onClick: () => bumpGoal(g) }, '+1'),
          el('button', { class: 'btn tiny ghost', onClick: () => openGoal(g) }, 'Edit'),
        ]),
      ]));
    }
    body.append(list);
  }

  body.append(el('div', { class: 'divider' }));

  // Counters
  if (state.counters.length === 0) {
    body.append(el('p', { class: 'small muted' }, 'No counters yet.'));
  } else {
    for (const c of state.counters) {
      body.append(renderCounter(c));
    }
  }

  card.append(body);
  return card;
};

const renderCounter = (c) => {
  const today = c.entries?.[todayISO()] || 0;
  const wrap = el('div', { style: { padding: '12px', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', background: 'var(--surface)', display: 'grid', gap: '10px' } });
  wrap.append(el('div', { class: 'spread' }, [
    el('div', { class: 'row' }, [
      el('span', { class: 'tag' }, [el('span', { class: 'swatch', style: { background: c.color } }), c.name]),
      el('span', { class: 'small muted' }, `today ${today} ${c.unit || ''}`),
    ]),
    el('div', { class: 'row' }, [
      el('button', { class: 'btn tiny', onClick: () => bumpCounter(c.id, +1) }, '+1'),
      el('button', { class: 'btn tiny', onClick: () => bumpCounter(c.id, -1) }, '−1'),
      el('button', { class: 'btn tiny ghost', onClick: () => openCounter(c) }, 'Edit'),
    ]),
  ]));
  const vals = new Map(Object.entries(c.entries || {}).map(([k, v]) => [k, Number(v) || 0]));
  wrap.append(el('div', { class: 'heatmap-wrap' }, [
    heatmap({ values: vals, days: 112, color: c.color, cell: 11, gap: 3, tooltipFmt: (d, v) => `${d} — ${v} ${c.unit || ''}` }),
  ]));
  return wrap;
};

const bumpGoal = (g) => {
  commit((s) => {
    const g2 = s.goals.find((x) => x.id === g.id);
    g2.current = (g2.current || 0) + 1;
  });
};

const bumpCounter = (id, delta) => {
  commit((s) => {
    const c = s.counters.find((x) => x.id === id);
    c.entries = c.entries || {};
    c.entries[todayISO()] = Math.max(0, (c.entries[todayISO()] || 0) + delta);
  });
};

const openGoal = (existing) => {
  const f = form([
    { name: 'name', label: 'Name', value: existing?.name },
    { type: 'row', children: [
      { name: 'current', label: 'Current', type: 'number', step: '0.1', value: existing?.current ?? 0 },
      { name: 'target', label: 'Target', type: 'number', step: '0.1', value: existing?.target },
    ]},
    { type: 'row', children: [
      { name: 'unit', label: 'Unit', placeholder: 'pages, kg, $…', value: existing?.unit || '' },
      { name: 'deadline', label: 'Deadline', type: 'date', value: existing?.deadline || '' },
    ]},
    { name: 'color', label: 'Color', type: 'color', value: existing?.color || '#c084fc' },
  ], {
    submitLabel: existing ? 'Save' : 'Add goal',
    onSubmit: (vals) => {
      if (!vals.name || !vals.target) return;
      commit((s) => {
        if (existing) {
          const g = s.goals.find((x) => x.id === existing.id);
          Object.assign(g, vals);
        } else {
          s.goals.push({ id: uid(), ...vals });
        }
      });
      closeModal();
    },
  });
  const body = el('div', {}, [f]);
  if (existing) {
    body.append(el('div', { class: 'divider' }));
    body.append(el('button', { class: 'btn tiny ghost', style: { color: 'var(--c-trading-down)' }, onClick: () => {
      if (!confirm(`Delete goal "${existing.name}"?`)) return;
      commit((s) => { s.goals = s.goals.filter((x) => x.id !== existing.id); });
      closeModal();
    } }, 'Delete goal'));
  }
  openModal({ title: existing ? `Edit: ${existing.name}` : 'New goal', body });
};

const openCounter = (existing) => {
  const f = form([
    { name: 'name', label: 'Name', value: existing?.name, placeholder: 'Water cups, pages read…' },
    { name: 'unit', label: 'Unit', value: existing?.unit || '', placeholder: 'cups, pages' },
    { name: 'color', label: 'Color', type: 'color', value: existing?.color || '#0ea5e9' },
  ], {
    submitLabel: existing ? 'Save' : 'Add counter',
    onSubmit: (vals) => {
      if (!vals.name) return;
      commit((s) => {
        if (existing) {
          const c = s.counters.find((x) => x.id === existing.id);
          Object.assign(c, vals);
        } else {
          s.counters.push({ id: uid(), ...vals, entries: {} });
        }
      });
      closeModal();
    },
  });
  const body = el('div', {}, [f]);
  if (existing) {
    body.append(el('div', { class: 'divider' }));
    body.append(el('button', { class: 'btn tiny ghost', style: { color: 'var(--c-trading-down)' }, onClick: () => {
      if (!confirm(`Delete counter "${existing.name}"?`)) return;
      commit((s) => { s.counters = s.counters.filter((x) => x.id !== existing.id); });
      closeModal();
    } }, 'Delete counter'));
  }
  openModal({ title: existing ? `Edit: ${existing.name}` : 'New counter', body });
};

export const quickAdd = (state) => {
  if (state.counters.length === 0) { openCounter(); return; }
  const f = form([
    {
      name: 'id', label: 'Counter', type: 'select',
      options: state.counters.map((c) => ({ value: c.id, label: c.name })),
      value: state.counters[0].id,
    },
    { name: 'delta', label: 'Delta', type: 'number', step: '1', value: 1 },
  ], {
    submitLabel: 'Add',
    onSubmit: ({ id, delta }) => {
      bumpCounter(id, delta || 1);
      closeModal();
    },
  });
  openModal({ title: 'Bump counter', body: f });
};

export const pulse = (state) => {
  if (state.goals.length === 0) return null;
  // Closest-to-deadline active goal
  const active = state.goals
    .filter((g) => g.deadline)
    .sort((a, b) => a.deadline.localeCompare(b.deadline))[0] || state.goals[0];
  const pct = active.target ? Math.min(1, (active.current || 0) / active.target) : 0;
  return {
    icon: '🎯',
    label: active.name,
    value: `${Math.round(pct * 100)}%`,
    sub: `${formatNum(active.current || 0)}/${formatNum(active.target)}`,
  };
};
