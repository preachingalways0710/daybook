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
const save = () => { if (st) localStorage.setItem(KEY, JSON.stringify(st)); else localStorage.removeItem(KEY); render(); };

let deps;
export function initFocus(d) {
  deps = d;   // { esc, toast }
  const el = document.createElement('div');
  el.id = 'focus'; el.className = 'focus'; el.setAttribute('role', 'timer');
  document.body.appendChild(el);
  // Always-there timer button, above the + button. Starts focus on the
  // selected to-do, or a plain focus session when nothing is selected.
  const fab = document.createElement('button');
  fab.id = 'focus-fab'; fab.className = 'focus-fab';
  fab.setAttribute('aria-label', 'Start focus timer'); fab.title = 'Start focus timer (F)';
  fab.innerHTML = d.icon;
  fab.addEventListener('click', () => start(d.selected()));
  document.body.appendChild(fab);
  el.addEventListener('click', e => {
    const b = e.target.closest('[data-f-act]'); if (!b) return;
    ({ pause, resume, stop, skip, next: () => start(st.taskId), open: () => st.taskId && d.openTask(st.taskId) })[b.dataset.fAct]?.();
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
  if (t && m >= 1 && st.taskId) S.update(t.id, { focusMin: (t.focusMin || 0) + m });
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

function render() {
  const el = document.getElementById('focus'); if (!el) return;
  document.getElementById('focus-fab')?.classList.toggle('hide', !!st);
  if (!st) { el.classList.remove('on'); el.innerHTML = ''; return; }
  const t = S.get(st.taskId), esc = deps.esc, paused = st.left != null && st.phase !== 'done';
  const title = !st.taskId ? 'Focus session' : t ? t.title || 'New To-Do' : 'To-do';
  const btn = (act, label, icon) => `<button data-f-act="${act}" aria-label="${label}" title="${label}">${icon}</button>`;
  const P = { pause: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>',
    play: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 5l12 7-12 7z"/></svg>',
    stop: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>' };
  el.className = `focus on ${st.phase}${paused ? ' paused' : ''}`;
  const label = st.phase === 'focus' ? 'Focus' : st.phase === 'break' ? 'Break' : 'Break over';
  el.innerHTML = `<span class="f-dot"></span>
    <button class="f-main" data-f-act="open" title="Open to-do"><b>${st.phase === 'done' ? label : fmt(left())}</b><span>${st.phase === 'done' ? esc(title) : `${label} · ${esc(title)}`}</span></button>
    ${st.phase === 'done' ? `<button class="f-next" data-f-act="next">Focus again</button>`
      : (paused ? btn('resume', 'Resume', P.play) : btn('pause', 'Pause', P.pause)) + (st.phase === 'break' ? `<button class="f-next" data-f-act="skip">Skip</button>` : '')}
    ${btn('stop', 'Stop', P.stop)}`;
  document.title = st.phase === 'done' ? 'Daybook' : `${fmt(left())} ${label} · Daybook`;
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

export function fmtFocus(m) { return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60 ? (m % 60) + 'm' : ''}`.trim() : `${m}m`; }
