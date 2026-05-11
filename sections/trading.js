// Trading — manual daily equity entry, equity curve, daily P/L, drawdown.

import { el, uid, todayISO, formatMoney, formatNum } from '../lib/util.js';
import { commit } from '../lib/state.js';
import { lineChart, barChart, ring } from '../lib/charts.js';
import { openModal, closeModal, form } from '../lib/modal.js';

export const render = (state) => {
  const t = state.trading;
  const ccy = t.currency || 'USD';
  const card = el('div', { class: 'card', 'data-acc': 'trading' });

  const sorted = [...t.entries].sort((a, b) => a.date.localeCompare(b.date));
  const latest = sorted[sorted.length - 1];
  const equity = latest?.equity ?? t.startingEquity;
  const pnlTotal = equity - t.startingEquity;
  const pnlPct = t.startingEquity ? (pnlTotal / t.startingEquity) : 0;

  // Daily P/L
  const dailyPnl = [];
  for (let i = 1; i < sorted.length; i++) {
    dailyPnl.push({ x: sorted[i].date.slice(5), y: sorted[i].equity - sorted[i - 1].equity, date: sorted[i].date });
  }
  const wins = dailyPnl.filter((d) => d.y > 0).length;
  const winRate = dailyPnl.length ? wins / dailyPnl.length : 0;

  // Drawdown
  let peak = -Infinity, maxDd = 0;
  for (const s of sorted) {
    peak = Math.max(peak, s.equity);
    const dd = peak ? (peak - s.equity) / peak : 0;
    if (dd > maxDd) maxDd = dd;
  }

  card.append(el('div', { class: 'card-head' }, [
    el('div', {}, [
      el('h2', {}, 'Trading'),
      el('div', { class: 'sub' }, `${sorted.length} entries · ${ccy}`),
    ]),
    el('div', { class: 'actions' }, [
      el('button', { class: 'btn tiny', onClick: () => openLog(state) }, '＋ Equity'),
      el('button', { class: 'btn tiny ghost', onClick: () => openSettings(state) }, 'Settings'),
    ]),
  ]));

  const body = el('div', { class: 'card-body' });
  const up = pnlTotal >= 0;
  body.append(el('div', { class: 'stats' }, [
    el('div', { class: 'stat' }, [el('div', { class: 'k' }, 'Equity'), el('div', { class: 'v' }, formatMoney(equity, ccy))]),
    el('div', { class: 'stat' }, [
      el('div', { class: 'k' }, 'Total P/L'),
      el('div', { class: 'v ' + (up ? 'up' : 'down') }, (up ? '+' : '−') + formatMoney(Math.abs(pnlTotal), ccy)),
    ]),
    el('div', { class: 'stat' }, [
      el('div', { class: 'k' }, 'Return'),
      el('div', { class: 'v ' + (up ? 'up' : 'down') }, (up ? '+' : '−') + formatNum(Math.abs(pnlPct) * 100, 2) + '%'),
    ]),
    el('div', { class: 'stat' }, [el('div', { class: 'k' }, 'Max DD'), el('div', { class: 'v down' }, '−' + formatNum(maxDd * 100, 2) + '%')]),
  ]));

  // Equity curve
  const points = sorted.map((s) => ({ x: s.date, y: s.equity }));
  if (points.length) body.append(lineChart({ points, color: up ? 'var(--c-trading-up)' : 'var(--c-trading-down)', height: 180, yPrefix: ccy === 'KRW' ? '₩' : '$' }));

  // Daily P/L bars + win-rate ring side-by-side
  const row = el('div', { class: 'row', style: { alignItems: 'stretch', gap: '12px' } });
  const left = el('div', { style: { flex: '1', minWidth: 0 } });
  if (dailyPnl.length) left.append(barChart({ points: dailyPnl, positiveNegative: true, height: 120 }));
  else left.append(el('p', { class: 'muted small' }, 'Add a second equity entry to see daily P/L.'));
  const right = el('div', { style: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px' } });
  right.append(ring({ value: winRate, size: 84, color: 'var(--c-trading-up)', label: `${Math.round(winRate * 100)}%` }));
  right.append(el('div', { class: 'small muted' }, `Win rate · ${wins}/${dailyPnl.length}`));
  row.append(left, right);
  body.append(row);

  card.append(body);
  return card;
};

const openLog = (state) => {
  const f = form([
    { name: 'date', label: 'Date', type: 'date', value: todayISO() },
    { name: 'equity', label: `Equity (${state.trading.currency})`, type: 'number', step: '0.01', placeholder: '12345.67' },
    { name: 'note', label: 'Note', placeholder: 'optional' },
  ], {
    submitLabel: 'Save entry',
    onSubmit: ({ date, equity, note }) => {
      if (equity == null) return;
      commit((s) => {
        const idx = s.trading.entries.findIndex((e) => e.date === date);
        const row = { date, equity, note: note || '' };
        if (idx >= 0) s.trading.entries[idx] = row;
        else s.trading.entries.push(row);
      });
      closeModal();
    },
  });
  openModal({ title: 'Log equity', body: f });
};

const openSettings = (state) => {
  const f = form([
    { name: 'startingEquity', label: 'Starting equity', type: 'number', step: '0.01', value: state.trading.startingEquity },
    { name: 'currency', label: 'Currency', type: 'select', options: [{ value: 'USD', label: 'USD ($)' }, { value: 'KRW', label: 'KRW (₩)' }], value: state.trading.currency || 'USD' },
  ], {
    submitLabel: 'Save',
    onSubmit: ({ startingEquity, currency }) => {
      commit((s) => { s.trading.startingEquity = startingEquity; s.trading.currency = currency; });
      closeModal();
    },
  });
  openModal({ title: 'Trading settings', body: f });
};

export const quickAdd = (state) => openLog(state);

export const pulse = (state) => {
  const sorted = [...state.trading.entries].sort((a, b) => a.date.localeCompare(b.date));
  if (sorted.length === 0) return { icon: '📈', label: 'Trading', value: '—' };
  const ccy = state.trading.currency || 'USD';
  const eq = sorted[sorted.length - 1].equity;
  const prev = sorted.length > 1 ? sorted[sorted.length - 2].equity : state.trading.startingEquity;
  const delta = eq - prev;
  return {
    icon: '📈',
    label: 'Equity',
    value: formatMoney(eq, ccy),
    sub: (delta >= 0 ? '+' : '−') + formatMoney(Math.abs(delta), ccy) + ' last',
    cls: delta >= 0 ? 'up' : 'down',
  };
};
