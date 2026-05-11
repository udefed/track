// Spending — expenses + subscriptions, dual currency aware.

import { el, uid, todayISO, formatMoney, monthKey, addDays, ymd, niceDate, parseISO, daysBetween } from '../lib/util.js';
import { commit } from '../lib/state.js';
import { donut, barChart } from '../lib/charts.js';
import { openModal, closeModal, form } from '../lib/modal.js';

const CAT_COLORS = ['#a78bfa', '#22d3ee', '#a3e635', '#f472b6', '#fb923c', '#facc15', '#34d399', '#f87171', '#60a5fa'];
const colorFor = (cat, list) => CAT_COLORS[(list.indexOf(cat) % CAT_COLORS.length + CAT_COLORS.length) % CAT_COLORS.length];

export const render = (state) => {
  const sp = state.spending;
  const card = el('div', { class: 'card wide', 'data-acc': 'spend' });

  const month = monthKey(todayISO());
  const monthExpenses = sp.expenses.filter((e) => e.date.startsWith(month));

  // Totals per currency (no FX conversion)
  const totalsByCcy = monthExpenses.reduce((m, e) => {
    m[e.currency] = (m[e.currency] || 0) + Number(e.amount || 0);
    return m;
  }, {});

  // Subscriptions monthly cost per currency
  const subsMonthly = {};
  for (const s of sp.subscriptions) {
    const monthlyAmt = s.cycle === 'yearly' ? (s.amount / 12) : s.amount;
    subsMonthly[s.currency] = (subsMonthly[s.currency] || 0) + monthlyAmt;
  }

  card.append(el('div', { class: 'card-head' }, [
    el('div', {}, [
      el('h2', {}, 'Spending'),
      el('div', { class: 'sub' }, `${sp.subscriptions.length} subscriptions · ${monthExpenses.length} expenses this month`),
    ]),
    el('div', { class: 'actions' }, [
      el('button', { class: 'btn tiny', onClick: () => openExpense(state) }, '＋ Expense'),
      el('button', { class: 'btn tiny ghost', onClick: () => openSub() }, '＋ Subscription'),
    ]),
  ]));

  const body = el('div', { class: 'card-body' });

  // Stats row
  body.append(el('div', { class: 'stats' }, [
    el('div', { class: 'stat' }, [
      el('div', { class: 'k' }, 'This month'),
      el('div', { class: 'v acc' }, Object.entries(totalsByCcy).length
        ? Object.entries(totalsByCcy).map(([c, v]) => formatMoney(v, c)).join('  ·  ')
        : '—'),
    ]),
    el('div', { class: 'stat' }, [
      el('div', { class: 'k' }, 'Subs / month'),
      el('div', { class: 'v' }, Object.entries(subsMonthly).length
        ? Object.entries(subsMonthly).map(([c, v]) => formatMoney(v, c)).join('  ·  ')
        : '—'),
    ]),
  ]));

  // Two-column: donut by category + 6-month bar
  const row = el('div', { class: 'row', style: { gap: '12px', alignItems: 'stretch' } });
  const left = el('div', { style: { flex: '1', minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' } });

  // Category donut (in primary currency only — pick most-used currency this month)
  const primaryCcy = Object.keys(totalsByCcy).sort((a, b) => totalsByCcy[b] - totalsByCcy[a])[0] || state.settings.primaryCurrency;
  const byCat = new Map();
  for (const e of monthExpenses.filter((x) => x.currency === primaryCcy)) {
    byCat.set(e.category || 'Other', (byCat.get(e.category || 'Other') || 0) + Number(e.amount || 0));
  }
  const slices = [...byCat.entries()].map(([label, value]) => ({ label, value, color: colorFor(label, sp.categories) }));
  const total = slices.reduce((a, s) => a + s.value, 0);
  left.append(donut({ slices, size: 150, thickness: 20, centerLabel: formatMoney(total, primaryCcy), centerSub: primaryCcy }));
  const legend = el('div', { class: 'row', style: { flexWrap: 'wrap', justifyContent: 'center', gap: '4px' } });
  for (const s of slices) {
    legend.append(el('span', { class: 'tag' }, [el('span', { class: 'swatch', style: { background: s.color } }), `${s.label} ${formatMoney(s.value, primaryCcy)}`]));
  }
  left.append(legend);

  const right = el('div', { style: { flex: '1.4', minWidth: 0 } });
  // 6-month bar of total spend in primaryCcy
  const months = [];
  const now = new Date();
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = ymd(d).slice(0, 7);
    const lbl = d.toLocaleDateString('en-US', { month: 'short' });
    const sum = sp.expenses.filter((e) => e.date.startsWith(key) && e.currency === primaryCcy).reduce((a, e) => a + Number(e.amount || 0), 0);
    months.push({ x: lbl, y: sum });
  }
  right.append(el('div', { class: 'small muted', style: { marginBottom: '4px' } }, `Monthly total (${primaryCcy})`));
  right.append(barChart({ points: months, color: '#a78bfa', height: 140 }));

  row.append(left, right);
  body.append(row);

  // Subscriptions list
  body.append(el('h3', { style: { fontSize: '13px', color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.08em', marginTop: '6px' } }, 'Subscriptions'));
  if (sp.subscriptions.length === 0) {
    body.append(el('p', { class: 'small muted' }, 'No subscriptions yet.'));
  } else {
    const list = el('div', { class: 'list' });
    const sorted = [...sp.subscriptions].sort((a, b) => (a.nextRenewal || '').localeCompare(b.nextRenewal || ''));
    for (const s of sorted) {
      const daysUntil = s.nextRenewal ? daysBetween(todayISO(), s.nextRenewal) : null;
      list.append(el('div', { class: 'item compact' }, [
        el('div', { class: 'row', style: { flex: 1, minWidth: 0 } }, [
          el('span', { class: 'tag' }, [el('span', { class: 'swatch', style: { background: s.color || '#a78bfa' } }), s.name]),
          el('span', { class: 'small muted' }, s.cycle),
        ]),
        el('div', { class: 'right' }, [
          el('span', { class: 'small muted' }, s.nextRenewal
            ? (daysUntil <= 0 ? `due today` : `in ${daysUntil}d`)
            : 'no renewal'),
          el('span', { style: { fontWeight: 700 } }, formatMoney(s.amount, s.currency)),
          el('button', { class: 'btn tiny ghost', onClick: () => openSub(s) }, 'Edit'),
        ]),
      ]));
    }
    body.append(list);
  }

  // Recent expenses
  body.append(el('h3', { style: { fontSize: '13px', color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.08em', marginTop: '6px' } }, 'Recent expenses'));
  const recent = [...sp.expenses].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6);
  if (recent.length === 0) {
    body.append(el('p', { class: 'small muted' }, 'No expenses yet.'));
  } else {
    const list = el('div', { class: 'list' });
    for (const e of recent) {
      list.append(el('div', { class: 'item compact' }, [
        el('div', { class: 'row', style: { flex: 1, minWidth: 0 } }, [
          el('span', { class: 'tag' }, [el('span', { class: 'swatch', style: { background: colorFor(e.category, sp.categories) } }), e.category]),
          el('span', { class: 'small muted' }, `${niceDate(e.date)} ${e.note ? '· ' + e.note : ''}`),
        ]),
        el('div', { class: 'right' }, [
          el('span', { style: { fontWeight: 700 } }, formatMoney(e.amount, e.currency)),
          el('button', { class: 'btn tiny ghost', onClick: () => removeExpense(e.id) }, '✕'),
        ]),
      ]));
    }
    body.append(list);
  }

  card.append(body);
  return card;
};

const openExpense = (state) => {
  const f = form([
    { type: 'row', children: [
      { name: 'date', label: 'Date', type: 'date', value: todayISO() },
      { name: 'currency', label: 'Currency', type: 'select', options: [{ value: 'USD', label: 'USD ($)' }, { value: 'KRW', label: 'KRW (₩)' }], value: state.settings.primaryCurrency },
    ]},
    { type: 'row', children: [
      { name: 'amount', label: 'Amount', type: 'number', step: '0.01', placeholder: '0.00' },
      { name: 'category', label: 'Category', type: 'select', options: state.spending.categories.map((c) => ({ value: c, label: c })) },
    ]},
    { name: 'note', label: 'Note', placeholder: 'optional' },
  ], {
    submitLabel: 'Add expense',
    onSubmit: ({ date, currency, amount, category, note }) => {
      if (!amount || amount <= 0) return;
      commit((s) => s.spending.expenses.push({ id: uid(), date, currency, amount, category, note: note || '' }));
      closeModal();
    },
  });
  openModal({ title: 'New expense', body: f });
};

const removeExpense = (id) => {
  commit((s) => { s.spending.expenses = s.spending.expenses.filter((x) => x.id !== id); });
};

const openSub = (existing) => {
  const f = form([
    { name: 'name', label: 'Name', placeholder: 'Netflix, Spotify…', value: existing?.name },
    { type: 'row', children: [
      { name: 'amount', label: 'Amount', type: 'number', step: '0.01', value: existing?.amount },
      { name: 'currency', label: 'Currency', type: 'select', options: [{ value: 'USD', label: 'USD ($)' }, { value: 'KRW', label: 'KRW (₩)' }], value: existing?.currency || 'USD' },
    ]},
    { type: 'row', children: [
      { name: 'cycle', label: 'Cycle', type: 'select', options: [{ value: 'monthly', label: 'Monthly' }, { value: 'yearly', label: 'Yearly' }, { value: 'weekly', label: 'Weekly' }], value: existing?.cycle || 'monthly' },
      { name: 'nextRenewal', label: 'Next renewal', type: 'date', value: existing?.nextRenewal || todayISO() },
    ]},
    { name: 'color', label: 'Color', type: 'color', value: existing?.color || '#a78bfa' },
  ], {
    submitLabel: existing ? 'Save' : 'Add subscription',
    onSubmit: (vals) => {
      if (!vals.name) return;
      commit((s) => {
        if (existing) {
          const sub = s.spending.subscriptions.find((x) => x.id === existing.id);
          Object.assign(sub, vals);
        } else {
          s.spending.subscriptions.push({ id: uid(), ...vals });
        }
      });
      closeModal();
    },
  });
  const body = el('div', {}, [f]);
  if (existing) {
    body.append(el('div', { class: 'divider' }));
    body.append(el('button', { class: 'btn tiny ghost', style: { color: 'var(--c-trading-down)' }, onClick: () => {
      if (!confirm(`Delete subscription "${existing.name}"?`)) return;
      commit((s) => { s.spending.subscriptions = s.spending.subscriptions.filter((x) => x.id !== existing.id); });
      closeModal();
    } }, 'Delete subscription'));
  }
  openModal({ title: existing ? `Edit: ${existing.name}` : 'New subscription', body });
};

export const quickAdd = (state) => openExpense(state);

export const pulse = (state) => {
  const month = monthKey(todayISO());
  const totals = state.spending.expenses
    .filter((e) => e.date.startsWith(month))
    .reduce((m, e) => { m[e.currency] = (m[e.currency] || 0) + Number(e.amount); return m; }, {});
  const subs = state.spending.subscriptions
    .filter((s) => s.nextRenewal && daysBetween(todayISO(), s.nextRenewal) >= 0 && daysBetween(todayISO(), s.nextRenewal) <= 7)
    .sort((a, b) => a.nextRenewal.localeCompare(b.nextRenewal))[0];
  const sub = subs ? `${subs.name} in ${daysBetween(todayISO(), subs.nextRenewal)}d` : '';
  return {
    icon: '💸',
    label: 'Month spend',
    value: Object.entries(totals).length ? Object.entries(totals).map(([c, v]) => formatMoney(v, c)).join(' · ') : '—',
    sub,
  };
};
