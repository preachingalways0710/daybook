// Focus timer (Pomodoro): start it from a to-do, work for 25 minutes, then a
// 5-minute break (15 after every 4th focus). Lengths are set in Settings.
// Each finished or stopped focus adds its minutes to the to-do (`focusMin`).
// The timer lives in localStorage, so it survives a reload or closing the app.
import * as S from './store.js';

const KEY = 'daybook-focus', PREF = 'daybook-focus-prefs';
export const DEFAULTS = { focus: 25, short: 5, long: 15, every: 4 };
let prefs = { ...DEFAULTS };
try { prefs = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(PREF) || '{}') }; } catch {}
export const getPrefs = () => prefs;
export function setPrefs(p) { prefs = { ...prefs, ...p }; localStorage.setItem(PREF, JSON.stringify(prefs)); }

// { taskId, phase: 'focus' | 'break' | 'done', endsAt, left (ms, when paused), startedAt, count }
let st = null;
try { st = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch {}
const save = () => { if (st) localStorage.setItem(KEY, JSON.stringify(st)); else localStorage.removeItem(KEY); paint(); };

let deps;
export function initFocus(d) {
  deps = d;   // { esc, toast, selected, openTask, tasks }
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-f-act]'); if (!b) return;
    const act = b.dataset.fAct;
    if (act === 'begin') { start(null); return; }
    if (act === 'len') { setPrefs({ focus: +b.dataset.min }); paint(); return; }
    ({ pause, resume, stop, skip, next: () => start(st.taskId), open: () => st && st.taskId && d.openTask(st.taskId) })[act]?.();
  });
  setInterval(tick, 1000);
  tick();
}

export const running = () => st;
const left = () => !st ? 0 : st.left != null ? st.left : Math.max(0, st.endsAt - Date.now());
const mins = ms => Math.round(ms / 60000);

export function start(taskId) {
  if (st && st.phase === 'focus' && st.taskId !== taskId) logFocus();
  const count = st ? st.count || 0 : 0;
  st = { taskId, phase: 'focus', endsAt: Date.now() + prefs.focus * 60000, left: null, startedAt: Date.now(), count };
  save();
  if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission().catch(() => {});
}
function pause() { if (st && st.left == null) { st.left = left(); save(); } }
function resume() { if (st && st.left != null) { st.endsAt = Date.now() + st.left; st.left = null; save(); } }
export function stop() { if (!st) return; if (st.phase === 'focus') logFocus(); st = null; save(); document.title = 'Daybook'; }
function skip() { if (st && st.phase === 'break') { st.phase = 'done'; st.left = 0; save(); } }

// Add the time actually focused to the to-do.
function logFocus() {
  const worked = Math.min(prefs.focus * 60000, prefs.focus * 60000 - left());
  const m = mins(worked);
  const t = S.get(st.taskId);
  if (t && m >= 1 && st.taskId) {
    const day = S.today(), cut = S.addDays(day, -120), days = {};
    for (const [d, v] of Object.entries(t.focusDays || {})) if (d >= cut) days[d] = v;
    days[day] = (days[day] || 0) + m;
    S.update(t.id, { focusMin: (t.focusMin || 0) + m, focusDays: days });
  }
  return m;
}

function tick() {
  if (!st) return render();
  if (st.left == null && Date.now() >= st.endsAt) {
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

// Every second: the countdown in the Timer tab, the big clock and the page title.
function render() {
  const running = st && st.phase !== 'done';
  const tab = document.getElementById('timer-tab');
  if (tab) tab.innerHTML = tabLabel();
  const t = document.getElementById('fv-time');
  if (t && running) t.textContent = fmt(left());
  if (running) document.title = `${fmt(left())} ${st.phase === 'focus' ? 'Focus' : 'Break'} · Daybook`;
  else if (document.title.endsWith('· Daybook')) document.title = 'Daybook';
}
// The timer button at the bottom of the sidebar: a clock icon, plus the time left while running.
const CLOCK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M9 2h6"/></svg>';
export function tabLabel() {
  return CLOCK + (st && st.phase !== 'done' ? `<span class="t-left${st.phase === 'break' ? ' brk' : ''}">${fmt(left())}</span>` : '');
}

// The Timer screen (#/timer).
export function view(back = '') { return `<div class="view timer-view">${back}<div id="focus-view">${inner()}</div></div>`; }
function paint() { const v = document.getElementById('focus-view'); if (v) v.innerHTML = inner(); render(); }
function inner() {
  const esc = deps.esc;
  const P = { pause: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>',
    play: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 5l12 7-12 7z"/></svg>',
    stop: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>' };
  if (!st) {
    return `<div class="fv-phase">Ready to focus</div>
      <div class="fv-time" id="fv-time">${fmt(prefs.focus * 60000)}</div>
      <div class="fv-lens">${[15, 25, 45, 60].map(m => `<button data-f-act="len" data-min="${m}" class="${prefs.focus === m ? 'on' : ''}">${m} min</button>`).join('')}</div>
      <button class="btn primary fv-go" data-f-act="begin">Start focus</button>
      <p class="muted small">${prefs.short} min break after each focus. Change in Settings › Focus timer.</p>
      ${statsHtml()}`;
  }
  const t = st.taskId ? S.get(st.taskId) : null;
  const paused = st.left != null && st.phase !== 'done';
  const label = st.phase === 'focus' ? (paused ? 'Focus paused' : 'Focus') : st.phase === 'break' ? (paused ? 'Break paused' : 'Break') : 'Break over';
  const round = (b, act, label, icon) => `<button class="fv-btn${b ? ' main' : ''}" data-f-act="${act}" aria-label="${label}" title="${label}">${icon}</button>`;
  return `<div class="fv-phase ${st.phase}">${label}</div>
    <div class="fv-time" id="fv-time">${st.phase === 'done' ? fmt(prefs.focus * 60000) : fmt(left())}</div>
    ${t ? `<button class="fv-task" data-f-act="open">${esc(t.title || 'New To-Do')}${t.focusMin ? ` <span class="muted">· ${fmtFocus(t.focusMin)} so far</span>` : ''}</button>` : ''}
    <div class="fv-ctl">${st.phase === 'done' ? `<button class="btn primary fv-go" data-f-act="next">Focus again</button>`
      : (paused ? round(true, 'resume', 'Resume', P.play) : round(true, 'pause', 'Pause', P.pause)) + (st.phase === 'break' ? `<button class="btn" data-f-act="skip">Skip break</button>` : '')}
      ${round(false, 'stop', 'Stop', P.stop)}</div>`;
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

// Minutes focused per project: the last 7 days (from task.focusDays) and all time (task.focusMin).
export function projectFocus(pid) { return S.list('task', t => t.projectId === pid && t.focusMin).reduce((n, t) => n + t.focusMin, 0); }
function statsHtml() {
  const esc = deps.esc, from = S.addDays(S.today(), -6), by = new Map();
  let week = 0, all = 0;
  for (const t of S.list('task', t => t.focusMin)) {
    const w = Object.entries(t.focusDays || {}).reduce((n, [d, v]) => n + (d >= from ? v : 0), 0);
    all += t.focusMin; week += w;
    if (!w) continue;
    const p = t.projectId && S.get(t.projectId), k = p ? p.id : '';
    const e = by.get(k) || { name: p ? p.title || 'New Project' : 'No project', color: p ? p.color : 'var(--ink3)', m: 0 };
    e.m += w; by.set(k, e);
  }
  if (!all) return '';
  const rows = [...by.values()].sort((a, b) => b.m - a.m), max = rows[0]?.m || 1;
  return `<div class="fv-stats">
    <div class="fv-stats-h"><b>Last 7 days</b><span>${week ? fmtFocus(week) : 'nothing yet'}</span></div>
    ${rows.map(r => `<div class="fv-row"><span class="fv-name"><i style="background:${esc(r.color)}"></i><span>${esc(r.name)}</span></span><span class="fv-bar"><i style="width:${Math.max(4, Math.round(r.m / max * 100))}%;background:${esc(r.color)}"></i></span><span class="fv-m">${fmtFocus(r.m)}</span></div>`).join('')}
    <div class="fv-stats-f muted small">All time: ${fmtFocus(all)} on to-dos. Focus from a to-do (F) to count it.</div>
  </div>`;
}
export function fmtFocus(m) { return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60 ? (m % 60) + 'm' : ''}`.trim() : `${m}m`; }
