// Minimal modal helper. Reuses the single modal in index.html.

import { $, el } from './util.js';

let onCloseCb = null;

export const openModal = ({ title, body, onClose }) => {
  $('#modal-title').textContent = title;
  const host = $('#modal-body');
  host.innerHTML = '';
  if (body instanceof Node) host.append(body);
  else if (typeof body === 'string') host.innerHTML = body;
  $('#modal').classList.remove('hidden');
  onCloseCb = onClose || null;
};

export const closeModal = () => {
  $('#modal').classList.add('hidden');
  if (onCloseCb) onCloseCb();
  onCloseCb = null;
};

export const initModal = () => {
  $('#modal-close').addEventListener('click', closeModal);
  $('#modal').addEventListener('click', (e) => {
    if (e.target.id === 'modal') closeModal();
  });
};

export const form = (fields, { submitLabel = 'Save', onSubmit } = {}) => {
  const f = el('form', { class: 'form', onSubmit: (e) => { e.preventDefault(); onSubmit(read()); } });
  const refs = {};
  for (const fld of fields) {
    if (fld.type === 'row') {
      const r = el('div', { class: 'field-row' });
      for (const sub of fld.children) r.append(field(sub, refs));
      f.append(r);
    } else {
      f.append(field(fld, refs));
    }
  }
  const read = () => {
    const out = {};
    for (const [k, n] of Object.entries(refs)) {
      if (n.type === 'number') out[k] = n.value === '' ? null : Number(n.value);
      else if (n.type === 'checkbox') out[k] = n.checked;
      else out[k] = n.value;
    }
    return out;
  };
  f.append(el('div', { class: 'row', style: { marginTop: '12px', justifyContent: 'flex-end' } }, [
    el('button', { type: 'submit', class: 'btn primary' }, submitLabel),
  ]));
  return f;
};

const field = (fld, refs) => {
  const label = el('label', { class: 'field' });
  label.append(el('span', {}, fld.label));
  let input;
  if (fld.type === 'select') {
    input = el('select', { name: fld.name });
    for (const opt of fld.options) {
      const o = el('option', { value: opt.value }, opt.label);
      if (String(opt.value) === String(fld.value)) o.selected = true;
      input.append(o);
    }
  } else if (fld.type === 'textarea') {
    input = el('textarea', { name: fld.name, rows: fld.rows || 2, placeholder: fld.placeholder || '' });
    input.value = fld.value ?? '';
  } else {
    input = el('input', {
      type: fld.type || 'text',
      name: fld.name,
      step: fld.step,
      min: fld.min,
      max: fld.max,
      placeholder: fld.placeholder || '',
      value: fld.value ?? '',
    });
  }
  label.append(input);
  refs[fld.name] = input;
  return label;
};
