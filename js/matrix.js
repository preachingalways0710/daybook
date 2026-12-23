// Daybook Matrix: the Eisenhower matrix (Settings › Features › Matrix).
//
// A to-do goes in one of four boxes by its `quad` field:
//   1 Do first   (urgent and important)      2 Schedule (important, not urgent)
//   3 Delegate   (urgent, not important)     4 Later    (neither)
// `quadOrder` keeps the order inside a box, so sorting here never moves a to-do in its project.
// Open to-dos without a box wait in "To sort" (Today and the next days, or everything).
// Drag between boxes (Mac), long-press a to-do (iPhone), or select it and press 1–4 (0 takes it out).
//
// Route: #/matrix
import * as S from './store.js';

let C = null;   // esc, I, toast, render, taskRow, prefs, savePrefs, ask, sel(), projectActive, inToday, blocker

export const QUADS = [
  { k: 1, name: 'Do first', sub: 'Urgent and important', hint: 'Do these today.' },
  { k: 2, name: 'Schedule', sub: 'Important, not urgent', hint: 'Where the real progress happens. Give each a day.' },
  { k: 3, name: 'Delegate', sub: 'Urgent, not important', hint: 'Give them to someone: they show up in Assigned to Others.' },
  { k: 4, name: 'Later', sub: 'Not urgent, not important', hint: 'Move to Someday or let them go.' },
];
export const ICON = '<svg viewBox="0 0 24 24" fill="none" style="stroke:var(--ic-matrix,#5e6ad2)" stroke-width="2" stroke-linejoin="round"><rect x="3.5" y="3.5" width="7" height="7" rx="1.8"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.8"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.8"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.8"/></svg>';
export const quadName = k => QUADS.find(q => q.k === +k)?.name || '';

const open = () => S.list('task', t => t.status === 'open' && C.projectActive(t));
const inQuad = k => open().filter(t => +t.quad === k).sort((a, b) => (a.quadOrder || a.order) - (b.quadOrder || b.order));
export const countFirst = () => (C ? inQuad(1).length : 0);
function unsorted() {
  const t0 = S.today(), soon = S.addDays(t0, 7), late = S.addDays(t0, 14);
  const all = C.prefs.mxScope === 'all';
  return open().filter(t => !t.quad && !C.blocker(t) && (all || C.inToday(t) || (t.when && t.when !== 'someday' && t.when <= soon) || (t.deadline && t.deadline <= late)));
}

export function view() {
  const quad = q => {
    const ts = inQuad(q.k);
    return `<section class="mx-quad mx-q${q.k}" data-quad="${q.k}" aria-label="${q.name}">
      <header class="mx-qh"><span class="mx-dot"></span><span class="mx-qn">${q.name}</span><span class="mx-qs">${q.sub}</span>${ts.length ? `<span class="mx-qc">${ts.length}</span>` : ''}</header>
      <div class="mx-list">${ts.map(t => C.taskRow(t, 'matrix')).join('') || `<p class="mx-empty">${q.hint}<br><span>Drag to-dos here.</span></p>`}</div>
    </section>`;
  };
  const rest = unsorted(), all = C.prefs.mxScope === 'all';
  return `<div class="view mx">
    <a class="back" href="#/">${C.I.back}Lists</a>
    <header class="v-head"><span class="v-ic">${ICON}</span><h1>Matrix</h1></header>
    <div class="mx-axes" aria-hidden="true"><span></span><b>Urgent</b><b>Not urgent</b></div>
    <div class="mx-grid">
      <div class="mx-side" aria-hidden="true"><b>Important</b><b>Not important</b></div>
      ${quad(QUADS[0])}${quad(QUADS[1])}${quad(QUADS[2])}${quad(QUADS[3])}
    </div>
    <section class="mx-tray" data-quad="0">
      <header class="mx-th"><h2>To sort${rest.length ? ` <span class="muted">${rest.length}</span>` : ''}</h2>
        <div class="seg mx-scope" role="tablist"><button data-mxact="scope" data-v="soon" class="${all ? '' : 'on'}" role="tab" aria-selected="${!all}">Today &amp; soon</button><button data-mxact="scope" data-v="all" class="${all ? 'on' : ''}" role="tab" aria-selected="${all}">All to-dos</button></div></header>
      <div class="mx-list">${rest.map(t => C.taskRow(t, 'matrix')).join('') || `<p class="mx-empty">${all ? 'Every open to-do is in a box.' : 'Nothing left to sort for today and the next days.'}</p>`}</div>
      <p class="muted small mx-tip">Drag a to-do into a box. On iPhone, press and hold it. With a to-do selected, press 1, 2, 3 or 4 (0 takes it out).</p>
    </section>
  </div>`;
}

export function setQuad(id, k, before = null) {
  const t = S.get(id); if (!t) return;
  k = +k || null;
  let quadOrder = Date.now();
  if (k) {
    const sibs = inQuad(k).filter(x => x.id !== id);
    const i = before ? sibs.findIndex(x => x.id === before) : -1;
    if (i >= 0) { const a = sibs[i - 1], b = sibs[i]; const ob = b.quadOrder || b.order; quadOrder = a ? ((a.quadOrder || a.order) + ob) / 2 : ob - 1000; }
    else if (sibs.length) quadOrder = (sibs[sibs.length - 1].quadOrder || sibs[sibs.length - 1].order) + 1000;
  }
  const was = +t.quad || null;
  S.update(id, { quad: k, quadOrder });
  if (was !== k) C.toast(k ? `Moved to ${quadName(k)}` : 'Back to To sort', () => S.update(id, { quad: was }));
}

export async function pickQuad(id) {
  const t = S.get(id); if (!t) return;
  const r = await C.ask({ title: t.title || 'New To-Do', fields: [{ type: 'choice', stack: true, options: [
    ...QUADS.map(q => ({ value: String(q.k), label: `${q.name} · ${q.sub.toLowerCase()}`, primary: +t.quad === q.k })),
    ...(t.quad ? [{ value: '0', label: 'Take out of the matrix' }] : [])] }] });
  if (r) setQuad(id, r.value);
}

const inMx = () => location.hash.startsWith('#/matrix');
export function initMatrix(ctx) {
  C = ctx;
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-mxact]'); if (!b) return;
    if (b.dataset.mxact === 'scope') { C.prefs.mxScope = b.dataset.v; C.savePrefs(); C.render(); }
  });
  // Drag and drop between boxes (runs before the list's own drop handling).
  const zone = e => inMx() && e.target.closest && e.target.closest('.mx [data-quad]');
  const mark = z => document.querySelectorAll('.mx .drop-on, .mx .drop-before').forEach(x => x !== z && x.classList.remove('drop-on', 'drop-before'));
  document.addEventListener('dragover', e => {
    const z = zone(e); if (!z || !e.dataTransfer.types.includes('text/x-daybook-task')) return;
    e.preventDefault(); e.stopPropagation();
    const row = e.target.closest('.task'); mark(row || z);
    (row || z).classList.add(row ? 'drop-before' : 'drop-on');
  }, true);
  document.addEventListener('drop', e => {
    const z = zone(e); if (!z) return;
    const id = e.dataTransfer.getData('text/x-daybook-task'); if (!id) return;
    e.preventDefault(); e.stopPropagation(); mark(null);
    const row = e.target.closest('.task');
    setQuad(id, z.dataset.quad, row && row.dataset.id !== id ? row.dataset.id : null);
  }, true);
  // iPhone: press and hold a to-do to pick its box.
  let timer = null, xy = null, fired = false;
  document.addEventListener('pointerdown', e => {
    if (!inMx() || e.pointerType !== 'touch') return;
    const row = e.target.closest('.mx .task'); if (!row || e.target.closest('.cb')) return;
    xy = [e.clientX, e.clientY]; fired = false;
    timer = setTimeout(() => { fired = true; timer = null; navigator.vibrate?.(10); pickQuad(row.dataset.id); }, 500);
  });
  document.addEventListener('pointermove', e => { if (timer && Math.hypot(e.clientX - xy[0], e.clientY - xy[1]) > 8) { clearTimeout(timer); timer = null; } });
  document.addEventListener('pointerup', () => { clearTimeout(timer); timer = null; });
  document.addEventListener('pointercancel', () => { clearTimeout(timer); timer = null; });
  document.addEventListener('click', e => { if (fired && e.target.closest('.mx .task')) { e.preventDefault(); e.stopPropagation(); fired = false; } }, true);
  document.addEventListener('contextmenu', e => { const row = inMx() && e.target.closest('.mx .task'); if (row) { e.preventDefault(); pickQuad(row.dataset.id); } });
  // Keys 1–4 (and 0) on the selected to-do.
  document.addEventListener('keydown', e => {
    if (!inMx() || e.metaKey || e.ctrlKey || e.altKey || !/^[0-4]$/.test(e.key)) return;
    if (e.target.closest && e.target.closest('input, textarea, [contenteditable], dialog')) return;
    const id = C.sel(); if (!id || !S.get(id)) return;
    e.preventDefault(); setQuad(id, e.key);
  });
}
