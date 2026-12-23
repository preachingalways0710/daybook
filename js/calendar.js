// Daybook calendar: week, month and year views of dated to-dos.
//
// Shows each to-do on its "when" day, plus deadline flags (to-dos and
// projects). Drag an item to another day to reschedule it (mouse: just drag;
// touch: press and hold, then drag). Everything is keyboard-driven too.
//
// Google / Apple / .ics events (js/feeds.js, Settings › Calendars) come in through
// addEventSource() and are drawn read-only next to the to-dos.

import * as S from './store.js';
import { isTablet } from './tablet.js';

let ctx; // helpers from app.js: esc, I, openSheet, toggleTask, toast, go
export function initCalendar(c) { ctx = c; }

// ---------- Day view: time-blocking (Settings › Features) ----------
// A to-do gets task.blockAt "HH:MM" on its When day; its height comes from its estimate (30 min if none).
const timeblockOn = () => !!(ctx.feat && ctx.feat('timeblock'));
const SLOT = 30, FIRST = 6, LAST = 23, ROW = 26;   // half-hour rows from 6:00 to 23:00
const hm = m => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const toMin = s => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };
const label12 = m => new Date(2000, 0, 1, Math.floor(m / 60), m % 60).toLocaleTimeString([], { hour: 'numeric', minute: m % 60 ? '2-digit' : undefined });
function placeBlock(id, time) {
  const t = S.get(id); if (!t) return;
  S.update(id, { blockAt: time, when: cal.cursor, ...(t.when === cal.cursor ? {} : { evening: false }) });
  rerender();
}
function dayView() {
  const { I, esc } = ctx, day = cal.cursor, t0 = S.today();
  const onDay = x => x.status === 'open' && x.when && x.when !== 'someday' && (day === t0 ? x.when <= day : x.when === day);
  const tasks = S.list('task', onDay);
  const todo = tasks.filter(x => !x.blockAt), placed = tasks.filter(x => x.blockAt);
  const evs = []; for (const fn of sources) { try { evs.push(...(fn(day, day) || [])); } catch {} }
  const allDay = evs.filter(e => e.at == null), timed = evs.filter(e => e.at != null);
  const top = m => (m - FIRST * 60) / SLOT * ROW;
  let h = `<div class="tblk">`;
  h += `<aside class="tb-list"><h3 class="tb-h">To place</h3>${todo.length ? todo.map(x => `<button class="tb-item${cal.place === x.id ? ' on' : ''}" draggable="true" data-cal="tb-pick" data-id="${x.id}">${esc(x.title || 'New To-Do')}<span class="muted small">${x.estimate ? fmt(x.estimate) : '30m'}</span></button>`).join('') : '<p class="muted small">Everything for this day has a time.</p>'}
    <p class="muted small tb-tip">${cal.place ? 'Now tap a time on the right.' : 'Tap a to-do, then tap a time. ' + (isTablet() ? 'You can also hold it and drag.' : 'On a Mac you can also drag it.')}</p></aside>`;
  h += `<div class="tb-grid" style="--rows:${(LAST - FIRST) * 60 / SLOT};--row:${ROW}px">`;
  if (allDay.length) h += `<div class="tb-allday">${allDay.map(e => `<span class="tb-ad" style="--ev:${esc(e.color || '#8e8e93')}">${esc(e.title)}</span>`).join('')}</div>`;
  h += `<div class="tb-body">`;
  for (let m = FIRST * 60; m < LAST * 60; m += SLOT) h += `<button class="tb-slot${m % 60 ? ' half' : ''}${cal.place ? ' armed' : ''}" data-cal="tb-slot" data-time="${hm(m)}" aria-label="${label12(m)}">${m % 60 ? '' : `<span class="tb-hr">${label12(m)}</span>`}</button>`;
  for (const e of timed) {
    const d = new Date(e.at), sm = d.getHours() * 60 + d.getMinutes(), len = e.endAt ? Math.max(15, (e.endAt - e.at) / 60000) : 60;
    if (sm + len <= FIRST * 60 || sm >= LAST * 60) continue;
    h += `<div class="tb-ev" style="top:${top(Math.max(sm, FIRST * 60))}px;height:${Math.max(18, len / SLOT * ROW - 2)}px;--ev:${esc(e.color || '#8e8e93')}"><b>${esc(e.time || '')}</b> ${esc(e.title)}</div>`;
  }
  for (const x of placed) {
    const sm = toMin(x.blockAt), len = x.estimate || 30;
    h += `<div class="tb-block" draggable="true" data-id="${x.id}" style="top:${top(Math.max(sm, FIRST * 60))}px;height:${Math.max(20, len / SLOT * ROW - 2)}px"><button class="tb-bt" data-cal="tb-open" data-id="${x.id}">${esc(x.title || 'New To-Do')} <span class="muted small">${label12(sm)} · ${fmt(len)}</span></button><button class="tb-x" data-cal="tb-x" data-id="${x.id}" aria-label="Remove the time" title="Remove the time">${I.x}</button></div>`;
  }
  if (day === t0) { const n = new Date(), nm = n.getHours() * 60 + n.getMinutes(); if (nm >= FIRST * 60 && nm < LAST * 60) h += `<div class="tb-now" style="top:${top(nm)}px"></div>`; }
  return h + `</div></div></div>`;
}
const fmt = m => m < 60 ? `${m}m` : `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ''}`;
// Mac: drag a to-do from the list (or a placed block) onto a time.
document.addEventListener('dragstart', e => {
  const it = e.target.closest && e.target.closest('#main .tb-item, #main .tb-block'); if (!it) return;
  e.dataTransfer.setData('text/x-daybook-block', it.dataset.id); e.dataTransfer.effectAllowed = 'move';
});
document.addEventListener('dragover', e => { if (e.dataTransfer.types.includes('text/x-daybook-block') && e.target.closest('#main .tb-slot')) { e.preventDefault(); document.querySelectorAll('.tb-slot.drop').forEach(s => s.classList.remove('drop')); e.target.closest('.tb-slot').classList.add('drop'); } });
document.addEventListener('drop', e => {
  const id = e.dataTransfer.getData('text/x-daybook-block'), s = e.target.closest && e.target.closest('#main .tb-slot');
  if (!id || !s) return; e.preventDefault(); placeBlock(id, s.dataset.time);
});

const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const D = s => new Date(s + 'T12:00:00');
const saved = JSON.parse(localStorage.getItem('daybook.cal') || '{}');
const cal = {
  mode: saved.mode || 'week',     // 'week' | 'month'
  weekStart: saved.weekStart ?? 0, // 0 = Sunday, 1 = Monday
  cursor: S.today(),              // the selected day
  sel: null,                      // selected item key: kind:id
};
const save = () => localStorage.setItem('daybook.cal', JSON.stringify({ mode: cal.mode, weekStart: cal.weekStart }));
const narrow = () => matchMedia('(max-width: 760px), (pointer: coarse) and (max-height: 500px)').matches;

// ---------- external events (future: Google / Apple / .ics) ----------
const sources = [];
let goalColor = () => null;   // set by goals.js (life-domain color)
export function setGoalColor(fn) { goalColor = fn; }
// fn(fromIso, toIso) -> [{ date: 'YYYY-MM-DD', title, time?: 'HH:MM', color? }]
export function addEventSource(fn) { sources.push(fn); }

// ---------- data ----------
function startOfWeek(iso) { const d = D(iso); return S.addDays(iso, -((d.getDay() - cal.weekStart + 7) % 7)); }
function range() {
  if (cal.mode === 'day') return [cal.cursor, cal.cursor];
  if (cal.mode === 'week') { const a = startOfWeek(cal.cursor); return [a, S.addDays(a, 6)]; }
  if (cal.mode === 'year') { const y = cal.cursor.slice(0, 4); return [y + '-01-01', y + '-12-31']; }
  const first = cal.cursor.slice(0, 8) + '01';
  const a = startOfWeek(first);
  const lastOfMonth = S.iso(new Date(D(first).getFullYear(), D(first).getMonth() + 1, 0, 12));
  let b = S.addDays(startOfWeek(lastOfMonth), 6);
  return [a, b];
}
function days(a, b) { const out = []; for (let d = a; d <= b; d = S.addDays(d, 1)) out.push(d); return out; }

function collect(a, b) {
  const by = new Map();
  const put = (day, item) => { if (day < a || day > b) return; if (!by.has(day)) by.set(day, []); by.get(day).push(item); };
  const projectColor = t => { const p = t.projectId && S.get(t.projectId); return p ? p.color : null; };
  for (const t of S.list('task')) {
    if (t.when && t.when !== 'someday') put(t.when, { kind: 'when', id: t.id, title: t.title, done: t.status !== 'open', canceled: t.status === 'canceled', color: projectColor(t), rank: t.status === 'open' ? 0 : 2, order: t.order });
    if (t.deadline && t.deadline !== t.when && t.status === 'open') put(t.deadline, { kind: 'dl', id: t.id, title: t.title, color: projectColor(t), rank: 1, order: t.order });
  }
  for (const p of S.list('project', p => p.status === 'open' && p.deadline)) put(p.deadline, { kind: 'pdl', id: p.id, title: p.title || 'New Project', color: p.color, rank: 1, order: p.order });
  // Yearly goals: their due date and their milestones (js/goals.js). Drag to move them.
  for (const g of S.list('goal', g => g.kind === 'year' && (g.status === 'open' || !g.status))) {
    if (g.due && g.gtype !== 'habit') put(g.due, { kind: 'gdl', id: g.id, title: g.title || 'Goal', color: goalColor(g), rank: 1, order: g.order });
    for (const m of g.milestones || []) if (m.date) put(m.date, { kind: 'gms', id: g.id + '~' + m.id, title: m.title || 'Milestone', done: !!m.done, color: goalColor(g), rank: 1, order: g.order });
  }
  for (const fn of sources) {
    try { for (const ev of fn(a, b) || []) put(ev.date, { kind: 'ev', id: ev.date + ev.title, title: ev.title, time: ev.time, color: ev.color, rank: -1, order: ev.time || '' }); } catch { /* a broken source never breaks the calendar */ }
  }
  for (const list of by.values()) list.sort((x, y) => x.rank - y.rank || (x.order < y.order ? -1 : x.order > y.order ? 1 : 0));
  return by;
}
const key = it => it.kind + ':' + it.id;
// Events from calendar subscriptions on one day (all-day first, then by time), for Today.
export function eventsOn(day) {
  const out = [];
  for (const fn of sources) { try { out.push(...(fn(day, day) || [])); } catch { /* ignore a broken source */ } }
  return out.sort((x, y) => (x.at ?? -1) - (y.at ?? -1));
}
function itemsOn(day) { return (collect(day, day).get(day) || []).filter(it => it.kind !== 'ev'); }

// ---------- render ----------
function itemHtml(it, day) {
  const { esc, I } = ctx;
  const late = it.kind === 'when' && !it.done && day < S.today();
  const cls = ['ci', 'k-' + it.kind, it.done && 'done', it.canceled && 'canceled', late && 'late', cal.sel === key(it) && 'sel'].filter(Boolean).join(' ');
  const dot = it.color ? `<span class="ci-dot" style="background:${esc(it.color)}"></span>` : '';
  if (it.kind === 'ev') return `<div class="${cls}" title="${esc((it.time ? it.time + ' ' : '') + it.title)}"${it.color ? ` style="--ev:${esc(it.color)}"` : ''}>${it.time ? `<span class="ci-time">${esc(it.time)}</span>` : ''}<span class="ci-t">${esc(it.title)}</span></div>`;
  if (it.kind === 'gdl' || it.kind === 'gms') {
    const label = it.kind === 'gdl' ? `Goal due: ${it.title}` : `Milestone: ${it.title}`;
    return `<div class="${cls}" data-key="${key(it)}" data-day="${day}" title="${esc(label)}"${it.color ? ` style="--goal:${esc(it.color)}"` : ''}><span class="ci-goal">${I.target}</span><button class="ci-t" data-cal="open">${esc(it.title)}</button></div>`;
  }
  const lead = it.kind === 'when' ? `<button class="ci-cb" data-cal="toggle" aria-label="${it.done ? 'Mark open' : 'Complete'}: ${esc(it.title)}">${I.check}</button>`
    : `<span class="ci-flag" title="Deadline">${I.flag}</span>`;
  const label = it.kind === 'pdl' ? `Project deadline: ${it.title}` : it.kind === 'dl' ? `Deadline: ${it.title}` : it.title;
  return `<div class="${cls}" data-key="${key(it)}" data-day="${day}" title="${esc(label)}">${lead}<button class="ci-t" data-cal="open">${esc(it.title) || '<span class="muted">New To-Do</span>'}</button>${dot}</div>`;
}

function dayHead(day, opts = {}) {
  const d = D(day), t = S.today();
  const cls = ['cd-head', day === t && 'is-today', day < t && 'past'].filter(Boolean).join(' ');
  return `<div class="${cls}"><span class="cd-dow">${DOW[d.getDay()]}</span><span class="cd-num">${d.getDate()}</span>${opts.month ? `<span class="cd-mon">${MONTH[d.getMonth()].slice(0, 3)}</span>` : ''}<button class="cd-add" data-cal="add" data-day="${day}" aria-label="New to-do on ${DOW[d.getDay()]} ${d.getDate()}" title="New to-do">${ctx.I.plus}</button></div>`;
}

export function renderCalendar() {
  const { I } = ctx;
  if (cal.sel && !findSel()) cal.sel = null;
  const [a, b] = range();
  const by = collect(a, b);
  const c = D(cal.cursor);
  let title;
  if (cal.mode === 'year') title = `${c.getFullYear()}`;
  else if (cal.mode === 'month') title = `${MONTH[c.getMonth()]} <span class="muted">${c.getFullYear()}</span>`;
  else if (cal.mode === 'day') { const A = D(a); title = `${DOW[A.getDay()]}, ${MONTH[A.getMonth()]} ${A.getDate()}`; }
  else {
    const A = D(a), B = D(b);
    title = A.getMonth() === B.getMonth() ? `${MONTH[A.getMonth()]} ${A.getDate()}–${B.getDate()}`
      : `${MONTH[A.getMonth()].slice(0, 3)} ${A.getDate()} – ${MONTH[B.getMonth()].slice(0, 3)} ${B.getDate()}`;
    title += ` <span class="muted">${B.getFullYear()}</span>`;
  }
  let h = `<div class="view cal-view cal-${cal.mode}">
    <a class="back" href="#/">${I.back}Lists</a>
    <header class="v-head cal-head"><span class="v-ic">${I.calendar}</span><h1>${title}</h1>
      <div class="cal-ctrls">
        <div class="seg" role="group" aria-label="View"><button data-cal="mode" data-mode="week" class="${cal.mode === 'week' ? 'on' : ''}">Week</button><button data-cal="mode" data-mode="month" class="${cal.mode === 'month' ? 'on' : ''}">Month</button><button data-cal="mode" data-mode="year" class="${cal.mode === 'year' ? 'on' : ''}">Year</button>${timeblockOn() ? `<button data-cal="mode" data-mode="day" class="${cal.mode === 'day' ? 'on' : ''}">Day</button>` : ''}</div>
        <button class="icon-btn" data-cal="prev" aria-label="Previous" title="Previous ( [ )">${I.back}</button>
        <button class="btn-small" data-cal="today" title="Go to today ( . )">Today</button>
        <button class="icon-btn flip" data-cal="next" aria-label="Next" title="Next ( ] )">${I.back}</button>
      </div>
    </header>`;
  const t = S.today();
  if (cal.mode === 'day' && !timeblockOn()) cal.mode = 'week';
  if (cal.mode === 'day') return h + dayView() + `</div>`;
  if (cal.mode === 'week') {
    h += `<div class="cw">`;
    for (const day of days(a, b)) {
      const items = by.get(day) || [];
      h += `<section class="cd${day === cal.cursor ? ' cursor' : ''}${day === t ? ' today' : ''}" data-day="${day}">${dayHead(day)}<div class="cd-items">${items.map(it => itemHtml(it, day)).join('')}</div></section>`;
    }
    h += `</div>`;
  } else if (cal.mode === 'month') {
    const month = c.getMonth();
    h += `<div class="cm"><div class="cm-dows">${[0, 1, 2, 3, 4, 5, 6].map(i => `<span>${DOW[(i + cal.weekStart) % 7]}</span>`).join('')}</div><div class="cm-grid">`;
    const max = 4;
    for (const day of days(a, b)) {
      const items = by.get(day) || [];
      const d = D(day);
      const cls = ['cm-day', d.getMonth() !== month && 'other', day === t && 'today', day === cal.cursor && 'cursor', day < t && 'past'].filter(Boolean).join(' ');
      const shown = items.slice(0, max);
      h += `<section class="${cls}" data-day="${day}"><button class="cm-num" data-cal="pick" data-day="${day}" aria-label="${DOW[d.getDay()]} ${MONTH[d.getMonth()]} ${d.getDate()}, ${items.length} items">${d.getDate()}</button>
        <div class="cd-items">${shown.map(it => itemHtml(it, day)).join('')}${items.length > max ? `<button class="cm-more" data-cal="pick" data-day="${day}">${items.length - max} more</button>` : ''}</div>
        <div class="cm-dots">${items.slice(0, 5).map(it => `<i class="${it.kind}${it.done ? ' done' : ''}"></i>`).join('')}</div></section>`;
    }
    h += `</div></div>`;
  } else {
    // year: twelve small months; a dot shows how busy each day is
    const y = c.getFullYear();
    h += `<div class="cy">`;
    for (let m = 0; m < 12; m++) {
      const first = S.iso(new Date(y, m, 1, 12));
      const lead = (D(first).getDay() - cal.weekStart + 7) % 7;
      const n = new Date(y, m + 1, 0).getDate();
      h += `<section class="cy-month"><button class="cy-name" data-cal="month" data-day="${first}">${MONTH[m]}</button>
        <div class="cy-grid">${[0, 1, 2, 3, 4, 5, 6].map(i => `<span class="cy-dow">${DOW[(i + cal.weekStart) % 7][0]}</span>`).join('')}${'<span></span>'.repeat(lead)}`;
      for (let dd = 1; dd <= n; dd++) {
        const day = S.iso(new Date(y, m, dd, 12));
        const items = by.get(day) || [];
        const open = items.filter(it => !it.done).length;
        const dl = items.some(it => it.kind === 'dl' || it.kind === 'pdl');
        const cls = ['cy-day', day === t && 'today', day === cal.cursor && 'cursor', day < t && 'past', open && 'has', open > 2 && 'busy', dl && 'dl'].filter(Boolean).join(' ');
        h += `<button class="${cls}" data-cal="pick" data-day="${day}" aria-label="${MONTH[m]} ${dd}, ${items.length} items">${dd}</button>`;
      }
      h += `</div></section>`;
    }
    h += `</div>`;
  }
  if (cal.mode !== 'week') {
    // the selected day, listed in full (always on phones, where cells only show dots)
    const sel = by.get(cal.cursor) || [];
    const sd = D(cal.cursor);
    h += `<section class="cm-agenda cd" data-day="${cal.cursor}"><div class="cd-head"><span class="cd-dow">${DOW[sd.getDay()]}</span><span class="cd-num">${MONTH[sd.getMonth()]} ${sd.getDate()}</span><button class="cd-add" data-cal="add" data-day="${cal.cursor}" aria-label="New to-do" title="New to-do (N)">${I.plus}</button></div>
      <div class="cd-items">${sel.length ? sel.map(it => itemHtml(it, cal.cursor)).join('') : '<p class="muted small">Nothing scheduled.</p>'}</div></section>`;
  }
  h += `<p class="cal-hint muted small">${narrow() || isTablet() ? 'Press and hold a to-do, then drag it to another day.' : 'Drag to-dos between days to reschedule. Press ? for keyboard shortcuts.'}</p>`;
  h += `<button class="fab" data-cal="add" data-day="${cal.cursor}" aria-label="New to-do" title="New to-do (N)">${I.plus}</button></div>`;
  return h;
}

function rerender() { const m = document.querySelector('#main'); if (m) { m.innerHTML = renderCalendar(); scrollToSel(); } }
function scrollToSel() {
  const el = document.querySelector('#main .ci.sel') || document.querySelector('#main .cursor');
  if (el) el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

// ---------- actions ----------
function findSel() {
  if (!cal.sel) return null;
  const [kind, id] = cal.sel.split(':');
  const rec = S.get(id.split('~')[0]);
  return rec ? { kind, id, rec } : null;
}
function reschedule(kind, id, day, quiet) {
  if (kind === 'gdl' || kind === 'gms') {
    const [gid, mid] = id.split('~'), g = S.get(gid); if (!g) return;
    if (kind === 'gdl') { const before = g.due; S.update(gid, { due: day }); if (!quiet) ctx.toast('Goal due date moved', () => S.update(gid, { due: before })); }
    else { const ms = (g.milestones || []).map(m => m.id === mid ? { ...m, date: day } : m); const prev = g.milestones; S.update(gid, { milestones: ms }); if (!quiet) ctx.toast('Milestone moved', () => S.update(gid, { milestones: prev })); }
    return;
  }
  const field = kind === 'when' ? 'when' : 'deadline';
  const rec = S.get(id); if (!rec) return;
  const before = rec[field];
  if (before === day) return;
  S.update(id, { [field]: day });
  if (!quiet) {
    const d = D(day);
    ctx.toast(`${field === 'when' ? 'Moved' : 'Deadline moved'} to ${DOW[d.getDay()]}, ${MONTH[d.getMonth()].slice(0, 3)} ${d.getDate()}`, () => S.update(id, { [field]: before }));
  }
}
function addOn(day) {
  const t = S.create('task', { when: day, order: S.topOrder() });
  ctx.openSheet(t.id);
}
function open(kind, id) {
  if (kind === 'gdl' || kind === 'gms') ctx.go('#/goals/g:' + id.split('~')[0]);
  else if (kind === 'pdl') ctx.go('#/project/' + id);
  else ctx.openSheet(id);
}
function setCursor(day) { cal.cursor = day; cal.sel = null; }

// ---------- clicks ----------
document.addEventListener('click', e => {
  if (!document.querySelector('#main .cal-view')) return;
  if (suppressClick) { suppressClick = false; e.preventDefault(); e.stopPropagation(); return; }
  const el = e.target.closest('[data-cal]');
  const item = e.target.closest('.ci[data-key]');
  const dayEl = e.target.closest('#main [data-day]');
  if (!el) {
    if (item) { cal.sel = item.dataset.key; cal.cursor = item.dataset.day; rerender(); }
    else if (dayEl && e.target.closest('#main')) { setCursor(dayEl.dataset.day); rerender(); }
    return;
  }
  const act = el.dataset.cal;
  if (act === 'mode') { cal.mode = el.dataset.mode; save(); rerender(); }
  else if (act === 'prev' || act === 'next') { step(act === 'prev' ? -1 : 1); }
  else if (act === 'today') { setCursor(S.today()); rerender(); }
  else if (act === 'add') addOn(el.dataset.day || cal.cursor);
  else if (act === 'tb-pick') { cal.place = cal.place === el.dataset.id ? null : el.dataset.id; rerender(); }
  else if (act === 'tb-slot') { if (cal.place) { placeBlock(cal.place, el.dataset.time); cal.place = null; } }
  else if (act === 'tb-open') ctx.openSheet(el.dataset.id);
  else if (act === 'tb-x') { S.update(el.dataset.id, { blockAt: null }); rerender(); }
  else if (act === 'month') { setCursor(el.dataset.day); cal.mode = 'month'; save(); rerender(); }
  else if (act === 'pick') {
    // In the year view, a second tap (or a double-click) on the same day opens its week.
    const again = lastPick.day === el.dataset.day && Date.now() - lastPick.at < 450;
    lastPick = { day: el.dataset.day, at: Date.now() };
    setCursor(el.dataset.day);
    if (again && cal.mode === 'year') { cal.mode = 'week'; cal.sel = null; save(); lastPick = { day: null, at: 0 }; }
    rerender();
  }
  else if (item) {
    const [kind, id] = item.dataset.key.split(':');
    cal.sel = item.dataset.key; cal.cursor = item.dataset.day;
    if (act === 'toggle') ctx.toggleTask(id);
    if (act === 'open') open(kind, id);
  }
}, true);
let lastPick = { day: null, at: 0 };
document.addEventListener('dblclick', e => {
  if (!document.querySelector('#main .cal-view') || e.target.closest('.ci, button')) return;
  const dayEl = e.target.closest('#main [data-day]');
  if (dayEl) addOn(dayEl.dataset.day);
});

function step(dir) {
  if (cal.mode === 'day') cal.cursor = S.addDays(cal.cursor, dir);
  else if (cal.mode === 'week') cal.cursor = S.addDays(cal.cursor, 7 * dir);
  else {
    const c = D(cal.cursor);
    const target = new Date(c.getFullYear() + (cal.mode === 'year' ? dir : 0), c.getMonth() + (cal.mode === 'month' ? dir : 0), 1, 12);
    const last = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
    target.setDate(Math.min(c.getDate(), last));
    cal.cursor = S.iso(target);
  }
  cal.sel = null; rerender();
}

// ---------- keyboard ----------
// Called by app.js before its own shortcuts. Returns true when handled.
export function calendarKey(e) {
  const k = e.key;
  const s = findSel();
  const moveBy = n => {
    if (s && s.kind !== 'ev') {
      const from = s.kind === 'when' ? s.rec.when : s.kind === 'gdl' ? s.rec.due : s.kind === 'gms' ? (s.rec.milestones || []).find(m => m.id === s.id.split('~')[1])?.date : s.rec.deadline;
      const to = S.addDays(from && from !== 'someday' ? from : cal.cursor, n);
      reschedule(s.kind, s.id, to, true); cal.cursor = to;
    } else { cal.cursor = S.addDays(cal.cursor, n); cal.sel = null; }
    rerender();
  };
  const arrows = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7, h: -1, l: 1 };
  if (k in arrows) {
    e.preventDefault();
    if (e.shiftKey && s) { moveBy(arrows[k]); return true; }
    setCursor(S.addDays(cal.cursor, arrows[k])); rerender(); return true;
  }
  if (k === 'j' || k === 'k') {
    e.preventDefault();
    const list = itemsOn(cal.cursor); if (!list.length) return true;
    const i = list.findIndex(it => key(it) === cal.sel);
    const n = i < 0 ? (k === 'j' ? 0 : list.length - 1) : Math.max(0, Math.min(list.length - 1, i + (k === 'j' ? 1 : -1)));
    cal.sel = key(list[n]); rerender(); return true;
  }
  switch (k) {
    case 'Enter': e.preventDefault(); if (s) open(s.kind, s.id); else addOn(cal.cursor); return true;
    case 'n': e.preventDefault(); addOn(cal.cursor); return true;
    case ' ': case 'x': e.preventDefault(); if (s && s.rec.type === 'task') ctx.toggleTask(s.id); return true;
    case 't': case '.':
      if (s && k === 't') { reschedule(s.kind, s.id, S.today()); cal.cursor = S.today(); }
      else setCursor(S.today());
      rerender(); return true;
    case 'T': if (s) { const d = S.addDays(S.today(), 1); reschedule(s.kind, s.id, d); cal.cursor = d; rerender(); } return true;
    case '0': if (s && s.rec.type === 'task') { const field = s.kind === 'when' ? 'when' : 'deadline'; const before = s.rec[field]; S.update(s.id, { [field]: null }); cal.sel = null; ctx.toast(field === 'when' ? 'Date removed' : 'Deadline removed', () => S.update(s.id, { [field]: before })); } return true;
    case '[': step(-1); return true;
    case ']': step(1); return true;
    case 'v': cal.mode = { week: 'month', month: 'year', year: 'week' }[cal.mode]; save(); rerender(); return true;
    case 'Escape': cal.sel = null; rerender(); return true;
  }
  return false;
}

export const CAL_SHORTCUTS = ['Calendar', [
  ['← → ↑ ↓', 'Previous / next day, week'], ['J K', 'Select next / previous to-do in the day'],
  ['Shift + arrows', 'Move the selected to-do a day / week'], ['T  /  Shift T', 'Move it to today / tomorrow'],
  ['[  ]', 'Previous / next week, month or year'], ['.', 'Jump to today'], ['V', 'Switch week / month / year'],
  ['N  or  Enter', 'New to-do on the selected day'],
]];

// ---------- drag to reschedule (mouse, pen and touch) ----------
let drag = null, suppressClick = false;
document.addEventListener('pointerdown', e => {
  const item = e.target.closest && e.target.closest('#main .cal-view .ci[data-key]');
  if (!item || e.button !== 0 || e.target.closest('.ci-cb')) return;
  drag = { item, key: item.dataset.key, x: e.clientX, y: e.clientY, id: e.pointerId, on: false, touch: e.pointerType !== 'mouse' };
  if (drag.touch) drag.timer = setTimeout(() => startDrag(e.clientX, e.clientY), 380);
});
function startDrag(x, y) {
  if (!drag) return;
  drag.on = true;
  const r = drag.item.getBoundingClientRect();
  const g = drag.item.cloneNode(true);
  g.classList.add('ci-ghost'); g.style.width = r.width + 'px';
  drag.dx = x - r.left; drag.dy = y - r.top;
  document.body.appendChild(g); drag.ghost = g;
  drag.item.classList.add('ci-dragging');
  document.body.classList.add('cal-dragging');
  if (navigator.vibrate) navigator.vibrate(10);
  moveGhost(x, y);
}
function moveGhost(x, y) {
  drag.ghost.style.transform = `translate(${x - drag.dx}px, ${y - drag.dy}px)`;
  drag.ghost.style.visibility = 'hidden';
  const under = document.elementFromPoint(x, y);
  drag.ghost.style.visibility = '';
  const day = under && under.closest('#main [data-day]:is(.cd, .cm-day, .cy-day)');
  document.querySelectorAll('#main .drop-day').forEach(el => el !== day && el.classList.remove('drop-day'));
  if (day) day.classList.add('drop-day');
  drag.over = day ? day.dataset.day : null;
}
document.addEventListener('pointermove', e => {
  if (!drag || e.pointerId !== drag.id) return;
  if (!drag.on) {
    const far = Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y) > (drag.touch ? 10 : 5);
    if (!far) return;
    if (drag.touch) { clearTimeout(drag.timer); drag = null; return; } // it was a scroll
    startDrag(e.clientX, e.clientY);
  }
  e.preventDefault();
  moveGhost(e.clientX, e.clientY);
});
// While dragging on a touch screen, stop the page from scrolling.
document.addEventListener('touchmove', e => { if (drag && drag.on) e.preventDefault(); }, { passive: false });
document.addEventListener('contextmenu', e => { if (drag) e.preventDefault(); });
function endDrag(drop) {
  if (!drag) return;
  clearTimeout(drag.timer);
  if (drag.on) {
    suppressClick = true; setTimeout(() => { suppressClick = false; }, 50);
    drag.ghost.remove();
    document.body.classList.remove('cal-dragging');
    document.querySelectorAll('#main .drop-day, #main .ci-dragging').forEach(el => el.classList.remove('drop-day', 'ci-dragging'));
    if (drop && drag.over) {
      const [kind, id] = drag.key.split(':');
      cal.sel = drag.key; cal.cursor = drag.over;
      reschedule(kind, id, drag.over);
      rerender();
    }
  }
  drag = null;
}
document.addEventListener('pointerup', e => { if (drag && e.pointerId === drag.id) endDrag(true); });
document.addEventListener('pointercancel', () => endDrag(false));
