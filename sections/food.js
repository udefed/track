// Food — calorie + macro tracker. Type a meal, Claude estimates kcal/protein/carbs/fat.

import { el, uid, todayISO, ymd, formatNum, clamp } from '../lib/util.js';
import { commit, getAnthropicKey, setAnthropicKey } from '../lib/state.js';
import { ring, heatmap } from '../lib/charts.js';
import { openModal, closeModal, form } from '../lib/modal.js';
import { estimateNutrition } from '../lib/anthropic.js';

const ACCENT = '#fde047';

const todaysEntries = (entries) => {
  const t = todayISO();
  return entries.filter((e) => e.date === t);
};

const sumMacros = (rows) => rows.reduce((acc, e) => ({
  kcal: acc.kcal + (e.kcal || 0),
  protein_g: acc.protein_g + (e.protein_g || 0),
  carbs_g: acc.carbs_g + (e.carbs_g || 0),
  fat_g: acc.fat_g + (e.fat_g || 0),
}), { kcal: 0, protein_g: 0, carbs_g: 0, fat_g: 0 });

export const render = (state) => {
  const food = state.food || { target: { kcal: 2000, protein: 120 }, entries: [] };
  const today = todaysEntries(food.entries);
  const totals = sumMacros(today);
  const target = food.target || { kcal: 2000, protein: 120 };

  const card = el('div', { class: 'card wide', 'data-acc': 'food' });
  card.append(el('div', { class: 'card-head' }, [
    el('div', {}, [
      el('h2', {}, 'Food'),
      el('div', { class: 'sub' }, `${today.length} ${today.length === 1 ? 'entry' : 'entries'} today · target ${target.kcal} kcal`),
    ]),
    el('div', { class: 'actions' }, [
      el('button', { class: 'btn tiny', onClick: () => openTarget(target) }, 'Target'),
      el('button', { class: 'btn tiny primary', onClick: () => openLog() }, '＋ Log meal'),
    ]),
  ]));

  const body = el('div', { class: 'card-body' });

  // Top: progress ring + macros
  const top = el('div', { class: 'row', style: { gap: '20px', alignItems: 'center', flexWrap: 'wrap' } });
  const kcalProgress = target.kcal > 0 ? clamp(totals.kcal / target.kcal, 0, 1) : 0;
  top.append(ring({
    value: kcalProgress,
    size: 110,
    thickness: 11,
    color: ACCENT,
    label: `${totals.kcal}`,
  }));
  top.append(el('div', { class: 'stats', style: { flex: '1', minWidth: '240px' } }, [
    macroStat('kcal', totals.kcal, target.kcal, 'kcal'),
    macroStat('Protein', totals.protein_g, target.protein, 'g'),
    macroStat('Carbs', totals.carbs_g, null, 'g'),
    macroStat('Fat', totals.fat_g, null, 'g'),
  ]));
  body.append(top);

  // No-key banner
  if (!getAnthropicKey()) {
    body.append(el('div', { class: 'msg', style: { padding: '10px 12px', border: '1px dashed var(--border)', borderRadius: 'var(--radius-sm)', marginTop: '10px' } }, [
      el('span', { class: 'small muted' }, 'AI estimation requires an Anthropic API key. '),
      el('button', { class: 'btn tiny ghost', onClick: () => openKeyModal() }, 'Add key'),
    ]));
  }

  // Today's entries
  if (today.length > 0) {
    body.append(el('div', { class: 'small muted', style: { marginTop: '14px' } }, 'Today'));
    const list = el('div', { class: 'food-list', style: { display: 'grid', gap: '6px' } });
    for (const e of [...today].reverse()) list.append(renderEntry(e));
    body.append(list);
  }

  // Heatmap — last 168 days, intensity = kcal as fraction of target
  const values = new Map();
  for (const e of food.entries) {
    const prev = values.get(e.date) || 0;
    values.set(e.date, prev + (e.kcal || 0));
  }
  // Normalize to 0..1 of target so heatmap color intensity is meaningful
  const norm = new Map();
  for (const [d, k] of values) norm.set(d, target.kcal > 0 ? clamp(k / target.kcal, 0, 1) : 0);
  if (norm.size > 0) {
    body.append(el('div', { class: 'small muted', style: { marginTop: '14px' } }, 'Daily kcal vs target'));
    const wrap = el('div', { class: 'heatmap-wrap' });
    wrap.append(heatmap({
      values: norm,
      days: 168,
      color: ACCENT,
      cell: 11,
      gap: 3,
      tooltipFmt: (d, v) => `${d} — ${Math.round((values.get(d) || 0))} kcal`,
    }));
    body.append(wrap);
  }

  card.append(body);
  return card;
};

const macroStat = (label, value, target, unit) => {
  const display = `${formatNum(value, 0)}${target ? ` / ${target}` : ''} ${unit}`;
  return el('div', { class: 'stat' }, [
    el('div', { class: 'k' }, label),
    el('div', { class: 'v acc' }, display),
  ]);
};

const renderEntry = (e) => {
  const row = el('div', {
    style: {
      display: 'grid',
      gridTemplateColumns: '1fr auto',
      gap: '8px',
      alignItems: 'center',
      padding: '8px 10px',
      border: '1px solid var(--border)',
      borderRadius: 'var(--radius-sm)',
      background: 'var(--surface)',
    },
  });
  const left = el('div', {}, [
    el('div', {}, e.text),
    el('div', { class: 'small muted', style: { marginTop: '2px' } },
      `${e.kcal} kcal · P ${e.protein_g}g · C ${e.carbs_g}g · F ${e.fat_g}g`),
  ]);
  row.append(left);
  row.append(el('button', {
    class: 'btn tiny ghost',
    onClick: () => {
      if (!confirm(`Delete "${e.text}"?`)) return;
      commit((s) => { s.food.entries = s.food.entries.filter((x) => x.id !== e.id); });
    },
  }, '✕'));
  return row;
};

const openLog = () => {
  if (!getAnthropicKey()) { openKeyModal(); return; }

  const inputArea = el('textarea', {
    rows: 3,
    placeholder: 'e.g. two scrambled eggs with toast and a black coffee',
    style: { width: '100%', resize: 'vertical' },
  });
  const status = el('div', { class: 'msg small muted', style: { minHeight: '18px' } });
  const submit = el('button', { class: 'btn primary', type: 'submit' }, 'Estimate & log');

  const wrap = el('form', { class: 'form' });
  const label = el('label', { class: 'field' }, [
    el('span', {}, 'What did you eat?'),
    inputArea,
  ]);
  wrap.append(label);
  wrap.append(status);
  wrap.append(el('div', { class: 'row', style: { marginTop: '10px', justifyContent: 'flex-end' } }, [submit]));

  wrap.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const text = inputArea.value.trim();
    if (!text) return;
    submit.disabled = true;
    status.textContent = 'Estimating…';
    status.className = 'msg small muted';
    try {
      const result = await estimateNutrition(text, getAnthropicKey());
      const now = new Date();
      const entry = {
        id: uid(),
        date: todayISO(),
        time: now.toTimeString().slice(0, 5),
        text,
        kcal: result.kcal,
        protein_g: result.protein_g,
        carbs_g: result.carbs_g,
        fat_g: result.fat_g,
        items: result.items || [],
      };
      commit((s) => { s.food.entries.push(entry); });
      closeModal();
    } catch (err) {
      status.textContent = err.message;
      status.className = 'msg small err';
      submit.disabled = false;
    }
  });

  openModal({ title: 'Log a meal', body: wrap });
  setTimeout(() => inputArea.focus(), 0);
};

const openTarget = (target) => {
  const f = form([
    { name: 'kcal', label: 'Daily kcal target', type: 'number', min: '0', value: target?.kcal ?? 2000 },
    { name: 'protein', label: 'Daily protein target (g)', type: 'number', min: '0', value: target?.protein ?? 120 },
  ], {
    submitLabel: 'Save target',
    onSubmit: ({ kcal, protein }) => {
      commit((s) => {
        s.food.target = {
          kcal: Number(kcal) || 0,
          protein: Number(protein) || 0,
        };
      });
      closeModal();
    },
  });
  openModal({ title: 'Daily targets', body: f });
};

const openKeyModal = () => {
  const f = form([
    {
      name: 'key',
      label: 'Anthropic API key',
      type: 'password',
      placeholder: 'sk-ant-…',
      value: getAnthropicKey(),
    },
  ], {
    submitLabel: 'Save',
    onSubmit: ({ key }) => {
      setAnthropicKey(key);
      closeModal();
    },
  });
  const note = el('p', { class: 'small muted', style: { marginTop: '8px' } },
    'Stored only in this device\'s localStorage. Get one at console.anthropic.com → API Keys.');
  openModal({ title: 'Anthropic API key', body: el('div', {}, [f, note]) });
};

export const quickAdd = () => openLog();

export const pulse = (state) => {
  const food = state.food || { target: { kcal: 2000 }, entries: [] };
  const today = todaysEntries(food.entries);
  if (today.length === 0) return null;
  const totals = sumMacros(today);
  const target = food.target?.kcal || 0;
  const sub = target ? `${Math.round((totals.kcal / target) * 100)}% of ${target}` : '';
  return {
    icon: '🍽️',
    label: 'Food today',
    value: `${totals.kcal} kcal`,
    sub,
  };
};
