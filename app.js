// Main app: boot, render loop, Gist sync, setup flow, quick-add wiring.

import { $, el, longDate, debounce } from './lib/util.js';
import { loadLocal, getState, getSync, setSync, replaceState, onChange, commit, getAnthropicKey, setAnthropicKey } from './lib/state.js';
import * as gist from './lib/gist.js';
import { initModal, openModal, closeModal, form } from './lib/modal.js';

import * as Habits from './sections/habits.js';
import * as Study from './sections/study.js';
import * as Trading from './sections/trading.js';
import * as Books from './sections/books.js';
import * as Spending from './sections/spending.js';
import * as Body from './sections/body.js';
import * as Workouts from './sections/workouts.js';
import * as Goals from './sections/goals.js';
import * as Food from './sections/food.js';

const SECTIONS = [
  ['trading', Trading],
  ['food', Food],
  ['study', Study],
  ['spending', Spending],
  ['habits', Habits],
  ['body', Body],
  ['workouts', Workouts],
  ['books', Books],
  ['goals', Goals],
];

const QUICK = {
  habit: Habits, study: Study, trade: Trading, book: Books,
  spend: Spending, body: Body, workout: Workouts, counter: Goals, food: Food,
};

// ─── Sync orchestrator ─────────────────────────────────────────
let lastPushedAt = 0;
let pushing = false;
let pullTimer = null;

const setSyncStatus = (cls, text) => {
  const dot = $('#sync-dot');
  dot.classList.remove('ok', 'warn', 'err');
  if (cls) dot.classList.add(cls);
  $('#sync-status').textContent = text;
};

const doPull = async (showStatus = true) => {
  const cfg = getSync();
  if (!cfg?.token || !cfg?.gistId) return;
  try {
    if (showStatus) setSyncStatus('warn', 'Pulling…');
    const { state, updatedAt } = await gist.pull(cfg.token, cfg.gistId);
    if (!getState() || new Date(updatedAt).getTime() > new Date(getState().updated || 0).getTime()) {
      replaceState(state);
    }
    setSyncStatus('ok', `Synced ${new Date().toLocaleTimeString()}`);
  } catch (e) {
    console.error(e);
    setSyncStatus('err', 'Pull failed');
  }
};

const doPush = async () => {
  const cfg = getSync();
  if (!cfg?.token || !cfg?.gistId) return;
  if (pushing) return;
  pushing = true;
  try {
    setSyncStatus('warn', 'Pushing…');
    await gist.push(cfg.token, cfg.gistId, getState());
    lastPushedAt = Date.now();
    setSyncStatus('ok', `Synced ${new Date().toLocaleTimeString()}`);
  } catch (e) {
    console.error(e);
    setSyncStatus('err', 'Push failed');
  } finally {
    pushing = false;
  }
};

const schedulePush = debounce(doPush, 1500);

// ─── Render ────────────────────────────────────────────────────
const renderAll = () => {
  const state = getState();
  $('#today-label').textContent = longDate(new Date().toISOString().slice(0, 10));

  // Pulse list
  const pulseHost = $('#pulse-list');
  pulseHost.innerHTML = '';
  for (const [, mod] of SECTIONS) {
    if (typeof mod.pulse !== 'function') continue;
    const p = mod.pulse(state);
    if (!p) continue;
    pulseHost.append(el('div', { class: 'pulse-item' }, [
      el('div', { class: 'label' }, [el('span', {}, p.icon || '·'), p.label]),
      el('div', {}, [
        el('div', { class: 'value' + (p.cls ? ' ' + p.cls : '') }, p.value),
        p.sub ? el('div', { class: 'small muted', style: { textAlign: 'right' } }, p.sub) : null,
      ]),
    ]));
  }

  // Cards
  const cards = $('#cards');
  cards.innerHTML = '';
  for (const [, mod] of SECTIONS) cards.append(mod.render(state));
};

// ─── Setup overlay (PAT entry) ─────────────────────────────────
const showSetup = (msg = '') => {
  $('#setup').classList.remove('hidden');
  $('#app').classList.add('hidden');
  if (msg) {
    const m = $('#setup-msg');
    m.textContent = msg;
    m.className = 'msg err';
  }
};
const hideSetup = () => {
  $('#setup').classList.add('hidden');
  $('#app').classList.remove('hidden');
};

const wireSetup = () => {
  $('#setup-save').addEventListener('click', async () => {
    const token = $('#setup-token').value.trim();
    const gistId = $('#setup-gist').value.trim();
    const msg = $('#setup-msg');
    msg.className = 'msg muted';
    if (!token) { msg.textContent = 'Paste a token first.'; msg.className = 'msg err'; return; }
    try {
      msg.textContent = 'Checking token…';
      await gist.ping(token);
      let id = gistId;
      if (!id) {
        msg.textContent = 'Creating a new private gist…';
        const created = await gist.createGist(token, getState());
        id = created.id;
      } else {
        msg.textContent = 'Pulling existing data…';
        const { state } = await gist.pull(token, id);
        replaceState(state);
      }
      setSync({ token, gistId: id });
      msg.textContent = 'Connected.';
      msg.className = 'msg ok';
      hideSetup();
      renderAll();
      setSyncStatus('ok', 'Connected');
    } catch (e) {
      msg.textContent = 'Error: ' + e.message;
      msg.className = 'msg err';
    }
  });
  $('#setup-skip').addEventListener('click', () => {
    setSync(null);
    hideSetup();
    renderAll();
    setSyncStatus(null, 'Local only');
  });
};

// ─── Sync controls ─────────────────────────────────────────────
const wireSync = () => {
  $('#sync-pull').addEventListener('click', () => doPull());
  $('#sync-push').addEventListener('click', () => doPush());
  $('#sync-settings').addEventListener('click', () => {
    const cfg = getSync() || {};
    const f = form([
      { name: 'token', label: 'GitHub PAT', type: 'password', value: cfg.token || '' },
      { name: 'gistId', label: 'Gist ID', value: cfg.gistId || '' },
      { name: 'anthropicKey', label: 'Anthropic API key (for AI features)', type: 'password', value: getAnthropicKey() },
    ], {
      submitLabel: 'Save',
      onSubmit: ({ token, gistId, anthropicKey }) => {
        setAnthropicKey(anthropicKey);
        if (!token) {
          setSync(null);
          setSyncStatus(null, 'Local only');
          closeModal();
          return;
        }
        setSync({ token: token.trim(), gistId: gistId.trim() });
        setSyncStatus('warn', 'Reconnecting…');
        doPull();
        closeModal();
      },
    });
    const body = el('div', {}, [f]);
    body.append(el('div', { class: 'divider' }));
    body.append(el('button', { class: 'btn tiny ghost', onClick: () => {
      if (!confirm('Disconnect and use local-only storage?')) return;
      setSync(null);
      setSyncStatus(null, 'Local only');
      closeModal();
    } }, 'Disconnect'));
    body.append(el('button', { class: 'btn tiny ghost', style: { color: 'var(--c-trading-down)', marginLeft: '6px' }, onClick: () => {
      if (!confirm('Reset all local data? This wipes your dashboard on this device.')) return;
      localStorage.removeItem('track.data.v1');
      location.reload();
    } }, 'Reset local data'));
    openModal({ title: 'Sync settings', body });
  });
};

// ─── Quick-add wiring ──────────────────────────────────────────
const wireQuick = () => {
  document.querySelectorAll('[data-quick]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const kind = btn.getAttribute('data-quick');
      const mod = QUICK[kind];
      if (mod?.quickAdd) mod.quickAdd(getState());
    });
  });
};

// ─── Boot ──────────────────────────────────────────────────────
const boot = async () => {
  loadLocal();
  initModal();
  wireSetup();
  wireSync();

  const cfg = getSync();
  if (!cfg) {
    // First run — show setup
    showSetup();
  } else {
    hideSetup();
    setSyncStatus('warn', 'Connecting…');
    await doPull(false);
  }

  renderAll();
  wireQuick();

  // Re-render and schedule sync on state changes
  onChange(() => {
    renderAll();
    if (getSync()) schedulePush();
  });

  // Periodic pull every 5 min while app is open
  pullTimer = setInterval(() => { if (getSync()) doPull(false); }, 5 * 60 * 1000);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && getSync()) doPull(false);
  });

  // Service worker
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./service-worker.js').catch(() => {});
  }
};

boot();
