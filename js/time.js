// Time tracking: how long was really spent on a project, added up over days.
// Every finished or stopped focus (js/focus.js) is a `time` record: one session with a day and minutes.
// Sessions can also be added or fixed by hand. Before v1.67 the minutes were kept on the
// to-do itself (`focusMin`, `focusDays`): those are read as "earlier" time and still count.
import * as S from './store.js';
import { registerActions } from './actions.js';

let C;   // { esc, I, toast, ask, go, feat, fmtDate, live, nameOf, shared, me, render }

export const fmtMin = m => m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ''}` : `${m}m`;
export function clock(ms) {   // 1:02:03
  const s = Math.max(0, Math.floor(ms / 1000)), p = n => String(n).padStart(2, '0');
  return `${Math.floor(s / 3600)}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}`;
}
// Hours and minutes typed by hand; null when it is not a sensible length (1 minute to 24 hours).
export function readLength(h, m) {
  const n = Math.round((parseFloat(String(h).replace(',', '.')) || 0) * 60 + (parseFloat(String(m).replace(',', '.')) || 0));
  return n >= 1 && n <= 1440 ? n : null;
}
// Everything logged, as [{ id?, day, min, taskId, projectId }]. day is '' for old minutes whose day is not known.
export function entries(times, tasks) {
  const out = times.map(r => ({ id: r.id, day: r.date, min: r.min, taskId: r.taskId, projectId: r.projectId, at: r.startedAt, by: r.by }));
  for (const t of tasks) {
    if (!t.focusMin) continue;
    let rest = t.focusMin;
    for (const [day, min] of Object.entries(t.focusDays || {})) { out.push({ day, min, taskId: t.id, projectId: t.projectId }); rest -= min; }
    if (rest > 0) out.push({ day: '', min: rest, taskId: t.id, projectId: t.projectId });
  }
  return out;
}
export const sum = (list, from = '') => list.reduce((n, e) => n + (e.day >= from ? e.min : 0), 0);

export const all = () => entries(S.list('time'), S.list('task', t => t.focusMin));
const ofProject = pid => entries(S.list('time', r => r.projectId === pid), S.list('task', t => t.focusMin && t.projectId === pid));
export const projectMin = pid => sum(ofProject(pid));
export const taskMin = t => (t.focusMin || 0) + S.list('time', r => r.taskId === t.id).reduce((n, r) => n + r.min, 0);
// Minutes by to-do, for drawing many rows at once.
let byTask = null;
export function taskTimes() {
  if (!byTask) { byTask = new Map(); for (const r of S.list('time')) if (r.taskId) byTask.set(r.taskId, (byTask.get(r.taskId) || 0) + r.min); }
  return byTask;
}

export function log({ id, taskId = null, projectId = null, min, startedAt = null, date = null }) {
  const t = taskId && S.get(taskId);
  const pid = t ? t.projectId || null : projectId && S.get(projectId) ? projectId : null;
  return S.create('time', { ...(id ? { id } : {}), taskId: t ? taskId : null, projectId: pid, date: date || S.isoDay(startedAt), min, startedAt, by: C.me() });
}
// Sessions follow their to-do when it moves to another project. If the to-do is deleted, the time stays with the project.
function sweep() {
  for (const r of S.list('time', r => r.taskId)) {
    const t = S.get(r.taskId);
    if (t && (t.projectId || null) !== (r.projectId || null)) S.update(r.id, { projectId: t.projectId || null });
  }
}

// ---------- adding and fixing time by hand ----------
async function form(title, { date, min }, ok) {
  const h = min ? Math.floor(min / 60) : '', m = min ? min % 60 : '';
  const r = await C.ask({ title, ok, extra: `<div class="tt-form">
    <label>Hours <input type="number" name="h" min="0" max="24" step="any" inputmode="decimal" value="${h}" placeholder="0"></label>
    <label>Minutes <input type="number" name="m" min="0" max="1440" inputmode="numeric" value="${m}" placeholder="0"></label>
    <label>Day <input type="date" name="date" value="${C.esc(date)}" max="${S.today()}" required></label></div>` });
  if (!r) return null;
  const n = readLength(r.h, r.m);
  if (!n || !r.date) { C.toast('Enter a time between 1 minute and 24 hours'); return null; }
  return { date: r.date, min: n };
}
export async function addTime({ projectId = null, taskId = null }) {
  const t = taskId && S.get(taskId), p = S.get(t ? t.projectId : projectId);
  const r = await form(`Add time to ${t ? `“${t.title || 'New To-Do'}”` : p?.title || 'New Project'}`, { date: S.today() }, 'Add');
  if (!r) return;
  const rec = log({ projectId, taskId, ...r });
  C.toast(`Added ${fmtMin(r.min)}`, () => S.update(rec.id, { deleted: true }));
}
export async function editTime(id) {
  const r = S.get(id); if (!r) return;
  const n = await form('Change time', r, 'Save');
  if (n && S.get(id)) S.update(id, n);
}

// ---------- one project's time (#/timer/<project id>) ----------
let showAll = null;   // project whose whole log is open
export function projectView(pid) {
  const { esc, I } = C, p = S.get(pid);
  if (!p) return `<div class="view timer-view"><p class="muted">This project no longer exists.</p><a href="#/timer">Go to the timer</a></div>`;
  const list = ofProject(pid), t0 = S.today(), live = C.live(), on = live?.projectId === pid;
  const days = new Map(), earlier = sum(list.filter(e => !e.day));
  for (const e of list.filter(e => e.day).sort((a, b) => b.day.localeCompare(a.day) || (b.at || 0) - (a.at || 0))) days.set(e.day, [...(days.get(e.day) || []), e]);
  const MAX = 14, keys = showAll === pid ? [...days.keys()] : [...days.keys()].slice(0, MAX), more = days.size - keys.length;
  const row = e => {
    const t = e.taskId && S.get(e.taskId), who = C.shared(pid) && e.by ? C.nameOf(e.by) : '';
    const sub = [e.at ? new Date(e.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : e.id ? 'Added by hand' : '', who].filter(Boolean).join(' · ');
    const body = `<span class="tt-what">${esc(t ? t.title || 'New To-Do' : e.taskId ? 'Deleted to-do' : 'Project')}${sub ? `<span class="muted small">${esc(sub)}</span>` : ''}</span><span class="fv-m">${fmtMin(e.min)}</span>`;
    return e.id ? `<div class="tt-row"><button class="tt-main" data-act="time-edit" data-id="${e.id}" title="Change this time">${body}</button><button class="icon-btn" data-act="time-del" data-id="${e.id}" aria-label="Delete ${fmtMin(e.min)}" title="Delete">${I.x}</button></div>`
      : `<div class="tt-row"><span class="tt-main">${body}</span></div>`;
  };
  return `<div class="view timer-view"><a class="tt-back" href="#/project/${pid}">${I.back}${esc(p.title || 'New Project')}</a>
    <div class="tt-page">
      <div class="fv-phase">Total time</div>
      <div class="tt-total" data-live-total="${pid}">${totalText(pid)}</div>
      <div class="tt-sums">${[['Today', t0], ['Last 7 days', S.addDays(t0, -6)], ['This month', t0.slice(0, 8) + '01']].map(([l, from]) => `<span><b>${fmtMin(sum(list, from))}</b>${l}</span>`).join('')}</div>
      <div class="tt-btns">${on ? `<a class="btn primary" href="#/timer">Open running timer</a>` : `<button class="btn primary" data-act="time-start" data-id="${pid}">Start timer</button>`}
        <button class="btn" data-act="time-add" data-id="${pid}">Add time</button></div>
      ${keys.map(d => `<section class="tt-day"><h2><span>${esc(C.fmtDate(d))}</span><span>${fmtMin(sum(days.get(d)))}</span></h2>${days.get(d).map(row).join('')}</section>`).join('')}
      ${more > 0 ? `<button class="show-done" data-act="time-all" data-id="${pid}">Show ${more} more day${more > 1 ? 's' : ''}</button>` : ''}
      ${earlier ? `<p class="muted small">Includes ${fmtMin(earlier)} of earlier focus time.</p>` : ''}
      ${!list.length ? '<p class="muted small">No time yet. Start the timer, stop when you like, and carry on another day. It all adds up here.</p>' : ''}
    </div></div>`;
}
// The total so far, counting up by the second while its timer runs.
export function totalText(pid) {
  const live = C.live(), m = projectMin(pid);
  return live?.projectId === pid ? clock(m * 60000 + live.ms) : fmtMin(m);
}
// The row under a project's name: start the timer, and the total.
export function projectChips(pid) {
  const on = C.live()?.projectId === pid, m = projectMin(pid);
  return (on ? `<a class="tt-chip on" href="#/timer" title="Timer is running">${C.I.timer}<span data-live-total="${pid}">${totalText(pid)}</span></a>`
    : `<button class="tt-chip" data-act="time-start" data-id="${pid}" title="Start the timer on this project">${C.I.play}Start timer</button>`)
    + (m || on ? `<a class="tt-chip" href="#/timer/${pid}" title="See and change the time on this project">${on ? 'Time log' : `${C.I.timer}${fmtMin(m)} total`}</a>` : `<button class="tt-chip" data-act="time-add" data-id="${pid}" title="Add time by hand">Add time</button>`);
}
// The project picker on the Timer screen.
export function picker(pid) {
  const open = S.list('project', p => p.status === 'open' || p.id === pid), areas = S.list('area');
  const opt = p => `<option value="${p.id}"${p.id === pid ? ' selected' : ''}>${C.esc(p.title || 'New Project')}</option>`;
  const loose = open.filter(p => !p.areaId || !S.get(p.areaId));
  return `<select class="tt-pick" data-act="time-pick" aria-label="Project to work on"><option value="">No project</option>${loose.map(opt).join('')}
    ${areas.map(a => { const ps = open.filter(p => p.areaId === a.id); return ps.length ? `<optgroup label="${C.esc(a.title || 'New Area')}">${ps.map(opt).join('')}</optgroup>` : ''; }).join('')}</select>`;
}

// ---------- totals by area and project, under the timer ----------
const RANGES = [['day', 'Today'], ['week', '7 days'], ['month', 'Month'], ['all', 'All']];
let range = 'week';
export function report() {
  const { esc } = C, t0 = S.today(), list = all();
  if (!list.length) return '';
  const from = { day: t0, week: S.addDays(t0, -6), month: t0.slice(0, 8) + '01', all: '' }[range];
  const areas = new Map();
  for (const e of list) {
    if (e.day < from) continue;
    const p = e.projectId && S.get(e.projectId), a = S.get(p ? p.areaId : e.taskId && S.get(e.taskId)?.areaId);
    const g = areas.get(a?.id || '') || { name: a ? a.title || 'New Area' : '', order: a ? a.order : Infinity, m: 0, rows: new Map() };
    const r = g.rows.get(p?.id || '') || { pid: p?.id, name: p ? p.title || 'New Project' : a ? 'Loose to-dos' : 'No project', color: p?.color || 'var(--ink3)', m: 0 };
    r.m += e.min; g.m += e.min; g.rows.set(p?.id || '', r); areas.set(a?.id || '', g);
  }
  const gs = [...areas.values()].sort((a, b) => b.m - a.m), max = Math.max(1, ...gs.flatMap(g => [...g.rows.values()].map(r => r.m)));
  const row = r => { const tag = r.pid ? 'a' : 'div';
    return `<${tag} class="fv-row"${r.pid ? ` href="#/timer/${r.pid}"` : ''}><span class="fv-name"><i style="background:${esc(r.color)}"></i><span>${esc(r.name)}</span></span><span class="fv-bar"><i style="width:${Math.max(4, Math.round(r.m / max * 100))}%;background:${esc(r.color)}"></i></span><span class="fv-m">${fmtMin(r.m)}</span></${tag}>`; };
  return `<div class="fv-stats tt-report">
    <div class="fv-lens" role="group" aria-label="Time spent in">${RANGES.map(([k, l]) => `<button data-act="time-range" data-v="${k}" class="${k === range ? 'on' : ''}" aria-pressed="${k === range}">${l}</button>`).join('')}</div>
    <div class="fv-stats-h"><b>Total</b><b>${gs.length ? fmtMin(gs.reduce((n, g) => n + g.m, 0)) : 'nothing yet'}</b></div>
    ${gs.map(g => `${g.name ? `<div class="tt-area"><span>${esc(g.name)}</span><span>${fmtMin(g.m)}</span></div>` : gs.length > 1 ? '<div class="tt-area"><span>No area</span><span>' + fmtMin(g.m) + '</span></div>' : ''}${[...g.rows.values()].sort((a, b) => b.m - a.m).map(row).join('')}`).join('')}
  </div>`;
}

export function initTime(ctx) {
  C = ctx;
  S.subscribe(() => { byTask = null; queueMicrotask(sweep); });
  registerActions('click', {
    'time-start': el => { C.start(null, el.dataset.id); C.go('#/timer'); },
    'time-add': el => addTime({ projectId: el.dataset.id }),
    'time-edit': el => editTime(el.dataset.id),
    'time-del': el => { const id = el.dataset.id, m = S.get(id)?.min; S.update(id, { deleted: true }); C.toast(`Deleted ${fmtMin(m || 0)}`, () => S.update(id, { deleted: false })); },
    'time-all': el => { showAll = el.dataset.id; C.render(); },
    'time-range': el => { range = el.dataset.v; C.render(); },
  });
  registerActions('change', { 'time-pick': el => { const v = el.value || null; el.blur(); C.pick(v); } });
}
