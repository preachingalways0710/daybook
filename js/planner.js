import * as S from './store.js';
import { user } from './sync.js';
import { registerActions } from './actions.js';

const steps = ['Plan', 'Focus', 'Wrap up', 'Reflect'];
export const dayKey = (id, date) => 'daybook.planner.' + JSON.stringify([id, date]);
const key = () => dayKey(user()?.id || null, S.today());
let ctx, scope, query = '', dragId = '';

function eligible(t) {
  return t?.type === 'task' && t.status === 'open' && !t.waitingOn &&
    (!t.assignee || t.assignee === user()?.email) && ctx.projectActive(t) && !ctx.blocker(t);
}
const act = (label, op, id = '', cls = '') => `<button type="button" class="${cls || 'btn-small'}" data-act="pl-do" data-op="${op}" data-id="${ctx.esc(id)}">${label}</button>`;
function ordered(tasks) {
  let ids = [];
  try { ids = JSON.parse(localStorage.getItem(scope + ':order') || '[]'); } catch {}
  const rank = new Map(ids.map((id, i) => [id, i]));
  const result = [...tasks].sort((a, b) => (rank.get(a.id) ?? Infinity) - (rank.get(b.id) ?? Infinity) || a.order - b.order);
  const current = new Set(result.map(t => t.id));
  const kept = ids.filter(id => current.has(id));
  for (const t of result) if (!kept.includes(t.id)) kept.push(t.id);
  try { localStorage.setItem(scope + ':order', JSON.stringify(kept)); } catch {}
  return result;
}
function moveTask(id, targetId, after = false) {
  const tasks = ordered(S.list('task', t => eligible(t) && ctx.inToday(t)));
  const from = tasks.findIndex(t => t.id === id), to = tasks.findIndex(t => t.id === targetId);
  if (from < 0 || to < 0 || from === to) return;
  const [item] = tasks.splice(from, 1);
  const at = tasks.findIndex(t => t.id === targetId) + (after ? 1 : 0);
  tasks.splice(at, 0, item);
  try { localStorage.setItem(scope + ':order', JSON.stringify(tasks.map(t => t.id))); } catch {}
  ctx.renderMain();
}
function backlog() {
  return S.list('task', t => eligible(t) && !ctx.inToday(t) && (!t.when || t.when === 'someday') &&
    (t.title || '').toLowerCase().includes(query.trim().toLowerCase()))
    .map(t => backlogRow(t)).join('') || '<p class="muted pl-empty">No matching tasks</p>';
}
function backlogRow(t) {
  const project = t.projectId && S.get(t.projectId);
  const estimate = t.estimate > 0 ? ctx.fmtMins(t.estimate) : 'No estimate';
  return `<div class="pl-backlog-row"><a href="#/open/${encodeURIComponent(t.id)}"><b>${ctx.esc(t.title || 'New To-Do')}</b><small>${ctx.esc(project?.title || 'Inbox')} · ${estimate}</small></a>${act('Add', 'add', t.id, 'btn-small primary')}</div>`;
}
function todayRow(t, index, tracked) {
  const project = t.projectId && S.get(t.projectId);
  const estimate = ctx.estimates && t.estimate > 0 ? ctx.fmtMins(t.estimate) : 'No estimate';
  const actual = tracked.get(t.id) || 0;
  const focus = localStorage.getItem(scope + ':focus');
  const focused = focus === t.id;
  const due = S.dueOf(t);
  return `<article class="pl-task" draggable="true" data-pl-task="${ctx.esc(t.id)}">
    <span class="pl-grip" aria-hidden="true" title="Drag to reorder">⠿</span>
    <button type="button" class="pl-check" data-act="pl-do" data-op="done" data-id="${ctx.esc(t.id)}" aria-label="Complete ${ctx.esc(t.title || 'New To-Do')}"></button>
    <a class="pl-task-main" href="#/open/${encodeURIComponent(t.id)}"><b>${ctx.esc(t.title || 'New To-Do')}</b><small>${ctx.esc(project?.title || (t.areaId ? S.get(t.areaId)?.title : '') || 'Inbox')}${due ? ' · Due ' + ctx.esc(due) : ''}</small></a>
    <span class="pl-task-time">${estimate}${actual ? `<small>${ctx.fmtMins(actual)} tracked today</small>` : ''}</span>
    <span class="pl-task-actions">${ctx.startFocus ? act(focused ? 'Focusing' : 'Focus', 'focus', t.id, 'btn-small' + (focused ? ' on' : '')) : ''}${ctx.estimates && !t.estimate ? [15,30,60].map(m => act(ctx.fmtMins(m), 'estimate:' + m, t.id)).join('') : ''}<span class="pl-order-actions">${act('↑', 'up', t.id, 'btn-small pl-move')}${act('↓', 'down', t.id, 'btn-small pl-move')}</span></span>
  </article>`;
}
function agenda(events, meetingMinutes) {
  const body = events.length ? events.map(e => {
    const duration = e.at && e.endAt ? Math.max(0, Math.round((e.endAt - e.at) / 60000)) : 0;
    return `<article class="pl-event"><time>${ctx.esc(e.time || 'All day')}</time><div><b>${ctx.esc(e.title || 'Event')}</b><small>${ctx.esc(e.cal || 'Calendar')}${duration ? ' · ' + ctx.fmtMins(duration) : ''}</small></div></article>`;
  }).join('') : '<p class="muted pl-empty">No events on your connected calendars today.</p>';
  return `<section class="pl-panel pl-agenda"><header><h2>Meetings</h2><span>${meetingMinutes ? ctx.fmtMins(meetingMinutes) : 'No time booked'}</span></header>${body}<a class="pl-calendar-link" href="#/calendar">Open Calendar</a></section>`;
}

export function plannerView(c) {
  ctx = c;
  if (scope !== key()) query = '';
  scope = key();
  const date = S.today(), step = Number(location.hash.split('/')[2]) || 0;
  const events = c.events || [];
  const meetingMinutes = events.reduce((n, e) => n + (e.at && e.endAt ? Math.max(0, Math.round((e.endAt - e.at) / 60000)) : 0), 0);
  const tasks = ordered(S.list('task', t => eligible(t) && c.inToday(t)));
  const done = S.list('task', t => t.status === 'done' && t.completedAt && S.iso(new Date(t.completedAt)) === date && c.projectActive(t));
  const minutes = tasks.reduce((n,t) => n + (c.estimates && +t.estimate > 0 ? +t.estimate : 0), 0);
  const tracked = new Map();
  for (const r of S.list('time', r => r.date === date && r.taskId)) tracked.set(r.taskId, (tracked.get(r.taskId) || 0) + (+r.min || 0));
  const dayHours = c.dayHours || 6, available = Math.max(0, dayHours * 60 - meetingMinutes);
  const summary = `${minutes ? ctx.fmtMins(minutes) + ' planned' : 'No estimates yet'} · ${ctx.fmtMins(available)} available after meetings`;
  const focusTask = tasks.find(t => t.id === localStorage.getItem(scope + ':focus'));
  const stepBody = step === 1
    ? `<section class="card"><h2 class="g-head">Choose one main outcome</h2>${tasks.map(t => `<div class="pl-row"><a href="#/open/${encodeURIComponent(t.id)}">${ctx.esc(t.title || 'New To-Do')}</a>${act(t.id === localStorage.getItem(scope + ':focus') ? '✓ Main outcome' : 'Choose', 'focus', t.id)}</div>`).join('') || '<p class="muted">Nothing planned for today yet.</p>'}</section>`
    : step === 2
      ? `<section class="card"><p>${done.length} completed today · ${tasks.length} open</p><p class="muted small">Backlog clears the schedule. Deadlines stay in place and can keep a task on Today.</p><h2 class="g-head">Still open</h2>${tasks.map(t => `<div class="pl-row"><a href="#/open/${encodeURIComponent(t.id)}">${ctx.esc(t.title || 'New To-Do')}</a>${act('Tomorrow', 'tomorrow', t.id)}${act('Backlog', 'backlog', t.id)}</div>`).join('') || '<p class="muted">All clear.</p>'}<h2 class="g-head">Completed today</h2>${done.map(t => `<div class="pl-row"><a href="#/open/${encodeURIComponent(t.id)}">${ctx.esc(t.title || 'New To-Do')}</a></div>`).join('') || '<p class="muted">Nothing completed yet.</p>'}</section>`
      : step === 3
        ? `<section class="card"><h2 class="g-head">What went well? What would you change?</h2>${c.journal ? '<textarea id="pl-note" rows="5" aria-label="Reflection" placeholder="Optional reflection"></textarea>' + act('Save as a new journal entry','save') : '<a href="#/settings/features">Enable Journal in Settings to save a reflection</a>'}</section>`
        : `<div class="pl-workspace">
            ${agenda(events, meetingMinutes)}
            <section class="pl-panel pl-today"><header><h2>Today</h2><span>${tasks.length} open · drag to reorder</span></header>
              <form class="pl-quick" data-pl-form><label class="sr-only" for="pl-quick-title">Add a task to Today</label><input id="pl-quick-title" name="title" maxlength="300" placeholder="Add a to-do to Today" autocomplete="off" required><button type="submit" class="btn primary">${ctx.I.plus} Add</button></form>
              <div class="pl-task-list">${tasks.map((t,i) => todayRow(t,i,tracked)).join('') || '<p class="muted pl-empty">Nothing is planned for today. Add a task here or choose one from the backlog.</p>'}</div>
            </section>
            <section class="pl-panel pl-add"><header><h2>Add tasks</h2><span>${S.list('task', t => eligible(t) && !ctx.inToday(t) && (!t.when || t.when === 'someday')).length} available</span></header><label class="sr-only" for="pl-search">Search task backlog</label><input type="search" id="pl-search" aria-label="Search task backlog" placeholder="Search backlog" value="${ctx.esc(query)}"><div id="pl-results">${backlog()}</div><a href="#/inbox" class="pl-calendar-link">Open Inbox</a></section>
          </div>`;
  return `<div class="view planner"><a class="back" href="#/">${c.I.back}Lists</a>
    <header class="v-head"><span class="v-ic">${c.I.today}</span><h1>Daily Planner</h1></header>
    <nav class="pl-tabs">${steps.map((s,i)=>`<a href="#/planner/${i}" aria-current="${step===i?'page':'false'}">${s}</a>`).join('')}</nav>
    ${step === 0 ? `<header class="pl-plan-head"><div><p class="muted">${new Date(date + 'T12:00:00').toLocaleDateString(undefined,{weekday:'long',month:'long',day:'numeric'})}</p><h2>Plan today</h2><p class="pl-head-focus"><span>Focus</span> ${focusTask ? `<a href="#/open/${encodeURIComponent(focusTask.id)}">${ctx.esc(focusTask.title || 'New To-Do')}</a>` : '<a href="#/planner/1">Choose one main outcome</a>'}</p></div><div class="pl-capacity"><b>${ctx.esc(summary)}</b><label>Available hours <select data-act="pl-hours" aria-label="Hours available today">${[2,3,4,5,6,7,8,9,10].map(x => `<option value="${x}"${x === dayHours ? ' selected' : ''}>${x} hours</option>`).join('')}</select></label>${minutes > available ? '<strong class="pl-over">Your estimates exceed the available time.</strong>' : ''}</div><a class="btn primary pl-done" href="#/today">Done planning</a></header>` : ''}
    ${step === 0 ? stepBody : `<p class="muted">${new Date(date + 'T12:00:00').toLocaleDateString(undefined,{dateStyle:'full'})}</p>${stepBody}`}</div>`;
}

document.addEventListener('input', e => {
  if (e.target.id !== 'pl-search' || scope !== key()) return;
  query = e.target.value;
  const results = document.getElementById('pl-results');
  if (results) results.innerHTML = backlog();
});
document.addEventListener('submit', e => {
  if (!e.target.matches('[data-pl-form]')) return;
  e.preventDefault();
  const field = e.target.elements.title, title = field.value.trim();
  if (!title) return;
  const last = S.list('task').at(-1);
  const t = S.create('task', { title, when: S.today(), order: last ? last.order + 1000 : Date.now() });
  try {
    const ids = JSON.parse(localStorage.getItem(scope + ':order') || '[]');
    ids.push(t.id); localStorage.setItem(scope + ':order', JSON.stringify(ids));
  } catch {}
  ctx.renderMain();
  document.getElementById('pl-quick-title')?.focus();
});
document.addEventListener('dragstart', e => {
  const row = e.target.closest('[data-pl-task]');
  if (!row || scope !== key()) return;
  dragId = row.dataset.plTask;
  e.dataTransfer?.setData('text/plain', dragId);
  if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
});
document.addEventListener('dragover', e => {
  if (e.target.closest('[data-pl-task]')) e.preventDefault();
});
document.addEventListener('drop', e => {
  const row = e.target.closest('[data-pl-task]');
  if (!row || !dragId || scope !== key()) return;
  e.preventDefault();
  const box = row.getBoundingClientRect();
  moveTask(dragId, row.dataset.plTask, e.clientY > box.top + box.height / 2);
  dragId = '';
});
registerActions('click', { 'pl-do': el => {
  const {id, op} = el.dataset;
  if (scope !== key()) return ctx.renderMain();
  if (op === 'save' && ctx.journal) {
    const field = document.getElementById('pl-note'), body = field.value.trim();
    if (!body) return ctx.toast('Write a reflection first');
    S.create('entry', { date:S.today(), title:'Daily reflection', body, time:new Date().toTimeString().slice(0,5) });
    field.value = '';
    return ctx.toast('Saved in Journal');
  }
  const t = S.get(id);
  if (!eligible(t)) return ctx.renderMain();
  if (op === 'focus') {
    if (localStorage.getItem(scope + ':focus') === id) localStorage.removeItem(scope + ':focus');
    else { localStorage.setItem(scope + ':focus', id); ctx.startFocus?.(id); }
  } else if (op === 'done') S.update(id, { status:'done', completedAt:Date.now() });
  else if (op.startsWith('estimate:')) S.update(id, { estimate:+op.split(':')[1] });
  else if (op === 'up' || op === 'down') {
    const tasks = ordered(S.list('task', row => eligible(row) && ctx.inToday(row))), index = tasks.findIndex(row => row.id === id);
    const target = op === 'up' ? tasks[index - 1] : tasks[index + 1];
    if (target) moveTask(id, target.id, op === 'down');
    return;
  }
  else {
    const when = op === 'tomorrow' ? S.addDays(S.today(),1) : op === 'backlog' ? null : S.today();
    S.update(id, {when, ...(when ? {} : {evening:false, nextAt:null, remindAt:null, remindTime:null})});
    ctx.toast(op === 'backlog' ? 'Schedule cleared' : 'Scheduled for ' + when);
  }
  ctx.renderMain();
}});
registerActions('change', { 'pl-hours': el => { ctx.saveDayHours?.(+el.value); ctx.renderMain(); } });
