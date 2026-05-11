// Books — currently reading + finished + annual goal.

import { el, uid, todayISO, formatNum } from '../lib/util.js';
import { commit } from '../lib/state.js';
import { ring } from '../lib/charts.js';
import { openModal, closeModal, form } from '../lib/modal.js';

export const render = (state) => {
  const b = state.books;
  const yr = new Date().getFullYear();
  const finishedThisYear = b.finished.filter((x) => (x.dateFinished || '').startsWith(String(yr)));
  const card = el('div', { class: 'card', 'data-acc': 'books' });

  card.append(el('div', { class: 'card-head' }, [
    el('div', {}, [
      el('h2', {}, 'Books'),
      el('div', { class: 'sub' }, `${finishedThisYear.length} / ${b.annualGoal} this year · ${b.reading.length} in progress`),
    ]),
    el('div', { class: 'actions' }, [
      el('button', { class: 'btn tiny', onClick: () => openAdd() }, '＋ Reading'),
      el('button', { class: 'btn tiny ghost', onClick: () => openGoal(state) }, 'Goal'),
    ]),
  ]));

  const body = el('div', { class: 'card-body' });
  const top = el('div', { class: 'row', style: { gap: '16px', alignItems: 'center' } });
  top.append(ring({ value: b.annualGoal ? finishedThisYear.length / b.annualGoal : 0, size: 90, color: '#f59e0b', label: `${finishedThisYear.length}/${b.annualGoal}` }));
  top.append(el('div', { style: { flex: 1 } }, [
    el('div', { class: 'small muted' }, `Annual goal ${yr}`),
    el('div', { style: { fontSize: '20px', fontWeight: 700, marginTop: '4px' } }, `${finishedThisYear.length} finished`),
    el('div', { class: 'small muted' }, `${Math.max(0, b.annualGoal - finishedThisYear.length)} to go`),
  ]));
  body.append(top);

  // Currently reading
  body.append(el('h3', { style: { fontSize: '13px', color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.08em' } }, 'Currently reading'));
  if (b.reading.length === 0) {
    body.append(el('p', { class: 'small muted' }, 'Nothing in progress.'));
  } else {
    const list = el('div', { class: 'list' });
    for (const r of b.reading) {
      list.append(el('div', { class: 'item' }, [
        el('div', { style: { flex: 1, minWidth: 0 } }, [
          el('div', { class: 'name' }, r.title || 'Untitled'),
          el('div', { class: 'meta' }, r.author || ''),
          el('div', { class: 'bar', style: { marginTop: '6px', '--accent': '#f59e0b' } }, [
            el('span', { style: { width: `${(r.progress || 0) * 100}%`, background: '#f59e0b' } }),
          ]),
        ]),
        el('div', { class: 'right' }, [
          el('span', { class: 'small muted' }, `${Math.round((r.progress || 0) * 100)}%`),
          el('button', { class: 'btn tiny ghost', onClick: () => openProgress(r) }, 'Update'),
          el('button', { class: 'btn tiny', onClick: () => finish(r) }, 'Done'),
        ]),
      ]));
    }
    body.append(list);
  }

  // Finished
  if (b.finished.length > 0) {
    body.append(el('h3', { style: { fontSize: '13px', color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.08em', marginTop: '6px' } }, 'Finished'));
    const list = el('div', { class: 'list' });
    const sortedFinished = [...b.finished].sort((a, b2) => (b2.dateFinished || '').localeCompare(a.dateFinished || '')).slice(0, 8);
    for (const f of sortedFinished) {
      list.append(el('div', { class: 'item compact' }, [
        el('div', { style: { flex: 1, minWidth: 0 } }, [
          el('div', { class: 'name', style: { fontSize: '13px' } }, f.title),
          el('div', { class: 'meta' }, `${f.author || '—'} · ${f.dateFinished || ''}`),
        ]),
        el('button', { class: 'btn tiny ghost', onClick: () => removeFinished(f.id) }, '✕'),
      ]));
    }
    body.append(list);
  }

  card.append(body);
  return card;
};

const openAdd = () => {
  const f = form([
    { name: 'title', label: 'Title' },
    { name: 'author', label: 'Author' },
    { name: 'progress', label: 'Progress %', type: 'number', min: '0', max: '100', value: 0 },
  ], {
    submitLabel: 'Start reading',
    onSubmit: ({ title, author, progress }) => {
      if (!title) return;
      commit((s) => s.books.reading.push({ id: uid(), title, author: author || '', progress: (progress || 0) / 100 }));
      closeModal();
    },
  });
  openModal({ title: 'Add book', body: f });
};

const openProgress = (book) => {
  const f = form([
    { name: 'progress', label: 'Progress %', type: 'number', min: '0', max: '100', value: Math.round((book.progress || 0) * 100) },
  ], {
    submitLabel: 'Save',
    onSubmit: ({ progress }) => {
      commit((s) => {
        const r = s.books.reading.find((x) => x.id === book.id);
        if (r) r.progress = Math.min(1, Math.max(0, (progress || 0) / 100));
      });
      closeModal();
    },
  });
  openModal({ title: book.title, body: f });
};

const finish = (book) => {
  commit((s) => {
    s.books.reading = s.books.reading.filter((x) => x.id !== book.id);
    s.books.finished.push({ id: book.id, title: book.title, author: book.author, dateFinished: todayISO() });
  });
};

const removeFinished = (id) => {
  if (!confirm('Remove this finished book from the list?')) return;
  commit((s) => { s.books.finished = s.books.finished.filter((x) => x.id !== id); });
};

const openGoal = (state) => {
  const f = form([
    { name: 'annualGoal', label: 'Books per year', type: 'number', min: '1', value: state.books.annualGoal },
  ], {
    submitLabel: 'Save',
    onSubmit: ({ annualGoal }) => {
      commit((s) => { s.books.annualGoal = annualGoal || 1; });
      closeModal();
    },
  });
  openModal({ title: 'Annual goal', body: f });
};

export const quickAdd = () => openAdd();

export const pulse = (state) => {
  const yr = String(new Date().getFullYear());
  const n = state.books.finished.filter((x) => (x.dateFinished || '').startsWith(yr)).length;
  return { icon: '📖', label: 'Books read', value: `${n}/${state.books.annualGoal}` };
};
