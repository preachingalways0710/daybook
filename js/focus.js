// Focus timer (Pomodoro): start it from a to-do or a project, work for 25 minutes, then a
// 5-minute break (15 after every 4th focus). Lengths are set in Settings. With the Time
// tracking add-on it can also just count up, with no end, until it is stopped.
// Each finished or stopped focus is saved as a `time` record (js/time.js).
// The timer lives in localStorage, so it survives a reload or closing the app.
import * as S from './store.js';
import * as Tm from './time.js';
import * as Fl from './floater.js';

const KEY = 'daybook-focus', PREF = 'daybook-focus-prefs', LAST = 'daybook-focus-project';
export const DEFAULTS = { focus: 25, short: 5, long: 15, every: 4 };
let prefs = { ...DEFAULTS };
try { prefs = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(PREF) || '{}') }; } catch {}
export const getPrefs = () => prefs;
export function setPrefs(p) { prefs = { ...prefs, ...p }; localStorage.setItem(PREF, JSON.stringify(prefs)); }

// { taskId, projectId, phase: 'focus' | 'break' | 'done', len (ms), endsAt, left (ms, when paused), startedAt, count }
// Counting up: open: true, with since (when it last started running) and worked (ms before that); left is only the "paused" mark.
let st = null;
try { st = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch {}
const save = () => { if (st) localStorage.setItem(KEY, JSON.stringify(st)); else localStorage.removeItem(KEY); paint(); };

let deps;
export function initFocus(d) {
  deps = d;   // { esc, toast, selected, openTask, tasks, feat, go }
  const click = e => {
    const b = e.target.closest('[data-f-act]'); if (!b) return;
    const act = b.dataset.fAct;
    if (act === 'begin') { start(null, tracking() ? lastProject() : null); return; }
    if (act === 'len') { setPrefs(b.dataset.min ? { focus: +b.dataset.min, open: false } : { open: true }); paint(); return; }
    ({ pause, resume, stop, skip, next: () => start(st.taskId, st.projectId), project: () => { const p = targetProject(); if (p) d.go('#/project/' + p.id); }, open: () => st && st.taskId && d.openTask(st.taskId),
      float: () => Fl.floating() ? Fl.close() : Fl.open().then(paint, () => d.toast('The floating timer could not open')),
      'focus-mode': toggleFocusMode })[act]?.();
  };
  document.addEventListener('click', click);
  Fl.initFloater({ html: floatHtml, click, tick, closed: paint, update: doc => refresh(doc) });
  document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement && st?.focusMode) { st.focusMode = false; save(); }
  });
  // The same timer in another window: follow what was done there, so nothing is counted twice.
  addEventListener('storage', e => { if (e.key === KEY) { try { st = JSON.parse(e.newValue || 'null'); } catch { st = null; } paint(); } });
  setInterval(tick, 1000);
  tick();
}

export const running = () => st;
// A task stopwatch always counts up, regardless of the Pomodoro preferences or Time add-on.
export function taskElapsed(taskId) { return st?.elapsed && st.taskId === taskId && st.phase === 'focus' ? worked() : null; }
const left = () => !st ? 0 : st.left != null ? st.left : Math.max(0, st.endsAt - Date.now());
const tracking = () => deps.feat('time');
const lenOf = () => st.len || prefs.focus * 60000;
// Time actually worked in this focus, without the pauses.
const worked = () => !st || st.phase !== 'focus' ? 0 : st.open ? st.worked + (st.left != null ? 0 : Math.max(0, Date.now() - st.since)) : Math.max(0, lenOf() - left());

// The project being worked on: the to-do's own, or the one the timer was started on.
function targetProject() { const t = st?.taskId && S.get(st.taskId); return S.get(t ? t.projectId : st?.projectId); }
// The focus in progress, for live totals: { projectId, ms }.
export function live() { return st && st.phase === 'focus' ? { projectId: targetProject()?.id || null, ms: worked() } : null; }
const lastProject = () => { const id = localStorage.getItem(LAST); return id && S.get(id)?.status === 'open' ? id : null; };
const remember = id => { if (id) localStorage.setItem(LAST, id); else localStorage.removeItem(LAST); };
// The project chosen on the Timer screen; while running, the time goes there.
export function pick(projectId) {
  remember(projectId);
  if (st && !st.taskId) { st.projectId = projectId; save(); } else paint();
}

export function start(taskId, projectId = null) {
  if (st && st.phase === 'focus') logFocus();
  const count = st ? st.count || 0 : 0, now = Date.now(), len = prefs.focus * 60000;
  st = { taskId, projectId: taskId ? null : projectId, phase: 'focus', left: null, startedAt: now, count, id: S.uuid(),
    ...(prefs.open && tracking() ? { open: true, since: now, worked: 0 } : { len, endsAt: now + len }) };
  const p = targetProject(); if (p) remember(p.id);
  save();
  if (!st.open && 'Notification' in window && Notification.permission === 'default') Notification.requestPermission().catch(() => {});
}
export function startElapsed(taskId) {
  if (!taskId || S.get(taskId)?.status !== 'open') return;
  if (st && st.phase === 'focus') logFocus();
  const now = Date.now();
  st = { taskId, projectId: null, phase: 'focus', left: null, startedAt: now, count: st?.count || 0, id: S.uuid(), open: true, since: now, worked: 0, elapsed: true, focusMode: true };
  save();
  deps.go('#/timer');
}
export function focusTask(taskId) {
  if (!taskId || S.get(taskId)?.status !== 'open') return;
  const app = document.getElementById('app');
  try { app?.requestFullscreen?.().catch(() => {}); } catch {}
  if (st?.elapsed && st.taskId === taskId) {
    if (st.left != null) resume();
    st.focusMode = true;
    save();
    deps.go('#/timer');
  } else startElapsed(taskId);
}
function toggleFocusMode() {
  if (!st?.taskId) return;
  if (!st.focusMode) {
    const app = document.getElementById('app');
    try { app?.requestFullscreen?.().catch(() => {}); } catch {}
  } else if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
  st.focusMode = !st.focusMode;
  save();
}
function pause() {
  if (!st || st.left != null) return;
  if (st.open) { st.worked = worked(); st.left = 0; } else st.left = left();
  save();
}
function resume() {
  if (!st || st.left == null) return;
  if (st.open) st.since = Date.now(); else st.endsAt = Date.now() + st.left;
  st.left = null; save();
}
export function stop() {
  if (!st) return;
  const elapsed = !!st.elapsed;
  const p = targetProject(), rec = st.phase === 'focus' ? logFocus() : null;
  st = null; save(); document.title = 'Daybook';
  if (!rec || (!tracking() && !elapsed)) return;
  // A very long session is usually a forgotten timer: offer to fix it right away.
  const text = `Added ${Tm.fmtMin(rec.min)}${p ? ` · ${Tm.fmtMin(Tm.projectMin(p.id))} on ${p.title || 'New Project'}` : ''}`;
  if (rec.min >= 240) deps.toast(`${text}. Forgot to stop?`, () => Tm.editTime(rec.id), 'Fix time'); else deps.toast(text);
}
function skip() { if (st && st.phase === 'break') { st.phase = 'done'; st.left = 0; save(); } }

// Save the time actually focused (half a minute or more) as a session.
function logFocus() {
  const min = Math.round(worked() / 60000);
  if (min < 1 || (!st.taskId && !st.projectId) || (!tracking() && !st.elapsed)) return null;
  return Tm.log({ id: st.id, taskId: st.taskId, projectId: st.projectId, min, startedAt: st.startedAt });
}

function tick() {
  if (!st) return render();
  if (!st.open && st.left == null && Date.now() >= st.endsAt) {
    if (st.phase === 'focus') {
      st.left = 0; logFocus(); st.count = (st.count || 0) + 1;
      const long = st.count % prefs.every === 0;
      st = { ...st, phase: 'break', endsAt: Date.now() + (long ? prefs.long : prefs.short) * 60000, left: null };
      alertUser('Focus done', `Time for a ${long ? 'long ' : ''}break.`);
    } else if (st.phase === 'break') {
      st.phase = 'done'; st.left = 0;
      alertUser('Break over', 'Ready for the next focus?');
    }
    save();
  }
  render();
}

function fmt(ms) { const s = Math.ceil(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }

const face = () => st.open ? Tm.clock(worked()) : fmt(left());
// Every second: the countdown in the Timer tab, the big clock and the page title.
function render() {
  document.getElementById('app')?.classList.toggle('task-focus', !!(st?.taskId && st.focusMode));
  const running = st && st.phase !== 'done';
  const tab = document.getElementById('timer-tab');
  if (tab) tab.innerHTML = tabLabel();
  refresh(document);
  Fl.update();
  if (running) document.title = st.elapsed ? `${face()} ${st.taskId && S.get(st.taskId)?.title || 'Task'} · Daybook` : `${face()} ${st.phase === 'focus' ? 'Focus' : 'Break'} · Daybook`;
  else if (document.title.endsWith('· Daybook')) document.title = 'Daybook';
}
// The clock and the live totals, in Daybook and in the floating window.
function refresh(doc) {
  for (const el of doc.querySelectorAll('[data-live-task]')) {
    const task = S.get(el.dataset.liveTask), ms = task && taskElapsed(task.id);
    if (task) el.textContent = Tm.clock(Tm.taskMin(task) * 60000 + (ms || 0));
  }
  if (!st) return;
  const t = doc.getElementById('fv-time');
  if (t && st.phase !== 'done') t.textContent = face();
  for (const el of doc.querySelectorAll('[data-live-total]')) el.textContent = Tm.totalText(el.dataset.liveTotal);
}
// The timer button at the bottom of the sidebar: a clock icon, plus the time left while running.
const CLOCK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M9 2h6"/></svg>';
export function tabLabel() {
  return CLOCK + (st && st.phase !== 'done' ? `<span class="t-left${st.phase === 'break' ? ' brk' : ''}">${face()}</span>` : '');
}

// The Timer screen (#/timer).
export function view(back = '') { return `<div class="view timer-view">${st?.focusMode ? '' : back}<div id="focus-view">${inner()}</div></div>`; }
function paint() { const v = document.getElementById('focus-view'); if (v) v.innerHTML = inner(); Fl.paint(); render(); }
const P = { pause: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>',
    play: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 5l12 7-12 7z"/></svg>',
    stop: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>' };
const phaseLabel = () => { const p = st.left != null && st.phase !== 'done'; return st.elapsed ? (p ? 'Task time paused' : 'Task time') : st.phase === 'focus' ? (p ? 'Focus paused' : 'Focus') : st.phase === 'break' ? (p ? 'Break paused' : 'Break') : 'Break over'; };
const round = (b, act, label, icon) => `<button class="fv-btn${b ? ' main' : ''}" data-f-act="${act}" aria-label="${label}" title="${label}">${icon}</button>`;
const floatBtn = () => Fl.canFloat() ? `<button class="btn-small fv-float" data-f-act="float">${POP}${Fl.floating() ? 'Close floating timer' : 'Float over other apps'}</button>` : '';
const POP = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M10 19H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v4"/><rect x="13" y="13" width="8" height="7" rx="1.5"/></svg>';
// The floating window (js/floater.js): the clock, what it is for, the total, and the buttons.
function floatHtml() {
  const esc = deps.esc, t = st?.taskId && S.get(st.taskId), p = st ? targetProject() : tracking() ? S.get(lastProject()) : null;
  const name = st?.elapsed && t ? t.title || 'New To-Do' : p ? p.title || 'New Project' : t ? t.title || 'New To-Do' : '';
  const idle = !st || st.phase === 'done';
  return `<div class="fv-phase ${st?.phase || ''}">${st ? phaseLabel() : 'Ready to focus'}</div>
    <div class="float-row"><div class="fv-time" id="fv-time">${idle ? (tracking() && prefs.open ? '0:00:00' : fmt(prefs.focus * 60000)) : face()}</div>
      <div class="fv-ctl">${idle ? round(true, st ? 'next' : 'begin', st ? 'Focus again' : 'Start focus', P.play) : st.left != null ? round(true, 'resume', 'Resume', P.play) : round(true, 'pause', 'Pause', P.pause)}${st ? round(false, 'stop', 'Stop', P.stop) : ''}</div></div>
    ${name ? `<div class="float-on">${p && !st?.elapsed ? `<i style="background:${esc(p.color || 'var(--ink3)')}"></i>` : ''}<span>${esc(name)}</span>${st?.elapsed && t ? `<b><span data-live-task="${t.id}">${Tm.clock(Tm.taskMin(t) * 60000 + worked())}</span></b>` : tracking() && p ? `<b><span data-live-total="${p.id}">${Tm.totalText(p.id)}</span> total</b>` : ''}</div>` : ''}`;
}
function inner() {
  const esc = deps.esc;
  // What the time goes to, and the project's total so far.
  const total = pid => `<div class="tt-live"><span class="tt-total" data-live-total="${pid}">${Tm.totalText(pid)}</span><a href="#/timer/${pid}">total on this project</a></div>`;
  const pickHtml = pid => `<label class="tt-on"><span class="muted small">Working on</span>${Tm.picker(pid)}</label>${pid ? total(pid) : ''}`;
  if (!st) {
    return `<div class="fv-phase">Ready to focus</div>
      <div class="fv-time" id="fv-time">${tracking() && prefs.open ? '0:00:00' : fmt(prefs.focus * 60000)}</div>
      <div class="fv-lens">${[15, 25, 45, 60].map(m => `<button data-f-act="len" data-min="${m}" class="${prefs.focus === m && !(tracking() && prefs.open) ? 'on' : ''}">${m} min</button>`).join('')}${tracking() ? `<button data-f-act="len" data-min="" class="${prefs.open ? 'on' : ''}" title="Counts up until you stop it">No limit</button>` : ''}</div>
      ${tracking() ? pickHtml(lastProject()) : ''}
      <button class="btn primary fv-go" data-f-act="begin">Start focus</button>
      <p class="muted small">${tracking() && prefs.open ? 'Counts up until you stop it. Pause whenever you like.' : `${prefs.short} min break after each focus. Change in Settings › Focus timer.`}</p>
      ${floatBtn()}
      ${tracking() ? Tm.report() : statsHtml()}`;
  }
  const t = st.taskId ? S.get(st.taskId) : null;
  const p = targetProject();
  const paused = st.left != null && st.phase !== 'done';
  return `<div class="fv-phase ${st.phase}">${phaseLabel()}</div>
    <div class="fv-time" id="fv-time">${st.phase === 'done' ? fmt(prefs.focus * 60000) : face()}</div>
    ${t ? `<button class="fv-task" data-f-act="open">${esc(t.title || 'New To-Do')}${st.elapsed ? ` <span class="muted">· <span data-live-task="${t.id}">${Tm.clock(Tm.taskMin(t) * 60000 + worked())}</span> so far</span>` : Tm.taskMin(t) ? ` <span class="muted">· ${Tm.fmtMin(Tm.taskMin(t))} so far</span>` : ''}</button>` : ''}
    ${st.taskId ? `<button class="btn-small fv-focus-toggle" data-f-act="focus-mode">${st.focusMode ? 'Exit focus mode' : 'Hide other tasks'}</button>` : ''}
    ${!tracking() ? '' : p ? `<button class="fv-task tt-proj" data-f-act="project"><i style="background:${esc(p.color || 'var(--ink3)')}"></i>${esc(p.title || 'New Project')}</button>${total(p.id)}` : t ? '' : pickHtml(null)}
    <div class="fv-ctl">${st.phase === 'done' ? `<button class="btn primary fv-go" data-f-act="next">Focus again</button>`
      : (paused ? round(true, 'resume', 'Resume', P.play) : round(true, 'pause', 'Pause', P.pause)) + (st.phase === 'break' ? `<button class="btn" data-f-act="skip">Skip break</button>` : '')}
      ${round(false, 'stop', 'Stop', P.stop)}</div>
    ${floatBtn()}`;
}

function alertUser(title, body) {
  try {   // a soft two-note chime
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    [880, 660].forEach((f, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = f; o.connect(g); g.connect(ctx.destination);
      const t0 = ctx.currentTime + i * 0.35;
      g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.3, t0 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.6);
      o.start(t0); o.stop(t0 + 0.65);
    });
  } catch {}
  if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
  if ('Notification' in window && Notification.permission === 'granted' && document.hidden) { try { new Notification(title, { body, icon: 'icons/icon-192.png' }); } catch {} }
  deps.toast(`${title}. ${body}`);
}

// Minutes focused per project in the last 7 days (the full report is in js/time.js, with the Time tracking add-on).
function statsHtml() {
  const esc = deps.esc, from = S.addDays(S.today(), -6), by = new Map();
  let week = 0, all = 0;
  for (const e of Tm.all()) {
    all += e.min;
    if (e.day < from) continue;
    week += e.min;
    const p = S.get(e.projectId), k = p ? p.id : '';
    const r = by.get(k) || { name: p ? p.title || 'New Project' : 'No project', color: p ? p.color : 'var(--ink3)', m: 0 };
    r.m += e.min; by.set(k, r);
  }
  if (!all) return '';
  const rows = [...by.values()].sort((a, b) => b.m - a.m), max = rows[0]?.m || 1;
  return `<div class="fv-stats">
    <div class="fv-stats-h"><b>Last 7 days</b><span>${week ? Tm.fmtMin(week) : 'nothing yet'}</span></div>
    ${rows.map(r => `<div class="fv-row"><span class="fv-name"><i style="background:${esc(r.color)}"></i><span>${esc(r.name)}</span></span><span class="fv-bar"><i style="width:${Math.max(4, Math.round(r.m / max * 100))}%;background:${esc(r.color)}"></i></span><span class="fv-m">${Tm.fmtMin(r.m)}</span></div>`).join('')}
    <div class="fv-stats-f muted small">All time: ${Tm.fmtMin(all)} on to-dos. Focus from a to-do (F) to count it.</div>
  </div>`;
}
