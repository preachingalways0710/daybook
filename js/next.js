// The Next list and the leftovers card.
// Next: to-dos that need doing, just not today. No date; project and tags stay. The record keeps
// `nextAt` (when it was put there) with `when: null`; store.js clears it when the to-do gets a date.
// Leftovers: to-dos planned for an earlier day. Today asks about them, once a day until answered.
// Nothing here ever moves or removes a to-do by itself.
import * as S from './store.js';
import { registerActions } from './actions.js';

export const STALE_DAYS = 30;
const DAY = 86400000, AT_ONCE = 5, LATER = 'daybook.leftoversLater';
let C;

export const daysInNext = (t, now = Date.now()) => Math.floor((now - t.nextAt) / DAY);
export const isStale = (t, now = Date.now()) => S.isNext(t) && daysInNext(t, now) >= STALE_DAYS;
// Why Today should ask about a to-do: 'day' (planned for an earlier day), 'deadline' (its deadline
// has passed, so it would sit in Today for good) or null. Due today, or handled today: no question.
export function leftover(t, today) {
  const planned = t.when && t.when !== 'someday' ? t.when : null;
  if (planned === today) return null;
  const due = S.dueOf(t);
  if (due && due <= today) return t.deadline && t.deadline < today ? 'deadline' : null;
  return planned && planned < today ? 'day' : null;
}

// ---------- on Today ----------
const asking = () => C.feat('leftovers') && localStorage.getItem(LATER) !== S.today();
// The to-dos the card shows, out of the ones on Today.
export function leftoversOf(tasks) {
  if (!asking()) return [];
  const today = S.today();
  return tasks.filter(t => leftover(t, today));
}
const btn = (id, v, label, cls = '') => `<button class="btn-small${cls}" data-act="nx-move" data-id="${id}" data-v="${v}">${label}</button>`;
const line = (t, ctx, note, btns) => `<div class="nx-row">${C.taskRow(t, ctx)}<div class="nx-b"><span class="nx-note">${C.esc(note)}</span>${t.status === 'open' ? btns : ''}</div></div>`;
export function leftoversCard(tasks) {
  if (!tasks.length) return '';
  const today = S.today(), byDay = tasks.filter(t => t.status === 'open' && leftover(t, today) === 'day');
  const rows = tasks.map(t => leftover(t, today) === 'deadline'
    ? line(t, 'today', 'Deadline passed', btn(t.id, 'today', 'Today') + btn(t.id, 'deadline', 'New deadline') + btn(t.id, 'nodeadline', 'Next, no deadline'))
    : line(t, 'today', `Planned ${C.fmtDate(t.when).replace('Yesterday', 'yesterday')}`, btn(t.id, 'today', 'Today') + btn(t.id, 'next', 'Next') + btn(t.id, 'pick', 'Pick a day') + btn(t.id, 'someday', 'Someday')));
  return `<section class="card nx-card" aria-label="Left from before"><div class="nx-head"><b>Left from before</b><span class="cnt">${tasks.filter(t => t.status === 'open').length || ''}</span></div>
    <p class="muted small">Still today, or later? Next keeps a to-do without a date until you want it.</p>
    ${tasks.some(t => t.status === 'open') ? `<div class="nx-acts">${byDay.length > 1 ? `<button class="btn-small" data-act="nx-all">Move ${byDay.length === tasks.length ? 'all' : `the ${byDay.length} without a deadline`} to Next</button>` : ''}<button class="btn-small ghost" data-act="nx-later">Not now</button></div>` : ''}
    ${rows.join('')}</section>`;
}

// ---------- on Next: anything there for 30 days gets one question ----------
export const staleOf = tasks => tasks.filter(t => isStale(t)).sort((a, b) => a.nextAt - b.nextAt).slice(0, AT_ONCE);
export function staleCard(tasks) {
  if (!tasks.length) return '';
  return `<section class="card nx-card" aria-label="Still want these?"><div class="nx-head"><b>Still want ${tasks.length > 1 ? 'these' : 'this'}?</b></div>
    ${tasks.map(t => line(t, 'next', `In Next for ${daysInNext(t)} days`, btn(t.id, 'keep', 'Keep in Next') + btn(t.id, 'today', 'Today') + btn(t.id, 'someday', 'Someday') + btn(t.id, 'cancel', 'Let it go'))).join('')}</section>`;
}

async function move(id, v) {
  const t = S.get(id); if (!t) return;
  let patch, said;
  if (v === 'today') { patch = { when: S.today(), evening: false }; said = 'Staying on Today'; if (S.isNext(t)) said = 'Moved to Today'; }
  else if (v === 'next' || v === 'keep') { patch = S.toNext(); said = v === 'keep' ? 'Kept in Next' : 'Moved to Next'; }
  else if (v === 'nodeadline') { patch = { ...S.toNext(), deadline: null }; said = 'Moved to Next, deadline removed'; }
  else if (v === 'someday') { patch = { when: 'someday', evening: false }; said = 'Moved to Someday'; }
  else if (v === 'cancel') { patch = { status: 'canceled', completedAt: Date.now() }; said = 'Canceled. It’s in the Logbook'; }
  else {   // a day or a new deadline
    const dl = v === 'deadline', r = await C.ask({ title: dl ? 'New deadline' : 'Pick a day', fields: [{ type: 'date', name: 'd', value: S.addDays(S.today(), 1) }] });
    if (!r || !r.d || !S.get(id)) return;
    // An old plan day would bring it straight back, so a new deadline replaces it.
    patch = dl ? { deadline: r.d, ...(t.when && t.when !== 'someday' && t.when < S.today() ? { when: null, evening: false } : {}) } : { when: r.d, evening: false };
    said = dl ? `Deadline: ${C.fmtDate(r.d)}` : `Moved to ${C.fmtDate(r.d)}`;
  }
  apply([t], patch, said);
}
function apply(tasks, patch, said) {
  const keys = [...new Set([...Object.keys(patch), 'when', 'nextAt'])];
  const before = tasks.map(t => [t.id, Object.fromEntries(keys.map(k => [k, t[k] ?? null]))]);
  tasks.forEach(t => S.update(t.id, patch));
  C.toast(said, () => before.forEach(([id, b]) => S.update(id, b)));
}

export function initNext(ctx) {
  C = ctx;
  registerActions('click', {
    'nx-move': el => move(el.dataset.id, el.dataset.v),
    'nx-all': () => {
      const today = S.today(), ts = C.todays().filter(t => t.status === 'open' && leftover(t, today) === 'day');
      if (ts.length) apply(ts, S.toNext(), `${ts.length} to-dos moved to Next`);
    },
    'nx-later': () => { localStorage.setItem(LATER, S.today()); C.render(); },
  });
}
