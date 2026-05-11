// Central state: defaults, schema, localStorage persistence.

import { uid, todayISO } from './util.js';

const LS_DATA = 'track.data.v1';
const LS_SYNC = 'track.sync.v1';
const LS_ANTHROPIC = 'track.anthropic.v1';

export const defaultState = () => ({
  version: 1,
  updated: new Date().toISOString(),
  settings: {
    primaryCurrency: 'USD',
    tradingCurrency: 'USD',
    weekStart: 1, // Monday
  },

  habits: [
    { id: uid(), name: 'Meditate', color: '#a3e635', log: {} },
    { id: uid(), name: 'Read 30 min', color: '#22d3ee', log: {} },
    { id: uid(), name: 'No sugar', color: '#f472b6', log: {} },
  ],

  study: {
    subjects: [
      { id: uid(), name: 'Math', goalHours: 200, color: '#22d3ee' },
      { id: uid(), name: 'Coding', goalHours: 300, color: '#a3e635' },
    ],
    sessions: [],
  },

  trading: {
    startingEquity: 10000,
    currency: 'USD',
    entries: [], // {date, equity, note}
  },

  books: {
    annualGoal: 24,
    reading: [], // {id, title, author, progress, color}
    finished: [], // {id, title, author, dateFinished}
  },

  spending: {
    expenses: [], // {id, date, category, amount, currency, note}
    subscriptions: [
      // {id, name, amount, currency, cycle, nextRenewal, color}
    ],
    categories: ['Food', 'Transport', 'Rent', 'Entertainment', 'Health', 'Shopping', 'Other'],
  },

  body: {
    metrics: [], // {date, weight, sleepHours, restingHr, mood, note}
  },

  workouts: {
    sessions: [], // {id, date, type, durationMin, intensity, note}
    types: ['Run', 'Lift', 'Yoga', 'Cycle', 'Walk', 'Swim'],
  },

  goals: [
    // {id, name, target, current, unit, deadline, color}
  ],

  counters: [
    { id: uid(), name: 'Water (cups)', unit: 'cups', color: '#0ea5e9', entries: {} },
  ],

  food: {
    target: { kcal: 2000, protein: 120 },
    entries: [], // {id, date, time, text, kcal, protein_g, carbs_g, fat_g, items}
  },
});

let state = null;
let listeners = new Set();

export const getState = () => state;
export const onChange = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };

export const commit = (mutator, opts = {}) => {
  mutator(state);
  state.updated = new Date().toISOString();
  saveLocal();
  if (!opts.silent) listeners.forEach((l) => l(state));
};

export const loadLocal = () => {
  try {
    const raw = localStorage.getItem(LS_DATA);
    state = raw ? migrate(JSON.parse(raw)) : defaultState();
  } catch (e) {
    console.warn('Bad local state, resetting', e);
    state = defaultState();
  }
  return state;
};

export const saveLocal = () => {
  localStorage.setItem(LS_DATA, JSON.stringify(state));
};

export const replaceState = (next) => {
  state = migrate(next);
  saveLocal();
  listeners.forEach((l) => l(state));
};

const migrate = (s) => {
  // Defensive defaults — merge with default skeleton so old gists still load
  const d = defaultState();
  const out = { ...d, ...s };
  out.settings = { ...d.settings, ...(s.settings || {}) };
  out.study = { ...d.study, ...(s.study || {}) };
  out.trading = { ...d.trading, ...(s.trading || {}) };
  out.books = { ...d.books, ...(s.books || {}) };
  out.spending = { ...d.spending, ...(s.spending || {}) };
  out.body = { ...d.body, ...(s.body || {}) };
  out.workouts = { ...d.workouts, ...(s.workouts || {}) };
  out.food = { ...d.food, ...(s.food || {}) };
  out.food.target = { ...d.food.target, ...(s.food?.target || {}) };
  if (!Array.isArray(out.food.entries)) out.food.entries = [];
  if (!Array.isArray(out.habits)) out.habits = d.habits;
  if (!Array.isArray(out.goals)) out.goals = [];
  if (!Array.isArray(out.counters)) out.counters = d.counters;
  return out;
};

// ── Sync settings ─────────────────────────────────
export const getSync = () => {
  try { return JSON.parse(localStorage.getItem(LS_SYNC) || 'null'); } catch { return null; }
};
export const setSync = (cfg) => {
  if (!cfg) localStorage.removeItem(LS_SYNC);
  else localStorage.setItem(LS_SYNC, JSON.stringify(cfg));
};

// ── Anthropic API key (separate from gist sync) ──
export const getAnthropicKey = () => localStorage.getItem(LS_ANTHROPIC) || '';
export const setAnthropicKey = (key) => {
  const k = (key || '').trim();
  if (!k) localStorage.removeItem(LS_ANTHROPIC);
  else localStorage.setItem(LS_ANTHROPIC, k);
};

// ── Helper for "today" entries ────────────────────
export const ensureTodayBody = () => {
  const t = todayISO();
  let row = state.body.metrics.find((m) => m.date === t);
  if (!row) {
    row = { date: t, weight: null, sleepHours: null, restingHr: null, mood: null, note: '' };
    state.body.metrics.push(row);
  }
  return row;
};
