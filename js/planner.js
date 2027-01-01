import * as S from './store.js';
import { user } from './sync.js';
import { registerActions } from './actions.js';

const steps = ['Plan', 'Focus', 'Wrap up', 'Reflect'];
export const dayKey = (id, date) => 'daybook.planner.' + JSON.stringify([id, date]);
const key = () => dayKey(user()?.id || null, S.today());
let ctx, scope, query = '';

function eligible(t) {
  return t?.type === 'task' && t.status === 'open' && !t.waitingOn &&
    (!t.assignee || t.assignee === user()?.email) && ctx.projectActive(t) && !ctx.blocker(t);
}
const act = (label, op, id = '') => `<button class="btn-small" data-act="pl-do" data-op="${op}" data-id="${ctx.esc(id)}">${label}</button>`;
function row(t, buttons = '') {
  const estimate = t.estimate > 0 ? ctx.fmtMins(t.estimate) : 'No estimate';
  const due = S.dueOf(t);
  return `<div class="pl-row"><a href="#/open/${encodeURIComponent(t.id)}">${ctx.esc(t.title || 'New To-Do')}
    <small>${estimate}${due ? ' · Due ' + ctx.esc(due) : ''}</small></a><div>${buttons}</div></div>`;
}
function backlog() {
  return S.list('task', t => eligible(t) && !ctx.inToday(t) && (!t.when || t.when === 'someday') &&
    t.title.toLowerCase().includes(query.trim().toLowerCase()))
    .map(t => row(t, act('+ Today', 'add', t.id))).join('') || '<p class="muted">No matching tasks</p>';
}
export function plannerView(c) {
  ctx = c;
  if (scope !== key()) query = '';
  scope = key();
  const date = S.today(), step = Number(location.hash.split('/')[2]) || 0;
  const tasks = S.list('task', t => eligible(t) && c.inToday(t));
  const done = S.list('task', t => t.status === 'done' && t.completedAt && S.iso(new Date(t.completedAt)) === date && c.projectActive(t));
  const minutes = tasks.reduce((n,t) => n + (+t.estimate > 0 ? +t.estimate : 0), 0);
  const missing = tasks.filter(t => !(t.estimate > 0)).length;
  const focus = localStorage.getItem(scope);
  const block = (title, body) => `<section class="card"><h2 class="g-head">${title}</h2>${body || '<p class="muted">Nothing here yet</p>'}</section>`;
  const summary = `<p class="muted">${tasks.length} open · ${minutes ? c.fmtMins(minutes) + ' estimated' : 'No estimated time'} · ${missing} without estimates</p>`;
  let body;
  if (step === 1) {
    body = summary + block('Choose one main outcome', tasks.map(t => row(t,
      act(t.id === focus ? '✓ Main outcome' : 'Choose', 'focus', t.id))).join(''));
  } else if (step === 2) {
    body = `<p>${done.length} completed today · ${tasks.length} open</p><p class="muted small">Backlog clears the schedule. Deadlines stay in place and can keep a task on Today.</p>` +
      block('Still open', tasks.map(t => row(t, act('Tomorrow','tomorrow',t.id) + act('Backlog','backlog',t.id) + act('Keep Today','keep',t.id))).join('')) +
      block('Completed today', done.map(t => row(t)).join(''));
  } else if (step === 3) {
    body = block('What went well? What would you change?', c.journal ?
      '<textarea id="pl-note" rows="5" aria-label="Reflection" placeholder="Optional reflection"></textarea>' + act('Save as a new journal entry','save') :
      '<a href="#/settings/navigation">Enable Journal in Settings to save a reflection</a>');
  } else {
    const events = c.events.map(e => `<p><b>${c.esc(e.time || 'All day')}</b> · ${c.esc(e.title)}</p>`).join('');
    body = summary + '<div class="pl-grid"><div>' + (events ? block('Calendar', events) : '') +
      block('Today', tasks.map(t => row(t, t.id === focus ? '★ Focus' : '')).join('')) + '</div>' +
      block('Backlog', `<input type="search" id="pl-search" aria-label="Search backlog" placeholder="Search backlog" value="${c.esc(query)}"><div id="pl-results">${backlog()}</div>`) + '</div>';
  }
  return `<div class="view planner"><a class="back" href="#/">${c.I.back}Lists</a>
    <header class="v-head"><span class="v-ic">${c.I.today}</span><h1>Daily Planner</h1></header>
    <p class="muted">${new Date().toLocaleDateString(undefined,{dateStyle:'full'})}</p>
    <nav class="pl-tabs">${steps.map((s,i)=>`<a href="#/planner/${i}" aria-current="${step===i?'page':'false'}">${s}</a>`).join('')}</nav>${body}</div>`;
}

document.addEventListener('input', e => {
  if (e.target.id !== 'pl-search' || scope !== key()) return;
  query = e.target.value;
  document.getElementById('pl-results').innerHTML = backlog();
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
    if (localStorage.getItem(scope) === id) localStorage.removeItem(scope);
    else localStorage.setItem(scope,id);
  } else {
    if (op === 'add' && ctx.inToday(t)) return;
    const when = op === 'tomorrow' ? S.addDays(S.today(),1) : op === 'backlog' ? null : S.today();
    S.update(id, {when, ...(when ? {} : {evening:false, nextAt:null, remindAt:null, remindTime:null})});
    ctx.toast(op === 'backlog' ? 'Schedule cleared' : 'Scheduled for ' + when);
  }
  ctx.renderMain();
}});
