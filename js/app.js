import * as S from './store.js';
import * as N from './notes.js';
import * as E from './noteeditor.js';
import * as Y from './sync.js';
import * as Team from './team.js';
import * as F from './focus.js';
import { API_URL } from './config.js';
import * as O from './organize.js';
import * as Feeds from './feeds.js';
import { haptic, flip, initMagicPlus, emptyState } from './polish.js';
import { initCalendar, renderCalendar, calendarKey, CAL_SHORTCUTS } from './calendar.js';
import * as Cal from './calendar.js';
import * as Jr from './journal.js';
import * as A from './ai.js';
import * as Pr from './prayer.js';
import * as Mx from './matrix.js';
import * as Gl from './goals.js';

// Phone layout: narrow screens, and phones turned sideways (so rotating never switches layouts).
export const PHONE_MQ = '(max-width: 760px), (pointer: coarse) and (max-height: 500px)';
export const APP_VERSION = '1.45.0';

const $ = (sel, el = document) => el.querySelector(sel);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------- icons ----------
const I = {
  sunmoon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 010 16z" fill="currentColor"/></svg>',
  clip: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5l-8.6 8.6a5.5 5.5 0 01-7.8-7.8l8.6-8.6a3.7 3.7 0 015.2 5.2l-8.6 8.6a1.8 1.8 0 01-2.6-2.6l7.9-7.9"/></svg>',
  sun: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
  inbox: '<svg viewBox="0 0 24 24" fill="none" style="stroke:var(--ic-inbox,#2f6fe4)" stroke-width="2"><path d="M3 13h5l2 3h4l2-3h5M5 5h14l2 8v6H3v-6z"/></svg>',
  today: '<svg viewBox="0 0 24 24" style="fill:var(--ic-today,#f2b100)"><path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5L2.5 9.4l6.6-.9z"/></svg>',
  upcoming: '<svg viewBox="0 0 24 24" fill="none" style="stroke:var(--ic-upcoming,#e0464e)" stroke-width="2"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',
  calendar: '<svg viewBox="0 0 24 24" fill="none" style="stroke:var(--ic-calendar,#e0464e)" stroke-width="2"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/><circle cx="12" cy="15.5" r="2" fill="#e0464e" stroke="none"/></svg>',
  week: '<svg viewBox="0 0 24 24" fill="none" style="stroke:var(--ic-week,#7a5bd6)" stroke-width="2"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M7 14h2M11 14h2M15 14h2M7 17h2M11 17h2"/></svg>',
  anytime: '<svg viewBox="0 0 24 24" fill="none" style="stroke:var(--ic-anytime,#1f9e95)" stroke-width="2"><path d="M12 3l9 5-9 5-9-5z M3 13l9 5 9-5"/></svg>',
  someday: '<svg viewBox="0 0 24 24" fill="none" style="stroke:var(--ic-someday,#b8945a)" stroke-width="2"><rect x="3" y="4" width="18" height="5" rx="1"/><path d="M5 9v11h14V9M10 13h4"/></svg>',
  waiting: '<svg viewBox="0 0 24 24" fill="none" style="stroke:var(--ic-waiting,#c07a12)" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  logbook: '<svg viewBox="0 0 24 24" fill="none" style="stroke:var(--ic-logbook,#3a9a4a)" stroke-width="2"><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8.5 12l2.5 2.5 4.5-5"/></svg>',
  project: c => `<svg viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="2.4"><circle cx="12" cy="12" r="9"/></svg>`,
  area: '<svg viewBox="0 0 24 24" fill="none" style="stroke:var(--ic-area,#2e8540)" stroke-width="2"><path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M4 7.5l8 4.5 8-4.5M12 12v9"/></svg>',
  areaW: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M4 7.5l8 4.5 8-4.5M12 12v9"/></svg>',
  settings: '<svg viewBox="0 0 24 24" fill="none" stroke="#6b7079" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
  mine: '<svg viewBox="0 0 24 24" fill="none" style="stroke:var(--ic-mine,#2f6fe4)" stroke-width="2"><circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4.5-6 8-6s7 2 8 6"/></svg>',
  board: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="3" y="4" width="5" height="16" rx="1.5"/><rect x="10" y="4" width="5" height="11" rx="1.5"/><rect x="17" y="4" width="4" height="7" rx="1.5"/></svg>',
  lock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>',
  target: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/></svg>',
  sunrise: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 18h16M7 18a5 5 0 0 1 10 0M12 4v4M5 9l1.5 1.5M19 9l-1.5 1.5M2 22h20"/></svg>',
  hourglass: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h12M6 21h12M7 3c0 5 10 5 10 9s-10 4-10 9M17 3c0 5-10 5-10 9s10 4 10 9"/></svg>',
  phone: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M5 3h4l2 5-2.5 1.5a11 11 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 5a2 2 0 0 1 2-2z"/></svg>',
  open: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4h6v6"/><path d="M20 4 11 13"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>',
  play: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 4.5v15a1 1 0 0 0 1.5.86l12-7.5a1 1 0 0 0 0-1.72l-12-7.5A1 1 0 0 0 7 4.5Z"/></svg>',
  calPlain: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/><path d="M7.5 14h.01M12 14h.01M16.5 14h.01M7.5 17.5h.01M12 17.5h.01" stroke-width="2.4" stroke-linecap="round"/></svg>',
  chat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M20.5 11.5a8.5 8.5 0 0 1-12.6 7.4L3.5 20l1.2-4.2A8.5 8.5 0 1 1 20.5 11.5Z"/></svg>',
  mail: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg>',
  pin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 21s-7-6.2-7-12a7 7 0 0 1 14 0c0 5.8-7 12-7 12z"/><circle cx="12" cy="9" r="2.5"/></svg>',
  at: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M16 8v5a3 3 0 0 0 6 0v-1a10 10 0 1 0-4 8"/></svg>',
  person: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4.5-6 8-6s7 2 8 6"/></svg>',
  comment: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 5h16v11H9l-5 4z"/></svg>',
  timer: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M9 2h6"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M12 5v14M5 12h14"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3.5"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M15 5l-7 7 7 7"/></svg>',
  flag: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 21V4h11l-2 4 2 4H5"/></svg>',
  note: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 4h14v16H5zM8 9h8M8 13h8M8 17h5"/></svg>',
  list: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/></svg>',
  tag: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 12V4h8l9 9-8 8z"/><circle cx="7.5" cy="8.5" r="1.3"/></svg>',
  move: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 7h6l2 2h10v10H3z"/><path d="M11 14h6M14 11l3 3-3 3"/></svg>',
  trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>',
  cancel: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M6 18L18 6"/></svg>',
  more: '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>',
  folder: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 6h6l2 2h10v11H3z"/></svg>',
  grip: '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="9" cy="6" r="1.6"/><circle cx="15" cy="6" r="1.6"/><circle cx="9" cy="12" r="1.6"/><circle cx="15" cy="12" r="1.6"/><circle cx="9" cy="18" r="1.6"/><circle cx="15" cy="18" r="1.6"/></svg>',
  caret: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M6 9l6 6 6-6"/></svg>',
  search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>',
  repeat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 2l4 4-4 4"/><path d="M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4"/><path d="M21 13v2a3 3 0 0 1-3 3H3"/></svg>',
  bell: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>',
  moon: '<svg viewBox="0 0 24 24" fill="#5b6fd6"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>',
  x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  toNote: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M13 3H6v18h12V8z"/><path d="M13 3v5h5M9 14h6M12 11l3 3-3 3"/></svg>',
};

const LISTS = {
  inbox: { title: 'Inbox', color: '#2f6fe4' },
  today: { title: 'Today', color: '#f2b100' },
  upcoming: { title: 'Upcoming', color: '#e0464e' },
  week: { title: 'Next 7 Days', color: '#7a5bd6' },
  anytime: { title: 'Anytime', color: '#1f9e95' },
  someday: { title: 'Someday', color: '#b8945a' },
  waiting: { title: 'Waiting On', color: '#c07a12' },
  mine: { title: 'Assigned to Me', color: '#2f6fe4' },
  logbook: { title: 'Logbook', color: '#3a9a4a' },
};

const PROJECT_COLORS = ['#2f6fe4', '#e0464e', '#1f9e95', '#7a5bd6', '#c07a12', '#3a9a4a', '#c2477a', '#6b7079', '#0a84ff', '#ff9f0a', '#5e5ce6', '#8e6b4a'];
const AREA_COLORS = ['#2e8540', '#1f6f5c', '#1f5fbf', '#3b4ea8', '#6a3fb5', '#a03a8a', '#b8323a', '#c0621a', '#8a6d1f', '#5b6470', '#2d3138', '#7a4b2a'];
// A palette to pick a color from (projects and areas).
async function pickColor(title, colors, current) {
  const r = await ask({ title, info: true, ok: 'Cancel', extra: `<div class="swatches">${colors.map(c => `<button value="${c}" class="swatch${c === current ? ' on' : ''}" style="background:${c}" aria-label="Color ${c}"></button>`).join('')}</div>` });
  return r && r.value.startsWith('#') ? r.value : null;
}

// ---------- state ----------
const state = {
  route: { name: 'today', id: null },
  tag: null,              // tag id used to filter the current list
  keep: new Set(),        // tasks just checked off: stay visible until you leave the list
  pop: new Set(),         // tasks checked off a moment ago: play the check animation once
  openTask: null,
  showDone: false,
  sel: null,              // keyboard-selected task
  multi: new Set(),       // extra selected tasks (⇧/⌘ select)
  tags: new Set(),        // tag filter (to-dos must have all)
  panel: null,            // open panel in the task editor
  mode: 'tasks',          // 'tasks' | 'notes' (the switch at the top of the sidebar)
  noteQuery: '',          // notes search text
  noteEdit: false,        // note body in edit mode
  noteSel: null,          // keyboard-selected note in a notes list
  lastTasks: '#/today',   // where the Tasks switch returns to
  lastNotes: '#/notes',
  lastJournal: '#/journal',
};
const NOTE_ROUTES = ['notes', 'note'];

// Per-device display preferences (not synced).
const prefs = Object.assign({ hidden: { anytime: true }, somedayHidden: false }, JSON.parse(localStorage.getItem('daybook.prefs') || '{}'));
// Extras that can be switched off in Settings › Features (on unless the list says otherwise).
const FEATURES = [   // [key, name, on by default, group, short hint]
  ['notes', 'Notes', true, 'Tabs'],
  ['calendar', 'Calendar', true, 'Tabs'],
  ['timer', 'Focus timer', true, 'Tabs', '▶ on to-dos and the Timer tab'],
  ['journal', 'Journal', false, 'Tabs', 'A private diary like Day One'],
  ['prayer', 'Prayer list', false, 'Tabs', 'Daily prayer cards like PrayerMate'],
  ['bestYear', 'Best Year Ever', true, 'Tabs', 'Michael Hyatt’s 5 steps: guided goals, SMARTER, reviews'],
  ['matrix', 'Eisenhower matrix', false, 'Tabs', 'Sort to-dos by urgent and important'],
  ['todayEvents', 'Appointments', true, 'Today', 'Calendar events at the top'],
  ['todayGoals', 'Year goals', true, 'Today', 'Where you are in the year, at the top'],
  ['goals', 'Weekly goals', true, 'Today', 'Three for the week'],
  ['planDay', 'Plan my day / Shut down', true, 'Today'],
  ['routines', 'Routines', true, 'Today', 'Routine projects fold into one line'],
  ['organize', 'Organize', true, 'Today', 'Suggestions on Today and Inbox'],
  ['stalled', 'Stalled projects', true, 'Today', 'Organize asks about them'],
  ['estimates', 'Time estimates', true, 'To-dos'],
  ['blockedBy', 'Blocked by', true, 'To-dos', 'Waits until another is done'],
  ['moved', 'Moved counter', true, 'To-dos', '“Moved 3×” when pushed back'],
  ['contacts', 'Contact buttons', true, 'To-dos', 'WhatsApp, Call, Email, Map'],
  ['board', 'Board view', true, 'Projects'],
  ['timeblock', 'Time-blocking', true, 'Projects', 'Day view in Calendar'],
  ['emailIn', 'Email to Inbox', true, 'Projects', 'Forward emails as to-dos'],
  ['ai', 'AI assistant', false, 'AI', 'Your own Groq (free), Claude or OpenAI key: Ramble, morning brief, Ask AI in Organize'],
];
const feat = k => { const f = FEATURES.find(x => x[0] === k); return (prefs.features || {})[k] ?? (f ? f[2] : true); };
function savePrefs() { localStorage.setItem('daybook.prefs', JSON.stringify(prefs)); }
const NAV_LISTS = ['inbox', 'today', 'upcoming', 'week', 'anytime', 'someday', 'waiting', 'mine', 'logbook'];
const visibleLists = () => NAV_LISTS.filter(k => !prefs.hidden[k]);

function parseRoute() {
  const h = location.hash.replace(/^#\/?/, '');
  const [name, id] = h.split('/');
  if (!name) return { name: 'home', id: null };
  return { name, id: id || null };
}

function go(hash) { location.hash = hash; }
// #/project/<id>/<taskId> (from a notification) opens that to-do; it may still be on its way from the server.
// #/open/<taskId> (a reminder) opens it over Today.
let openPending = null;
function takeOpenHash() {
  const m = location.hash.match(/^#\/open\/([^/?]+)/); if (!m) return false;
  openPending = m[1]; history.replaceState(null, '', '#/today'); return true;
}
function openFromHash(tries = 4) {
  if (openPending) {
    const t = S.get(openPending);
    if (t && !t.deleted) { openPending = null; openSheet(t.id); } else if (tries > 0) setTimeout(() => openFromHash(tries - 1), 1500); else openPending = null;
    return;
  }
  const [name, pid, tid] = location.hash.replace(/^#\/?/, '').split('/');
  if (name !== 'project' || !tid) return;
  const t = S.get(tid);
  if (t && !t.deleted) { history.replaceState(null, '', `#/project/${pid}`); openSheet(tid); }
  else if (tries > 0) setTimeout(() => openFromHash(tries - 1), 1500);
  else history.replaceState(null, '', `#/project/${pid}`);
}

// ---------- dates ----------
const T = () => S.today();
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DOW_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const D = s => new Date(s + 'T12:00:00');
function daysBetween(a, b) { return Math.round((D(b) - D(a)) / 86400000); }
function fmtDate(s) {
  if (!s) return '';
  if (s === 'someday') return 'Someday';
  const n = daysBetween(T(), s);
  if (n === 0) return 'Today';
  if (n === 1) return 'Tomorrow';
  if (n === -1) return 'Yesterday';
  if (n > 1 && n < 7) return DOW_LONG[D(s).getDay()];
  const d = D(s);
  return `${DOW[d.getDay()]}, ${MON[d.getMonth()]} ${d.getDate()}` + (d.getFullYear() !== new Date().getFullYear() ? `, ${d.getFullYear()}` : '');
}
function sinceText(s) {
  const n = daysBetween(s, T());
  if (n <= 0) return 'since today';
  if (n === 1) return 'since yesterday';
  if (n < 14) return `${n} days`;
  return `since ${MON[D(s).getMonth()]} ${D(s).getDate()}`;
}

// ---------- queries ----------
const isOpen = t => t.status === 'open' || state.keep.has(t.id);
const openTasks = f => S.list('task', t => isOpen(t) && (!f || f(t)));
const isDated = t => t.when && t.when !== 'someday';
// "Blocked by": waits for another open to-do; hidden from Today and Upcoming until that one is done.
const blocker = t => { if (!t.blockedBy || !feat('blockedBy')) return null; const b = S.get(t.blockedBy); return b && !b.deleted && b.status === 'open' && b.id !== t.id ? b : null; };
const inToday = t => !blocker(t) && ((isDated(t) && t.when <= T()) || (t.deadline && t.deadline <= T()));
const inInbox = t => !t.projectId && !t.areaId && !t.when && !t.waitingOn;
function projectOf(t) { return t.projectId ? S.get(t.projectId) : null; }
function projectActive(t) { const p = projectOf(t); return !p || p.status === 'open'; }

function counts() {
  const all = S.list('task', t => t.status === 'open');
  return {
    inbox: all.filter(inInbox).length,
    today: all.filter(t => inToday(t) && projectActive(t)).length,
    waiting: all.filter(t => t.waitingOn).length,
    mine: Team.me() ? all.filter(t => t.assignee === Team.me() && projectActive(t)).length : 0,
  };
}

function groupByContainer(tasks) {
  const groups = new Map();
  for (const t of tasks) {
    const p = projectOf(t);
    const a = !p && t.areaId ? S.get(t.areaId) : null;
    const key = p ? p.id : a ? a.id : '';
    if (!groups.has(key)) groups.set(key, { title: p ? p.title : a ? a.title : '', link: p ? `#/project/${p.id}` : a ? `#/area/${a.id}` : null, tasks: [], order: p ? p.order : a ? a.order : -1 });
    groups.get(key).tasks.push(t);
  }
  return [...groups.values()].sort((x, y) => x.order - y.order);
}

// Routine projects (non-negotiables, chores): on Today their to-dos fold into one line you can open.
const isRoutine = t => !!(t.projectId && S.get(t.projectId)?.routine);
function viewData(r) {
  const t0 = T();
  switch (r.name) {
    case 'inbox': return { ...LISTS.inbox, groups: [{ tasks: openTasks(inInbox) }] };
    case 'today': {
      const all = openTasks(t => inToday(t) && projectActive(t));
      const rout = feat('routines') ? all.filter(isRoutine) : [], tasks = all.filter(t => !rout.includes(t));
      const eve = tasks.filter(t => t.evening);
      return { ...LISTS.today, groups: [{ ...(feat('todayEvents') && Cal.eventsOn(t0).length ? { title: 'To-dos' } : {}), tasks: tasks.filter(t => !t.evening) }, ...(rout.length ? [{ title: 'Routines', routine: true, tasks: rout }] : []), ...(eve.length ? [{ title: 'This Evening', tasks: eve }] : [])], defaults: { when: t0 } };
    }
    case 'upcoming': {
      const tasks = openTasks(t => !blocker(t) && ((isDated(t) && t.when > t0) || (!t.when && t.deadline && t.deadline > t0)));
      const by = new Map();
      for (const t of tasks) { const k = isDated(t) ? t.when : t.deadline; if (!by.has(k)) by.set(k, []); by.get(k).push(t); }
      const groups = [...by.keys()].sort().map(k => ({ title: fmtDate(k), sub: k, tasks: by.get(k) }));
      return { ...LISTS.upcoming, groups, defaults: { when: S.addDays(t0, 1) }, empty: 'Nothing scheduled yet. Give a task a date and it shows up here.' };
    }
    case 'week': {
      const groups = [];
      for (let i = 0; i < 7; i++) {
        const day = S.addDays(t0, i);
        const tasks = openTasks(t => i === 0 ? inToday(t) : ((isDated(t) && t.when === day) || (!t.when && t.deadline === day)));
        groups.push({ title: i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : DOW_LONG[D(day).getDay()], sub: `${MON[D(day).getMonth()]} ${D(day).getDate()}`, tasks, day, always: true });
      }
      return { ...LISTS.week, groups, defaults: { when: t0 } };
    }
    case 'anytime': {
      const tasks = openTasks(t => !inInbox(t) && t.when !== 'someday' && !(isDated(t) && t.when > t0) && !t.waitingOn && projectActive(t));
      return { ...LISTS.anytime, groups: groupByContainer(tasks) };
    }
    case 'someday': {
      const tasks = openTasks(t => t.when === 'someday');
      return { ...LISTS.someday, groups: groupByContainer(tasks), defaults: { when: 'someday' }, note: 'Ideas park here so they stop nagging you.' };
    }
    case 'waiting': {
      const tasks = openTasks(t => !!t.waitingOn).sort((a, b) => (a.waitingOn.since || '').localeCompare(b.waitingOn.since || ''));
      return { ...LISTS.waiting, groups: [{ tasks }], defaults: { waitingOn: { who: '', since: t0 } }, note: 'Things you handed off or are waiting to hear back on. Open a task to set who and since when.' };
    }
    case 'mine': {
      const tasks = openTasks(t => !!Team.me() && t.assignee === Team.me() && projectActive(t));
      return { ...LISTS.mine, groups: groupByContainer(tasks), note: 'To-dos in shared projects that someone gave you, or you took.' };
    }
    case 'logbook': {
      const tasks = S.list('task', t => t.status !== 'open').sort((a, b) => (b.completedAt || 0) - (a.completedAt || 0));
      const by = new Map();
      for (const t of tasks) { const k = S.iso(new Date(t.completedAt || t.updatedAt)); if (!by.has(k)) by.set(k, []); by.get(k).push(t); }
      return { ...LISTS.logbook, groups: [...by.keys()].map(k => ({ title: fmtDate(k), tasks: by.get(k) })), noAdd: true, empty: 'Completed tasks land here.' };
    }
    case 'project': {
      const p = S.get(r.id);
      if (!p) return null;
      const tasks = S.list('task', t => t.projectId === p.id && (isOpen(t) || state.showDone));
      const loose = tasks.filter(t => !t.headingId || !S.get(t.headingId));
      const groups = [{ tasks: loose }];
      for (const h of S.list('heading', h => h.projectId === p.id)) groups.push({ heading: h, title: h.title, tasks: tasks.filter(t => t.headingId === h.id), always: true });
      const doneCount = S.list('task', t => t.projectId === p.id && t.status !== 'open').length;
      return { title: p.title, color: p.color, project: p, groups, defaults: { projectId: p.id, areaId: null }, doneCount };
    }
    case 'area': {
      const a = S.get(r.id);
      if (!a) return null;
      const tasks = openTasks(t => t.areaId === a.id && !t.projectId);
      return { title: a.title, color: '#6b7079', area: a, groups: [{ tasks }], defaults: { areaId: a.id } };
    }
    default: return null;
  }
}

// ---------- rendering ----------
function render() {
  state.route = parseRoute();
  const narrow = matchMedia(PHONE_MQ).matches;
  const rn = state.route.name;
  if (NOTE_ROUTES.includes(rn)) { state.mode = 'notes'; state.lastNotes = location.hash; }
  else if (rn === 'timer') state.mode = 'timer';
  else if (rn === 'calendar') state.mode = 'calendar';
  else if (Jr.ROUTES.includes(rn)) { state.mode = 'journal'; state.lastJournal = location.hash; }
  else if (rn !== 'home' && rn !== 'settings') { state.mode = 'tasks'; state.lastTasks = location.hash; }
  if (rn === 'home' && narrow && (state.mode === 'timer' || state.mode === 'calendar' || state.mode === 'journal')) state.mode = 'tasks';   // phone lists screen shows the task lists
  if (rn === 'home' && !narrow) state.route = state.mode === 'notes' ? { name: 'notes', id: null } : state.mode === 'calendar' ? { name: 'calendar', id: null } : state.mode === 'journal' ? { name: 'journal', id: null } : { name: 'today', id: null };
  $('#app').classList.toggle('on-home', state.route.name === 'home');
  renderSidebar();
  renderMain();
}

function navItem(key, label, icon, count, href) {
  const active = (state.route.name + (state.route.id ? '/' + state.route.id : '')) === key || (['goals', 'prayer', 'matrix'].includes(key) && state.route.name === key);
  return `<a${NAV_LISTS.includes(key) ? ` data-drop-list="${key}"` : ''} class="nav-item${active ? ' active' : ''}" href="${href || '#/' + key}"><span class="ic">${icon}</span><span class="lbl">${esc(label)}</span>${count ? `<span class="cnt">${count}</span>` : ''}</a>`;
}

const GRIP = `<span class="side-grip" role="button" aria-label="Drag to move up or down" title="Drag to move">${I.grip}</span>`;
function renderSidebar() {
  if (gripDrag) { gripDrag.stale = true; return; }   // never rebuild the list under a finger that is moving a row
  const c = counts();
  const projects = S.list('project', p => p.status === 'open');
  const areas = S.list('area');
  const brand = `<div class="brand"><span class="brand-name">Daybook <span class="ver">v${APP_VERSION}</span></span>
    <span class="brand-tools"><button class="top-btn" data-act="theme-cycle" aria-label="${isDarkNow() ? 'Switch to light mode' : 'Switch to dark mode'}" title="${isDarkNow() ? 'Switch to light mode' : 'Switch to dark mode'}">${isDarkNow() ? I.moon : I.sun}</button><button class="top-btn" data-act="find" aria-label="Find" title="Find (⌘F or /)">${I.search}</button><a class="top-btn" href="#/settings" aria-label="Settings" title="Settings">${I.settings}</a></span></div>`;
  const switcher = `<div class="mode-switch" role="tablist" aria-label="Tasks or Notes" title="Switch Tasks / Notes (\\)">
    <button role="tab" data-act="mode" data-mode="tasks" aria-selected="${state.mode === 'tasks'}">Tasks</button>
    ${feat('notes') ? `<button role="tab" data-act="mode" data-mode="notes" aria-selected="${state.mode === 'notes'}">Notes</button>` : ''}
    ${feat('calendar') ? `<button role="tab" data-act="mode" data-mode="calendar" aria-selected="${state.mode === 'calendar'}" title="Calendar (G then C)">Calendar</button>` : ''}
    ${feat('journal') ? `<button role="tab" data-act="mode" data-mode="journal" aria-selected="${state.mode === 'journal'}" title="Journal">Journal</button>` : ''}</div>`.replace(/^<div class="mode-switch"[\s\S]*$/, s => feat('notes') || feat('calendar') || feat('journal') ? s : '').replace('<div class="mode-switch"', `<div class="mode-switch${[feat('notes'), feat('calendar'), feat('journal')].filter(Boolean).length > 2 ? ' four' : ''}"`);
  if (state.mode === 'journal') { $('#sidebar').innerHTML = Jr.sidebar({ route: state.route, esc, navItem, brand, switcher }) + sideFoot(); return; }
  if (state.mode === 'notes') {
    $('#sidebar').innerHTML = N.sidebar({ route: state.route, esc, navItem, I, pie, brand, switcher }) + sideFoot();
    return;
  }
  let h = brand + switcher;
  const show = k => !prefs.hidden[k];
  h += navItem('inbox', 'Inbox', I.inbox, c.inbox);
  h += '<div class="gap"></div>';
  h += navItem('today', 'Today', I.today, c.today);
  for (const k of ['upcoming', 'week']) if (show(k)) h += navItem(k, LISTS[k].title, I[k]);
  for (const k of ['anytime', 'someday']) if (show(k)) h += navItem(k, LISTS[k].title, I[k]);
  if (show('waiting')) h += navItem('waiting', 'Waiting On', I.waiting, c.waiting);
  if (c.mine) h += navItem('mine', 'Assigned to Me', I.mine, c.mine);
  h += navItem('goals', 'Goals', Gl.ICON, Gl.previewDue() ? '•' : '');
  if (feat('prayer')) h += navItem('prayer', 'Prayer', Pr.ICON, Pr.leftToday() || '');
  if (feat('matrix')) h += navItem('matrix', 'Matrix', Mx.ICON, Mx.countFirst() || '');
  if (show('logbook')) h += '<div class="gap"></div>' + navItem('logbook', 'Logbook', I.logbook);
  const unseen = unseenMap();
  const projItem = p => navItem('project/' + p.id, p.title || 'New Project', `<span class="pie-btn" data-act="close-project" data-id="${p.id}" title="Complete, cancel or archive">${pie(p)}</span>`, projCount(p)).replace('<a class="nav-item', `<a draggable="true" data-proj="${p.id}" data-area="${p.areaId && S.get(p.areaId) ? p.areaId : ''}" class="nav-item`).replace(/<\/a>$/, `${GRIP}</a>`).replace(/(<span class="lbl">[^<]*<\/span>)/, unseen[p.id] ? `$1<span class="unseen" title="${unseen[p.id]} new from others">${unseen[p.id]}</span>` : '$1');
  const loose = projects.filter(p => !p.areaId || !S.get(p.areaId));
  h += `<div class="drop-loose" data-drop-area="">${loose.length ? '' : '<span>Drop here to remove from area</span>'}`;
  for (const p of loose) h += projItem(p);
  h += '</div>';
  for (const a of areas) {
    h += `<div class="nav-area-row" draggable="true" data-drop-area="${a.id}"${a.color ? ` style="background:${esc(a.color)}"` : ''}><a draggable="false" class="nav-area${state.route.name === 'area' && state.route.id === a.id ? ' active' : ''}" href="#/area/${a.id}"><span class="area-ic">${I.areaW}</span><span class="lbl">${esc(a.title || 'New Area')}</span></a>
      <button class="area-plus area-caret${prefs.collapsed?.[a.id] ? ' shut' : ''}" data-act="area-collapse" data-area="${a.id}" aria-label="${prefs.collapsed?.[a.id] ? 'Show' : 'Hide'} projects in ${esc(a.title)}" title="${prefs.collapsed?.[a.id] ? 'Show' : 'Hide'} projects">${I.caret}</button>
      <button class="area-plus" data-act="new-project-in-area" data-area="${a.id}" aria-label="New project in ${esc(a.title)}" title="New project in ${esc(a.title)}">${I.plus}</button>${GRIP}</div>`;
    if (!prefs.collapsed?.[a.id]) for (const p of projects.filter(p => p.areaId === a.id)) h += projItem(p);
  }
  $('#sidebar').innerHTML = h + sideFoot();
  updateBadge(unseen);
}
// ---------- "new from others" badges: on shared projects in the sidebar and on the app icon ----------
// Counts changes and comments others made in shared projects since you last opened that project.
const seen = (() => { try { return JSON.parse(localStorage.getItem('daybook.seen') || '{}'); } catch { return {}; } })();
const saveSeen = () => localStorage.setItem('daybook.seen', JSON.stringify(seen));
function unseenMap() {
  const me = Team.me(), out = {}; if (!me) return out;
  const r = state.route;
  if (r.name === 'project' && !document.hidden) { seen[r.id] = Date.now(); saveSeen(); }
  const since = {};
  for (const p of S.list('project', p => p.status === 'open' && Team.shared(p.id))) {
    if (!seen[p.id]) { seen[p.id] = Date.now(); saveSeen(); }   // first time: start counting from now
    since[p.id] = seen[p.id];
  }
  for (const a of S.list('activity')) if (since[a.projectId] && a.by && a.by !== me && a.createdAt > since[a.projectId]) out[a.projectId] = (out[a.projectId] || 0) + 1;
  return out;
}
// The red number on the app icon (Dock, Home Screen). Like Things: Today's count by default;
// or only what's due or late, or new activity in shared projects, or nothing.
const BADGE_MODES = [['today', 'Today'], ['due', 'Due or late'], ['activity', 'New from others'], ['off', 'Off']];
function badgeCount(unseen) {
  const mode = prefs.badge || 'today', t0 = T();
  if (mode === 'off') return 0;
  if (mode === 'activity') return Object.values(unseen || unseenMap()).reduce((s, n) => s + n, 0);
  if (mode === 'due') return S.list('task', t => t.status === 'open' && projectActive(t) && ((t.deadline && t.deadline <= t0) || (isDated(t) && t.when < t0))).length;
  return S.list('task', t => t.status === 'open' && inToday(t) && projectActive(t)).length;
}
function updateBadge(unseen) {
  setBadge(badgeCount(unseen));
  if ('caches' in window) caches.open('daybook-badge').then(c => c.put('mode', new Response(prefs.badge || 'today'))).catch(() => {});
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) { badgeNow = -1; updateBadge(); } });
setInterval(() => updateBadge(), 10 * 60000);   // a new day changes Today's count
let badgeNow = -1;
function setBadge(n) {
  if (n === badgeNow) return; badgeNow = n;
  try { if (navigator.setAppBadge) (n ? navigator.setAppBadge(n) : navigator.clearAppBadge()).catch(() => {}); } catch {}
  // The service worker adds 1 for each notification while the app is closed; keep it in step.
  if ('caches' in window) caches.open('daybook-badge').then(c => c.put('badge', new Response(String(n)))).catch(() => {});
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && state.route.name === 'project') renderSidebar(); });
// ---------- sync UI ----------
function whenText(ms) {
  const d = new Date(ms), day = S.iso(d);
  const time = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  return day === T() ? time : `${fmtDate(day)}, ${time}`;
}
function ago(ms) {
  const m = Math.round((Date.now() - ms) / 60000);
  return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`;
}
function syncText() {
  const st = Y.getStatus();
  if (st.state === 'syncing') return 'Syncing…';
  if (st.state === 'offline') return 'Offline. Changes will sync when you are back online.';
  if (st.state === 'error') return 'Sync problem: ' + st.error;
  if (st.state === 'ok') return 'Synced ' + ago(st.at);
  return 'Not synced yet';
}
function syncDot() {
  if (!Y.configured() || !Y.user()) return '';
  const st = Y.getStatus().state;
  return `<a href="#/settings" class="sync-dot ${st}" title="${esc(syncText())}" aria-label="${esc(syncText())}"></a>`;
}
// ---------- Calendars: Google / Apple / .ics subscriptions shown in Calendar ----------
function calendarsCard() {
  if (!Y.configured() || !Y.user()) return '';
  Feeds.refreshFeeds();
  const rows = Feeds.feeds().map(f => {
    const err = Feeds.feedError(f.id), n = Feeds.feedCount(f.id);
    const bad = googleShareId(f.url) !== null && !/\/ical\//.test(f.url);
    const st = bad ? 'This is Google’s share link, not the calendar address' : f._dirty ? 'Saving…' : err ? err : n === null ? 'Loading…' : `${n} event${n === 1 ? '' : 's'}`;
    return `<div class="tok-row"><span class="feed-name"><button type="button" class="feed-dot" data-act="feed-color" data-id="${f.id}" style="background:${esc(f.color)}" aria-label="Color for ${esc(f.title)}"></button><span><b>${esc(f.title || 'Calendar')}</b><br><span class="muted small${err || bad ? ' feed-err' : ''}">${esc(st)}</span></span></span>
      ${err || bad ? `<button class="btn-small" data-act="feed-fix" data-id="${f.id}">Fix</button>` : ''}<button class="btn-small" data-act="feed-del" data-id="${f.id}">Remove</button></div>`;
  }).join('');
  return `<section class="card">
    <h2>Calendars</h2>
    <p>Show your Google or Apple calendar in Calendar, next to your to-dos. Events are read-only and refresh every 15 minutes.</p>
    ${rows}
    <div class="row"><button class="btn" data-act="feed-add">Add a calendar</button></div>
  </section>`;
}
// Google's "shareable link" (…?cid=…) or embed link is not a calendar address. Returns the calendar's
// id in Google's base64 form, used for the direct link to that calendar's settings page.
function googleShareId(url) {
  try {
    const u = new URL(url.replace(/^webcals?:/i, 'https:'));
    if (!/(^|\.)google\.com$/i.test(u.hostname) || /\.ics$/i.test(u.pathname)) return null;
    if (u.searchParams.get('cid')) return u.searchParams.get('cid');
    const src = u.searchParams.get('src'); if (src) return btoa(src).replace(/=+$/, '');
    const m = u.pathname.match(/\/settings\/calendar\/([^/]+)/); if (m) return m[1];
    return '';
  } catch { return null; }
}
const GOOGLE_SETTINGS = 'https://calendar.google.com/calendar/u/0/r/settings';
const feedHelp = gid => `<div class="small muted feed-help">
  ${gid !== undefined ? `<p class="feed-warn">That is Google’s share link. Daybook needs the calendar’s private address instead:</p>` : ''}
  <p><b>Google:</b> <a href="${gid ? `${GOOGLE_SETTINGS}/calendar/${encodeURIComponent(gid)}` : GOOGLE_SETTINGS}" target="_blank" rel="noopener">Open ${gid ? 'this calendar’s' : 'Google Calendar'} settings</a>${gid ? '' : ' › click your calendar on the left'} › scroll to <i>Integrate calendar</i> › copy <i>Secret address in iCal format</i> (ends in .ics) › paste it here. Best on a computer: Google’s phone app doesn’t show it.</p>
  <p><b>Apple (iCloud):</b> in the Calendar app, tap <b>ⓘ</b> next to the calendar › turn on <i>Public Calendar</i> › Share Link › Copy.</p>
  <p>Anyone with the address can see that calendar, so keep it private. Daybook keeps it in your account only.</p></div>`;
// Asks for a calendar address until it gets one Daybook can read (or the person cancels).
async function askFeedUrl({ title, name, url = '', gid }) {
  let showName = name !== undefined;
  for (;;) {
    const r = await ask({ title, ok: 'Add', fields: [...(showName ? [{ name: 'name', placeholder: 'Name (optional, taken from the calendar)', value: name }] : []), { name: 'url', placeholder: 'Calendar address (https:// or webcal://)', value: url }], extra: feedHelp(gid) });
    if (!r) return null;
    if (showName) name = r.name;
    const u = (r.url || '').trim();
    const g = googleShareId(u);
    if (g !== null && !/\/ical\//.test(u)) { gid = g; url = ''; showName = false; title = 'Copy the secret address'; continue; }
    if (!/^(https?|webcals?):\/\//i.test(u)) { toast('Paste the calendar address, starting with https:// or webcal://'); url = u; continue; }
    return { name, url: u.replace(/^webcal(s?):/i, 'https:') };
  }
}
async function addFeed() {
  const r = await askFeedUrl({ title: 'Add a calendar', name: '' });
  if (!r) return;
  const used = Feeds.feeds().map(f => f.color);
  const typed = (r.name || '').trim();
  const guess = /google\.com/i.test(r.url) ? 'Google Calendar' : /icloud\.com/i.test(r.url) ? 'iCloud Calendar' : 'Calendar';
  const f = S.create('feed', { title: typed || guess, autoTitle: !typed, url: r.url, color: PROJECT_COLORS.find(c => !used.includes(c)) || PROJECT_COLORS[0], order: Date.now() });
  toast('Added. Events appear after the next sync');
  Y.syncNow(); renderMain();
  setTimeout(() => Feeds.refreshFeeds(), 2500);
  return f;
}
async function fixFeed(f) {
  const g = googleShareId(f.url);
  const r = await askFeedUrl({ title: g !== null ? 'Copy the secret address' : `Address for “${f.title}”`, url: g !== null ? '' : f.url, gid: g !== null ? g : undefined });
  if (!r) return;
  S.update(f.id, { url: r.url }); toast('Saved. Events appear after the next sync');
  Y.syncNow(); renderMain(); setTimeout(() => Feeds.refreshFeeds(), 2500);
}

function syncCard() {
  if (!Y.configured()) return `<section class="card"><h2>Sync</h2><p>Sync between your devices is being set up. Until then, tasks live only on this device.</p></section>`;
  const u = Y.user();
  if (!u) return `<section class="card"><h2>Sync</h2>
      ${Y.pendingInvite() ? '<p class="invite-note">You have been invited to a shared project. Create an account (or sign in) to join it.</p>' : '<p>Sign in to keep your Mac and iPhone in step and to share projects. Your tasks still work offline.</p>'}
      <form class="sync-form" data-act="sync-auth">
        <input name="email" type="email" autocomplete="username" placeholder="Email" aria-label="Email" required>
        <input name="password" type="password" autocomplete="current-password" placeholder="Password (8+ characters)" aria-label="Password" minlength="8" required>
        <div class="row"><button class="btn primary" name="mode" value="in">Sign in</button><button class="btn" name="mode" value="up">Create account</button></div>
      </form></section>`;
  const st = Y.getStatus();
  return `<section class="card"><h2>Sync</h2>
    <p>Signed in as <b>${esc(u.email)}</b>.</p>
    <label class="name-row">Your name <input data-act="my-name" value="${esc(Y.nameFor(u.email))}" placeholder="First name, e.g. Mike" maxlength="60" autocomplete="given-name" enterkeyhint="done"></label>
    <p class="muted small">People you share with see this name and can @mention you by your first name.</p>
    <p class="sync-status ${st.state}">${esc(syncText())}</p>
    <div class="row"><button class="btn" data-act="sync-now">Sync now</button><button class="btn" data-act="sync-signout">Sign out</button></div>
    <p class="muted small">Share a project from its ••• menu, or right-click it in the sidebar (long-press on iPhone). People you invite see only that project.</p></section>`;
}
// ---------- Notifications (Web Push): shared-list alerts ----------
const pushOk = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
let pushState = null, pushLoading = false;   // { sub: PushSubscription|null }
const pushPrefs = () => Object.assign({ added: true, completed: true, moved: true, mentions: true }, JSON.parse(localStorage.getItem('daybook.pushPrefs') || '{}'));
async function loadPush() {
  if (pushLoading) return; pushLoading = true;
  try { const reg = await navigator.serviceWorker.ready; pushState = { sub: await reg.pushManager.getSubscription() }; }
  catch { pushState = { sub: null }; }
  pushLoading = false;
  if (state.route.name === 'settings' && !typingInMain()) renderMain();
}
function notifyCard() {
  if (!Y.configured() || !Y.user()) return '';
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const ios = /iPhone|iPad/.test(navigator.userAgent);
  let body;
  if (!pushOk()) body = ios && !standalone
    ? '<p>On iPhone and iPad, notifications work in the Home Screen app: open Daybook from its icon (Share › Add to Home Screen first), then turn them on here.</p>'
    : '<p class="muted">This browser can’t show notifications.</p>';
  else if (!pushState) { loadPush(); body = '<p class="muted small">Checking…</p>'; }
  else if (!pushState.sub) body = `<p>Get a notification on this device when someone adds, completes or moves a to-do in a shared project.</p>
      ${Notification.permission === 'denied' ? '<p class="muted small">Notifications are blocked for Daybook. Turn them on in your device’s Settings › Notifications, then try again.</p>' : ''}
      <div class="row"><button class="btn primary" data-act="push-on">Turn on notifications</button></div>`;
  else { const pp = pushPrefs(); body = `<p>Notifications are on for this device. Tell me when someone, in a shared project:</p>
      ${[['added', 'adds a to-do'], ['completed', 'completes a to-do'], ['moved', 'moves a to-do'], ['mentions', '@mentions me, assigns me a to-do, is waiting on me or nudges me']].map(([k, l]) => `<label class="chk"><input type="checkbox" data-act="push-pref" data-k="${k}"${pp[k] ? ' checked' : ''}> ${l}</label>`).join('')}
      <div class="row"><button class="btn" data-act="push-test">Send a test</button><button class="btn" data-act="push-off">Turn off</button></div>`; }
  return `<section class="card"><h2>Notifications</h2>${body}</section>`;
}
function b64uToBytes(s) { const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)); return Uint8Array.from(b, c => c.charCodeAt(0)); }
async function pushOn(btn) {
  if (btn) { btn.disabled = true; btn.textContent = 'Turning on…'; }
  try {
    if (await Notification.requestPermission() !== 'granted') { toast('Notifications were not allowed'); return; }
    const reg = await navigator.serviceWorker.ready;
    const { key } = await Y.pushApi('push_key');
    const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64uToBytes(key) });
    const j = sub.toJSON();
    await Y.pushApi('push_sub', { endpoint: j.endpoint, keys: j.keys, prefs: pushPrefs(), label: /iPhone|iPad/.test(navigator.userAgent) ? 'iPhone/iPad' : /Mac/.test(navigator.userAgent) ? 'Mac' : 'Browser' });
    pushState = { sub }; toast('Notifications are on');
  } catch (err) { toast('Couldn’t turn on notifications: ' + err.message); }
  finally { if (state.route.name === 'settings') renderMain(); }
}
async function pushOff() {
  const sub = pushState?.sub; if (!sub) return;
  try { await Y.pushApi('push_unsub', { endpoint: sub.endpoint }); } catch {}
  await sub.unsubscribe().catch(() => {});
  pushState = { sub: null }; renderMain(); toast('Notifications are off on this device');
}

// ---------- Organize: a few quick questions (see js/organize.js) ----------
let orgList = [], orgPicked = new Set();
function organizePanel() {
  if (!state.orgOpen) return '';
  orgList = [...A.orgQuestions(), ...O.questions()];
  const q = orgList[0];
  if (!q) return `<section class="org card"><p>All set. Nothing needs a decision right now.</p><div class="row">${A.orgButton()}<button class="btn-small" data-act="organize">Close</button></div></section>`;
  const head = `<div class="org-head"><span class="muted small">Organize · ${orgList.length} question${orgList.length > 1 ? 's' : ''} left${q.key.startsWith('ai:') ? ' · AI idea' : ''}</span><span class="org-hb">${q.key.startsWith('ai:') ? '' : A.orgButton()}<button class="icon-btn" data-act="organize" aria-label="Close Organize">${I.x}</button></span></div>`;
  if (q.kind === 'pick') {
    return `<section class="org card">${head}<p class="org-q">${esc(q.q)}</p>
      ${q.tasks.map(t => `<label class="org-pick"><input type="checkbox" data-org-pick="${t.id}"${orgPicked.has(t.id) ? ' checked' : ''}> ${esc(t.title || 'New To-Do')}</label>`).join('')}
      <div class="row"><button class="btn-small primary" data-act="org-pick-done">Put them first</button><button class="btn-small ghost" data-act="org-skip">Skip</button></div></section>`;
  }
  return `<section class="org card">${head}<p class="org-t"><b>${esc(q.task.title || 'New To-Do')}</b></p><p class="org-q">${esc(q.q)}</p>
    <div class="row">${q.options.map(([l], i) => `<button class="btn-small${i === 0 ? ' primary' : ''}" data-act="org-ans" data-i="${i}">${esc(l)}</button>`).join('')}<button class="btn-small ghost" data-act="org-skip">Skip</button></div></section>`;
}

// ---------- Connect an assistant (Claude connector, Duet, Apple Shortcut) ----------
const MCP_URL = API_URL.replace(/api\/?$/, 'mcp');
let tokenCache = null, tokenLoading = false;
function assistantCard() {
  if (!Y.configured() || !Y.user()) { tokenCache = null; return ''; }
  if (!tokenCache) loadTokens();
  const rows = (tokenCache || []).map(t => `<div class="tok-row"><span><b>${esc(t.label)}</b>${t.current ? ' (this device)' : ''}<br><span class="muted small">Last used ${esc(t.lastUsed ? t.lastUsed.slice(0, 10) : 'never')}</span></span>
      ${t.current ? '' : `<button class="btn-small" data-act="tok-revoke" data-id="${esc(t.id)}" data-label="${esc(t.label)}">Disconnect</button>`}</div>`).join('');
  return `<section class="card">
    <h2>Connect an assistant</h2>
    <p>Let Claude (and Duet) read, add, complete and reschedule your to-dos and notes. In Claude, add a custom connector with this address, then sign in with your Daybook email and password:</p>
    <div class="row"><input readonly value="${esc(MCP_URL)}" aria-label="Connector address"><button class="btn" data-act="copy" data-text="${esc(MCP_URL)}">Copy</button></div>
    <p>For an Apple Shortcut or another app, make a personal token:</p>
    <div class="row"><button class="btn" data-act="tok-new">New token</button></div>
    <p class="muted small">In Claude, the <b>+</b> menu › Daybook has two ready prompts: <b>Morning brief</b> (what's due, late and waiting, plus a top 3) and <b>Ramble to to-dos</b> (type or dictate everything on your mind, in English or Portuguese, and Claude turns it into to-dos after you say yes).</p>
    <h3 class="small">Siri and Reminders</h3>
    <p>Say “Hey Siri, Add to Daybook”, or let anything you tell Siri to “remind me” move into your Inbox. Typed dates and #tags work, like “Call Pedro friday #church” or “Pagar luz amanhã”.</p>
    <div class="row"><button class="btn" data-act="siri-setup">Set up Siri</button></div>
    <p class="muted small">Or, while Daybook is open in that browser, open <code>${esc(location.origin + location.pathname)}#/add?t=Your%20to-do</code>.</p>
    <h3 class="small">Devices, assistants and tokens</h3>
    ${tokenCache ? rows : '<p class="muted small">Loading…</p>'}
  </section>`;
}
// ---------- Email to Inbox: forward an email to a mailbox, it becomes a to-do ----------
let mailCache = null, mailLoading = false;
function mailCard() {
  if (!feat('emailIn') || !Y.configured() || !Y.user()) { if (!Y.user()) mailCache = null; return ''; }
  if (!mailCache) { loadMail(); return ''; }
  const M = mailCache, me = esc(Y.user().email);
  if (M.address && !M.editing) return `<section class="card">
    <h2>Email to Inbox</h2>
    <p>Send or forward an email to <b>${esc(M.address)}</b> from <b>${me}</b>. The subject becomes a to-do in your Inbox and the message goes in its notes, usually within a minute.</p>
    <div class="row"><button type="button" class="btn" data-act="copy" data-text="${esc(M.address)}">Copy address</button>${M.owner ? '<button type="button" class="btn" data-act="mail-edit">Change</button>' : ''}</div>
    ${M.msg ? `<p class="mail-status good" role="status">${esc(M.msg)}</p>` : ''}
    <p class="muted small">Only emails from a Daybook account's own address are accepted. Anything else is deleted.</p>
  </section>`;
  if (!M.owner) return '';
  return `<section class="card">
    <h2>Email to Inbox</h2>
    <p>Forward emails to a mailbox of your own and they land in your Inbox as to-dos.</p>
    <ol class="small">
      <li>In Hostinger, open <b>hPanel › Emails</b> for brazilministry.com and create a mailbox, for example <b>daybook@brazilministry.com</b>, with its own password.</li>
      <li>Enter that address and password here. Daybook checks it every minute.</li>
    </ol>
    <form data-act="mail-save">
      <div class="row"><input name="address" type="email" required placeholder="Mailbox address" value="${esc(M.address || 'daybook@brazilministry.com')}" aria-label="Mailbox address"></div>
      <div class="row"><input name="password" type="password" autocomplete="new-password" placeholder="${M.address ? 'Password (leave empty to keep it)' : 'Mailbox password'}" aria-label="Mailbox password"></div>
      <div class="row"><button class="btn">Save</button>${M.editing ? '<button type="button" class="btn" data-act="mail-cancel">Cancel</button>' : ''}</div>
      <p class="mail-status" role="status"></p>
    </form>
    <p class="muted small">The password is kept on your server only, so it can read that mailbox.</p>
  </section>`;
}
async function loadMail(body, btn) {
  if (mailLoading && !body) return; mailLoading = true;
  if (btn) { btn.disabled = true; btn.textContent = 'Checking…'; }
  try { mailCache = await Y.pushApi('mailin', body); if (body) { mailCache.msg = mailCache.address ? 'Saved. Email to Inbox is on.' : 'Email to Inbox is off.'; toast(mailCache.msg); } }
  catch (err) {
    if (btn) { btn.disabled = false; btn.textContent = 'Save'; }
    mailLoading = false;
    if (body) {   // keep the message on the card, a toast is too easy to miss
      toast(err.message);
      const st = btn?.closest('section')?.querySelector('.mail-status');
      if (st) { st.textContent = err.message.match(/fetch|network/i) ? 'No connection to the server. Try again when you are online.' : err.message; st.className = 'mail-status bad'; }
    }
    return;   // offline: don't re-render, or Settings would retry in a loop
  }
  mailLoading = false;
  if (state.route.name === 'settings' && !typingInMain()) renderMain();
}
// ---------- People: who may create an account (owner only) ----------
let peopleCache = null, peopleLoading = false, notOwner = false;
function peopleCard() {
  if (!Y.configured() || !Y.user()) { peopleCache = null; notOwner = false; return ''; }
  if (notOwner) return '';
  if (!peopleCache) { loadPeople(); return ''; }
  const P = peopleCache;
  return `<section class="card">
    <h2>People</h2>
    <p>Add someone's email so they can create their own Daybook account, without sharing a project first. They see only what you share with them.</p>
    <form class="row" data-act="people-add"><input name="email" type="email" placeholder="Their email" aria-label="Email to allow"><button class="btn">Allow</button></form>
    ${P.allowed.map(a => `<div class="tok-row"><span><b>${esc(a.email)}</b><br><span class="muted small">${a.joined ? 'Has an account' : 'Can sign up'}</span></span><button class="btn-small" data-act="people-remove" data-email="${esc(a.email)}">Remove</button></div>`).join('')}
    <label class="chk"><input type="checkbox" data-act="people-open"${P.open ? ' checked' : ''}> Allow anyone to sign up</label>
    <p class="muted small">Leave this off. Anyone who finds the link could make an account on your server (they still can't see your to-dos).</p>
  </section>`;
}
async function loadPeople(body) {
  if (peopleLoading && !body) return; peopleLoading = true;
  try { peopleCache = await Y.peopleAdmin(body); }
  catch (err) {
    if (/owner/i.test(err.message)) notOwner = true;
    else if (body) toast(err.message);
    else { peopleLoading = false; return; }   // offline: don't re-render, or Settings would retry in a loop
  }
  peopleLoading = false;
  if (state.route.name === 'settings' && !typingInMain()) renderMain();
}

async function loadTokens() {
  if (tokenLoading) return; tokenLoading = true;
  try { tokenCache = await Y.tokens(); } catch { tokenCache = []; }
  tokenLoading = false;
  if (state.route.name === 'settings' && !typingInMain()) renderMain();
}
async function newToken() {
  const r = await ask({ title: 'New token', extra: '<p class="muted">Name it after what will use it.</p>', fields: [{ name: 'name', placeholder: 'e.g. iPhone Shortcut' }], ok: 'Create' });
  if (!r) return;
  try {
    const tok = await Y.newToken(r.name || 'Shortcut');
    await ask({ title: 'Your token', info: true, ok: 'Done',
      extra: `<p>Copy it now. Daybook shows it only once. Anyone with it can change your to-dos, so keep it private.</p>
        <p><code class="tok">${esc(tok)}</code></p><p><button type="button" class="btn" data-act="copy" data-text="${esc(tok)}">Copy token</button></p>` });
    tokenCache = null; renderMain();
  } catch (err) { toast(err.message); }
}

// Siri / Reminders: make a token, then show the two Shortcuts step by step with everything filled in.
const CAPTURE_URL = API_URL + 'index.php?a=capture';
async function siriSetup(btn) {
  if (btn) { btn.disabled = true; btn.textContent = 'Making a token…'; }
  let tok;
  try { tok = await Y.newToken('Siri Shortcut'); }
  catch (err) { toast(err.message); return; }
  finally { if (btn) { btn.disabled = false; btn.textContent = 'Set up Siri'; } }
  tokenCache = null;
  const copy = (label, text) => `<div class="row"><input readonly value="${esc(text)}" aria-label="${esc(label)}"><button type="button" class="btn" data-act="copy" data-text="${esc(text)}">Copy</button></div>`;
  await ask({ title: 'Set up Siri', info: true, ok: 'Done', extra: `<div class="siri-steps">
    <p class="muted small">Do this on your iPhone, in the Shortcuts app. Keep this page open to copy from. Daybook shows the token only now; you can make a new one any time.</p>
    <h3>1. “Add to Daybook”</h3>
    <ol>
      <li>Shortcuts › <b>+</b>. Name it <b>Add to Daybook</b>.</li>
      <li>Add <b>Dictate Text</b> (or <b>Ask for Input</b> to type).</li>
      <li>Add <b>Get Contents of URL</b> with this address:${copy('Address', CAPTURE_URL)}</li>
      <li>Tap <b>›</b> to show more. Method <b>POST</b>. Under Headers add <b>Authorization</b> with this value:${copy('Authorization', 'Bearer ' + tok)}</li>
      <li>Request Body <b>JSON</b>: add a Text field <b>title</b> and pick <i>Dictated Text</i> as its value.</li>
      <li>Say “Hey Siri, Add to Daybook”, then the to-do.</li>
    </ol>
    <h3>2. Reminders into Daybook (optional)</h3>
    <ol>
      <li>New shortcut <b>Reminders to Daybook</b>. Add <b>Find Reminders</b> where <i>Is Not Completed</i>.</li>
      <li>Add <b>Repeat with Each</b>. Inside it, copy the same <b>Get Contents of URL</b> action, with <b>title</b> = <i>Repeat Item › Title</i> and <b>notes</b> = <i>Repeat Item › Notes</i>.</li>
      <li>Still inside, add <b>Remove Reminders</b> with <i>Repeat Item</i>.</li>
      <li>Automation tab › <b>+</b> › <b>App</b> › Reminders › <i>Is Closed</i> › <b>Run Immediately</b> › this shortcut.</li>
    </ol>
    <p class="muted small">Now “Hey Siri, remind me to call Pedro tomorrow” lands in your Inbox the next time you close Reminders.</p>
  </div>` });
  if (state.route.name === 'settings') renderMain();
}

async function syncAuth(form, mode) {
  const email = form.email.value, password = form.password.value;
  if (!email || password.length < 8) { toast('Enter your email and a password of 8+ characters'); return; }
  try {
    if (mode === 'up') {
      const r = await Y.signUp(email, password);
      if (r === 'confirm-email') { await ask({ title: 'Check your email', extra: `<p>We sent a link to <b>${esc(email)}</b>. Open it on this device to finish, then you are signed in.</p>`, ok: 'OK', info: true }); return; }
    } else await Y.signIn(email, password);
    await afterSignIn();
  } catch (err) { toast(err.message); }
}
async function joinPending() {
  const code = Y.pendingInvite(); if (!code || !Y.user()) return;
  try { const d = await Y.join(code); toast(`You joined "${d.title || 'a shared project'}"`); if (d.project) go('#/project/' + d.project); }
  catch (err) { Y.setPendingInvite(''); toast(err.message); }
}
async function afterSignIn() {
  render();
  if (Y.pendingInvite()) { if (await Y.needsFirstSync()) await Y.firstSync({ removeSamples: true }); return joinPending(); }
  if (!(await Y.needsFirstSync())) { Y.syncNow(); return; }
  const n = S.count();
  const hasSamples = S.list('project', p => p.title === 'Welcome to Daybook' && p.id[14] !== '5').length > 0;
  const r = await ask({ title: 'Turn on sync for this device',
    extra: `<p>This device has <b>${n}</b> item${n === 1 ? '' : 's'}. They will be uploaded and merged with what is already in your account. Nothing is deleted.</p>
      <p class="muted">To be safe, export a backup first. <button type="button" class="btn-small" data-act="export">Export backup</button></p>
      ${hasSamples ? '<label class="chk"><input type="checkbox" name="samples" value="1" checked> Remove the sample to-dos Daybook added on first launch</label>' : ''}`,
    ok: 'Upload and sync' });
  if (!r) { await Y.signOut(); render(); toast('Sync not turned on. You are signed out.'); return; }
  const removeSamples = !!$('#prompt input[name="samples"]')?.checked;
  toast('Syncing…');
  await Y.firstSync({ removeSamples });
  const st = Y.getStatus();
  toast(st.state === 'ok' ? 'Sync is on' : syncText());
}
async function sendInviteLink(p) {
  let url;
  try { url = await Y.inviteLink(p.id); } catch (err) { toast(err.message); return; }
  const canShare = !!navigator.share;
  const r = await ask({ title: 'Invite link', info: false, ok: 'Close',
    extra: `<p class="muted">Anyone with this link can join "${esc(p.title || 'this project')}" for the next 30 days.</p><p><code class="tok">${esc(url)}</code></p>`,
    fields: [{ type: 'choice', options: [...(canShare ? [{ value: 'share', label: 'Share…', primary: true }] : []), { value: 'copy', label: 'Copy link', primary: !canShare }] }] });
  if (!r) return;
  const text = `Join "${p.title || 'my project'}" in Daybook`;
  if (r.value === 'share') { try { await navigator.share({ title: text, text, url }); } catch (err) { if (err.name !== 'AbortError') copyText(url); } }
  else copyText(url);
}
function copyText(t) { navigator.clipboard.writeText(t).then(() => toast('Link copied'), () => toast('Could not copy')); }

async function shareProject(p) {
  if (!Y.configured() || !Y.user()) { await ask({ title: 'Share project', extra: '<p>Sign in under Settings › Sync first. Then you can invite someone by email.</p>', ok: 'OK', info: true }); return; }
  let list = [];
  try { list = await Y.members(p.id); } catch (err) { toast(err.message); return; }
  const r = await ask({ title: `Share "${p.title || 'New Project'}"`,
    extra: `<div class="pr-choice stack"><button value="link" class="btn primary">Send an invite link…</button></div>
      <p class="muted">Share a link by AirDrop, WhatsApp, Messages or email, or invite an email address below. They see only this project and its to-dos.</p>
      ${list.length ? `<div class="pr-choice stack">${list.map(m => `<button value="rm:${esc(m.email)}" class="btn">${esc(m.email)} · Remove</button>`).join('')}</div>` : ''}`,
    fields: [{ name: 'email', placeholder: 'Email to invite' }], ok: 'Invite' });
  if (!r) return;
  try {
    if (r.value === 'link') return sendInviteLink(p);
    if (r.value.startsWith('rm:')) { await Y.unshare(p.id, r.value.slice(3)); toast('Removed'); return shareProject(p); }
    const email = (r.email || '').trim();
    if (!/^\S+@\S+\.\S+$/.test(email)) { toast('Enter an email address'); return; }
    await Y.share(p.id, email);
    toast(`Shared with ${email}`);
  } catch (err) { toast(/row-level security/i.test(err.message) ? 'Only the person who made this project can share it' : err.message); }
}

function syncLine() {
  const off = !navigator.onLine;
  if (!Y.configured() || !Y.user()) return off ? `<div id="sync-line" class="sync-line offline" role="status"><i></i>Offline</div>` : '';
  const st = Y.getStatus(), n = S.dirtyRecords().length;
  const [cls, text] = off || st.state === 'offline' ? ['offline', `Offline${n ? ` · ${n} change${n > 1 ? 's' : ''} waiting` : ' · saved on this device'}`]
    : st.state === 'syncing' ? ['syncing', 'Syncing…'] : st.state === 'error' ? ['error', 'Sync problem · tap for details']
    : st.state === 'ok' ? ['ok', `Synced ${ago(st.at)}`] : ['', 'Not synced yet'];
  return `<a href="#/settings" id="sync-line" class="sync-line ${cls}" role="status" title="${esc(syncText())}"><i></i>${esc(text)}</a>`;
}
function sideFoot() {
  const notes = state.mode === 'notes', jr = state.mode === 'journal';
  return `<div class="flex"></div>${syncLine()}<div class="nav-foot">
    ${jr ? `<button class="btn-ghost" data-jact="new" title="New entry (N)">${I.plus}<span>New Entry</span></button>` : `<button class="btn-ghost" data-act="${notes ? 'new-note' : 'new-list'}" title="${notes ? 'New note (N)' : 'New project or area (Shift+N)'}">${I.plus}<span>${notes ? 'New Note' : 'New List'}</span></button>`}
    <button class="btn-ghost icon-only kbd-hint" data-act="shortcuts" aria-label="Keyboard shortcuts" title="Keyboard shortcuts (?)">?</button>
    ${feat('timer') ? '' : '<!--'}<button class="btn-ghost icon-only timer-btn${state.mode === 'timer' ? ' on' : ''}" id="timer-tab" data-act="mode" data-mode="timer" aria-label="Focus timer" title="Focus timer (F)">${F.tabLabel()}</button>${feat('timer') ? '' : '-->'}
  </div>`;
}

function pie(p, size = 18) {
  const all = S.list('task', t => t.projectId === p.id);
  const done = all.filter(t => t.status !== 'open').length;
  const f = p.status !== 'open' ? 1 : all.length ? done / all.length : 0;
  const c = p.color || '#2f6fe4', r = 7.5, a = f * 2 * Math.PI;
  const x = 12 + r * Math.sin(a), y = 12 - r * Math.cos(a);
  const wedge = f >= 1 ? `<circle cx="12" cy="12" r="${r}" fill="${c}"/>` : f > 0 ? `<path d="M12 12V${12 - r}A${r} ${r} 0 ${f > .5 ? 1 : 0} 1 ${x.toFixed(2)} ${y.toFixed(2)}z" fill="${c}"/>` : '';
  return `<svg class="pie" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="none" stroke="${c}" stroke-width="2.2"/>${wedge}</svg>`;
}

// Notes show as text with clickable links; click anywhere else to edit.
// Groups: 1-2 [label](link), 3 a bare link (web or an app's own link like shortcuts://…), 4 a Finder path.
const SAFE_URL = String.raw`(?!(?:javascript|data|vbscript|blob|file):)(?:[a-z][a-z0-9+.-]{1,30}:\/\/[^\s<)]+|(?:mailto|tel|sms):[^\s<)]+)`;
const LINK_RE = new RegExp(String.raw`\[([^\]\n]+)\]\((${SAFE_URL})\)|((?<![a-z0-9+.-])(?!(?:javascript|data|vbscript|blob|file):)[a-z][a-z0-9+.-]{1,30}:\/\/[^\s<]+[^\s<.,;:!?)\]'"])|(file:\/\/[^\n]+|(?:^|(?<=\s))(?:~|\/Users|\/Volumes)\/[^\n]+)`, 'gi');
// How a bare link reads: a Shortcut link shows its name; other app links show as "Open <app>".
function linkLabel(u) {
  const sc = u.match(/^shortcuts:\/\/(?:x-callback-url\/)?run-shortcut\?name=([^&]+)/i);
  if (sc) { try { return '▶ ' + decodeURIComponent(sc[1].replace(/\+/g, ' ')); } catch { return u; } }
  return u;
}
const isWeb = u => /^https?:/i.test(u);
// People you can be waiting on: the project's people if it is shared, else everyone you share with.
function waitPool(t) {
  const me = Team.me();
  return (Team.shared(t.projectId) ? Team.people(t.projectId) : Y.knownPeople()).filter(e => e && e !== me);
}
const waitWho = (w, dflt) => w.email ? `${Team.avatar(w.email, esc)}${esc(Team.plainName(w.email))}` : `${I.waiting}${esc(w.who || dflt)}`;
// Comment text with @Name in bold accent for people in the project.
function mentionFmt(pid) {
  const names = [...Team.people(pid).map(Team.plainName)];
  return text => names.reduce((h, n) => h.replace(new RegExp(`(^|[^\\p{L}\\p{N}_])@(${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})(?![\\p{L}\\p{N}_])`, 'giu'), '$1<span class="mention">@$2</span>'), esc(text));
}
// The @ picker under the comment box.
function mentionQuery(el) {
  const m = el.value.slice(0, el.selectionStart).match(/(^|\s)@([\p{L}\p{N}_.-]*)$/u);
  return m ? m[2] : null;
}
function updateMentionPop(el) {
  const pop = el.parentElement.querySelector('.mention-pop'); if (!pop) return;
  const t = S.get(state.openTask); const q = t ? mentionQuery(el) : null;
  const hits = q === null ? [] : Team.mentionable(t.projectId).filter(e => Team.plainName(e).toLowerCase().startsWith(q.toLowerCase()) || e.toLowerCase().startsWith(q.toLowerCase()));
  pop.hidden = !hits.length;
  pop.innerHTML = hits.map((e, i) => `<button type="button" class="mention-opt${i ? '' : ' on'}" data-act="mention-pick" data-email="${esc(e)}">${Team.avatar(e, esc)}<b>${esc(Team.plainName(e))}</b> <span class="muted small">${esc(e)}</span></button>`).join('');
}
function pickMention(el, email) {
  const pos = el.selectionStart, before = el.value.slice(0, pos).replace(/@[\p{L}\p{N}_.-]*$/u, '@' + Team.plainName(email) + ' ');
  el.value = before + el.value.slice(pos); el.focus(); el.setSelectionRange(before.length, before.length);
  updateMentionPop(el);
}
function linkify(text, fmt = esc) {
  let out = '', last = 0;
  const a = (href, label) => `<a href="${esc(href)}"${isWeb(href) ? ' target="_blank" rel="noopener"' : ' class="app-link"'}>${esc(label)}</a>`;
  for (const m of text.matchAll(LINK_RE)) {
    out += fmt(text.slice(last, m.index));
    if (m[2]) out += a(m[2], m[1]);
    else if (m[3]) out += a(m[3], linkLabel(m[3]));
    else out += `<a href="#" class="file-link" data-path="${esc(m[4].trim())}" title="Copy this path for Finder">${I.folder}${esc(m[4].trim())}</a>`;
    last = m.index + m[0].length;
  }
  return out + fmt(text.slice(last));
}
function filePath(raw) {
  let p = raw.replace(/^file:\/\//, '');
  try { p = decodeURI(p); } catch {}
  return p.replace(/\\ /g, ' ').replace(/\\(?=\S)/g, ' ').trim();
}
function notesBlock(field, text) {
  return text && text.trim()
    ? `<div class="notes-view md" data-edit-notes="${field}" tabindex="0" role="button" aria-label="Edit notes">${N.markdown(text, { esc, linkify }).replaceAll('data-act="md-check"', `data-act="md-check-${field}"`)}</div>`
    : `<button class="notes-empty" data-edit-notes="${field}">Notes</button>`;
}
function editNotes(el) {
  const field = el.dataset.editNotes;
  const cur = field === 'pnotes' ? S.get(state.route.id).notes : S.get(state.openTask).notes;
  const ta = document.createElement('textarea');
  ta.className = field === 'pnotes' ? 'p-notes' : 'sh-notes';
  if (field === 'pnotes') ta.dataset.field = 'pnotes'; else ta.dataset.f = 'notes';
  ta.placeholder = 'Notes'; ta.value = cur;
  el.replaceWith(ta); autoGrow(ta); ta.focus();
  ta.addEventListener('blur', () => { if (field !== 'pnotes') setTimeout(() => { if (state.openTask && !document.activeElement?.closest('.sh-notes')) renderSheet(); }, 0); }, { once: true });
}

function projCount(p) { return S.list('task', t => t.projectId === p.id && t.status === 'open').length || ''; }

// ---------- Today: the day's calendar events and the time planned ----------
const allTasksOf = v => v.groups.flatMap(g => g.tasks);
const fmtMins = m => m < 60 ? `${m}m` : `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ''}`;
function todayTop(tasks) {
  let h = '';
  if (state.dayPanel) h += dayPanel();
  if (feat('todayGoals')) h += Gl.todayStrip();
  if (feat('goals')) h += goalsBlock();
  if (feat('estimates')) {
    const open = tasks.filter(t => t.status === 'open'), mins = open.reduce((s, t) => s + (t.estimate || 0), 0), n = open.filter(t => t.estimate).length;
    if (mins) h += `<p class="planned">${I.hourglass}<b>${fmtMins(mins)} planned</b>${n < open.length ? ` <span class="muted">· ${open.length - n} without an estimate</span>` : ''}</p>`;
  }
  if (feat('todayEvents')) {
    const evs = Cal.eventsOn(T());
    if (evs.length) h += `<section class="group appts"><h2 class="g-head">Appointments</h2>${evs.map(e => {
      const len = e.at && e.endAt ? Math.round((e.endAt - e.at) / 60000) : 0;
      const sub = [e.cal, len ? fmtMins(len) : !e.at ? 'All day' : ''].filter(Boolean).map(esc).join(' · ');
      return `<a class="appt" href="#/calendar" style="--ev:${esc(e.color || '#8e8e93')}"><span class="appt-ic">${I.calPlain}</span><span class="appt-body"><span class="appt-title">${esc(e.title)}</span>${sub ? `<span class="appt-sub">${sub}</span>` : ''}</span><span class="appt-time">${e.at ? esc(e.time) : ''}</span></a>`;
    }).join('')}</section>`;
  }
  return h;
}
// ---------- three goals for the week (`goal` records, week = that week's Monday) ----------
const weekOf = d => { const x = D(d); return S.addDays(d, -((x.getDay() + 6) % 7)); };
const goalsNow = () => S.list('goal', g => g.week === weekOf(T()) && g.kind !== 'year' && g.kind !== 'review');
function goalsBlock() {
  const gs = goalsNow();
  const yg = true, prev = yg && Gl.previewDue() ? `<a class="btn-small" href="#/goals/week">Weekly preview</a>` : '';
  if (!gs.length) return `<div class="goals-empty-row"><button class="goals-empty" data-act="goals-edit">${I.target}Set up to 3 goals for this week</button>${prev}</div>`;
  return `<div class="goals"><div class="goals-head">${I.target}<span>This week</span>${prev}${yg ? `<a class="btn-small" href="#/goals">Goals</a>` : ''}<button class="btn-small" data-act="goals-edit">Edit</button></div>
    ${gs.map(g => `<button class="goal${g.done ? ' done' : ''}" data-act="goal-toggle" data-id="${g.id}"><span class="cb small${g.done ? ' on' : ''}">${I.check}</span><span>${esc(g.title)}${yg ? Gl.goalTag(g.goalId) : ''}</span></button>`).join('')}</div>`;
}
async function editGoals() {
  const gs = goalsNow();
  const r = await ask({ title: 'Goals for this week', ok: 'Save', extra: '<p class="muted small">Up to three things that would make this week a good one.</p>',
    fields: [0, 1, 2].map(i => ({ name: 'g' + i, placeholder: `Goal ${i + 1}`, value: gs[i]?.title || '' })) });
  if (!r) return;
  [0, 1, 2].forEach(i => {
    const v = (r['g' + i] || '').trim(), g = gs[i];
    if (g && !v) S.remove(g.id);
    else if (g && v !== g.title) S.update(g.id, { title: v });
    else if (!g && v) S.create('goal', { kind: 'week', title: v, week: weekOf(T()), done: false, order: i + 1 });
  });
}
// ---------- Plan my day (morning) and Shut down (evening): a short routine on Today ----------
const dayLog = () => { try { return JSON.parse(localStorage.getItem('daybook.daylog') || '{}'); } catch { return {}; } };
const setDayLog = k => localStorage.setItem('daybook.daylog', JSON.stringify({ ...dayLog(), [k]: T() }));
function dayButton() {
  if (!feat('planDay')) return '';
  const hr = new Date().getHours(), log = dayLog();
  if (hr < 15 && log.plan !== T()) return `<button class="btn-small org-btn" data-act="day-panel" data-v="plan">Plan my day</button>`;
  if (hr >= 15 && log.shut !== T()) return `<button class="btn-small org-btn" data-act="day-panel" data-v="shut">Shut down</button>`;
  return '';
}
function dayPanel() {
  const t0 = T(), today = openTasks(t => inToday(t) && projectActive(t));
  const row = (t, btns) => `<div class="dp-row"><span class="dp-t">${esc(t.title || 'New To-Do')}${t.estimate && feat('estimates') ? ` <span class="muted small">${fmtMins(t.estimate)}</span>` : ''}</span><span class="dp-b">${btns}</span></div>`;
  const b = (id, v, l) => `<button class="btn-small" data-act="dp-move" data-id="${id}" data-v="${v}">${l}</button>`;
  let h = `<section class="org card day-panel"><div class="org-head"><b>${state.dayPanel === 'plan' ? 'Plan my day' : 'Shut down'}</b><button class="icon-btn" data-act="day-panel" data-v="" aria-label="Close">${I.x}</button></div>`;
  if (state.dayPanel === 'plan') {
    const late = today.filter(t => isDated(t) && t.when < t0);
    if (late.length) h += `<h3 class="dp-h">Left from before</h3>${late.map(t => row(t, b(t.id, 'today', 'Today') + b(t.id, 'tomorrow', 'Tomorrow') + b(t.id, 'someday', 'Someday'))).join('')}`;
    const cand = openTasks(t => !inToday(t) && !blocker(t) && projectActive(t) && ((isDated(t) && t.when <= S.addDays(t0, 3)) || (t.deadline && t.deadline <= S.addDays(t0, 7)) || inInbox(t))).slice(0, 8);
    if (cand.length) h += `<h3 class="dp-h">Add to today?</h3>${cand.map(t => row(t, b(t.id, 'today', '+ Today'))).join('')}`;
    if (feat('estimates')) {
      const noEst = today.filter(t => !t.estimate).slice(0, 6);
      if (noEst.length) h += `<h3 class="dp-h">How long will these take?</h3>${noEst.map(t => row(t, [15, 30, 60, 120].map(m => `<button class="btn-small" data-act="dp-est" data-id="${t.id}" data-v="${m}">${fmtMins(m)}</button>`).join(''))).join('')}`;
      const mins = today.reduce((s, t) => s + (t.estimate || 0), 0), cap = (prefs.dayHours || 6) * 60;
      h += `<p class="dp-sum">${fmtMins(mins)} planned of <select data-act="day-hours" aria-label="Hours you have today">${[2, 3, 4, 5, 6, 7, 8, 9, 10].map(x => `<option value="${x}"${x * 60 === cap ? ' selected' : ''}>${x}h</option>`).join('')}</select> you have today.${mins > cap ? ' <b class="dp-over">That’s more than you have: move something to tomorrow?</b>' : ''}</p>`;
    }
    h += `<div class="row"><button class="btn primary" data-act="day-done" data-v="plan">Done planning</button></div>`;
  } else {
    const doneToday = S.list('task', t => t.status === 'done' && t.completedAt && S.iso(new Date(t.completedAt)) === t0).length;
    h += `<p>${doneToday ? `You finished <b>${doneToday}</b> to-do${doneToday > 1 ? 's' : ''} today.` : 'Nothing checked off today, and that’s all right.'}</p>`;
    if (today.length) h += `<h3 class="dp-h">Still open on Today</h3>${today.map(t => row(t, b(t.id, 'tomorrow', 'Tomorrow') + b(t.id, 'someday', 'Someday'))).join('')}`;
    const tm = S.addDays(t0, 1), nTm = openTasks(t => isDated(t) && t.when === tm).length, evTm = feat('todayEvents') ? Cal.eventsOn(tm).length : 0;
    h += `<p class="muted small">Tomorrow so far: ${nTm} to-do${nTm === 1 ? '' : 's'}${evTm ? `, ${evTm} event${evTm === 1 ? '' : 's'}` : ''}.</p>`;
    h += `<div class="row"><button class="btn primary" data-act="day-done" data-v="shut">Close the day</button></div>`;
  }
  return h + '</section>';
}
// ---------- phone numbers, emails and addresses in notes: Call, Email, Map ----------
const RE_MAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;
const RE_TEL = /(?:\+\d{1,3}[\s.-]?)?(?:\(?\d{2,3}\)?[\s.-]?)?\d{3,5}[\s.-]?\d{4}\b/g;
const RE_ADDR = /^(?:\s*(?:address|endereço|endereco|local|📍)\s*:?\s*)(.+)$|^(\d+\s+.+\b(?:st|street|ave|avenue|rd|road|dr|drive|ln|lane|blvd|way|ct|court|hwy)\b.*|(?:rua|r\.|av\.|avenida|travessa|alameda|estrada|rodovia)\s+.+)$/gim;
function contactActions(text) {
  if (!feat('contacts') || !text) return '';
  const plain = text.replace(/[a-z][a-z0-9+.-]*:\/\/\S+/gi, ' ');
  const out = [], seen = new Set();
  const add = (k, href, label, icon) => { if (seen.has(k) || out.length >= 8) return; seen.add(k); out.push(`<a class="cact" href="${esc(href)}"${isWeb(href) ? ' target="_blank" rel="noopener"' : ''}>${icon}${esc(label)}</a>`); };
  // App links (shortcuts://…, nudge://…) get a button too, since the Mac shows notes as plain text while editing.
  for (const m of text.matchAll(LINK_RE)) { const u = m[2] || m[3]; if (u && !isWeb(u) && !/^(mailto|tel|sms):/i.test(u)) add('l' + u, u, m[2] ? m[1] : linkLabel(u).replace(/^▶ /, ''), I.open); }
  const phone = matchMedia('(pointer: coarse)').matches;
  for (const m of plain.matchAll(RE_TEL)) {
    const raw = m[0].trim(), digits = raw.replace(/[^\d+]/g, ''), n = digits.replace('+', '');
    if (n.length < 8) continue;
    // Brazil: +55, or a local number with area code (10–11 digits). Those get WhatsApp and WhatsApp Business, no Call.
    const intl = digits.startsWith('+') ? n : n.length === 10 || n.length === 11 ? '55' + n : n;
    const br = intl.startsWith('55') && (intl.length === 12 || intl.length === 13);
    if (!br) add('t' + digits, 'tel:' + digits, 'Call ' + raw, I.phone);
    if (intl.length >= 10) {
      add('w' + intl, phone ? `whatsapp://send?phone=${intl}` : `https://wa.me/${intl}`, br ? 'WhatsApp ' + raw : 'WhatsApp', I.chat);
      if (br && phone) add('b' + intl, `whatsapp-business://send?phone=${intl}`, 'Business', I.chat);
    }
  }
  for (const m of plain.matchAll(RE_MAIL)) add('m' + m[0].toLowerCase(), 'mailto:' + m[0], 'Email ' + m[0], I.mail);
  for (const m of plain.matchAll(RE_ADDR)) { const addr = (m[1] || m[2] || '').trim().replace(/[*_#>]/g, ''); if (addr.length > 5) add('a' + addr, 'https://maps.apple.com/?q=' + encodeURIComponent(addr), 'Map', I.pin); }
  return out.length ? `<div class="cacts">${out.join('')}</div>` : '';
}
// ---------- "moved 3×": count how often a to-do's date is pushed later ----------
S.onLocalChange((r, keys) => {
  if (r.type !== 'task' || !keys.includes('when') || keys.includes('lastWhen')) return;
  const was = r.lastWhen, now = r.when, dated = d => d && d !== 'someday';
  const patch = { lastWhen: dated(now) ? now : (r.lastWhen || null) };
  // counts only when something due by tomorrow is pushed later (not when a far-off plan is rearranged)
  if (dated(was) && was <= S.addDays(T(), 1) && (now === 'someday' || (dated(now) && now > was))) patch.moves = (r.moves || 0) + 1;
  S.update(r.id, patch);
});
function taskRow(t, ctx) {
  const done = t.status !== 'open';
  const p = projectOf(t);
  const meta = [];
  if (ctx !== 'project' && p) meta.push(`<span class="m-proj">${esc(p.title)}</span>`);
  { const b = blocker(t); if (b && !done) meta.push(`<span class="chip chip-block" title="Waits until this is done">${I.lock}After “${esc(b.title || 'New To-Do')}”</span>`); }
  if (t.waitingOn) meta.push(`<span class="chip chip-wait">${waitWho(t.waitingOn, 'Someone')} · ${sinceText(t.waitingOn.since || T())}</span>`);
  if (ctx !== 'today' && ctx !== 'week' && ctx !== 'upcoming' && isDated(t)) meta.push(`<span class="chip chip-date${t.when < T() ? ' late' : ''}">${t.when <= T() ? I.today : ''}${esc(fmtDate(t.when))}</span>`);
  if (t.deadline) meta.push(`<span class="chip chip-dl${t.deadline <= T() ? ' late' : ''}">${I.flag}${esc(fmtDate(t.deadline))}</span>`);
  for (const id of t.tagIds) { const tg = S.get(id); if (tg) meta.push(`<span class="chip chip-tag">${esc(tg.title)}</span>`); }
  if (t.goalId && ctx !== 'goal') { const g = S.get(t.goalId); if (g) meta.push(`<span class="chip chip-goal" title="Goal">${I.target}${esc(g.title || 'Goal')}</span>`); }
  if (t.quad && feat('matrix') && ctx !== 'matrix' && !done) meta.push(`<span class="chip chip-quad q${t.quad}" title="Matrix">${esc(Mx.quadName(t.quad))}</span>`);
  if (t.repeat) meta.push(`<span class="m-icon" title="${esc(repeatText(t.repeat))}">${I.repeat}</span>`);
  if (t.evening && ctx !== 'today' && inToday(t)) meta.push(`<span class="m-icon">${I.moon}</span>`);
  if (t.checklist.length) meta.push(`<span class="m-icon">${I.list}${t.checklist.filter(c => c.done).length}/${t.checklist.length}</span>`);
  if (t.notes) meta.push(`<span class="m-icon" aria-label="Has notes">${I.note}</span>`);
  if (attCount(t.id)) meta.push(`<span class="m-icon" aria-label="Has attachments">${I.clip}</span>`);
  if (t.focusMin) meta.push(`<span class="m-icon" title="Focus time">${I.timer}${F.fmtFocus(t.focusMin)}</span>`);
  const today = ctx === 'today' && !done, tTime = today ? (feat('timeblock') && t.blockAt) || t.remindTime || null : null;
  if (t.blockAt && feat('timeblock') && !done && isDated(t) && !today) meta.push(`<span class="m-icon m-block" title="Time block">${I.timer}${esc(fmtTime(t.blockAt))}</span>`);
  if (t.estimate && feat('estimates') && !done) meta.push(`<span class="m-icon" title="Time estimate">${I.hourglass}${fmtMins(t.estimate)}</span>`);
  if ((t.moves || 0) >= 3 && feat('moved') && !done) meta.push(`<span class="chip chip-moved" title="Pushed to a later day ${t.moves} times">Moved ${t.moves}×</span>`);
  if (t.remindTime && isDated(t) && t.status === 'open' && tTime !== t.remindTime) meta.push(`<span class="m-icon m-remind" aria-label="Reminder at ${esc(fmtTime(t.remindTime))}">${I.bell}${esc(fmtTime(t.remindTime))}</span>`);
  if (Team.shared(t.projectId)) {
    const nc = Team.comments(t.id).length;
    if (nc) meta.push(`<span class="m-icon" aria-label="${nc} comments">${I.comment}${nc}</span>`);
    if (t.assignee) meta.push(Team.avatar(t.assignee, esc));
  }
  return `<div draggable="true" class="task${state.sel === t.id || state.multi.has(t.id) ? ' sel' : ''}${done ? ' done' : ''}${t.status === 'canceled' ? ' canceled' : ''}${state.pop.has(t.id) ? ' pop' : ''}${!done && blocker(t) ? ' blocked' : ''}" data-id="${t.id}">
    <button class="cb" data-act="toggle" role="checkbox" aria-checked="${done}" aria-label="${esc(t.title || 'New To-Do')}${t.status === 'canceled' ? ' (canceled)' : ''}">${I.check}</button>
    <button class="t-body" data-act="open">
      <span class="t-title">${esc(t.title) || '<span class="muted">New To-Do</span>'}</span>
      ${meta.length ? `<span class="t-meta">${meta.join('')}</span>` : ''}
    </button>${today ? `${tTime ? `<span class="t-time">${esc(fmtTime(tTime))}</span>` : ''}${feat('timer') ? `<button class="t-play${F.running()?.taskId === t.id ? ' on' : ''}" data-act="t-play" aria-label="Start focus on ${esc(t.title || 'this to-do')}" title="Start focus (F)">${I.play}</button>` : ''}` : ''}
  </div>`;
}

function renderMain() {
  const r = state.route;
  flip($('#main'), r.name + '/' + (r.id || ''), renderMainNow);
}
function renderMainNow() {
  const r = state.route;
  const main = $('#main');
  if (r.name === 'home') { main.innerHTML = ''; return; }
  if (r.name === 'settings') { main.innerHTML = settingsView(); return; }
  if (r.name === 'timer') { main.innerHTML = F.view(`<a class="back" href="#/">${I.back}Lists</a>`); return; }
  main.classList.toggle('notes-mode', NOTE_ROUTES.includes(r.name));
  if (NOTE_ROUTES.includes(r.name)) { main.innerHTML = notesMain(r); mountEditor(); return; }
  if (r.name === 'calendar') { main.innerHTML = renderCalendar(); return; }
  main.classList.toggle('jr-mode', Jr.ROUTES.includes(r.name) && !isPhone());
  if (Jr.ROUTES.includes(r.name)) { main.innerHTML = Jr.view(r); Jr.mount(); return; }
  if (r.name === 'prayer') { main.innerHTML = Pr.view(r); Pr.hydrate(main); return; }
  if (r.name === 'goals') { main.innerHTML = Gl.view(r); Gl.mount(); return; }
  if (r.name === 'matrix' && feat('matrix')) { main.innerHTML = Mx.view(); return; }
  const v = viewData(r);
  if (!v) { main.innerHTML = `<div class="view"><p class="muted">This list no longer exists.</p><a href="#/today">Go to Today</a></div>`; return; }

  // tag filter
  const allTasks = v.groups.flatMap(g => g.tasks);
  const tagIds = [...new Set(allTasks.flatMap(t => t.tagIds))].filter(id => S.get(id));
  for (const id of [...state.tags]) if (!tagIds.includes(id)) state.tags.delete(id);
  const pass = t => [...state.tags].every(id => t.tagIds.includes(id));

  let h = `<div class="view">
    <a class="back" href="#/">${I.back}Lists</a>
    <header class="v-head">`;
  if (v.project) {
    h += `<button class="pie-btn" data-act="close-project" data-id="${v.project.id}" aria-label="Complete, cancel or archive project" title="Complete, cancel or archive">${pie(v.project, 26)}</button>
      <input class="h1-input" data-field="ptitle" value="${esc(v.project.title)}" placeholder="New Project" aria-label="Project name">
      ${feat('board') ? `<button class="icon-btn board-btn" data-act="board-toggle" aria-label="${prefs.boards?.[v.project.id] ? 'Show as a list' : 'Show as a board'}" title="${prefs.boards?.[v.project.id] ? 'List view' : 'Board view'}">${prefs.boards?.[v.project.id] ? I.list : I.board}</button>` : ''}
      <button class="icon-btn more" data-act="project-menu" aria-label="Project options" title="Project options">${I.more}</button>`;
  } else if (v.area) {
    h += `<span class="v-ic">${I.area}</span><input class="h1-input" data-field="atitle" value="${esc(v.area.title)}" placeholder="New Area" aria-label="Area name">
      <button class="icon-btn more" data-act="area-menu" aria-label="Area options" title="Area options">${I.more}</button>`;
  } else {
    h += `<span class="v-ic">${I[r.name] || ''}</span><h1>${esc(v.title)}</h1>`;
    if (r.name === 'today') h += dayButton();
    if (r.name === 'inbox') h += A.rambleButton();
    if (r.name === 'today') h += A.briefButton();
    if ((r.name === 'today' || r.name === 'inbox') && feat('organize')) h += `<button class="btn-small org-btn" data-act="organize" aria-expanded="${!!state.orgOpen}">${O.isReviewDay() && O.questions().some(q => q.key.startsWith('rv-')) ? 'Weekly review' : 'Organize'}</button>`;
  }
  h += `</header>`;
  if (r.name === 'inbox') h += A.ramblePanel();
  if (r.name === 'today') h += A.briefPanel();
  if ((r.name === 'today' || r.name === 'inbox') && feat('organize')) h += organizePanel();
  if (r.name === 'today') h += todayTop(allTasksOf(v));

  if (v.project) {
    const pr = v.project;
    if (pr.status !== 'open') h += `<div class="banner">This project is ${pr.status === 'done' ? 'completed' : pr.status}. <button class="btn-small" data-act="reopen-project">Reopen</button></div>`;
    const meta = [];
    if (pr.deadline) meta.push(`<span class="chip chip-dl${pr.deadline <= T() ? ' late' : ''}">${I.flag}Due ${esc(fmtDate(pr.deadline))}</span>`);
    if (pr.routine && feat('routines')) meta.push(`<span class="chip" title="On Today these to-dos fold into one Routines line">${I.repeat}Routine</span>`);
    { const fm = F.projectFocus(pr.id); if (fm) meta.push(`<span class="chip" title="Focus time on this project">${I.timer}${F.fmtFocus(fm)} focused</span>`); }
    if (meta.length) h += `<div class="p-meta">${meta.join('')}</div>`;
    h += notesBlock('pnotes', pr.notes);
    h += linkedNotes(N.notesIn('project:' + pr.id), 'project:' + pr.id);
  }
  if (v.area) {
    const projects = S.list('project', p => p.areaId === v.area.id && p.status === 'open');
    if (projects.length) h += `<div class="area-projects">${projects.map(p => `<a class="area-proj" href="#/project/${p.id}"><span class="ic">${pie(p)}</span>${esc(p.title || 'New Project')}<span class="cnt">${projCount(p)}</span></a>`).join('')}</div>`;
    h += linkedNotes(S.list('note', n => n.areaId === v.area.id && !n.projectId).sort((a, b) => b.updatedAt - a.updatedAt), 'area:' + v.area.id);
  }
  if (v.note) h += `<p class="v-note">${esc(v.note)}</p>`;

  if (tagIds.length) {
    h += `<div class="tagbar" role="group" aria-label="Filter by tag">
      <button class="tagf${!state.tags.size ? ' on' : ''}" data-act="tag" data-tag="">All</button>
      ${tagIds.map(id => `<button class="tagf${state.tags.has(id) ? ' on' : ''}" data-act="tag" data-tag="${id}">${esc(S.get(id).title)}</button>`).join('')}
    </div>`;
  }



  if (r.name === 'logbook') {
    const closed = S.list('project', p => p.status !== 'open').sort((a, b) => (b.completedAt || 0) - (a.completedAt || 0));
    if (closed.length) h += `<section class="group"><h2 class="g-head">Projects</h2>${closed.map(p => `<a class="area-proj" href="#/project/${p.id}"><span class="ic">${pie(p)}</span>${esc(p.title || 'New Project')}<span class="cnt">${p.status === 'done' ? 'Completed' : p.status === 'canceled' ? 'Canceled' : 'Archived'}</span></a>`).join('')}</section>`;
  }
  if (r.name === 'someday' && allTasks.length) {
    h += `<button class="show-done" data-act="someday-toggle">${prefs.somedayHidden ? `Show ${allTasks.length} parked item${allTasks.length > 1 ? 's' : ''}` : 'Hide items'}</button>`;
    if (prefs.somedayHidden) { h += '</div>'; main.innerHTML = h; return; }
  }
  let shown = 0;
  const board = v.project && feat('board') && prefs.boards?.[v.project.id];
  if (board) {   // Board view: one column per heading; drag cards between columns (Mac) or move them from the to-do
    h += `<div class="board">`;
    for (const g of v.groups) {
      const tasks = g.tasks.filter(pass); shown += tasks.length;
      h += `<section class="group bcol" data-drop-heading="${g.heading ? g.heading.id : ''}"><div class="bcol-head">${g.heading ? `<input class="h2-input" data-heading="${g.heading.id}" value="${esc(g.heading.title)}" placeholder="Heading" aria-label="Heading name">` : '<span class="bcol-name">No heading</span>'}<span class="cnt">${tasks.length || ''}</span></div>
        ${tasks.map(t => taskRow(t, r.name)).join('')}
        <button class="bcol-add" data-act="${g.heading ? 'add-in-heading' : 'new-todo'}"${g.heading ? ` data-heading="${g.heading.id}"` : ''}>${I.plus}New To-Do</button></section>`;
    }
    h += `<button class="bcol bcol-new" data-act="board-heading">${I.plus}Add column</button></div>`;
  }
  for (const g of board ? [] : v.groups) {
    const tasks = g.tasks.filter(pass);
    if (!tasks.length && !g.always) continue;
    if (!tasks.length && state.tags.size && !g.heading) continue;
    if (!tasks.length && !g.heading && !g.title && v.project) { h += `<section class="group empty-drop" data-drop-heading=""></section>`; continue; }
    shown += tasks.length;
    if (g.routine) {
      const mins = tasks.reduce((n, t) => n + (t.estimate || 0), 0), open = !!prefs.routinesOpen;
      h += `<section class="group routines"><button class="g-head routine-head" data-act="routines-toggle" aria-expanded="${open}">${I.repeat}<span>Routines</span><span class="g-sub">${tasks.length} left${mins ? ' · ' + fmtMins(mins) : ''}</span><span class="r-chev">${open ? '▾' : '▸'}</span></button>${open ? tasks.map(t => taskRow(t, r.name)).join('') : ''}</section>`;
      continue;
    }
    const day = g.day || (r.name === 'upcoming' ? g.sub : null);
    h += `<section class="group"${v.project ? ` data-drop-heading="${g.heading ? g.heading.id : ''}"` : ''}${day ? ` data-day="${day}"` : ''}${g.title === 'This Evening' ? ' data-evening="1"' : ''}>`;
    if (g.heading) {
      h += `<div class="g-head heading" draggable="true" data-hd="${g.heading.id}"><span class="grip" title="Drag to move this heading and its to-dos" aria-hidden="true">${I.grip}</span><input class="h2-input" data-heading="${g.heading.id}" value="${esc(g.heading.title)}" placeholder="Heading" aria-label="Heading name">
        <button class="icon-btn" data-act="add-in-heading" data-heading="${g.heading.id}" aria-label="Add to-do under ${esc(g.heading.title)}">${I.plus}</button>
        <button class="icon-btn" data-act="move-heading" data-heading="${g.heading.id}" aria-label="Move heading ${esc(g.heading.title)} to another project" title="Move to another project">${I.move}</button>
        <button class="icon-btn" data-act="del-heading" data-heading="${g.heading.id}" aria-label="Delete heading ${esc(g.heading.title)}">${I.x}</button></div>`;
    } else if (g.title) {
      h += `<h2 class="g-head">${g.link ? `<a href="${g.link}">${esc(g.title)}</a>` : esc(g.title)}${g.sub ? `<span class="g-sub">${esc(g.sub)}</span>` : ''}</h2>`;
    }
    h += tasks.map(t => taskRow(t, r.name)).join('');
    h += `</section>`;
  }
  if (!shown && !board && !v.groups.some(g => g.always)) {
    h += emptyState(state.tags.size ? 'filtered' : r.name, state.tags.size ? 'No to-dos with these tags.' : v.empty, esc);
  }
  if (v.project && v.doneCount) {
    h += `<button class="show-done" data-act="show-done">${state.showDone ? 'Hide' : 'Show'} ${v.doneCount} completed</button>`;
  }
  if (!v.noAdd) h += `<button class="fab" data-act="new-todo" aria-label="New to-do" title="New to-do (N)">${I.plus}</button>`;
  h += `</div>`;
  main.innerHTML = h;
}

// Notes filed in a project/area show as a short list under its title.
function linkedNotes(notes, key) {
  if (!notes.length) return '';
  return `<div class="linked-notes">${notes.slice(0, 6).map(n => `<a class="ln" href="#/note/${n.id}">${N.NOTE_ICON}<span>${esc(N.noteTitle(n))}</span></a>`).join('')}${notes.length > 6 ? `<a class="ln more" href="#/notes/${key}">All ${notes.length} notes</a>` : ''}</div>`;
}

function notesMain(r) {
  let key = state.notesKey || 'all', note = null;
  if (r.name === 'note') { note = S.get(r.id); if (note && note.type !== 'note') note = null; }
  else { key = r.id || 'all'; state.notesKey = key; }
  state.openNoteId = note ? note.id : null;
  state.lastNotesList = '#/notes' + (key !== 'all' ? '/' + key : '');
  return N.page({ key, note, query: state.noteQuery, esc, I, editorHTML: n => E.editorHTML(n, { esc, linkify }) });
}
function refreshNoteList() {
  const box = $('#n-list'); if (!box) return;
  const key = state.route.name === 'notes' ? (state.route.id || 'all') : (state.notesKey || 'all'), q = state.noteQuery.trim();
  const sel = state.route.name === 'note' ? state.route.id : state.noteSel;
  box.innerHTML = N.listRows(q ? N.search(q) : N.notesIn(key), { esc, sel, showFolder: !!q || !key.startsWith('folder:'), q, key });
}
// The open note's editor (Apple Notes style, see noteeditor.js).
let noteEd = null, warnedBig = false;
function mountEditor() {
  const root = $('[data-note-ed]');
  noteEd = null;
  if (!root) return;
  const id = root.dataset.noteEd;
  E.normalize(root);
  noteEd = E.attach(root, {
    ctx: { esc, linkify },
    onChange: ({ title, body }) => {
      const n = S.get(id); if (!n || (n.title === title && n.body === body)) return;
      if (body.length > 900000 && !warnedBig) { warnedBig = true; toast('This note is too big to sync. Move some photos to another note.'); }
      S.update(id, { title, body });
      refreshNoteList();
    },
    onImages: files => addPhotos(root, files),
  });
  if (state.focusEditor === id) { state.focusEditor = null; focusEditor(root); }
}
function focusEditor(root = $('[data-note-ed]')) {
  if (!root) return;
  root.focus();
  const t = root.firstElementChild;
  const target = t && !t.textContent.trim() ? t : root.lastElementChild;
  const r = document.createRange(); r.selectNodeContents(target); r.collapse(false);
  const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r);
}
async function addPhotos(root, files) {
  try {
    const srcs = await Promise.all([...files].map(E.imageData));
    root.focus(); E.insertImages(root, srcs);
    root.dispatchEvent(new Event('input'));
  } catch { toast('Could not add that photo'); }
}
function newNote(fields = {}) {
  const key = state.route.name === 'notes' ? state.route.id : state.route.name === 'note' ? state.notesKey : state.route.name === 'project' ? 'project:' + state.route.id : state.route.name === 'area' ? 'area:' + state.route.id : null;
  const n = S.create('note', { ...N.folderFields(key), ...fields });
  state.focusEditor = n.id;
  go('#/note/' + n.id);
  return n;
}
function editNote() { focusEditor(); }
// Focus mode (⌘.): only the note, like Bear.
function toggleNoteFocus(on = !$('#app').classList.contains('n-focus')) {
  $('#app').classList.toggle('n-focus', on && NOTE_ROUTES.includes(state.route.name));
  const m = $('.n-info'); if (m) m.hidden = true;
}
// Close the Aa / ⓘ popovers when clicking elsewhere.
document.addEventListener('click', e => {
  if (e.target.closest('.n-aa-wrap, .n-info-wrap')) return;
  document.querySelectorAll('.n-aa, .n-info').forEach(m => { m.hidden = true; });
});
// Leaving a note you never typed in throws it away, like Apple Notes.
function dropIfEmpty(id) {
  const n = id && S.get(id);
  if (n && n.type === 'note' && !n.title.trim() && !n.body.trim()) S.remove(id);
}
async function newFolder(open = true) {
  const r = await ask({ title: 'New folder', fields: [{ name: 'name', placeholder: 'Folder name' }], ok: 'Create' });
  if (!r || !r.name.trim()) return null;
  const f = S.create('folder', { title: r.name.trim() });
  if (open) go('#/notes/folder:' + f.id);
  return f;
}
async function folderMenu() {
  const f = S.get(state.route.id.slice(7)); if (!f) return;
  const n = S.list('note', x => x.folderId === f.id).length;
  const r = await ask({ title: f.title || 'New Folder', fields: [{ type: 'choice', stack: true, options: [{ value: 'note', label: 'New note in this folder' }, { value: 'delete', label: 'Delete folder' }] }] });
  if (!r) return;
  if (r.value === 'note') newNote();
  if (r.value === 'delete') {
    if (n && !(await ask({ title: `Delete folder "${f.title || 'New Folder'}"?`, extra: `<p class="muted">Its ${n} note${n > 1 ? 's are' : ' is'} kept and stay in All Notes.</p>`, ok: 'Delete', danger: true }))) return;
    S.remove(f.id); go('#/notes');
  }
}
function deleteNote(id) {
  const n = S.get(id); if (!n) return;
  S.update(id, { deleted: true });
  toast('Note deleted', () => S.update(id, { deleted: false }));
}
// Notes made from to-dos land in a Notes "Inbox" folder to sort later; you stay where you are.
function notesInbox() {
  const f = S.list('folder').find(f => (f.title || '').trim().toLowerCase() === 'inbox');
  return f || S.create('folder', { title: 'Inbox', order: 1 });
}
function turnIntoNote(tid) {
  const t = S.get(tid); if (!t) return;
  $('#sheet').close();
  const inbox = notesInbox();
  const n = S.create('note', { ...N.noteFromTask(t), folderId: inbox.id });
  S.update(tid, { deleted: true });
  toast('Moved to Notes › Inbox', () => { S.update(tid, { deleted: false }); S.update(n.id, { deleted: true }); }, 'Undo',
    { label: 'Open', fn: () => { state.noteEdit = false; go('#/note/' + n.id); } });
}
function switchMode(mode) {
  if (mode === state.mode && !matchMedia(PHONE_MQ).matches) return;
  state.mode = mode;
  if (mode !== 'timer' && mode !== 'calendar' && mode !== 'journal' && matchMedia(PHONE_MQ).matches && state.route.name === 'home') { render(); return; }
  go(mode === 'timer' ? '#/timer' : mode === 'calendar' ? '#/calendar' : mode === 'journal' ? (matchMedia(PHONE_MQ).matches ? '#/journal' : state.lastJournal) : mode === 'notes' ? state.lastNotes : state.lastTasks);
}

function settingsView() {
  const tags = S.list('tag');
  return `<div class="view settings">
    <a class="back" href="#/">${I.back}Lists</a>
    <header class="v-head"><span class="v-ic">${I.settings}</span><h1>Settings</h1></header>
    <section class="card">
      <h2>Appearance</h2>
      <div class="seg theme-seg">${[['light', 'Light'], ['dark', 'Dark'], ['auto', 'Auto (follows your device)']].map(([v, l]) => `<button type="button" data-act="theme" data-v="${v}" class="${(prefs.theme || 'auto') === v ? 'on' : ''}">${l}</button>`).join('')}</div>
      <label class="pn-row badge-row">App icon badge <select data-act="badge-mode" aria-label="App icon badge">${BADGE_MODES.map(([v, l]) => `<option value="${v}"${(prefs.badge || 'today') === v ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
      <p class="muted small">The red number on Daybook's icon in the Dock or on your Home Screen. On iPhone it shows once notifications are on for Daybook.</p>
      <h3 class="small ap-h">Colors</h3>
      <div class="palettes">${PALETTES.map(([k, l, cs]) => `<button type="button" class="pal${(prefs.palette || 'classic') === k ? ' on' : ''}" data-act="palette" data-v="${k}"><span class="pal-dots">${cs.map(c => `<i style="background:${c}"></i>`).join('')}</span>${l}</button>`).join('')}</div>
      <h3 class="small ap-h">Text size</h3>
      <div class="seg">${TEXT_SIZES.map(([v, l]) => `<button type="button" data-act="text-size" data-v="${v}" class="${(prefs.textSize || 'auto') === v ? 'on' : ''}">${l}</button>`).join('')}</div>
      <p class="muted small">Auto follows your iPhone's Text Size setting.</p>
      <label class="chk"><input type="checkbox" data-act="haptics"${localStorage.getItem('daybook.haptics') === 'off' ? '' : ' checked'}> Haptic taps on iPhone when you complete, swipe or drag</label>
      <div class="row"><button class="btn-small" data-act="welcome">Show the welcome tour</button></div>
      <h3 class="small ap-h">Sidebar icons</h3>
      <div class="palettes">${ICON_SETS.map(([k, l, cs]) => `<button type="button" class="pal${(prefs.icons || 'color') === k ? ' on' : ''}" data-act="icons" data-v="${k}"><span class="pal-dots">${cs.map(c => `<i style="background:${c}"></i>`).join('')}</span>${l}</button>`).join('')}</div>
    </section>
    <section class="card">
      <h2>Features</h2>
      <p class="muted small">Turn off what you don't use. Nothing is deleted.</p>
      ${[...new Set(FEATURES.map(f => f[3]))].map(g => `<h3 class="feat-group">${g === 'Projects' ? 'Projects &amp; more' : g}</h3><div class="feat-list">${FEATURES.filter(f => f[3] === g).map(([k, l, , , hint]) => `<label class="feat-row"><span class="feat-txt"><span>${l}</span>${hint ? `<small>${hint}</small>` : ''}</span><input type="checkbox" class="sw" role="switch" data-act="feature" data-k="${k}"${feat(k) ? ' checked' : ''}></label>`).join('')}</div>`).join('')}
    </section>
    ${syncCard()}
    ${notifyCard()}
    ${calendarsCard()}
    ${mailCard()}
    ${peopleCard()}
    ${A.settingsCard()}
    ${assistantCard()}
    ${backupCard()}
    <section class="card">
      <h2>Focus timer</h2>
      <p>Start it from a to-do (the timer button, or press F). Focus time is added to the to-do.</p>
      <div class="row focus-prefs">${[['focus', 'Focus'], ['short', 'Break'], ['long', 'Long break'], ['every', 'Long break every']].map(([k, l]) => `<label>${l} <input type="number" min="1" max="${k === 'every' ? 12 : 120}" data-act="focus-pref" data-k="${k}" value="${F.getPrefs()[k]}"> ${k === 'every' ? 'focuses' : 'min'}</label>`).join('')}</div>
    </section>
    <section class="card">
      <h2>Tags</h2>
      ${tags.length ? tags.map(t => `<div class="tag-row"><input data-tagname="${t.id}" value="${esc(t.title)}" aria-label="Tag name"><button class="icon-btn" data-act="del-tag" data-tag="${t.id}" aria-label="Delete tag ${esc(t.title)}">${I.x}</button></div>`).join('') : '<p class="muted">No tags yet. Type #name when adding a to-do.</p>'}
      <form class="row" data-act="add-tag"><input name="t" placeholder="New tag" aria-label="New tag"><button class="btn">Add</button></form>
    </section>
    <section class="card">
      <h2>Sidebar</h2>
      <p>Choose which lists show. Hidden lists still work, they just stay out of the way.</p>
      ${['upcoming', 'week', 'anytime', 'someday', 'waiting', 'logbook'].map(k => `<label class="chk"><input type="checkbox" data-act="toggle-list" data-list="${k}"${prefs.hidden[k] ? '' : ' checked'}> ${LISTS[k].title}</label>`).join('')}
    </section>
    <section class="card kbd-only">
      <h2>Keyboard shortcuts</h2>
      <p>Press <kbd>?</kbd> anywhere to see them. <button class="btn-small" data-act="shortcuts">Show shortcuts</button></p>
    </section>
    <section class="card">
      <h2>Install on your devices</h2>
      <p><b>iPhone or iPad:</b> open this page in Safari, tap Share, then <i>Add to Home Screen</i>.</p>
      ${installEvt ? '<p><button class="btn" data-act="install-app">Install Daybook as an app</button></p>' : ''}
      ${standaloneNow() ? '<p><b>This window is the installed app.</b></p>' : ''}
      <p><b>Mac, Chrome:</b> click the install icon at the right end of the address bar (a screen with a down arrow), or ⋮ › <i>Cast, save, and share</i> › <i>Install page as app…</i>. Then right-click Daybook in the Dock › Options › <i>Keep in Dock</i>.</p>
      <p><b>Mac, Safari (macOS Sonoma or later):</b> File › <i>Add to Dock…</i></p>
      <p class="muted">Once installed it opens like an app and works without internet.</p>
    </section>
    <p class="muted small">Daybook v${APP_VERSION} <button class="btn-small" data-act="check-update">Check for updates</button></p>
  </div>`;
}

// ---------- backups: on this device (export/import), daily on the server, and to Dropbox ----------
let backupCache = null, backupLoading = false, dbx = null, dbxLoading = false, dbxList = null;
function backupCard() {
  const on = Y.configured() && Y.user();
  if (on && !backupCache && !backupLoading) loadBackups();
  if (on && !dbx && !dbxLoading) loadDropbox();
  if (!on) { backupCache = null; dbx = null; dbxList = null; }
  const list = backupCache?.backups || [];
  const server = on ? `<h3 class="small">Daily server backups</h3>
      <p>Every night your server keeps a full copy of your Daybook (the last 14 days). Download one and use Import to restore it.</p>
      ${backupCache ? (list.length ? list.slice(0, 5).map(b => `<div class="tok-row"><span><b>${esc(fmtDate(b.name.slice(8, 18)))}</b> <span class="muted small">${fmtSize(b.size)}</span></span><button class="btn-small" data-act="backup-get" data-name="${esc(b.name)}">Download</button></div>`).join('') : '<p class="muted small">No server backup yet. The first one is made tonight, or now:</p>') : '<p class="muted small">Loading…</p>'}
      <div class="row"><button class="btn" data-act="backup-now">Server backup now</button></div>` : '<p class="muted small">Turn on sync to get automatic daily backups on your server and in Dropbox.</p>';
  return `<section class="card">
      <h2>Backup</h2>
      ${on ? dropboxPart() : ''}
      <h3 class="small">On this device</h3>
      <p>Export saves everything on this device to a file. Import adds a backup file back in (nothing is removed). Dropbox and server backups (.json.gz) import too.</p>
      <div class="row"><button class="btn" data-act="export">Export backup</button>
      <label class="btn">Import backup<input type="file" accept="application/json,.json,.gz,application/gzip" data-act="import" hidden></label></div>
      ${server}
    </section>`;
}
function dropboxPart() {
  const d = dbx;
  let body;
  if (!d) body = '<p class="muted small">Loading…</p>';
  else if (!d.app) body = d.owner ? `<p>Daybook can copy a backup to your Dropbox every night, into <b>Apps › Daybook</b> (like PrayerMate). One-time setup:</p>
      <ol class="small"><li>Open <a href="https://www.dropbox.com/developers/apps/create" target="_blank" rel="noopener">dropbox.com/developers/apps</a> › Create app › Scoped access › <b>App folder</b>, name it <b>Daybook</b> (or any free name).</li>
      <li>On the Permissions tab tick <b>files.content.write</b> and <b>files.content.read</b>, then Submit.</li>
      <li>On the Settings tab, under Redirect URIs, add <code class="sel">${esc(d.redirect)}</code></li>
      <li>Copy the <b>App key</b> from the Settings tab and paste it here:</li></ol>
      <div class="row"><input type="text" data-dbx-key placeholder="App key" autocomplete="off" autocapitalize="off" spellcheck="false"><button class="btn" data-act="dbx-key">Save</button></div>`
    : '<p class="muted small">Dropbox backups aren’t set up on the server yet. Ask the owner to set them up in Settings.</p>';
  else if (!d.connected) body = `<p>Back up to your Dropbox every night, into <b>Apps › Daybook</b>. Each day’s copy is kept for 30 days, and the first of each month for a year. Attachments are copied too.</p>
      ${d.error ? `<p class="small" style="color:var(--red,#d33)">${esc(d.error)}</p>` : ''}
      <div class="row"><button class="btn primary" data-act="dbx-connect">Connect Dropbox</button></div>`;
  else {
    const last = d.last ? new Date(d.last * 1000) : null;
    const when = last ? `${esc(fmtDate(last.toISOString().slice(0, 10)))}, ${last.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : 'not yet';
    body = `<p>Connected${d.account ? ` to <b>${esc(d.account)}</b>` : ''}. Every night a copy goes to <b>Dropbox › Apps › Daybook</b>.</p>
      <p class="small">Last backup: <b>${when}</b>${d.pending ? ` <span class="muted">(still copying ${d.pending} attachment${d.pending === 1 ? '' : 's'})</span>` : ''}</p>
      ${d.error ? `<p class="small" style="color:var(--red,#d33)">Last try failed: ${esc(d.error)}</p>` : ''}
      <div class="row"><button class="btn" data-act="dbx-now">Back up now</button><button class="btn" data-act="dbx-list">Restore…</button><button class="btn-small" data-act="dbx-off">Disconnect</button></div>
      ${dbxList ? (dbxList.length ? `<p class="muted small">Restoring puts back anything missing from that day. Nothing you have now is removed or changed.</p>` + dbxList.slice(0, 40).map(b => `<div class="tok-row"><span><b>${esc(fmtDate(b.name.slice(8, 18)))}</b> <span class="muted small">${fmtSize(b.size)}</span></span><button class="btn-small" data-act="dbx-restore" data-name="${esc(b.name)}">Restore</button></div>`).join('') : '<p class="muted small">No backups in Dropbox yet.</p>') : ''}`;
  }
  return `<h3 class="small">Dropbox</h3>${body}`;
}
async function loadDropbox() {
  dbxLoading = true;
  try { dbx = await Y.dropbox(); } catch { dbx = { app: false, owner: false }; }
  dbxLoading = false;
  if (state.route.name === 'settings' && !typingInMain()) renderMain();
}
async function dropboxAction(act, el) {
  const busy = (t) => { el.disabled = true; el.textContent = t; };
  try {
    if (act === 'dbx-key') { const k = $('[data-dbx-key]')?.value.trim(); if (!k) return; dbx = await Y.dropbox({ do: 'app', key: k }); toast('Dropbox app saved'); }
    else if (act === 'dbx-connect') {
      const w = window.open('', '_blank');   // open now, while it still counts as a tap
      const { url } = await Y.dropbox({ do: 'start' });
      if (w) w.location = url; else location.href = url;
      return;
    }
    else if (act === 'dbx-now') { busy('Backing up…'); const r = await Y.dropbox({ do: 'now' }); toast(`Backed up to Dropbox (${r.records} items)`); dbx = null; }
    else if (act === 'dbx-list') { busy('Loading…'); dbxList = (await Y.dropbox({ do: 'list' })).backups; }
    else if (act === 'dbx-off') {
      if (!(await ask({ title: 'Disconnect Dropbox?', extra: '<p class="muted">Nightly Dropbox backups stop. The backups already in Dropbox stay there.</p>', ok: 'Disconnect', danger: true }))) return;
      dbx = await Y.dropbox({ do: 'disconnect' }); dbxList = null;
    }
    else if (act === 'dbx-restore') {
      const day = fmtDate(el.dataset.name.slice(8, 18));
      if (!(await ask({ title: `Restore the backup from ${day}?`, extra: '<p class="muted">Anything missing that was in this backup comes back. Nothing you have now is removed or changed.</p>', ok: 'Restore' }))) return;
      busy('Restoring…');
      const r = await Y.dropbox({ do: 'restore', name: el.dataset.name });
      await S.importAll(r.backup);
      toast(`Backup from ${day} restored` + (r.filesRestored ? `, with ${r.filesRestored} attachment${r.filesRestored === 1 ? '' : 's'}` : ''));
    }
  } catch (err) { toast(err.message); }
  renderMain();
}
window.addEventListener('message', e => { if (e.data === 'daybook-dropbox') { dbx = null; if (state.route.name === 'settings') renderMain(); } });
document.addEventListener('visibilitychange', () => { if (!document.hidden && state.route.name === 'settings' && dbx && !dbx.connected) { dbx = null; renderMain(); } });
async function loadBackups() {
  backupLoading = true;
  try { backupCache = await Y.backups(); } catch { backupCache = { backups: [] }; }
  backupLoading = false;
  if (state.route.name === 'settings' && !typingInMain()) renderMain();
}

function autoGrow(el) { if (!el) return; el.style.height = 'auto'; if (el.scrollHeight) el.style.height = el.scrollHeight + 'px'; else { el.style.height = ''; requestAnimationFrame(() => { if (el.isConnected && el.scrollHeight) { el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px'; } }); } }

// ---------- task sheet ----------
function openSheet(id, panel = null, compose = false) {
  state.compose = compose;
  state.openTask = id; state.sel = id; state.panel = panel;
  renderSheet();
  const d = $('#sheet');
  if (!d.open) d.showModal();
  if (panel) focusPanel();
  else if (!S.get(id).title) $('#sheet [data-f="title"]').focus();
  else $('#sheet .sh-title').blur();
}
function setPanel(p) {
  state.panel = state.panel === p ? null : p;
  renderSheet(); focusPanel();
}
function focusPanel() {
  const sel = { when: '[data-f="when"]', deadline: '[data-f="deadline"]', wait: '[data-f="who"]', tags: '.tag-new', list: '[data-f="list"]', checklist: '[data-act="cl-new"]' }[state.panel];
  if (sel) $('#sheet ' + sel)?.focus();
}

function renderSheet() {
  const t = S.get(state.openTask);
  const d = $('#sheet');
  if (!t) { if (d.open) d.close(); return; }
  const P = state.panel;
  const opt = (v, l, sel) => `<option value="${v}"${sel ? ' selected' : ''}>${esc(l)}</option>`;
  const p = projectOf(t), a = !p && t.areaId ? S.get(t.areaId) : null;
  const chip = (k, html, clear = true) => `<span class="sc"><button type="button" class="sc-main${P === k ? ' on' : ''}" data-act="panel" data-p="${k}">${html}</button>${clear ? `<button type="button" class="sc-x" data-act="clear" data-k="${k}" aria-label="Remove">${I.x}</button>` : ''}</span>`;
  const chips = [];
  if (t.when) chips.push(chip('when', `${t.when === 'someday' ? I.someday : t.when <= T() ? I.today : I.upcoming}${esc(fmtDate(t.when))}${t.remindTime && isDated(t) ? ` ${I.bell}${esc(fmtTime(t.remindTime))}` : ''}`));
  if (t.repeat) chips.push(chip('repeat', `${I.repeat}${esc(repeatText(t.repeat))}`));
  if (t.deadline) chips.push(chip('deadline', `${I.flag}Deadline: ${esc(fmtDate(t.deadline))}`));
  if (t.estimate && feat('estimates')) chips.push(chip('estimate', `${I.hourglass}${fmtMins(t.estimate)}`));
  if ((t.moves || 0) >= 3 && feat('moved') && t.status === 'open') chips.push(`<span class="sc"><span class="sc-main sc-moved">Moved ${t.moves}× · do it, schedule it for real, or drop it?</span></span>`);
  if (t.quad && feat('matrix')) chips.push(chip('quad', `<span class="chip-quad q${t.quad}" style="background:none;padding:0">${Mx.ICON}</span>${esc(Mx.quadName(t.quad))}`));
  if (t.goalId && S.get(t.goalId)) chips.push(chip('goal', `${I.target}${esc(S.get(t.goalId).title || 'Goal')}`));
  { const b = blocker(t); if (b) chips.push(chip('blocked', `${I.lock}After “${esc(b.title || 'New To-Do')}”`)); }
  if (t.waitingOn) chips.push(chip('wait', `${waitWho(t.waitingOn, 'Waiting on…')} · ${sinceText(t.waitingOn.since || T())}`));
  if (p || a) chips.push(chip('list', `${p ? I.project(p.color) : I.area}${esc((p || a).title || 'Untitled')}${t.headingId && S.get(t.headingId) ? ' › ' + esc(S.get(t.headingId).title) : ''}`, false));
  for (const id of t.tagIds) { const tg = S.get(id); if (tg) chips.push(`<button type="button" class="sc-tag" data-act="panel" data-p="tags">${esc(tg.title)}</button>`); }
  const team = Team.shared(t.projectId);
  if (team && t.assignee) chips.push(chip('assign', `${Team.avatar(t.assignee, esc)}${esc(Team.nameOf(t.assignee))}`));
  for (const n of S.list('note', n => n.taskId === t.id)) chips.push(`<button type="button" class="sc-note" data-act="goto-note" data-id="${n.id}" title="Open note">${N.NOTE_ICON}${esc(N.noteTitle(n))}</button>`);

  let panel = '';
  if (P === 'when') panel = `<div class="seg">
      <button type="button" data-act="when" data-v="today">${I.today}Today</button>
      <button type="button" data-act="when" data-v="evening">${I.moon}This Evening</button>
      <button type="button" data-act="when" data-v="tomorrow">Tomorrow</button>
      <button type="button" data-act="when" data-v="someday">${I.someday}Someday</button>
      <input type="date" data-f="when" value="${isDated(t) ? t.when : ''}" aria-label="Pick a date">
    </div>
    <label class="pn-row remind-row">${I.bell}Reminder <input type="time" data-f="remind" value="${esc(t.remindTime || '')}" aria-label="Reminder time">${t.remindTime ? `<button type="button" class="btn-small" data-act="remind-clear">Remove</button>` : ''}</label>`;
  if (P === 'repeat') {
    const r = t.repeat || {}, base = isDated(t) ? t.when : T(), dow = D(base).getDay(), dom = D(base).getDate();
    const pre = (label, val) => `<button type="button" class="${JSON.stringify(r) === JSON.stringify(val) ? 'on' : ''}" data-act="repeat" data-v='${esc(JSON.stringify(val))}'>${label}</button>`;
    panel = `<div class="seg">${pre('Daily', { every: 1, unit: 'day' })}${pre('Weekdays', { every: 1, unit: 'weekday' })}${pre(`Weekly on ${DOW[dow]}`, { every: 1, unit: 'week', dow })}${pre('Every 2 weeks', { every: 2, unit: 'week', dow })}${pre(`Monthly on the ${dom}${['th', 'st', 'nd', 'rd'][(dom % 100 > 10 && dom % 100 < 14) || dom % 10 > 3 ? 0 : dom % 10]}`, { every: 1, unit: 'month', dom })}${pre('Yearly', { every: 1, unit: 'year' })}</div>
      <div class="pn-row" style="margin-top:8px">Every <input type="number" min="1" max="99" data-f="rep-every" value="${r.every || 1}" style="width:64px"> <select data-f="rep-unit">${['day', 'week', 'month', 'year'].map(u => `<option value="${u}"${(r.unit === u || (!r.unit && u === 'week')) ? ' selected' : ''}>${u}s</option>`).join('')}</select>
      <label class="chk"><input type="checkbox" data-f="rep-after"${r.after ? ' checked' : ''}> after I finish it</label></div>
      <p class="muted small" style="margin:8px 0 0">The next one appears only when you finish this one, so missed days never pile up.</p>`;
  }
  if (P === 'assign') panel = `<div class="tag-pick">${Team.people(t.projectId).map(e => `<button type="button" class="tagf${t.assignee === e ? ' on' : ''}" data-act="assign" data-email="${esc(e)}">${Team.avatar(e, esc)} ${esc(Team.nameOf(e))}</button>`).join('')}
      <button type="button" class="tagf${t.assignee ? '' : ' on'}" data-act="assign" data-email="">Nobody</button></div>`;
  if (P === 'deadline') panel = `<label class="pn-row">Deadline <input type="date" data-f="deadline" value="${t.deadline || ''}"></label>`;
  if (P === 'wait') panel = `${waitPool(t).length ? `<div class="tag-pick">${waitPool(t).map(e => `<button type="button" class="tagf${t.waitingOn?.email === e ? ' on' : ''}" data-act="wait-who" data-email="${esc(e)}">${Team.avatar(e, esc)} ${esc(Team.plainName(e))}</button>`).join('')}</div>` : ''}<div class="pn-row"><input data-f="who" value="${esc(t.waitingOn?.email ? '' : t.waitingOn?.who || '')}" placeholder="${waitPool(t).length ? 'Or someone else…' : 'Waiting on who?'}" aria-label="Waiting on who">
      <label class="muted">since <input type="date" data-f="since" value="${t.waitingOn?.since || T()}"></label></div>`;
  if (P === 'people') {   // the @ button: who it's assigned to (shared projects) and who you're waiting on
    const pool = waitPool(t);
    panel = `${team ? `<div class="pn-label">Assign to</div><div class="tag-pick">${Team.people(t.projectId).map(e => `<button type="button" class="tagf${t.assignee === e ? ' on' : ''}" data-act="assign" data-email="${esc(e)}">${Team.avatar(e, esc)} ${esc(Team.nameOf(e))}</button>`).join('')}</div>` : ''}
      <div class="pn-label">Waiting on</div>
      ${pool.length ? `<div class="tag-pick">${pool.map(e => `<button type="button" class="tagf${t.waitingOn?.email === e ? ' on' : ''}" data-act="wait-who" data-email="${esc(e)}">${Team.avatar(e, esc)} ${esc(Team.plainName(e))}</button>`).join('')}</div>` : ''}
      <div class="pn-row"><input data-f="who" value="${esc(t.waitingOn?.email ? '' : t.waitingOn?.who || '')}" placeholder="${pool.length ? 'Or someone else…' : 'Name, e.g. Pastor João'}" aria-label="Waiting on who" enterkeyhint="done"></div>`;
  }
  if (P === 'tags') panel = `<div class="tag-pick">${S.list('tag').map(tg => `<button type="button" class="tagf${t.tagIds.includes(tg.id) ? ' on' : ''}" data-act="s-tag" data-tag="${tg.id}">${esc(tg.title)}</button>`).join('')}
      <input class="tag-new" data-act="tag-new" placeholder="New tag…" aria-label="New tag" enterkeyhint="done"></div>`;
  if (P === 'list') {
    let o = opt('', 'Inbox (no list)', !t.projectId && !t.areaId);
    for (const ar of S.list('area')) o += opt('area:' + ar.id, `${ar.title} (area)`, !t.projectId && t.areaId === ar.id);
    for (const pr of S.list('project', x => x.status === 'open' || x.id === t.projectId)) o += opt('project:' + pr.id, pr.title || 'New Project', t.projectId === pr.id);
    const hs = t.projectId ? S.list('heading', h => h.projectId === t.projectId) : [];
    panel = `<div class="pn-row"><select data-f="list" aria-label="Move to list">${o}</select>
      ${hs.length ? `<select data-f="headingId" aria-label="Heading">${opt('', 'No heading', !t.headingId)}${hs.map(h => opt(h.id, h.title || 'Heading', h.id === t.headingId)).join('')}</select>` : ''}</div>`;
  }
  const showCl = t.checklist.length || P === 'checklist';
  const tool = (k, icon, label, key) => `<button type="button" class="tb${P === k ? ' on' : ''}" data-act="panel" data-p="${k}" aria-label="${label}" title="${label}${key ? ` (${key})` : ''}">${icon}</button>`;

  d.classList.toggle('compose', !!state.compose);
  const attTool = `<button type="button" class="tb" data-act="att-add" aria-label="Add attachment" title="Add a photo or file">${I.clip}</button>`;
  if (P === 'estimate') panel = `<div class="seg">${[15, 30, 45, 60, 90, 120, 180].map(m => `<button type="button" data-act="estimate" data-v="${m}" class="${t.estimate === m ? 'on' : ''}">${fmtMins(m)}</button>`).join('')}
      <label class="muted">min <input type="number" min="1" max="1440" data-f="estimate" value="${t.estimate || ''}" aria-label="Minutes" style="width:70px"></label></div>`;
  if (P === 'blocked') {
    const pool = S.list('task', x => x.id !== t.id && x.status === 'open' && x.blockedBy !== t.id && (t.projectId ? x.projectId === t.projectId : inToday(x))).slice(0, 40);
    panel = `<p class="muted small">This to-do waits, out of Today and Upcoming, until the one you pick is done.</p><div class="more-list">${pool.length ? pool.map(x => `<button type="button" data-act="block-by" data-id="${x.id}" class="${t.blockedBy === x.id ? 'on' : ''}">${I.lock}${esc(x.title || 'New To-Do')}</button>`).join('') : '<p class="muted small">No other open to-dos in this project.</p>'}</div>`;
  }
  if (P === 'quad') panel = `<p class="muted small">Where does it go in the Eisenhower matrix?</p><div class="seg">${Mx.QUADS.map(q => `<button type="button" data-act="s-quad" data-v="${q.k}" class="${+t.quad === q.k ? 'on' : ''}" title="${q.sub}">${q.name}</button>`).join('')}</div>`;
  if (P === 'goal') {
    const gs = S.list('goal', g => g.kind === 'year' && (g.status === 'open' || !g.status) && +g.year >= +T().slice(0, 4));
    panel = `<p class="muted small">Link this to-do to a yearly goal. It counts as one of the goal’s next steps.</p><div class="more-list">${gs.length ? gs.map(g => `<button type="button" data-act="s-goal" data-id="${g.id}" class="${t.goalId === g.id ? 'on' : ''}">${I.target}${esc(g.title || 'Goal')}</button>`).join('') + (t.goalId ? `<button type="button" data-act="s-goal" data-id="">${I.x}Unlink</button>` : '') : '<p class="muted small">No yearly goals yet. Add them under Goals.</p>'}</div>`;
  }
  if (P === 'more') panel = `<div class="more-list">
      ${feat('blockedBy') ? `<button type="button" data-act="panel" data-p="blocked">${I.lock}Blocked by…</button>` : ''}
      ${feat('estimates') ? `<button type="button" data-act="panel" data-p="estimate">${I.hourglass}Time estimate${t.estimate ? ': ' + fmtMins(t.estimate) : ''}</button>` : ''}
      ${t.status === 'open' && feat('timer') ? `<button type="button" data-act="s-focus">${I.timer}Start focus timer</button>` : ''}
      ${feat('matrix') ? `<button type="button" data-act="panel" data-p="quad">${Mx.ICON}Matrix${t.quad ? ': ' + esc(Mx.quadName(t.quad)) : '…'}</button>` : ''}
      <button type="button" data-act="panel" data-p="goal">${I.target}Goal${t.goalId && S.get(t.goalId) ? ': ' + esc(S.get(t.goalId).title || 'Goal') : '…'}</button>
      <button type="button" data-act="panel" data-p="repeat">${I.repeat}Repeat${t.repeat ? ': ' + esc(repeatText(t.repeat)) : ''}</button>
      <button type="button" data-act="panel" data-p="list">${I.move}Move to project or area</button>
      <button type="button" data-act="panel" data-p="wait">${I.waiting}Waiting on</button>
      ${team ? `<button type="button" data-act="panel" data-p="assign">${I.person}Assign</button>` : ''}
      <button type="button" data-act="s-note">${I.note}Add a linked note</button>
      <button type="button" data-act="s-to-note">${I.toNote}Turn into note</button>
      <button type="button" data-act="s-dup">${I.plus}Duplicate</button>
      ${t.status === 'open' ? `<button type="button" data-act="s-cancel">${I.cancel}Cancel to-do</button>` : ''}
      <button type="button" data-act="s-delete" class="danger">${I.trash}Delete</button>
    </div>`;
  if (state.compose) {
    const lst = p || a;
    d.innerHTML = `<form method="dialog" class="sh qa">
      <div class="qa-card">
        <div class="sh-top">
          <button class="cb" type="button" data-act="s-toggle" aria-label="Complete">${I.check}</button>
          <textarea class="sh-title" data-f="title" rows="1" placeholder="New To-Do" aria-label="Title" autocomplete="off" enterkeyhint="done">${esc(t.title)}</textarea>
          <button type="button" class="qa-x" data-act="qa-cancel" aria-label="Discard">${I.x}</button>
        </div>
        <textarea class="sh-notes qa-notes" data-f="notes" placeholder="Notes" aria-label="Notes">${esc(t.notes)}</textarea>
        ${showCl ? `<div class="cl">
          ${t.checklist.map(c => `<div class="cl-row"><button type="button" class="cb small${c.done ? ' on' : ''}" data-act="cl-toggle" data-cl="${c.id}" aria-label="Check ${esc(c.title)}">${I.check}</button><input data-cl-title="${c.id}" value="${esc(c.title)}" aria-label="Checklist item"><button type="button" class="icon-btn" data-act="cl-del" data-cl="${c.id}" aria-label="Remove ${esc(c.title)}">${I.x}</button></div>`).join('')}
          <div class="cl-row"><span class="cl-plus">${I.plus}</span><input data-act="cl-new" placeholder="Add checklist item" aria-label="Add checklist item" enterkeyhint="done"></div>
        </div>` : ''}
        ${attBlock(t)}
        ${chips.filter(c => !c.includes('data-p="list"')).length ? `<div class="sh-chips">${chips.filter(c => !c.includes('data-p="list"')).join('')}</div>` : ''}
        ${panel ? `<div class="sh-panel">${panel}</div>` : ''}
        <div class="qa-tools">${tool('when', I.upcoming, 'When', '')}${tool('people', I.at, 'Assign or waiting on', '')}${tool('tags', I.tag, 'Tags', '')}${attTool}${tool('checklist', I.list, 'Checklist', '')}${tool('deadline', I.flag, 'Deadline', '')}</div>
      </div>
      <div class="qa-foot">
        <button type="button" class="qa-list" data-act="panel" data-p="list">${lst ? (p ? I.project(p.color) : I.area) : I.inbox}<span>${esc(lst ? lst.title || 'Untitled' : 'Inbox')}</span></button>
        <button class="qa-save" value="close">Save</button>
      </div>
    </form>`;
    autoGrow($('#sheet .qa-notes')); autoGrow($('#sheet .sh-title'));
    hydrateAtt();
    return;
  }
  d.innerHTML = `<form method="dialog" class="sh">
    <div class="sh-top">
      <button class="cb${t.status !== 'open' ? ' on' : ''}" type="button" data-act="s-toggle" aria-label="Complete">${I.check}</button>
      <textarea class="sh-title" data-f="title" rows="1" placeholder="New To-Do" aria-label="Title" autocomplete="off" enterkeyhint="done">${esc(t.title)}</textarea>
    </div>
    ${notesBlock('notes', t.notes)}
    ${contactActions(t.notes)}
    ${showCl ? `<div class="cl">
      ${t.checklist.map(c => `<div class="cl-row"><button type="button" class="cb small${c.done ? ' on' : ''}" data-act="cl-toggle" data-cl="${c.id}" aria-label="Check ${esc(c.title)}">${I.check}</button><input data-cl-title="${c.id}" value="${esc(c.title)}" aria-label="Checklist item"><button type="button" class="icon-btn" data-act="cl-del" data-cl="${c.id}" aria-label="Remove ${esc(c.title)}">${I.x}</button></div>`).join('')}
      <div class="cl-row"><span class="cl-plus">${I.plus}</span><input data-act="cl-new" placeholder="Add checklist item" aria-label="Add checklist item" enterkeyhint="done"></div>
    </div>` : ''}
${attBlock(t)}
    ${chips.length ? `<div class="sh-chips">${chips.join('')}</div>` : ''}
    ${panel ? `<div class="sh-panel">${panel}</div>` : ''}
    ${team ? `<div class="comments">
      ${Team.comments(t.id).map(c => `<div class="cmt">${Team.avatar(c.author, esc)}<div><div class="cmt-meta"><b>${esc(Team.nameOf(c.author))}</b> <span class="muted">${esc(whenText(c.createdAt))}</span></div><div class="cmt-body">${linkify(c.body, mentionFmt(t.projectId))}</div></div></div>`).join('')}
      <div class="cmt-wrap"><input class="cmt-new" data-act="comment-new" placeholder="${Team.mentionable(t.projectId).length ? 'Add a comment, @ to mention' : 'Add a comment'}" aria-label="Add a comment" enterkeyhint="send" autocomplete="off"><div class="mention-pop" hidden></div></div>
    </div>` : ''}
    ${isPhone() ? `<div class="sh-foot">
      ${tool('more', I.more, 'More', '')}
      <span class="flex"></span>
      ${tool('when', I.upcoming, 'When', '')}${tool('people', I.at, 'Assign or waiting on', '')}${tool('tags', I.tag, 'Tags', '')}${attTool}${tool('checklist', I.list, 'Checklist', '')}${tool('deadline', I.flag, 'Deadline', '')}
      <button class="btn-done" value="close">Done</button>
    </div>` : `<div class="sh-foot">
      <button type="button" class="tb" data-act="s-delete" aria-label="Delete" title="Delete (⌫)">${I.trash}</button>
      ${t.status === 'open' ? `<button type="button" class="tb" data-act="s-cancel" aria-label="Cancel to-do" title="Cancel to-do">${I.cancel}</button>` : ''}
      <button type="button" class="tb" data-act="s-to-note" aria-label="Turn into note" title="Turn into note (⇧⌘E)">${I.toNote}</button>
      <span class="flex"></span>
      ${t.when ? '' : tool('when', I.upcoming, 'When', 'T / S')}
      ${team && !t.assignee ? tool('assign', I.person, 'Assign', '') : ''}
      ${tool('tags', I.tag, 'Tags', '#')}
      ${showCl ? '' : tool('checklist', I.list, 'Checklist', 'C')}
      ${t.repeat ? '' : tool('repeat', I.repeat, 'Repeat', '⇧⌘R')}
      ${t.estimate || !feat('estimates') ? '' : tool('estimate', I.hourglass, 'Time estimate', '')}
      ${t.blockedBy || !feat('blockedBy') ? '' : tool('blocked', I.lock, 'Blocked by…', '')}
      ${t.deadline ? '' : tool('deadline', I.flag, 'Deadline', 'D')}
      ${t.waitingOn ? '' : tool('wait', I.waiting, 'Waiting on', 'W')}
      ${t.quad || !feat('matrix') ? '' : tool('quad', Mx.ICON.replace(/ style="[^"]*"/, ' stroke="currentColor"'), 'Matrix', '')}
      ${t.goalId ? '' : tool('goal', I.target, 'Link to a goal', '')}
      ${p || a ? '' : tool('list', I.move, 'Move to project', 'M')}
      <button type="button" class="tb" data-act="s-note" aria-label="Add a linked note" title="Add a linked note">${I.note}</button>
      ${t.status === 'open' && feat('timer') ? `<button type="button" class="tb" data-act="s-focus" aria-label="Start focus timer" title="Start focus timer (F)${t.focusMin ? ` · ${F.fmtFocus(t.focusMin)} so far` : ''}">${I.timer}</button>` : ''}
      ${attTool}
      <button class="btn-done" value="close">Done</button>
    </div>`}
  </form>`;
  autoGrow($('#sheet .sh-title')); hydrateAtt();
}

// ---------- actions ----------
function toggleTask(id) {
  const t = S.get(id);
  if (!t) return;
  if (t.status === 'open') {
    state.keep.add(id);
    state.pop.add(id); setTimeout(() => state.pop.delete(id), 700);
    haptic('success');
    S.update(id, { status: 'done', completedAt: Date.now() });
    let msg = 'Completed';
    if (t.repeat) { const n = spawnRepeat(S.get(id)); if (n) msg += ` · Next: ${fmtDate(n.when || n.deadline)}`; }
    toast(msg, () => { if (S.get(id)?.status === 'done') toggleTask(id); });
  } else {
    // Reopening a repeating to-do takes back its untouched next copy.
    const next = t.nextId && S.get(t.nextId);
    if (next && next.status === 'open' && next.updatedAt === next.createdAt) S.remove(next.id);
    S.update(id, { status: 'open', completedAt: null, nextId: null });
  }
}

// ---------- repeating to-dos ----------
function repeatText(r) {
  if (!r) return '';
  const n = r.every || 1, after = r.after ? ' after done' : '';
  if (r.unit === 'weekday') return 'Every weekday' + after;
  if (r.unit === 'day') return (n === 1 ? 'Daily' : `Every ${n} days`) + after;
  if (r.unit === 'week') return (n === 1 ? 'Weekly' : `Every ${n} weeks`) + (r.dow != null && !r.after ? ` on ${DOW_LONG[r.dow]}` : '') + after;
  if (r.unit === 'month') return (n === 1 ? 'Monthly' : `Every ${n} months`) + (r.dom && !r.after ? ` on day ${r.dom}` : '') + after;
  if (r.unit === 'year') return (n === 1 ? 'Yearly' : `Every ${n} years`) + after;
  return 'Repeats';
}
function nextDate(r, base) {
  const n = Math.max(1, r.every || 1);
  if (r.unit === 'day') return S.addDays(base, n);
  if (r.unit === 'weekday') { let d = S.addDays(base, 1); while ([0, 6].includes(D(d).getDay())) d = S.addDays(d, 1); return d; }
  if (r.unit === 'week') {
    if (r.dow == null || r.after) return S.addDays(base, 7 * n);
    let d = S.addDays(base, 1); while (D(d).getDay() !== r.dow) d = S.addDays(d, 1);
    return S.addDays(d, 7 * (n - 1));
  }
  const b = D(base);
  if (r.unit === 'month') {
    const y = b.getFullYear(), m = b.getMonth() + n, want = r.after ? b.getDate() : (r.dom || b.getDate());
    const last = new Date(y, m + 1, 0).getDate();
    return S.iso(new Date(y, m, Math.min(want, last), 12));
  }
  if (r.unit === 'year') return S.iso(new Date(b.getFullYear() + n, b.getMonth(), b.getDate(), 12));
  return S.addDays(base, 7);
}
// Same id on every device, so two devices never both add the next copy.
function nextIdFor(t, date) {
  let h = 0; for (const c of t.id + date) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return t.id.slice(0, 24) + h.toString(16).padStart(8, '0') + t.id.slice(-4);
}
function spawnRepeat(t) {
  if (!t || !t.repeat || t.status === 'open' || (t.nextId && S.get(t.nextId))) return null;
  const today = T(), r = t.repeat;
  const base = r.after ? today : isDated(t) ? t.when : t.deadline || today;
  let when = isDated(t) || !t.deadline ? nextDate(r, base) : null;
  if (when && !r.after) while (when < today && t.status === 'done') when = nextDate(r, when);   // skip missed dates
  const shift = when && isDated(t) ? daysBetween(t.when, when) : 0;
  const deadline = t.deadline ? (when ? (shift ? S.addDays(t.deadline, shift) : t.deadline) : nextDate(r, t.deadline)) : null;
  const id = nextIdFor(t, when || deadline);
  if (S.get(id)) { S.update(t.id, { nextId: id }); return null; }
  const n = S.create('task', { id, title: t.title, notes: t.notes, projectId: t.projectId, headingId: t.headingId, areaId: t.areaId, tagIds: [...t.tagIds],
    checklist: t.checklist.map(c => ({ ...c, done: false })), repeat: { ...r }, evening: t.evening, when, deadline, order: t.order, ...(t.remindTime ? { remindTime: t.remindTime, remindBy: t.remindBy } : {}) });
  S.update(t.id, { nextId: n.id });
  return n;
}
// ---------- reminders at a set time ----------
// task.remindTime "HH:MM" on its When date; remindAt is that moment in ms (this device's time zone),
// which the server uses to send the notification. Moving the date moves the reminder.
const remindAtFor = (when, hhmm) => { if (!hhmm || !when || when === 'someday') return null; const [h, m] = hhmm.split(':').map(Number); const d = D(when); d.setHours(h, m, 0, 0); return d.getTime(); };
S.onLocalChange((r, keys) => {
  if (r.type !== 'task' || !(keys.includes('when') || keys.includes('remindTime'))) return;
  if (!r.remindTime && !r.remindAt) return;
  const at = r.status === 'open' || keys.includes('remindTime') ? remindAtFor(r.when, r.remindTime) : r.remindAt;
  if (at !== (r.remindAt ?? null)) S.update(r.id, { remindAt: at });
});
const fmtTime = hhmm => { const [h, m] = hhmm.split(':').map(Number); return new Date(2000, 0, 1, h, m).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); };
function setReminder(tid, hhmm) {
  const t = S.get(tid); if (!t) return;
  if (!hhmm) { S.update(tid, { remindTime: null, remindAt: null }); return; }
  S.update(tid, { remindTime: hhmm, remindBy: Team.me() || null, ...(isDated(t) ? {} : { when: T(), evening: false }) });
  if (!S.get(tid).remindAt) S.update(tid, { remindAt: remindAtFor(S.get(tid).when, hhmm) });
  if (Y.user() && pushOk() && !(pushState && pushState.sub)) toast('Turn on notifications in Settings to get reminders on this device');
}
// A repeating to-do completed elsewhere (another device, Claude) gets its next copy here.
// ---------- light / dark ----------
const darkMQ = matchMedia('(prefers-color-scheme: dark)');
function applyTheme() {
  const dark = prefs.theme === 'dark' || ((prefs.theme || 'auto') === 'auto' && darkMQ.matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#141517' : '#ffffff');
}
// Palettes: accent, sidebar tint and area color, for light and dark (css/app.css).
const PALETTES = [['classic', 'Classic', ['#f4f5f7', '#2f6fe4', '#2e8540']], ['forest', 'Forest', ['#152e29', '#dbe8ca', '#e6ba73']], ['navy', 'Navy', ['#242b57', '#dce4ff', '#8eabff']],
  ['plum', 'Plum', ['#37263d', '#f2dcf5', '#d4a6ef']], ['terracotta', 'Terracotta', ['#512d25', '#ffe3d1', '#f0a287']], ['graphite', 'Graphite', ['#252c33', '#f7e9b5', '#eec666']]];
const ICON_SETS = [['color', 'Colorful', ['#2f6fe4', '#f2b100', '#e0464e', '#3a9a4a']], ['pastel', 'Pastel', ['#7fa7f0', '#f3cf6b', '#f09ca0', '#8fd0a0']], ['jewel', 'Jewel', ['#1f4fb8', '#c98a00', '#a3243b', '#11795e']],
  ['earth', 'Earth', ['#4f7a8a', '#c69a3c', '#b0603e', '#6c8b4a']], ['accent', 'One color', ['var(--blue)', 'var(--blue)', 'var(--blue)', 'var(--blue)']], ['mono', 'Gray', ['#6b7079', '#6b7079', '#6b7079', '#6b7079']]];
// ---------- text size: Auto follows the iPhone's Text Size (Dynamic Type) ----------
const TEXT_SIZES = [['auto', 'Auto'], ['1', 'Default'], ['1.15', 'Large'], ['1.3', 'Larger']];
function textScale() {
  const v = prefs.textSize || 'auto';
  if (v !== 'auto') return +v || 1;
  if (!matchMedia('(pointer: coarse)').matches) return 1;
  const p = document.createElement('span'); p.style.font = '-apple-system-body'; p.style.position = 'absolute'; p.style.visibility = 'hidden'; p.textContent = 'x';
  document.body.appendChild(p); const px = p.style.font ? parseFloat(getComputedStyle(p).fontSize) : 0; p.remove();
  return px ? Math.min(1.6, Math.max(1, px / 17)) : 1;
}
function applyTextSize() { const ts = Math.round(textScale() * 100) / 100; document.documentElement.style.setProperty('--ts', String(ts)); document.documentElement.classList.toggle('big-text', ts >= 1.2); }

// ---------- welcome tour: first launch, and for anyone who opens an invite link ----------
function showWelcome(force = false) {
  if (!force && localStorage.getItem('daybook.welcomed')) return;
  localStorage.setItem('daybook.welcomed', '1');
  const invited = !!Y.pendingInvite();
  const phone = isPhone();
  const slides = [
    { art: `<img src="icons/icon.svg" alt="" width="84" height="84">`, title: 'Welcome to Daybook', body: 'A calm home for your to-dos, projects and notes. It works without internet and keeps your devices in step when you are online.' },
    { art: emptyState('inbox', '', esc).match(/<svg[\s\S]*?<\/svg>/)[0], title: 'Capture, then plan', body: phone ? 'Tap + to add a to-do, or drag the + right where it belongs. Give it a date and it shows up in Today. Swipe right to schedule, swipe left to select.' : 'Press N or Space to add a to-do, or drag the + right where it belongs. Give it a date and it shows up in Today. Press ⌘K to jump anywhere.' },
    invited
      ? { art: emptyState('mine', '', esc).match(/<svg[\s\S]*?<\/svg>/)[0], title: 'A project is waiting for you', body: 'Someone shared a project with you. Create your account on the next screen and it appears in your sidebar. Comments, assignments and alerts keep you both in step.' }
      : { art: emptyState('today', '', esc).match(/<svg[\s\S]*?<\/svg>/)[0], title: 'Share and focus', body: 'Share a project to plan together, with comments, assignments and gentle nudges. Press F, or the timer, to focus on one thing at a time.' + (phone && !matchMedia('(display-mode: standalone)').matches ? ' Tip: Share › Add to Home Screen makes Daybook a real app.' : '') },
  ];
  let i = 0;
  let d = $('#welcome');
  if (!d) { d = document.createElement('dialog'); d.id = 'welcome'; d.className = 'prompt welcome'; d.setAttribute('aria-label', 'Welcome to Daybook'); document.body.appendChild(d); }
  const draw = () => {
    const sl = slides[i], last = i === slides.length - 1;
    d.innerHTML = `<div class="wl" aria-live="polite"><div class="wl-art">${sl.art}</div><h2>${esc(sl.title)}</h2><p>${esc(sl.body)}</p>
      <div class="wl-dots" aria-label="Step ${i + 1} of ${slides.length}">${slides.map((_, j) => `<i class="${j === i ? 'on' : ''}"></i>`).join('')}</div>
      <div class="wl-foot">${last ? '' : '<button class="btn" data-wl="skip">Skip</button>'}<button class="btn primary" data-wl="next">${last ? (invited ? 'Create my account' : 'Get started') : 'Next'}</button></div></div>`;
    d.querySelector('[data-wl="next"]').focus({ focusVisible: false });
  };
  d.onclick = e => {
    const b = e.target.closest('[data-wl]'); if (!b) return;
    if (b.dataset.wl === 'next' && i < slides.length - 1) { i++; haptic(); draw(); return; }
    d.close();
  };
  if (!d.open) d.showModal();
  draw();
}

function applyIcons() { if (prefs.icons && prefs.icons !== 'color') document.documentElement.dataset.icons = prefs.icons; else delete document.documentElement.dataset.icons; }
applyIcons();
function applyPalette() { if (prefs.palette && prefs.palette !== 'classic') document.documentElement.dataset.palette = prefs.palette; else delete document.documentElement.dataset.palette; }
applyPalette();
// The top button flips Light ↔ Dark from what is showing now; Auto is chosen in Settings › Appearance.
const isDarkNow = () => document.documentElement.dataset.theme === 'dark';
function setTheme(v) { prefs.theme = v; savePrefs(); applyTheme(); renderSidebar(); if (state.route.name === 'settings') renderMain(); }
darkMQ.addEventListener?.('change', applyTheme);
applyTheme();

// ---------- phone: swipe right = When, swipe left = select (like Things) ----------
function togglePick(id) {
  state.pick = true; state.sel = null;
  state.multi.has(id) ? state.multi.delete(id) : state.multi.add(id);
  if (!state.multi.size) state.pick = false;
  paintSel();
}
function endPick() { state.pick = false; state.multi.clear(); state.sel = null; paintSel(); }
function renderSelbar() {
  const bar = $('#selbar'); if (!bar) return;
  const on = state.pick && state.multi.size > 0;
  bar.hidden = !on; document.body.classList.toggle('picking', on);
  if (!on) return;
  bar.innerHTML = `<button class="sb-done" data-sb="done">Done</button><span class="sb-n">${state.multi.size} selected</span><span class="flex"></span>
    <button class="tb" data-sb="when" aria-label="When">${I.upcoming}</button><button class="tb" data-sb="move" aria-label="Move">${I.move}</button>
    <button class="tb" data-sb="delete" aria-label="Delete">${I.trash}</button><button class="tb" data-sb="more" aria-label="More">${I.more}</button>`;
}
async function askWhen(n) {
  const r = await ask({ title: n > 1 ? `When (${n} to-dos)` : 'When', fields: [{ type: 'choice', stack: true, options: [
    { value: 'today', label: 'Today', primary: true }, { value: 'evening', label: 'This Evening' }, { value: 'tomorrow', label: 'Tomorrow' },
    { value: 'someday', label: 'Someday' }, { value: 'pick', label: 'Pick a date…' }, { value: 'none', label: 'Remove date' }] }] });
  if (!r) return null;
  if (r.value === 'pick') { const d = await ask({ title: 'Pick a date', fields: [{ type: 'date', name: 'd', value: T() }] }); return d && d.d ? { when: d.d, evening: false } : null; }
  return { today: { when: T(), evening: false }, evening: { when: T(), evening: true }, tomorrow: { when: S.addDays(T(), 1), evening: false }, someday: { when: 'someday', evening: false }, none: { when: null, evening: false } }[r.value];
}
$('#selbar').addEventListener('click', async e => {
  const b = e.target.closest('[data-sb]'); if (!b) return;
  const ids = [...state.multi].filter(id => S.get(id)); const n = ids.length;
  switch (b.dataset.sb) {
    case 'done': endPick(); return;
    case 'when': { const ch = await askWhen(n); if (ch) { ids.forEach(id => S.update(id, ch)); toast(n > 1 ? `${n} to-dos moved` : 'Moved'); endPick(); } return; }
    case 'move': await bulkMoveIds(ids); endPick(); return;
    case 'delete': state.sel = null; bulkDelete(); endPick(); return;
    case 'more': {
      const r = await ask({ title: `${n} selected`, fields: [{ type: 'choice', stack: true, options: [
        { value: 'done', label: 'Complete' }, { value: 'deadline', label: 'Deadline…' }, { value: 'dup', label: 'Duplicate' }, { value: 'cancel', label: 'Cancel to-do' }] }] });
      if (!r) return;
      if (r.value === 'done') ids.forEach(id => { if (S.get(id).status === 'open') toggleTask(id); });
      if (r.value === 'cancel') ids.forEach(id => S.update(id, { status: 'canceled', completedAt: Date.now() }));
      if (r.value === 'dup') { duplicateTasks(); }
      if (r.value === 'deadline') { const d = await ask({ title: 'Deadline', fields: [{ type: 'date', name: 'd', value: T() }] }); if (d) ids.forEach(id => S.update(id, { deadline: d.d || null })); }
      endPick(); return;
    }
  }
});
{
  let sw = null;
  const main = $('#main');
  main.addEventListener('touchstart', e => {
    const row = e.target.closest('.task'); if (!row || e.touches.length > 1 || e.target.closest('.cb')) { sw = null; return; }
    sw = { row, x: e.touches[0].clientX, y: e.touches[0].clientY, dx: 0, on: false };
  }, { passive: true });
  main.addEventListener('touchmove', e => {
    if (!sw) return;
    const dx = e.touches[0].clientX - sw.x, dy = e.touches[0].clientY - sw.y;
    if (!sw.on) {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { sw = null; return; }
      if (Math.abs(dx) < 14 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
      sw.on = true; sw.row.classList.add('swiping');
    }
    e.preventDefault();
    sw.dx = Math.max(-110, Math.min(110, dx));
    sw.row.style.transform = `translateX(${sw.dx}px)`;
    sw.row.classList.toggle('sw-when', sw.dx > 60); sw.row.classList.toggle('sw-pick', sw.dx < -60);
  }, { passive: false });
  const end = () => {
    if (!sw || !sw.on) { sw = null; return; }
    const { row, dx } = sw; sw = null;
    row.classList.remove('swiping', 'sw-when', 'sw-pick'); row.style.transform = '';
    const id = row.dataset.id;
    if (Math.abs(dx) > 60) haptic();
    if (dx > 60) { if (state.pick) endPick(); askWhen(1).then(ch => { if (ch) { S.update(id, ch); toast(ch.when ? `Moved to ${fmtDate(ch.when)}` : 'Date removed'); } }); }
    else if (dx < -60) togglePick(id);
    swallow = { row, until: Date.now() + 450 };   // the click on the row that may follow the swipe
  };
  let swallow = null;
  addEventListener('click', ev => { if (swallow && Date.now() < swallow.until && ev.target.closest?.('.task') === swallow.row) { ev.stopPropagation(); ev.preventDefault(); } swallow = null; }, true);
  main.addEventListener('touchend', end); main.addEventListener('touchcancel', end);
}

// ---------- attachments (photos and files on a to-do) ----------
let attIndex = null;   // taskId -> count, rebuilt after each change
S.subscribe(() => { attIndex = null; });
function attCount(taskId) {
  if (!attIndex) { attIndex = new Map(); for (const a of S.list('attachment')) attIndex.set(a.taskId, (attIndex.get(a.taskId) || 0) + 1); }
  return attIndex.get(taskId) || 0;
}
function fmtSize(b) { return b >= 1e6 ? (b / 1e6).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1000)) + ' KB'; }
function attBlock(t) {
  const list = S.list('attachment', a => a.taskId === t.id);
  if (!list.length) return '';
  return `<div class="att">${list.map(a => `<div class="att-item">
      <button type="button" class="att-open" data-act="att-open" data-id="${a.id}" title="${esc(a.name)}">${a.mime.startsWith('image/') ? `<img data-att-img="${a.id}" alt="${esc(a.name)}"${attUrls.has(a.id) ? ` src="${attUrls.get(a.id)}"` : ''}>` : `<span class="att-file">${I.clip}<span>${esc(a.name)}<br><span class="muted small">${fmtSize(a.size)}</span></span></span>`}</button>
      <button type="button" class="att-x" data-act="att-del" data-id="${a.id}" aria-label="Remove ${esc(a.name)}">${I.x}</button></div>`).join('')}</div>`;
}
// The file itself is not in the record: it stays on this device (IndexedDB) and is
// uploaded to the Daybook server's disk; other devices download it when opened.
const MAX_FILE = 25 * 1024 * 1024;
const attUrls = new Map();   // attachment id -> object URL for thumbnails
async function fileBlob(id) {
  let b = await S.getMeta('file:' + id).catch(() => null);
  if (!b && Y.user()) { b = await Y.downloadFile(id).catch(() => null); if (b) S.setMeta('file:' + id, b).catch(() => {}); }
  return b;
}
async function hydrateAtt() {
  for (const img of document.querySelectorAll('#sheet img[data-att-img]:not([src])')) {
    const id = img.dataset.attImg;
    if (!attUrls.has(id)) { const b = await fileBlob(id); if (!b) continue; attUrls.set(id, URL.createObjectURL(b)); }
    img.src = attUrls.get(id);
  }
}
async function shrinkImage(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = url; });
    const k = Math.min(1, 2000 / Math.max(img.width, img.height));
    const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return await new Promise(ok => c.toBlob(ok, 'image/jpeg', .85));
  } finally { URL.revokeObjectURL(url); }
}
async function addAttachments(taskId, files) {
  const t = S.get(taskId); if (!t) return;
  for (const f of files) {
    let blob = f, mime = f.type || 'application/octet-stream', name = f.name || 'file';
    if (/^image\/(jpeg|png|webp|heic|heif)/.test(mime)) { const b = await shrinkImage(f).catch(() => null); if (b) { blob = b; mime = 'image/jpeg'; name = name.replace(/\.\w+$/, '') + '.jpg'; } }
    if (blob.size > MAX_FILE) { toast(`${name} is too big (${fmtSize(blob.size)}). The limit is 25 MB.`); continue; }
    const a = S.create('attachment', { taskId, projectId: t.projectId || null, name, mime, size: blob.size, stored: false });
    await S.setMeta('file:' + a.id, blob);
  }
  if (state.openTask === taskId) renderSheet();
  uploadSoon();
}
$('#att-input').addEventListener('change', e => { const files = [...e.target.files]; e.target.value = ''; if (state.openTask && files.length) addAttachments(state.openTask, files); });
async function openAttachment(id) {
  const a = S.get(id); if (!a) return;
  const b = await fileBlob(id);
  if (!b) { toast(Y.user() ? 'This file has not reached the server yet. Try again in a moment.' : 'Sign in to sync to get this file.'); return; }
  const url = URL.createObjectURL(b);
  if (a.mime.startsWith('image/')) ask({ title: a.name, ok: 'Close', info: true, extra: `<img class="att-big" src="${url}" alt="${esc(a.name)}"><p><a href="${url}" download="${esc(a.name)}">Save a copy</a></p>` });
  else { const link = document.createElement('a'); link.href = url; link.download = a.name; link.target = '_blank'; document.body.append(link); link.click(); link.remove(); }
  setTimeout(() => URL.revokeObjectURL(url), 120000);
}
// Upload files whose record has reached the server.
let uploading = false, upTimer = null;
function uploadSoon() { clearTimeout(upTimer); upTimer = setTimeout(uploadPending, 1500); }
async function uploadPending() {
  if (uploading || !Y.user() || !navigator.onLine) return;
  uploading = true;
  try {
    for (const a of S.list('attachment', a => !a.stored)) {
      if (a._dirty) { uploadSoon(); continue; }   // the record goes first (sync)
      const b = await S.getMeta('file:' + a.id).catch(() => null);
      if (!b) continue;   // added on another device, which uploads it
      try { await Y.uploadFile(a.id, b); S.update(a.id, { stored: true }); }
      catch (err) { toast(`Couldn't upload ${a.name}: ${err.message}`); break; }
    }
  } finally { uploading = false; }
}
// Attachments follow their to-do: same project (so sharing works), and gone when it is deleted.
function sweepAttachments() {
  for (const a of S.list('attachment')) {
    if (a.entryId) { if (!S.get(a.entryId)) S.update(a.id, { deleted: true }); continue; }   // journal photos follow their entry
    if (a.prayerId) { const p = S.get(a.prayerId); if (!p || p.deleted) S.update(a.id, { deleted: true }); continue; }   // prayer photos follow their person
    const t = S.get(a.taskId);
    if (!t || t.deleted) S.update(a.id, { deleted: true });
    else if ((t.projectId || null) !== (a.projectId || null)) S.update(a.id, { projectId: t.projectId || null });
  }
}

// To-dos from Siri or the Reminders Shortcut arrive with captured: true; read their typed dates and #tags once.
function sweepCaptured() {
  for (const t of S.list('task', t => t.captured && !t.deleted)) { S.update(t.id, { captured: false }); pullTags(t.id); }
}
function sweepRepeats() {
  const since = Date.now() - 14 * 86400000;
  for (const t of S.list('task', t => t.repeat && t.status === 'done' && !t.nextId && (t.completedAt || 0) > since)) spawnRepeat(t);
}

// ---------- typed dates at the end of a title: "Call Pedro fri", "Pay rent due dec 1", "amanhã" ----------
const fold = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const WD = { sun: 0, sunday: 0, domingo: 0, dom: 0, mon: 1, monday: 1, segunda: 1, seg: 1, 'segunda-feira': 1, tue: 2, tues: 2, tuesday: 2, terca: 2, ter: 2, 'terca-feira': 2, wed: 3, wednesday: 3, quarta: 3, qua: 3, 'quarta-feira': 3,
  thu: 4, thur: 4, thurs: 4, thursday: 4, quinta: 4, qui: 4, 'quinta-feira': 4, fri: 5, friday: 5, sexta: 5, sex: 5, 'sexta-feira': 5, sat: 6, saturday: 6, sabado: 6, sab: 6 };
const MO = { jan: 0, january: 0, janeiro: 0, feb: 1, february: 1, fev: 1, fevereiro: 1, mar: 2, march: 2, marco: 2, apr: 3, april: 3, abr: 3, abril: 3, may: 4, mai: 4, maio: 4, jun: 5, june: 5, junho: 5,
  jul: 6, july: 6, julho: 6, aug: 7, august: 7, ago: 7, agosto: 7, sep: 8, sept: 8, september: 8, set: 8, setembro: 8, oct: 9, october: 9, out: 9, outubro: 9, nov: 10, november: 10, novembro: 10, dec: 11, december: 11, dez: 11, dezembro: 11 };
function dateFrom(phrase) {
  const p = fold(phrase).replace(/^(on|this|next|the|na|no|nesta|neste|proxima|proximo|em|de)\s+/, '').trim(), today = T();
  const isNext = /^(next|proxima|proximo)\s/.test(fold(phrase));
  if (['today', 'tod', 'hoje'].includes(p)) return { when: today };
  if (['tonight', 'this evening', 'evening', 'hoje a noite', 'a noite', 'noite'].includes(p) || fold(phrase) === 'this evening') return { when: today, evening: true };
  if (['tomorrow', 'tmrw', 'tmr', 'tom', 'amanha'].includes(p)) return { when: S.addDays(today, 1) };
  if (['someday', 'algum dia', 'um dia'].includes(p)) return { when: 'someday' };
  if (['week', 'semana'].includes(p) && isNext) { let d = S.addDays(today, 1); while (D(d).getDay() !== 1) d = S.addDays(d, 1); return { when: d }; }
  if (p in WD) { let d = S.addDays(today, 1); while (D(d).getDay() !== WD[p]) d = S.addDays(d, 1); return { when: d }; }
  let m;
  if ((m = p.match(/^(?:in\s+|em\s+)?(\d{1,2})\s*(d|days?|dias?|w|weeks?|semanas?)$/)) && /^(in|em)\s/.test(fold(phrase).replace(/^(on|this)\s+/, ''))) return { when: S.addDays(today, +m[1] * (/^(w|week|semana)/.test(m[2]) ? 7 : 1)) };
  const mk = (mo, day) => { if (mo < 0 || mo > 11 || day < 1 || day > 31) return null; const y = new Date().getFullYear(); let d = S.iso(new Date(y, mo, day, 12)); if (d < today) d = S.iso(new Date(y + 1, mo, day, 12)); return { when: d }; };
  if ((m = p.match(/^([a-z]+)\.?\s+(\d{1,2})(?:st|nd|rd|th)?$/)) && m[1] in MO) return mk(MO[m[1]], +m[2]);
  if ((m = p.match(/^(\d{1,2})\s+(?:de\s+)?([a-z]+)\.?$/)) && m[2] in MO) return mk(MO[m[2]], +m[1]);
  if ((m = p.match(/^(\d{1,2})\/(\d{1,2})$/))) return mk(+m[1] - 1, +m[2]);
  return null;
}
// Looks at the last 1–4 words of a title (optionally after "due", "by" or "até") and turns them into a date.
function parseTitleDate(title) {
  const words = title.trim().split(/\s+/);
  for (let n = Math.min(4, words.length - 1); n >= 1; n--) {
    let tail = words.slice(-n).join(' '), rest = words.slice(0, -n);
    let deadline = false;
    const lastRest = fold(rest[rest.length - 1] || '');
    if (['due', 'by', 'ate'].includes(lastRest)) { deadline = true; rest = rest.slice(0, -1); }
    if (!rest.length) continue;
    const r = dateFrom(tail);
    if (!r) continue;
    if (deadline) return r.when === 'someday' ? null : { title: rest.join(' '), deadline: r.when };
    return { title: rest.join(' '), ...r };
  }
  return null;
}

// ---------- Quick Entry: #/add?t=Title&n=Notes (Apple Shortcuts, bookmarks) ----------
function quickEntryFromHash() {
  if (!location.hash.startsWith('#/add')) return false;
  const q = new URLSearchParams(location.hash.split('?')[1] || '');
  const title = (q.get('t') || q.get('title') || '').trim();
  if (title) {
    const t = S.create('task', { title, notes: q.get('n') || q.get('notes') || '', order: topOrder() });
    pullTags(t.id);
    toast('Added: ' + S.get(t.id).title);
  }
  history.replaceState(null, '', '#/inbox'); render();
  if (!title) setTimeout(() => newTodo(), 60);   // the app icon's "New to-do" shortcut
  return true;
}

function quickAdd(text, extra = {}) {
  const v = viewData(state.route) || {};
  const tagIds = [];
  const title = text.replace(/(^|\s)#([\p{L}\p{N}_-]+)/gu, (_, sp, name) => { tagIds.push(S.tagByName(name).id); return sp; }).replace(/\s+/g, ' ').trim();
  for (const id of state.tags) if (!tagIds.includes(id)) tagIds.push(id);
  const t = S.create('task', { title, tagIds, order: topOrder(), ...structuredClone(v.defaults || {}), ...extra });
  if (state.route.name === 'anytime' || (state.route.name === 'logbook')) toast('Added to Inbox');
  return t;
}

let toastTimer, undoFn = null;
let toastExtra = null;
function toast(msg, undo, label = 'Undo', extra = null) {
  const el = $('#toast');
  undoFn = undo || null; toastExtra = extra;
  el.innerHTML = esc(msg) + (extra ? ` <button data-act="toast-extra">${esc(extra.label)}</button>` : '') + (undo ? ` <button data-act="undo">${esc(label)}</button>` : '');
  el.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { el.classList.remove('show'); undoFn = null; }, undo ? 6000 : 2200);
}
function deleteTask(id) {
  const t = S.get(id); if (!t) return;
  S.update(id, { deleted: true });
  toast('To-do deleted', () => S.update(id, { deleted: false }));
}

function ask({ title, fields = [], ok = 'OK', danger = false, extra = '', info = false }) {
  return new Promise(resolve => {
    const d = $('#prompt');
    d.innerHTML = `<form method="dialog" class="pr">
      <h2>${esc(title)}</h2>${extra}
      ${fields.map(f => f.type === 'date' ? `<input type="date" name="${f.name}" value="${esc(f.value || '')}" aria-label="${esc(f.name)}">` : f.type === 'choice'
        ? `<div class="pr-choice${f.stack ? ' stack' : ''}">${f.options.map(o => `<button value="${o.value}" class="btn${o.primary ? ' primary' : ''}">${esc(o.label)}</button>`).join('')}</div>`
        : `<input name="${f.name}" value="${esc(f.value || '')}" placeholder="${esc(f.placeholder || '')}" aria-label="${esc(f.placeholder || f.name)}">`).join('')}
      <div class="pr-foot">${fields.some(f => f.type === 'choice') ? '' : `<button value="ok" class="btn ${danger ? 'danger-fill' : 'primary'}">${esc(ok)}</button>`}${info ? '' : '<button value="" class="btn" formnovalidate>Cancel</button>'}</div>
    </form>`;
    d.onclose = () => {
      const val = d.returnValue;
      if (!val) return resolve(null);
      const out = { value: val };
      d.querySelectorAll('input[name]').forEach(i => out[i.name] = i.value);
      resolve(out);
    };
    d.returnValue = '';
    d.showModal();
    const first = d.querySelector('input'); if (first) first.focus();
  });
}

async function closeProject(id) {
  const p = S.get(id); if (!p) return;
  const open = S.list('task', t => t.projectId === id && t.status === 'open');
  const r = await ask({ title: p.title || 'New Project', extra: open.length ? `<p class="muted">${open.length} open to-do${open.length > 1 ? 's' : ''}. Completing or canceling marks them the same way. Archive keeps them as they are, out of sight.</p>` : '',
    fields: [{ type: 'choice', stack: true, options: [{ value: 'done', label: 'Mark as Completed', primary: true }, { value: 'canceled', label: 'Mark as Canceled' }, { value: 'archived', label: 'Archive' }] }] });
  if (!r) return;
  const now = Date.now();
  if (r.value !== 'archived') open.forEach(t => S.update(t.id, { status: r.value, completedAt: now }));
  S.update(id, { status: r.value, completedAt: now });
  toast(`Project ${r.value === 'done' ? 'completed' : r.value}`, () => {
    open.forEach(t => S.update(t.id, { status: 'open', completedAt: null }));
    S.update(id, { status: 'open', completedAt: null });
  });
}
function reopenProject(id) { S.update(id, { status: 'open', completedAt: null }); }

// A clean checklist of a project's open to-dos: Share sheet on iPhone, print dialog on the Mac.
async function printChecklist(p) {
  const heads = S.list('heading', h => h.projectId === p.id), open = S.list('task', t => t.projectId === p.id && t.status === 'open');
  const groups = [{ title: '', tasks: open.filter(t => !t.headingId || !heads.some(h => h.id === t.headingId)) }, ...heads.map(h => ({ title: h.title, tasks: open.filter(t => t.headingId === h.id) }))].filter(g => g.tasks.length);
  const line = t => `☐ ${t.title || 'New To-Do'}${t.deadline ? ` (due ${fmtDate(t.deadline)})` : ''}${t.checklist.filter(c => !c.done).map(c => `\n    ☐ ${c.title}`).join('')}`;
  const text = `${p.title || 'Checklist'}\n\n` + groups.map(g => (g.title ? g.title + '\n' : '') + g.tasks.map(line).join('\n')).join('\n\n');
  if (isPhone() && navigator.share) { try { await navigator.share({ title: p.title || 'Checklist', text }); } catch { /* closed */ } return; }
  const w = window.open('', '_blank');
  if (!w) { await navigator.clipboard?.writeText(text).catch(() => {}); toast('Copied the checklist'); return; }
  const li = t => `<li><span class="b"></span>${esc(t.title || 'New To-Do')}${t.deadline ? ` <small>due ${esc(fmtDate(t.deadline))}</small>` : ''}${t.checklist.some(c => !c.done) ? `<ul>${t.checklist.filter(c => !c.done).map(c => `<li><span class="b"></span>${esc(c.title)}</li>`).join('')}</ul>` : ''}</li>`;
  w.document.write(`<!doctype html><meta charset="utf-8"><title>${esc(p.title || 'Checklist')}</title><style>body{font:15px/1.5 -apple-system,system-ui,sans-serif;margin:40px;color:#111}h1{font-size:22px;margin:0 0 4px}p{color:#777;margin:0 0 20px;font-size:12px}h2{font-size:15px;margin:22px 0 6px;border-bottom:1px solid #ddd;padding-bottom:4px}ul{list-style:none;padding:0;margin:0}ul ul{margin-left:28px}li{margin:6px 0}.b{display:inline-block;width:13px;height:13px;border:1.5px solid #555;border-radius:3px;margin-right:10px;vertical-align:-2px}small{color:#777}</style>
    <h1>${esc(p.title || 'Checklist')}</h1><p>${esc(new Date().toLocaleDateString([], { dateStyle: 'long' }))}</p>${groups.map(g => (g.title ? `<h2>${esc(g.title)}</h2>` : '') + `<ul>${g.tasks.map(li).join('')}</ul>`).join('')}`);
  w.document.close(); w.focus(); setTimeout(() => w.print(), 250);
}
async function projectMenu() {
  const p = S.get(state.route.id);
  const r = await ask({ title: p.title || 'New Project', fields: [{ type: 'choice', stack: true, options: [
    { value: 'heading', label: 'Add heading' }, { value: 'note', label: 'New note in this project' }, { value: 'deadline', label: p.deadline ? 'Change deadline' : 'Add deadline' },
    { value: 'area', label: 'Move to area' }, { value: 'share', label: 'Share…' }, ...(Team.shared(p.id) ? [{ value: 'activity', label: 'Activity' }] : []), { value: 'color', label: 'Change color' }, ...(feat('routines') ? [{ value: 'routine', label: p.routine ? 'Stop treating as a routine' : 'Treat as a routine (folds on Today)' }] : []), { value: 'duplicate', label: 'Duplicate project' }, { value: 'print', label: 'Print or share as a checklist' }, { value: 'close', label: 'Complete, cancel or archive…' }, { value: 'delete', label: 'Delete project' }] }] });
  if (!r) return;
  if (r.value === 'heading') { const hd = S.create('heading', { title: '', projectId: p.id }); setTimeout(() => $(`.h2-input[data-heading="${hd.id}"]`)?.focus(), 40); }
  if (r.value === 'deadline') { const d = await ask({ title: 'Deadline', fields: [{ type: 'date', name: 'd', value: p.deadline }], ok: 'Save', extra: p.deadline ? '<p class="muted">Clear the date to remove it.</p>' : '' }); if (d) S.update(p.id, { deadline: d.d || null }); }
  if (r.value === 'area') { const a = await ask({ title: 'Move to area', fields: [{ type: 'choice', stack: true, options: [{ value: 'none', label: 'No area' }, ...S.list('area').map(a => ({ value: a.id, label: a.title || 'New Area', primary: a.id === p.areaId }))] }] }); if (a) S.update(p.id, { areaId: a.value === 'none' ? null : a.value }); }
  if (r.value === 'note') newNote({ projectId: p.id, areaId: null });
  if (r.value === 'duplicate') duplicateProject(p);
  if (r.value === 'routine') { S.update(p.id, { routine: !p.routine }); toast(p.routine ? 'No longer a routine' : 'Routine: on Today its to-dos fold into one line'); }
  if (r.value === 'print') printChecklist(p);
  if (r.value === 'color') { const c = await pickColor('Project color', PROJECT_COLORS, p.color); if (c) S.update(p.id, { color: c }); }
  if (r.value === 'close') closeProject(p.id);
  if (r.value === 'share') shareProject(p);
  if (r.value === 'activity') {
    const list = Team.activity(p.id).slice(0, 60);
    await ask({ title: 'Activity', info: true, ok: 'Close', extra: `<div class="activity">${list.length ? list.map(a => `<div class="act">${Team.avatar(a.by, esc)}<div><b>${esc(Team.nameOf(a.by))}</b> ${esc(a.text)}<div class="muted small">${esc(whenText(a.createdAt))}</div></div></div>`).join('') : '<p class="muted">Nothing yet. Changes either of you make to to-dos show up here.</p>'}</div>` });
  }
  if (r.value === 'delete') {
    if (!(await ask({ title: `Delete "${p.title || 'this project'}"?`, extra: '<p class="muted">Its to-dos are deleted too.</p>', ok: 'Delete', danger: true }))) return;
    S.remove(p.id); go(matchMedia(PHONE_MQ).matches ? '#/' : '#/today');
  }
}
async function areaMenu() {
  const a = S.get(state.route.id);
  const r = await ask({ title: a.title || 'New Area', fields: [{ type: 'choice', stack: true, options: [{ value: 'project', label: 'New project in this area' }, { value: 'note', label: 'New note in this area' }, { value: 'color', label: 'Change color' }, { value: 'delete', label: 'Delete area' }] }] });
  if (!r) return;
  if (r.value === 'color') { const c = await pickColor('Area color', AREA_COLORS, a.color || AREA_COLORS[0]); if (c) S.update(a.id, { color: c }); }
  if (r.value === 'note') newNote({ areaId: a.id, projectId: null });
  if (r.value === 'project') { const p = S.create('project', { title: '', areaId: a.id, color: PROJECT_COLORS[S.list('project').length % PROJECT_COLORS.length] }); go('#/project/' + p.id); setTimeout(() => $('[data-field="ptitle"]')?.focus(), 40); }
  if (r.value === 'delete') {
    if (!(await ask({ title: `Delete area "${a.title || 'New Area'}"?`, extra: '<p class="muted">Its projects and to-dos are kept and move out of the area.</p>', ok: 'Delete', danger: true }))) return;
    S.remove(a.id); go(matchMedia(PHONE_MQ).matches ? '#/' : '#/today');
  }
}

async function newList() {
  const r = await ask({ title: 'New list', fields: [{ type: 'choice', options: [{ value: 'project', label: 'Project', primary: true }, { value: 'area', label: 'Area' }] }],
    extra: '<p class="muted">A project is something with an end, like "Prayer letter". An area is a part of life you keep up, like "Ministry" or "Home", and can hold projects.</p>' });
  if (!r) return;
  if (r.value === 'project') {
    const areaId = state.route.name === 'area' ? state.route.id : null;
    const p = S.create('project', { title: '', areaId, color: PROJECT_COLORS[S.list('project').length % PROJECT_COLORS.length] });
    go('#/project/' + p.id); setTimeout(() => $('[data-field="ptitle"]')?.focus(), 30);
  } else {
    const a = S.create('area', { title: '' });
    go('#/area/' + a.id); setTimeout(() => $('[data-field="atitle"]')?.focus(), 30);
  }
}

function download(name, text) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// ---------- events ----------
document.addEventListener('click', async e => {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  const act = el.dataset.act;
  const row = el.closest('.task');
  const tid = state.openTask;
  if (act === 'close-project') e.preventDefault();
  switch (act) {
    case 'close-project': closeProject(el.dataset.id); break;
    case 'project-menu': projectMenu(); break;
    case 'ai-prov': case 'ai-save': case 'ai-test': case 'ai-off': case 'ai-ramble': case 'ai-ramble-go': case 'ai-ramble-back': case 'ai-ramble-add': case 'ai-brief': case 'ai-brief-new': case 'ai-org': A.action(act, el); break;
    case 'mail-edit': mailCache.editing = true; renderMain(); break;
    case 'mail-cancel': mailCache.editing = false; renderMain(); break;
    case 'people-remove': loadPeople({ do: 'remove', email: el.dataset.email }); break;
    case 'check-update': checkForUpdate(true); break;
    case 'install-app': if (installEvt) { const ev = installEvt; ev.prompt(); ev.userChoice.then(c => { if (c.outcome === 'accepted') { installEvt = null; renderMain(); } }).catch(() => {}); } break;
    case 'do-update': doUpdate(); break;
    case 'sync-now': Y.syncNow(); break;
    case 'organize': state.orgOpen = !state.orgOpen; orgPicked.clear(); renderMain(); break;
    case 'org-skip': { const q = orgList[0]; if (q) { O.skip(q.key); A.orgAnswered(q.key); } renderMain(); break; }
    case 'goals-edit': editGoals(); break;
    case 'board-toggle': { const id = state.route.id; prefs.boards = { ...(prefs.boards || {}), [id]: !prefs.boards?.[id] }; savePrefs(); renderMain(); break; }
    case 'board-heading': { const hd = S.create('heading', { title: '', projectId: state.route.id }); setTimeout(() => $(`.h2-input[data-heading="${hd.id}"]`)?.focus(), 40); break; }
    case 'goal-toggle': { const g = S.get(el.dataset.id); if (g) S.update(g.id, { done: !g.done }); break; }
    case 'day-panel': state.dayPanel = el.dataset.v || null; renderMain(); break;
    case 'day-done': setDayLog(el.dataset.v); state.dayPanel = null; toast(el.dataset.v === 'plan' ? 'Day planned. One thing at a time.' : 'Day closed. Rest well.'); renderMain(); break;
    case 'dp-move': { const v = el.dataset.v, when = v === 'today' ? T() : v === 'tomorrow' ? S.addDays(T(), 1) : 'someday'; S.update(el.dataset.id, { when, evening: false }); break; }
    case 'dp-est': S.update(el.dataset.id, { estimate: +el.dataset.v }); break;
    case 'org-ans': {
      const q = orgList[0]; if (!q) break;
      const [label, patch] = q.options[+el.dataset.i];
      O.skip(q.key); A.orgAnswered(q.key);
      if (patch && patch.open) { state.orgOpen = false; go('#/project/' + q.task.id); break; }
      if (patch && patch.nudge) { Y.pushApi('nudge', { task: q.task.id }).then(r => toast(r.sent ? `Nudged ${Team.plainName(q.task.assignee)}` : `${Team.plainName(q.task.assignee)} hasn't turned on notifications yet`), err => toast(err.message)); renderMain(); break; }
      if (patch) { const before = Object.fromEntries(Object.keys(patch).map(k => [k, q.task[k]])); S.update(q.task.id, patch); toast(`${label}: ${q.task.title}`, () => S.update(q.task.id, before)); }
      renderMain(); break;
    }
    case 'org-pick-done': {
      const q = orgList[0]; if (!q) break;
      const ids = q.tasks.filter(t => orgPicked.has(t.id)).map(t => t.id);
      const first = Math.min(...q.tasks.map(t => t.order)) - ids.length - 1;
      ids.forEach((id, i) => S.update(id, { order: first + i }));
      O.skip(q.key); orgPicked.clear(); renderMain(); break;
    }
    case 'copy': navigator.clipboard?.writeText(el.dataset.text).then(() => toast('Copied'), () => toast('Select it and copy')); break;
    case 'tok-new': newToken(); break;
    case 'siri-setup': siriSetup(el); break;
    case 'feed-add': addFeed(); break;
    case 'feed-fix': { const f = S.get(el.dataset.id); if (f) fixFeed(f); break; }
    case 'feed-del': { const f = S.get(el.dataset.id); if (f && await ask({ title: `Remove “${f.title}”?`, extra: '<p class="muted">Its events leave your Calendar. The calendar itself is not touched.</p>', ok: 'Remove', danger: true })) { S.remove(f.id); renderMain(); } break; }
    case 'feed-color': { const f = S.get(el.dataset.id); const c = f && await pickColor('Calendar color', PROJECT_COLORS, f.color); if (c) { S.update(f.id, { color: c }); renderMain(); } break; }
    case 'tok-revoke':
      if (await ask({ title: `Disconnect "${el.dataset.label}"?`, extra: '<p class="muted">It can no longer read or change your Daybook. You can connect it again later.</p>', ok: 'Disconnect', danger: true })) {
        try { await Y.revokeToken(el.dataset.id); tokenCache = null; renderMain(); } catch (err) { toast(err.message); }
      }
      break;
    case 'wait-who': {
      const t = S.get(state.openTask); if (!t) break;
      const e = el.dataset.email, on = t.waitingOn?.email === e;
      S.update(t.id, { waitingOn: { since: T(), ...t.waitingOn, who: on ? '' : Team.plainName(e), email: on ? null : e } });
      state.panel = null; renderSheet(); break;
    }
    case 'my-name': break;
    case 'sync-signout': if (await ask({ title: 'Sign out of sync?', extra: '<p class="muted">Your tasks stay on this device. They stop syncing until you sign in again.</p>', ok: 'Sign out' })) { await Y.signOut(); render(); } break;
    case 'area-menu': areaMenu(); break;
    case 'reopen-project': reopenProject(state.route.id); break;
    case 'toggle': toggleTask(row.dataset.id); break;
    case 'open': if (state.pick) togglePick(row.dataset.id); else openSheet(row.dataset.id); break;
    case 'tag': { const id = el.dataset.tag; if (!id) state.tags.clear(); else state.tags.has(id) ? state.tags.delete(id) : state.tags.add(id); renderMain(); break; }
    case 'new-list': newList(); break;
    case 'show-done': state.showDone = !state.showDone; renderMain(); break;
    case 'add-heading': { const hd = S.create('heading', { title: '', projectId: state.route.id }); setTimeout(() => $(`[data-heading="${hd.id}"]`)?.focus(), 30); break; }
    case 'add-in-heading': newTodo({ headingId: el.dataset.heading }); break;
    case 'new-todo': newTodo(); break;
    case 'area-collapse': prefs.collapsed = prefs.collapsed || {}; prefs.collapsed[el.dataset.area] = !prefs.collapsed[el.dataset.area]; savePrefs(); renderSidebar(); break;
    case 'find': quickFind(); break;
    case 'move-heading': moveHeadingMenu(el.dataset.heading); break;
    case 'del-heading': {
      const hd = S.get(el.dataset.heading);
      const n = S.list('task', t => t.headingId === hd.id && t.status === 'open').length;
      if (n && !(await ask({ title: `Delete heading "${hd.title || 'Heading'}"?`, extra: `<p class="muted">Its ${n} to-do${n > 1 ? 's' : ''} stay in the project.</p>`, ok: 'Delete', danger: true }))) break;
      S.remove(hd.id); break;
    }
    case 'color': {
      const p = S.get(state.route.id); const c = await pickColor('Project color', PROJECT_COLORS, p.color);
      if (c) S.update(p.id, { color: c }); break;
    }
    case 'complete-project': {
      const p = S.get(state.route.id);
      const open = S.list('task', t => t.projectId === p.id && t.status === 'open');
      if (open.length && !(await ask({ title: `Complete "${p.title}"?`, extra: `<p class="muted">Its ${open.length} open to-do${open.length > 1 ? 's' : ''} will be marked done too.</p>`, ok: 'Complete' }))) break;
      const now = Date.now();
      open.forEach(t => S.update(t.id, { status: 'done', completedAt: now }));
      S.update(p.id, { status: 'done', completedAt: now });
      toast('Project completed'); go('#/logbook'); break;
    }
    case 'delete-project': {
      const p = S.get(state.route.id);
      if (!(await ask({ title: `Delete "${p.title || 'this project'}"?`, extra: '<p class="muted">Its to-dos are deleted too.</p>', ok: 'Delete', danger: true }))) break;
      S.remove(p.id); go(matchMedia(PHONE_MQ).matches ? '#/' : '#/today'); break;
    }
    case 'new-project-in-area': {
      const p = S.create('project', { title: '', areaId: el.dataset.area || state.route.id, color: PROJECT_COLORS[S.list('project').length % PROJECT_COLORS.length] });
      go('#/project/' + p.id); setTimeout(() => $('[data-field="ptitle"]')?.focus(), 30); break;
    }
    case 'delete-area': {
      const a = S.get(state.route.id);
      if (!(await ask({ title: `Delete area "${a.title || 'New Area'}"?`, extra: '<p class="muted">Its projects and to-dos are kept and move out of the area.</p>', ok: 'Delete', danger: true }))) break;
      S.remove(a.id); go(matchMedia(PHONE_MQ).matches ? '#/' : '#/today'); break;
    }
    case 'backup-now': { el.disabled = true; el.textContent = 'Backing up…'; try { await Y.backupNow(); toast('Backed up on your server'); backupCache = null; } catch (err) { toast(err.message); } renderMain(); break; }
    case 'dbx-key': case 'dbx-connect': case 'dbx-now': case 'dbx-list': case 'dbx-off': case 'dbx-restore': dropboxAction(act, el); break;
    case 'backup-get': { try { download(el.dataset.name.replace('.gz', ''), await Y.backupText(el.dataset.name)); } catch (err) { toast(err.message); } break; }
    case 'text-size': prefs.textSize = el.dataset.v; savePrefs(); applyTextSize(); renderMain(); break;
    case 'welcome': showWelcome(true); break;
    case 'export': download(`daybook-backup-${T()}.json`, JSON.stringify(S.exportAll(), null, 1)); break;
    case 'del-tag': {
      const tg = S.get(el.dataset.tag);
      if (await ask({ title: `Delete tag "${tg.title}"?`, extra: '<p class="muted">It is removed from every to-do. The to-dos stay.</p>', ok: 'Delete', danger: true })) S.remove(tg.id);
      break;
    }
    // sheet
    case 's-toggle': toggleTask(tid); renderSheet(); break;
    case 'when': {
      const v = el.dataset.v;
      S.update(tid, { when: v === 'today' || v === 'evening' ? T() : v === 'tomorrow' ? S.addDays(T(), 1) : v || null, evening: v === 'evening' });
      state.panel = null; renderSheet(); break;
    }
    case 's-tag': {
      const t = S.get(tid); const id = el.dataset.tag;
      S.update(tid, { tagIds: t.tagIds.includes(id) ? t.tagIds.filter(x => x !== id) : [...t.tagIds, id] });
      renderSheet(); break;
    }
    case 'cl-toggle': {
      const t = S.get(tid);
      S.update(tid, { checklist: t.checklist.map(c => c.id === el.dataset.cl ? { ...c, done: !c.done } : c) }); renderSheet(); break;
    }
    case 'cl-del': {
      const t = S.get(tid);
      S.update(tid, { checklist: t.checklist.filter(c => c.id !== el.dataset.cl) }); renderSheet(); break;
    }
    case 'panel': setPanel(el.dataset.p); break;
    case 'remind-clear': setReminder(tid, ''); renderSheet(); break;
    case 'repeat': {
      const r = JSON.parse(el.dataset.v), t = S.get(tid);
      S.update(tid, { repeat: { ...r, after: !!t.repeat?.after }, ...(isDated(t) ? {} : { when: T() }) });
      renderSheet(); break;
    }
    case 'block-by': S.update(tid, { blockedBy: S.get(tid).blockedBy === el.dataset.id ? null : el.dataset.id }); state.panel = null; renderSheet(); break;
    case 'estimate': S.update(tid, { estimate: S.get(tid).estimate === +el.dataset.v ? null : +el.dataset.v }); state.panel = null; renderSheet(); break;
    case 'clear': {
      const k = el.dataset.k;
      S.update(tid, k === 'repeat' ? { repeat: null } : k === 'when' ? { when: null, evening: false, remindTime: null, remindAt: null } : k === 'deadline' ? { deadline: null } : k === 'assign' ? { assignee: null } : k === 'estimate' ? { estimate: null } : k === 'blocked' ? { blockedBy: null } : k === 'quad' ? { quad: null } : k === 'goal' ? { goalId: null } : { waitingOn: null });
      state.panel = null; renderSheet(); break;
    }
    case 's-cancel': S.update(tid, { status: 'canceled', completedAt: Date.now() }); state.keep.add(tid); $('#sheet').close(); break;
    case 't-play': { const id = el.closest('.task')?.dataset.id; if (F.running()?.taskId === id) { F.stop(); toast('Focus stopped'); } else { F.start(id); toast('Focus started. It counts down in the Timer tab.'); } renderMain(); break; }
    case 's-focus': F.start(tid); $('#sheet').close(); toast('Focus started. It counts down in the Timer tab.'); break;
    case 'assign': S.update(tid, { assignee: el.dataset.email || null }); state.panel = null; renderSheet(); break;
    case 's-delete': $('#sheet').close(); deleteTask(tid); break;
    case 'qa-cancel': S.remove(tid); $('#sheet').close(); break;
    case 'att-add': $('#att-input').click(); break;
    case 'att-open': openAttachment(el.dataset.id); break;
    case 'att-del': { const id = el.dataset.id; S.update(id, { deleted: true }); renderSheet(); toast('Attachment removed', () => { S.update(id, { deleted: false }); if (state.openTask) renderSheet(); }); break; }
    case 's-dup': { state.sel = tid; state.multi.clear(); $('#sheet').close(); duplicateTasks(); break; }
    case 'undo': undoFn && undoFn(); undoFn = null; $('#toast').classList.remove('show'); break;
    case 'routines-toggle': prefs.routinesOpen = !prefs.routinesOpen; savePrefs(); renderMain(); break;
    case 'toast-extra': { const x = toastExtra; toastExtra = null; undoFn = null; $('#toast').classList.remove('show'); x && x.fn(); break; }
    case 'shortcuts': showShortcuts(); break;
    case 'theme': setTheme(el.dataset.v); break;
    case 'push-on': pushOn(el); break;
    case 'push-off': pushOff(); break;
    case 'push-test': { el.disabled = true; el.textContent = 'Sending…'; try { const r = await Y.pushApi('push_test', {}); toast(r.sent ? 'Test sent. It should appear in a moment.' : 'Nothing was sent. Try turning notifications off and on.'); } catch (err) { toast(err.message); } el.disabled = false; el.textContent = 'Send a test'; break; }
    case 'icons': prefs.icons = el.dataset.v; savePrefs(); applyIcons(); renderSidebar(); renderMain(); break;
    case 'palette': prefs.palette = el.dataset.v; savePrefs(); applyPalette(); renderSidebar(); renderMain(); break;
    case 'theme-cycle': { const nx = isDarkNow() ? 'light' : 'dark'; setTheme(nx); toast(nx === 'dark' ? 'Dark mode' : 'Light mode'); break; }
    case 'someday-toggle': prefs.somedayHidden = !prefs.somedayHidden; savePrefs(); renderMain(); break;
    // notes
    case 'mode': switchMode(el.dataset.mode); break;
    case 'new-note': newNote(); break;
    case 'new-folder': newFolder(); break;
    case 'folder-menu': folderMenu(); break;
    case 'aa': { const m = $('.n-aa'); if (m) { m.hidden = !m.hidden; $('.n-info') && ($('.n-info').hidden = true); } break; }
    case 'note-info': { const m = $('.n-info'); if (m) { m.hidden = !m.hidden; $('.n-aa') && ($('.n-aa').hidden = true); } break; }
    case 'note-focus': toggleNoteFocus(); break;
    case 'md-check-notes': case 'md-check-pnotes': {
      e.stopPropagation();
      const rec = act === 'md-check-pnotes' ? S.get(state.route.id) : S.get(state.openTask);
      if (rec) { S.update(rec.id, { notes: N.toggleCheck(rec.notes, +el.dataset.line) }); if (act === 'md-check-notes') renderSheet(); }
      break;
    }
    case 'md-check': { e.stopPropagation(); const n = S.get(state.route.id); S.update(n.id, { body: N.toggleCheck(n.body, +el.dataset.line) }); break; }
    case 'note-pin': { const n = S.get(state.route.id); S.update(n.id, { pinned: !n.pinned }); break; }
    case 'note-delete': { const id = state.route.id; state.openNoteId = null; go(state.lastNotesList || '#/notes'); deleteNote(id); break; }
    case 'open-task': openSheet(el.dataset.id); break;
    case 'goto-note': $('#sheet').close(); go('#/note/' + el.dataset.id); break;
    case 's-note': { const t = S.get(tid); $('#sheet').close(); newNote({ title: t.title, taskId: t.id, projectId: t.projectId, areaId: t.projectId ? null : t.areaId }); setTimeout(() => editNote(), 40); break; }
    case 's-to-note': turnIntoNote(tid); break;
    case 's-quad': { const v = +el.dataset.v; S.update(tid, { quad: S.get(tid).quad === v ? null : v, quadOrder: Date.now() }); state.panel = null; renderSheet(); break; }
    case 's-goal': S.update(tid, { goalId: el.dataset.id || null }); state.panel = null; renderSheet(); break;
  }
});

document.addEventListener('click', e => {
  const fl = e.target.closest('.file-link');
  if (fl) {
    e.preventDefault(); e.stopPropagation();
    const path = filePath(fl.dataset.path);
    navigator.clipboard?.writeText(path).then(() => toast('Path copied. In Finder press ⇧⌘G and paste.'), () => toast(path));
    return;
  }
  if (e.target.closest('.notes-view a')) return;
  const nv = e.target.closest('[data-edit-notes]');
  if (nv) editNotes(nv);
}, true);
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('.notes-view')) { e.preventDefault(); editNotes(e.target); } });

document.addEventListener('submit', e => {
  const f = e.target.closest('[data-act]');
  if (!f) return;
  if (f.dataset.act === 'quick') {
    e.preventDefault();
    const input = f.q; const text = input.value.trim();
    if (!text) return;
    quickAdd(text); input.value = ''; requestAnimationFrame(() => $('.quick input')?.focus());
  }
  if (f.dataset.act === 'sync-auth') {
    e.preventDefault();
    syncAuth(f, e.submitter?.value || 'in');
  }
  if (f.dataset.act === 'mail-save') {
    e.preventDefault();
    loadMail({ do: 'save', address: f.address.value.trim(), password: f.password.value }, f.querySelector('button.btn'));
  }
  if (f.dataset.act === 'people-add') {
    e.preventDefault();
    const email = f.email.value.trim(); if (email) loadPeople({ do: 'allow', email }).then(() => toast(`${email} can sign up now`));
  }
  if (f.dataset.act === 'add-tag') {
    e.preventDefault();
    const name = f.t.value.trim(); if (name) S.tagByName(name);
  }
});

document.addEventListener('keydown', e => {
  const el = e.target;
  if (el.matches('[data-act="comment-new"]')) {
    const pop = el.parentElement.querySelector('.mention-pop');
    if (pop && !pop.hidden) {
      const opts = [...pop.querySelectorAll('.mention-opt')]; let i = opts.findIndex(o => o.classList.contains('on'));
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); opts[i]?.classList.remove('on'); i = (i + (e.key === 'ArrowDown' ? 1 : opts.length - 1)) % opts.length; opts[i].classList.add('on'); return; }
      if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); pickMention(el, opts[Math.max(i, 0)].dataset.email); return; }
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); pop.hidden = true; return; }
    }
  }
  if (e.key === 'Enter' && el.matches('[data-act="comment-new"]')) {
    e.preventDefault();
    const t = S.get(state.openTask); if (!t || !el.value.trim()) return;
    Team.addComment(t, el.value); renderSheet(); $('#sheet [data-act="comment-new"]')?.focus(); return;
  }
  if (e.key === 'Enter' && el.matches('[data-act="cl-new"]')) {
    e.preventDefault();
    const title = el.value.trim(); if (!title) return;
    const t = S.get(state.openTask);
    S.update(t.id, { checklist: [...t.checklist, { id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()), title, done: false }] });
    renderSheet(); $('#sheet [data-act="cl-new"]').focus();
    return;
  }
  if (e.key === 'Enter' && el.matches('[data-act="tag-new"]')) {
    e.preventDefault();
    const name = el.value.trim().replace(/^#/, ''); if (!name) return;
    const tg = S.tagByName(name); const t = S.get(state.openTask);
    if (!t.tagIds.includes(tg.id)) S.update(t.id, { tagIds: [...t.tagIds, tg.id] });
    renderSheet(); $('#sheet [data-act="tag-new"]').focus();
    return;
  }
  if (el.matches('[data-note-search]')) {
    if (e.key === 'Escape') { e.preventDefault(); if (el.value) { el.value = ''; state.noteQuery = ''; refreshNoteList(); } else el.blur(); }
    if (e.key === 'ArrowDown' || e.key === 'Enter') { e.preventDefault(); el.blur(); const first = $('#n-list .note-row'); if (first) go('#/note/' + first.dataset.nid); }
    return;
  }
  // Enter in an open to-do's title saves it and closes the card (like Done / Save).
  if (e.key === 'Enter' && !e.isComposing && el.matches('#sheet .sh-title')) { e.preventDefault(); el.blur(); const b = $('#sheet .btn-done, #sheet .qa-save'); if (b) b.click(); else $('#sheet').close(); return; }
  if (e.key === 'Enter' && el.matches('.sh-title, .h1-input, .h2-input, [data-cl-title], [data-tagname], [data-f="who"], [data-act="my-name"]')) { e.preventDefault(); el.blur(); return; }
});

function noteRowIds() { return [...document.querySelectorAll('#main .note-row')].map(el => el.dataset.nid); }
function selectNote(id) {
  state.noteSel = id;
  document.querySelectorAll('#main .note-row.sel').forEach(el => el.classList.remove('sel'));
  const el = id && document.querySelector(`#main .note-row[data-nid="${id}"]`);
  if (el) { el.classList.add('sel'); el.scrollIntoView({ block: 'nearest' }); }
}
// Keys that apply while the Notes tab is showing (not typing). Returns true if handled.
function notesKey(e) {
  const k = e.key, r = state.route.name, narrow = matchMedia(PHONE_MQ).matches;
  if (k === 'g' || (gPending && Date.now() - gPending < 1200)) return false;
  if (k === 'N') { e.preventDefault(); newFolder(); return true; }
  if (k === 'n') { e.preventDefault(); newNote(); return true; }
  if (k === '/' || ((e.metaKey || e.ctrlKey) && k.toLowerCase() === 'f')) { const s = $('[data-note-search]'); if (s && s.offsetParent) { e.preventDefault(); s.focus(); s.select(); return true; } if (r === 'note') { e.preventDefault(); go(state.lastNotesList || '#/notes'); setTimeout(() => $('[data-note-search]')?.focus(), 30); return true; } }
  if (e.metaKey || e.ctrlKey || e.altKey) return false;
  const ids = noteRowIds(), cur = r === 'note' ? state.route.id : state.noteSel, i = ids.indexOf(cur);
  const openId = id => { if (narrow && r === 'notes') selectNote(id); else location.replace('#/note/' + id); };
  if (k === 'ArrowDown' || k === 'j') { e.preventDefault(); const id = ids[i < 0 ? 0 : Math.min(ids.length - 1, i + 1)]; if (id) openId(id); return true; }
  if (k === 'ArrowUp' || k === 'k') { e.preventDefault(); const id = ids[i < 0 ? ids.length - 1 : Math.max(0, i - 1)]; if (id) openId(id); return true; }
  if (k === 'Enter' || k === 'Tab' || k === 'e') { e.preventDefault(); if (r === 'note') focusEditor(); else if (state.noteSel) { state.focusEditor = state.noteSel; go('#/note/' + state.noteSel); } return true; }
  if (k === 'Escape') { if (r === 'note' && narrow) go(state.lastNotesList || '#/notes'); else selectNote(null); return true; }
  if (cur && S.get(cur)) {
    if (k === 'p') { const n = S.get(cur); S.update(n.id, { pinned: !n.pinned }); return true; }
    if (k === 'Backspace' || k === 'Delete') {
      e.preventDefault(); const next = ids[i + 1] || ids[i - 1] || null;
      deleteNote(cur);
      if (r === 'note') { state.openNoteId = null; next && !narrow ? location.replace('#/note/' + next) : go(state.lastNotesList || '#/notes'); } else state.noteSel = next;
      return true;
    }
  }
  return k !== '?' && k !== '\\' && !/^[1-8]$/.test(k);
}

// ---------- keyboard shortcuts ----------
const SHORTCUTS = [
  ['Lists', [['1 – 8', 'Go to Inbox, Today, Upcoming… (in sidebar order)'], ['G then I/T/U/C/W/S/L', 'Go to Inbox, Today, Upcoming, Calendar, Waiting, Someday, Logbook'], ['Shift N', 'New project or area']]],
  ['To-dos', [['N', 'New to-do'], ['↑ ↓  or  K J', 'Select previous / next'], ['Enter', 'Open selected'], ['Space, X  or  ⌘K', 'Complete / reopen'], ['F', 'Start focus timer (for the selected to-do, if any)'], ['⌫', 'Delete (with undo)'], ['Esc', 'Clear selection / close']]],
  ['When', [['T', 'Today'], ['Shift T', 'Tomorrow'], ['E', 'This Evening'], ['S', 'Someday'], ['0', 'Remove date'], ['R  or  ⇧⌘R', 'Repeat…'], ['In a title', '"fri", "tomorrow", "amanhã", "dec 24", "due fri"'], ['⌘S', 'Pick a date']]],
  ['Details (works in the editor too, with ⌘ or Ctrl)', [['D', 'Deadline'], ['#  or  ⇧⌘T', 'Tags'], ['C  or  ⇧⌘C', 'Checklist'], ['W', 'Waiting on'], ['M  or  ⇧⌘M', 'Move to project'], ['⌘Enter', 'Close editor']]],
  ['Notes', [['\\', 'Switch between Tasks and Notes'], ['N', 'New note (in the Notes tab)'], ['Shift N', 'New folder'], ['/  or  ⌘F', 'Search notes'], ['↑ ↓', 'Previous / next note'], ['Enter', 'Start typing in the note'], ['Esc', 'Stop typing'], ['P', 'Pin or unpin'], ['⌫', 'Delete the note'], ['⇧⌘T  ⇧⌘H  ⇧⌘J  ⇧⌘B', 'Title, Heading, Subheading, Body'], ['⇧⌘L  ⇧⌘7  ⇧⌘9', 'Checklist, bullets, numbers'], ['⇧⌘U', 'Tick a checklist item'], ['⌥⌘T', 'Table'], ['/ on an empty line', 'Block menu'], ['⌘.', 'Focus mode'], ['- , 1. , [] , #  then space', 'Start a list, checklist or heading'], ['⇧⌘E', 'Turn the open to-do into a note']]],
  CAL_SHORTCUTS,
  ['Power', [['⌘K  (nothing selected)', 'Command palette: jump anywhere, run any action'], ['⌘Z  ⇧⌘Z', 'Undo / redo the last change'], ['Drag the +', 'Add a to-do right where you drop it'], ['⌘F  or  /', 'Find anything'], ['⇧↑ ⇧↓, ⇧-click, ⌘-click, ⌘A', 'Select several'], ['⌘↑ ⌘↓', 'Move up / down'], ['⌥⌘↑ ⌥⌘↓', 'Move to top / bottom'], ['⌘D', 'Duplicate'], ['⌥⌘K', 'Cancel'], ['H  or  ⇧⌘N', 'New heading (in a project)'], ['⌘V', 'Paste lines as to-dos'], ['⌃]  ⌃[', 'When +1 / −1 day (⇧ for a week)'], ['⌃.  ⌃,', 'Deadline +1 / −1 day (⇧ for a week)'], ['⌘/', 'Hide / show sidebar']]],
  ['Help', [['?', 'This list']]],
];
function showShortcuts() {
  ask({ title: 'Keyboard shortcuts', ok: 'Got it', info: true, extra: `<div class="keys">${SHORTCUTS.map(([g, rows]) => `<h3>${g}</h3>${rows.map(([k, d]) => `<div class="krow"><kbd>${k}</kbd><span>${d}</span></div>`).join('')}`).join('')}</div>` });
}

function rowIds() { return [...document.querySelectorAll('#main .task')].map(el => el.dataset.id); }
function select(id) {
  state.sel = id; state.multi.clear();
  document.querySelectorAll('#main .task.sel').forEach(el => el.classList.remove('sel'));
  const el = id && document.querySelector(`#main .task[data-id="${id}"]`);
  if (el) { el.classList.add('sel'); el.scrollIntoView({ block: 'nearest' }); }
}
function moveSel(dir) {
  const ids = rowIds(); if (!ids.length) return;
  const i = ids.indexOf(state.sel);
  select(ids[i < 0 ? (dir > 0 ? 0 : ids.length - 1) : Math.max(0, Math.min(ids.length - 1, i + dir))]);
}
function isPhone() { return matchMedia(PHONE_MQ).matches; }
// New to-dos go to the top of their list (Inbox included), not the bottom.
const topOrder = () => S.list('task', t => t.status === 'open').reduce((m, t) => Math.min(m, t.order || 0), Date.now()) - 1000;
function newTodo(extra = {}) {
  state.compose = isPhone();
  const v = viewData(state.route);
  if (!v || v.noAdd) { const t = S.create('task', { order: topOrder() }); if (!state.compose) toast('Added to Inbox'); openSheet(t.id, null, state.compose); return; }
  const fields = { order: topOrder(), ...structuredClone(v.defaults || {}), tagIds: [...state.tags], ...extra };
  const sel = state.sel && S.get(state.sel);
  if (v.project && sel && sel.projectId === v.project.id && !('headingId' in extra)) { fields.headingId = sel.headingId; fields.order = sel.order + 0.5; }
  if (state.route.name === 'week' && sel && isDated(sel)) fields.when = sel.when;
  const t = S.create('task', fields);
  if (state.route.name === 'anytime') toast('Added to Inbox');
  openSheet(t.id, null, state.compose);
}
// "#word" in a title becomes a tag
function pullTags(id) {
  const t = S.get(id); if (!t) return;
  // Tags first, so a date before them still counts as the last words ("Call Pedro friday #church").
  if (/#[\p{L}\p{N}]/u.test(t.title)) {
    const tagIds = [...t.tagIds];
    const title = t.title.replace(/(^|\s)#([\p{L}\p{N}_-]+)/gu, (_, sp, name) => { const tg = S.tagByName(name); if (!tagIds.includes(tg.id)) tagIds.push(tg.id); return sp; }).replace(/\s+/g, ' ').trim();
    S.update(id, { title, tagIds });
  }
  const t1 = S.get(id);
  const pd = t1.title.trim().split(/\s+/).length > 1 && parseTitleDate(t1.title);
  if (pd) { const { title, ...rest } = pd; S.update(id, { title, ...rest, ...(rest.when ? { evening: !!rest.evening } : {}) }); }
}
function setWhen(id, when) {
  S.update(id, { when, evening: false });
  toast(when ? `Moved to ${fmtDate(when)}` : 'Date removed');
}

// ---------- power features: multi-select, find, move, duplicate, paste, nudges ----------
const selectedIds = () => { const ids = new Set(state.multi); if (state.sel) ids.add(state.sel); return [...ids].filter(id => S.get(id)); };
function paintSel() { document.querySelectorAll('#main .task').forEach(el => el.classList.toggle('sel', el.dataset.id === state.sel || state.multi.has(el.dataset.id))); renderSelbar(); }
function extendSel(dir) {
  const ids = rowIds(); if (!ids.length) return;
  if (!state.sel) { select(ids[0]); return; }
  state.multi.add(state.sel);
  const j = Math.max(0, Math.min(ids.length - 1, ids.indexOf(state.sel) + dir));
  state.sel = ids[j]; state.multi.add(ids[j]); paintSel();
  document.querySelector(`#main .task[data-id="${ids[j]}"]`)?.scrollIntoView({ block: 'nearest' });
}
function each(fn, msg) { const ids = selectedIds(); ids.forEach(fn); if (msg && ids.length > 1) toast(msg.replace('#', ids.length)); return ids; }
function bulkDelete() {
  const ids = selectedIds(); if (!ids.length) return;
  if (ids.length === 1) { deleteTask(ids[0]); select(null); return; }
  ids.forEach(id => S.update(id, { deleted: true }));
  state.multi.clear(); state.sel = null;
  toast(`${ids.length} to-dos deleted`, () => ids.forEach(id => S.update(id, { deleted: false })));
}
async function bulkMove() {
  const ids = selectedIds(); if (!ids.length) return;
  if (ids.length === 1) { openSheet(ids[0], 'list'); return; }
  return bulkMoveIds(ids);
}
async function bulkMoveIds(ids) {
  if (!ids.length) return;
  const opts = [{ value: 'inbox', label: 'Inbox' }, ...S.list('area').map(a => ({ value: 'area:' + a.id, label: `${a.title} (area)` })), ...S.list('project', p => p.status === 'open').map(p => ({ value: 'project:' + p.id, label: p.title || 'New Project' }))];
  const r = await ask({ title: ids.length > 1 ? `Move ${ids.length} to-dos to` : 'Move to', fields: [{ type: 'choice', stack: true, options: opts }] });
  if (!r) return;
  const [kind, id] = r.value.split(':');
  ids.forEach(t => S.update(t, { projectId: kind === 'project' ? id : null, areaId: kind === 'area' ? id : null, headingId: null }));
  toast(ids.length > 1 ? `Moved ${ids.length} to-dos` : 'Moved');
}
function duplicateTasks() {
  let last = null;
  for (const id of selectedIds()) {
    const t = S.get(id);
    last = S.create('task', { title: t.title, notes: t.notes, when: t.when, deadline: t.deadline, projectId: t.projectId, headingId: t.headingId, areaId: t.areaId, tagIds: [...t.tagIds],
      checklist: t.checklist.map(c => ({ ...c, id: crypto.randomUUID ? crypto.randomUUID() : String(Math.random()), done: false })), waitingOn: t.waitingOn ? { ...t.waitingOn } : null, order: t.order + 0.1 });
  }
  if (last) { requestAnimationFrame(() => select(last.id)); toast('Duplicated'); }
}
// Move the selected to-do within its section: -1/+1, or 'top' / 'bottom'.
function moveWithin(dir) {
  const id = state.sel; const row = id && document.querySelector(`#main .task[data-id="${id}"]`); if (!row) return;
  const rows = [...row.parentElement.querySelectorAll(':scope > .task')].map(r => S.get(r.dataset.id)).filter(Boolean);
  const i = rows.findIndex(t => t.id === id), others = rows.filter(t => t.id !== id);
  const j = dir === 'top' ? 0 : dir === 'bottom' ? others.length : Math.max(0, Math.min(others.length, i + dir));
  if (j === i) return;
  const before = others[j - 1], after = others[j];
  const order = before && after ? (before.order + after.order) / 2 : before ? before.order + 1000 : after.order - 1000;
  S.update(id, { order });
}
function nudge(field, days) {
  each(id => {
    const t = S.get(id); const cur = t[field] && t[field] !== 'someday' ? t[field] : T();
    S.update(id, { [field]: S.addDays(cur, days) });
  });
  const t = S.get(state.sel); if (t) toast(`${field === 'when' ? 'When' : 'Deadline'}: ${fmtDate(t[field])}`);
}
function newHeading() {
  if (state.route.name !== 'project') return false;
  const hd = S.create('heading', { title: '', projectId: state.route.id });
  setTimeout(() => $(`.h2-input[data-heading="${hd.id}"]`)?.focus(), 40); return true;
}
function toggleSidebar() { prefs.sideHidden = !prefs.sideHidden; savePrefs(); $('#app').classList.toggle('no-side', !!prefs.sideHidden); }

// Quick find: lists, projects, areas, tags and to-dos.
// ---------- command palette (⌘K, ⌘F or /): jump anywhere or run an action ----------
function commands() {
  const th = prefs.theme || 'auto';
  return [
    { label: 'New To-Do', key: 'N', run: () => newTodo() },
    { label: 'New Project or Area', key: '⇧N', run: newList },
    { label: 'New Note', run: () => { if (state.mode !== 'notes') go('#/notes'); setTimeout(() => newNote(), 30); } },
    ...visibleLists().map((k, i) => ({ label: 'Go to ' + LISTS[k].title, key: i < 8 ? '⌘' + (i + 1) : '', go: '#/' + k })),
    { label: 'Go to Calendar', go: '#/calendar' },
    { label: 'Go to Notes', key: '\\', go: '#/notes' },
    { label: 'Focus timer', key: 'F', go: '#/timer' },
    { label: 'Settings', go: '#/settings' },
    ...(S.canUndo() ? [{ label: 'Undo', key: '⌘Z', run: doUndo }] : []),
    ...(S.canRedo() ? [{ label: 'Redo', key: '⇧⌘Z', run: doRedo }] : []),
    { label: th === 'dark' ? 'Light mode' : 'Dark mode', run: () => setTheme(th === 'dark' ? 'light' : 'dark') },
    ...(th !== 'auto' ? [{ label: 'Match system appearance', run: () => setTheme('auto') }] : []),
    { label: prefs.sideHidden ? 'Show sidebar' : 'Hide sidebar', key: '⌘/', run: toggleSidebar },
    ...(Y.user() ? [{ label: 'Sync now', run: () => { Y.syncNow(); toast('Syncing…'); } }] : []),
    { label: 'Keyboard shortcuts', key: '?', run: showShortcuts },
    { label: 'Welcome tour', run: () => showWelcome(true) },
    { label: 'Check for updates', run: () => checkForUpdate(true) },
  ].map(c => ({ ...c, kind: 'cmd' }));
}
function findItems(q) {
  const n = q.trim().toLowerCase();
  if (!n) return commands().slice(0, 14);
  const hit = s => (s || '').toLowerCase().includes(n);
  const out = commands().filter(c => hit(c.label) || hit(c.label.replace(/^Go to /, '')));
  for (const p of S.list('project')) if (hit(p.title)) out.push({ kind: p.status === 'open' ? 'Project' : 'Closed project', label: p.title, go: '#/project/' + p.id });
  for (const a of S.list('area')) if (hit(a.title)) out.push({ kind: 'Area', label: a.title, go: '#/area/' + a.id });
  for (const t of S.list('tag')) if (hit(t.title)) out.push({ kind: 'Tag', label: '#' + t.title, tag: t.id });
  for (const t of S.list('task', t => hit(t.title) || hit(t.notes)).sort((a, b) => (a.status !== 'open') - (b.status !== 'open')).slice(0, 40))
    out.push({ kind: t.status === 'open' ? (projectOf(t)?.title || 'To-do') : 'Logbook', label: t.title || 'New To-Do', task: t.id, done: t.status !== 'open' });
  for (const nt of N.search(q).slice(0, 15)) out.push({ kind: 'Note', label: N.noteTitle(nt), go: '#/note/' + nt.id });
  return out.slice(0, 60);
}
function quickFind() {
  let d = $('#find');
  if (!d) { d = document.createElement('dialog'); d.id = 'find'; d.className = 'prompt find'; d.setAttribute('aria-label', 'Command palette'); document.body.appendChild(d); d.addEventListener('click', e => { if (e.target === d) d.close(); }); }
  d.innerHTML = `<div class="fd"><div class="fd-in">${I.search}<input placeholder="Search or type a command…" aria-label="Search or type a command" role="combobox" aria-controls="fd-list" aria-expanded="true" autocomplete="off"></div><div class="fd-list" id="fd-list" role="listbox"></div><div class="fd-foot muted small"><span>↑↓ to move</span><span>↵ to open</span><span>esc to close</span></div></div>`;
  const input = $('input', d), list = $('.fd-list', d);
  let items = findItems(''), idx = 0;
  const draw = () => {
    list.innerHTML = items.map((it, i) => `<button class="fd-row${i === idx ? ' on' : ''}${it.done ? ' done' : ''}${it.kind === 'cmd' ? ' cmd' : ''}" role="option" aria-selected="${i === idx}" id="fd-${i}" data-i="${i}"><span>${esc(it.label)}</span><span class="muted small">${it.kind === 'cmd' ? (it.key ? `<kbd>${esc(it.key)}</kbd>` : '') : esc(it.kind)}</span></button>`).join('') || (input.value ? '<p class="muted small fd-empty">Nothing found</p>' : '');
    input.setAttribute('aria-activedescendant', items.length ? 'fd-' + idx : '');
    list.querySelector('.on')?.scrollIntoView({ block: 'nearest' });
  };
  const pick = i => {
    const it = items[i]; if (!it) return; d.close();
    if (it.run) it.run();
    else if (it.go) go(it.go);
    else if (it.tag) { state.tags = new Set([it.tag]); renderMain(); }
    else if (it.task) { const t = S.get(it.task); go(t.projectId ? '#/project/' + t.projectId : t.status !== 'open' ? '#/logbook' : inInbox(t) ? '#/inbox' : '#/today'); setTimeout(() => { select(it.task); openSheet(it.task); }, 60); }
  };
  input.addEventListener('input', () => { items = findItems(input.value); idx = 0; draw(); });
  input.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown') { e.preventDefault(); idx = Math.min(items.length - 1, idx + 1); draw(); }
    if (e.key === 'ArrowUp') { e.preventDefault(); idx = Math.max(0, idx - 1); draw(); }
    if (e.key === 'Enter') { e.preventDefault(); pick(idx); }
  });
  list.addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (b) pick(+b.dataset.i); });
  draw();
  d.showModal(); input.focus();
}

// ---------- undo / redo ----------
function doUndo() { if (S.undo()) { haptic(); toast('Undone', doRedo, 'Redo'); } else toast('Nothing to undo'); }
function doRedo() { if (S.redo()) toast('Redone'); else toast('Nothing to redo'); }
// ⌘Z / ⇧⌘Z undo the last change anywhere (not while typing: then the text box undoes its own typing).
// ⌘K opens the command palette when no to-do is selected (with one selected it completes it, like Things).
window.addEventListener('keydown', e => {
  const cmd = e.metaKey || (e.ctrlKey && !/Mac/.test(navigator.platform)); if (!cmd || e.altKey) return;
  const low = e.key.toLowerCase(), el = e.target;
  const typing = el.closest && el.closest('input, textarea, select, [contenteditable="true"], [contenteditable=""]');
  if (low === 'z' && !typing && !$('#prompt').open && !$('#find')?.open) {
    e.preventDefault(); e.stopImmediatePropagation(); e.shiftKey ? doRedo() : doUndo(); return;
  }
  if (low === 'y' && !typing && !$('#prompt').open) { e.preventDefault(); e.stopImmediatePropagation(); doRedo(); return; }
  if (low === 'k' && !e.shiftKey && !$('#sheet').open && !$('#prompt').open && !selectedIds().length && !(typing && state.mode === 'notes')) {
    e.preventDefault(); e.stopImmediatePropagation(); $('#find')?.open ? $('#find').close() : quickFind();
  }
}, true);

// ---------- magic plus: drag the + into the list ----------
initMagicPlus({ onDrop(spot) {
  const v = viewData(state.route); if (!v || v.noAdd) { newTodo(); return; }
  const fields = { ...structuredClone(v.defaults || {}), tagIds: [...state.tags] };
  const sec = spot.section, b = spot.before && S.get(spot.before), a = spot.after && S.get(spot.after);
  if (v.project) fields.headingId = sec.dataset.dropHeading || null;
  if (sec.dataset.day) fields.when = sec.dataset.day;
  if (sec.dataset.evening) fields.evening = true;
  const near = b || a;
  if (near && ['anytime', 'someday', 'mine'].includes(state.route.name)) Object.assign(fields, { projectId: near.projectId, areaId: near.areaId, headingId: near.headingId });
  fields.order = b && a ? (b.order + a.order) / 2 : b ? b.order + 1000 : a ? a.order - 1000 : Date.now();
  state.compose = isPhone();
  const t = S.create('task', fields);
  openSheet(t.id, null, state.compose);
} });

// Runs before the main shortcut handler; handles the newer shortcuts and multi-selection.
window.addEventListener('keydown', e => {
  if ($('#sheet').open || $('#prompt').open || $('#find')?.open) return;
  const el = e.target, typing = el.closest && el.closest('input, textarea, select, [contenteditable]');
  if (typing || (state.mode !== 'tasks' && state.mode !== 'calendar')) return;
  const k = e.key, low = k.toLowerCase(), cmd = e.metaKey || (e.ctrlKey && !/Mac/.test(navigator.platform));
  const stop = () => { e.preventDefault(); e.stopImmediatePropagation(); };
  if ((cmd && low === 'f') || (k === '/' && !e.metaKey && !e.ctrlKey)) { stop(); quickFind(); return; }
  if (cmd && k === '/') { stop(); toggleSidebar(); return; }
  if (e.ctrlKey && !e.metaKey && ['BracketRight', 'BracketLeft', 'Period', 'Comma'].includes(e.code) && selectedIds().length) {
    stop(); const sign = e.code === 'BracketRight' || e.code === 'Period' ? 1 : -1;
    nudge(e.code.startsWith('Bracket') ? 'when' : 'deadline', sign * (e.shiftKey ? 7 : 1)); return;
  }
  if (cmd && e.shiftKey && low === 'n') { if (newHeading()) stop(); return; }
  if (!e.metaKey && !e.ctrlKey && !e.altKey && k === 'h' && state.route.name === 'project') { stop(); newHeading(); return; }
  if (cmd && low === 'a' && document.querySelector('#main .task')) { stop(); const ids = rowIds(); state.multi = new Set(ids); state.sel = ids[0]; paintSel(); return; }
  if (cmd && low === 'd' && selectedIds().length) { stop(); duplicateTasks(); return; }
  if (cmd && e.altKey && low === 'k' && selectedIds().length) { stop(); each(id => { state.keep.add(id); S.update(id, { status: 'canceled', completedAt: Date.now() }); }); toast('Canceled'); return; }
  if (cmd && (k === 'ArrowUp' || k === 'ArrowDown') && state.sel) { stop(); moveWithin(e.altKey ? (k === 'ArrowUp' ? 'top' : 'bottom') : (k === 'ArrowUp' ? -1 : 1)); return; }
  if (e.shiftKey && !cmd && (k === 'ArrowUp' || k === 'ArrowDown')) { stop(); extendSel(k === 'ArrowUp' ? -1 : 1); return; }
  // With several selected, act on all of them.
  if (state.multi.size > 1 && !cmd) {
    const map = { ' ': () => each(id => toggleTask(id), '# to-dos updated'), x: () => each(id => toggleTask(id), '# to-dos updated'),
      t: () => each(id => S.update(id, { when: T() }), '# moved to Today'), T: () => each(id => S.update(id, { when: S.addDays(T(), 1) }), '# moved to Tomorrow'),
      s: () => each(id => S.update(id, { when: 'someday' }), '# moved to Someday'), 0: () => each(id => S.update(id, { when: null }), 'Dates removed from #'),
      m: bulkMove, Backspace: bulkDelete, Delete: bulkDelete };
    if (map[k]) { stop(); map[k](); }
  }
  if (cmd && low === 'k' && state.multi.size > 1) { stop(); each(id => toggleTask(id), '# to-dos updated'); }
}, true);

// ⇧-click selects a range, ⌘-click adds or removes one (instead of opening the to-do).
document.addEventListener('click', e => {
  const row = e.target.closest && e.target.closest('#main .task');
  if (!row || !(e.shiftKey || e.metaKey || e.ctrlKey) || e.target.closest('.cb')) return;
  e.preventDefault(); e.stopImmediatePropagation();
  const id = row.dataset.id;
  if (e.shiftKey && state.sel) {
    const ids = rowIds(); const [a, b] = [ids.indexOf(state.sel), ids.indexOf(id)].sort((x, y) => x - y);
    state.multi.add(state.sel); ids.slice(a, b + 1).forEach(x => state.multi.add(x));
  } else {
    if (state.sel && !state.multi.size) state.multi.add(state.sel);
    state.multi.has(id) ? state.multi.delete(id) : state.multi.add(id);
  }
  state.sel = id; paintSel();
}, true);

// Paste lines as to-dos (when not typing), or multi-line text into a new to-do's title.
document.addEventListener('paste', e => {
  const text = e.clipboardData?.getData('text/plain') || '';
  const lines = text.split(/\r?\n/).map(l => l.replace(/^\s*(?:[-*•]|\d+[.)]|\[[ x]\])\s+/i, '').trim()).filter(Boolean);
  if (!lines.length) return;
  const el = e.target;
  if (el.matches && el.matches('#sheet .sh-title') && lines.length > 1) {
    e.preventDefault();
    const t = S.get(state.openTask); el.value = (el.value + lines[0]).trim(); S.update(t.id, { title: el.value });
    lines.slice(1).forEach((title, i) => S.create('task', { title, projectId: t.projectId, headingId: t.headingId, areaId: t.areaId, when: t.when, tagIds: [...t.tagIds], order: t.order + (i + 1) / 100 }));
    toast(`Added ${lines.length - 1} more to-do${lines.length > 2 ? 's' : ''}`); return;
  }
  if ((el.closest && el.closest('input, textarea, [contenteditable], dialog')) || state.mode !== 'tasks') return;
  const v = viewData(state.route); if (!v) return;
  e.preventDefault();
  const base = { ...structuredClone(v.defaults || {}), tagIds: [...state.tags] };
  const sel = state.sel && S.get(state.sel);
  if (v.project && sel && sel.projectId === v.project.id) { base.headingId = sel.headingId; base.order = sel.order; }
  lines.forEach((title, i) => { const t = S.create('task', { ...base, title, ...(base.order != null ? { order: base.order + (i + 1) / 100 } : {}) }); pullTags(t.id); });
  toast(`Added ${lines.length} to-do${lines.length > 1 ? 's' : ''}${v.noAdd || state.route.name === 'anytime' ? ' to Inbox' : ''}`);
});

let gPending = 0;
document.addEventListener('keydown', e => {
  const el = e.target;
  const mod = e.metaKey || e.ctrlKey;
  const k = e.key;
  const sheetOpen = $('#sheet').open;
  const typing = el.closest && el.closest('input, textarea, select, [contenteditable="true"]');
  if ((e.metaKey || e.ctrlKey) && k === '.' && NOTE_ROUTES.includes(state.route.name)) { e.preventDefault(); toggleNoteFocus(); return; }
  if (k === 'Escape' && $('#app').classList.contains('n-focus') && !typing) { toggleNoteFocus(false); return; }

  // In the task editor: ⌘/Ctrl shortcuts
  if (sheetOpen) {
    if (mod && k === 'Enter') { e.preventDefault(); $('#sheet').close(); return; }
    const panelKey = mod && e.shiftKey ? { t: 'tags', c: 'checklist', m: 'move', d: 'deadline', r: 'repeat' }[k.toLowerCase()] : mod && k.toLowerCase() === 's' ? 'when' : null;
    if (panelKey) { e.preventDefault(); setPanel(panelKey === 'move' ? 'list' : panelKey); return; }
    if (mod && k.toLowerCase() === 'k') { e.preventDefault(); toggleTask(state.openTask); renderSheet(); return; }
    if (mod && e.shiftKey && k.toLowerCase() === 'e') { e.preventDefault(); turnIntoNote(state.openTask); return; }
    return;
  }
  if ($('#prompt').open) return;
  if (typing) {
    if (k === 'Escape' && el.matches('.quick input')) { el.value = ''; el.blur(); }
    return;
  }

  // ⌘/Ctrl shortcuts outside the editor (some are only catchable in the installed app)
  if (mod && state.mode === 'notes' && NOTE_ROUTES.includes(state.route.name) && ['f', 'n'].includes(k.toLowerCase()) && !e.shiftKey) { if (k.toLowerCase() === 'n') { e.preventDefault(); newNote(); } else notesKey(e); return; }
  if (mod) {
    const low = k.toLowerCase();
    if (low === 'n' && !e.shiftKey) { e.preventDefault(); newTodo(); return; }
    if (low === 'k' && state.sel) { e.preventDefault(); toggleTask(state.sel); return; }
    if (low === 's' && state.sel) { e.preventDefault(); openSheet(state.sel, 'when'); return; }
    if (/^[1-8]$/.test(k)) { const l = visibleLists()[+k - 1]; if (l) { e.preventDefault(); go('#/' + l); } return; }
    if (e.shiftKey && state.sel && ['t', 'c', 'm', 'd', 'r'].includes(low)) { e.preventDefault(); openSheet(state.sel, { t: 'tags', c: 'checklist', m: 'list', d: 'deadline', r: 'repeat' }[low]); }
    return;
  }
  if (e.altKey) return;
  if (k === '\\') { e.preventDefault(); switchMode(state.mode === 'notes' ? 'tasks' : 'notes'); return; }
  if (state.mode === 'notes' && NOTE_ROUTES.includes(state.route.name) && notesKey(e)) return;

  if (gPending && Date.now() - gPending < 1200) {
    gPending = 0;
    const dest = { c: 'calendar', i: 'inbox', t: 'today', u: 'upcoming', n: 'week', a: 'anytime', s: 'someday', w: 'waiting', l: 'logbook' }[k.toLowerCase()];
    if (dest) { e.preventDefault(); go('#/' + dest); }
    return;
  }
  if (state.route.name === 'calendar' && calendarKey(e)) return;
  const sel = state.sel && S.get(state.sel) ? state.sel : null;
  switch (k) {
    case 'g': gPending = Date.now(); return;
    case '?': e.preventDefault(); showShortcuts(); return;
    case 'n': e.preventDefault(); newTodo(); return;
    case ' ': e.preventDefault(); if (state.sel && S.get(state.sel)) toggleTask(state.sel); else newTodo(); return;
    case 'N': e.preventDefault(); newList(); return;
    case 'ArrowDown': case 'j': e.preventDefault(); moveSel(1); return;
    case 'ArrowUp': case 'k': e.preventDefault(); moveSel(-1); return;
    case 'Escape': select(null); paintSel(); return;
  }
  if (/^[1-8]$/.test(k)) { const l = visibleLists()[+k - 1]; if (l) go('#/' + l); return; }
  if (k === 'f' && feat('timer')) { e.preventDefault(); F.start(sel && S.get(sel) ? sel : null); return; }
  if (!sel) return;
  switch (k) {
    case 'Enter': e.preventDefault(); openSheet(sel); break;
    case 'x': toggleTask(sel); break;
    case 't': setWhen(sel, T()); break;
    case 'T': setWhen(sel, S.addDays(T(), 1)); break;
    case 'e': S.update(sel, { when: T(), evening: true }); toast('Moved to This Evening'); break;
    case 'r': openSheet(sel, 'repeat'); break;
    case 's': setWhen(sel, 'someday'); break;
    case '0': setWhen(sel, null); break;
    case 'd': openSheet(sel, 'deadline'); break;
    case '#': openSheet(sel, 'tags'); break;
    case 'c': openSheet(sel, 'checklist'); break;
    case 'w': openSheet(sel, 'wait'); break;
    case 'm': openSheet(sel, 'list'); break;
    case 'Backspace': case 'Delete': { e.preventDefault(); const ids = rowIds(); const i = ids.indexOf(sel); deleteTask(sel); state.sel = ids[i + 1] || ids[i - 1] || null; break; }
    default: return;
  }
});

// ---------- right-click or long-press a project in the sidebar: quick menu ----------
// Copy a project as a fresh start: headings, to-dos (all open again), notes,
// tags and checklists (unchecked). Dates, deadlines, waiting-on and assignees are dropped.
function duplicateProject(p) {
  const copy = S.create('project', { title: `${p.title || 'New Project'} copy`, notes: p.notes, areaId: p.areaId, tagIds: [...(p.tagIds || [])], color: p.color, order: p.order + 0.5 });
  const headMap = {};
  for (const h of S.list('heading', h => h.projectId === p.id)) headMap[h.id] = S.create('heading', { title: h.title, projectId: copy.id, order: h.order }).id;
  let n = 0;
  for (const t of S.list('task', t => t.projectId === p.id && t.status !== 'canceled')) {
    S.create('task', { title: t.title, notes: t.notes, projectId: copy.id, headingId: headMap[t.headingId] || null, tagIds: [...t.tagIds],
      checklist: t.checklist.map(c => ({ id: crypto.randomUUID ? crypto.randomUUID() : String(Math.random()), title: c.title, done: false })), order: t.order });
    n++;
  }
  go('#/project/' + copy.id);
  toast(`Duplicated with ${n} to-do${n === 1 ? '' : 's'}`);
  setTimeout(() => { const i = $('[data-field="ptitle"]'); if (i) { i.focus(); i.select(); } }, 60);
}

async function sidebarProjectMenu(p) {
  const r = await ask({ title: p.title || 'New Project', fields: [{ type: 'choice', stack: true, options: [
    { value: 'area', label: 'Move to area…', primary: true }, { value: 'duplicate', label: 'Duplicate project' }, { value: 'share', label: 'Share…' }, { value: 'close', label: 'Complete, cancel or archive…' }] }] });
  if (!r) return;
  if (r.value === 'duplicate') duplicateProject(p);
  if (r.value === 'print') printChecklist(p);
  if (r.value === 'share') shareProject(p);
  if (r.value === 'close') closeProject(p.id);
  if (r.value === 'area') {
    const a = await ask({ title: `Move "${p.title || 'New Project'}" to`, fields: [{ type: 'choice', stack: true, options: [{ value: 'none', label: 'No area' }, ...S.list('area').map(a => ({ value: a.id, label: a.title || 'New Area', primary: a.id === p.areaId }))] }] });
    if (a) { S.update(p.id, { areaId: a.value === 'none' ? null : a.value }); toast(a.value === 'none' ? 'Removed from area' : `Moved to ${S.get(a.value).title}`); }
  }
}
document.addEventListener('contextmenu', e => {
  const a = e.target.closest('#sidebar [data-proj]'); if (!a) return;
  e.preventDefault(); const p = S.get(a.dataset.proj); if (p) sidebarProjectMenu(p);
});
let pressTimer = null, pressXY = null, pressFired = false;
document.addEventListener('pointerdown', e => {
  const a = e.target.closest('#sidebar [data-proj]'); if (!a || e.pointerType !== 'touch' || e.target.closest('.side-grip')) return;
  pressXY = [e.clientX, e.clientY]; pressFired = false;
  pressTimer = setTimeout(() => { pressFired = true; haptic(); const p = S.get(a.dataset.proj); if (p) sidebarProjectMenu(p); }, 550);
});
document.addEventListener('pointermove', e => { if (pressTimer && Math.hypot(e.clientX - pressXY[0], e.clientY - pressXY[1]) > 8) { clearTimeout(pressTimer); pressTimer = null; } });
document.addEventListener('pointerup', () => { clearTimeout(pressTimer); pressTimer = null; });
document.addEventListener('click', e => { if (pressFired && e.target.closest('#sidebar [data-proj]')) { e.preventDefault(); e.stopPropagation(); pressFired = false; } }, true);

// ---------- phone: drag the grip on the right to move projects and areas up or down ----------
var gripDrag = null, gripClick = 0;
function gripRows() { return [...document.querySelectorAll('#sidebar [data-proj], #sidebar .nav-area-row')]; }
function gripMark(t, after) {
  document.querySelectorAll('.g-before, .g-after').forEach(x => x.classList.remove('g-before', 'g-after'));
  if (t) t.classList.add(after ? 'g-after' : 'g-before');
}
document.addEventListener('pointerdown', e => {
  const g = e.target.closest && e.target.closest('#sidebar .side-grip'); if (!g) return;
  e.preventDefault(); e.stopPropagation();
  const row = g.closest('[data-proj], .nav-area-row');
  startGripDrag(row, e);
  try { g.setPointerCapture(e.pointerId); } catch {}
}, true);
document.addEventListener('pointermove', e => {
  const d = gripDrag; if (!d) return;
  e.preventDefault();
  const edge = 70, sb = $('#sidebar');
  if (e.clientY < edge) sb.scrollBy(0, -10); else if (e.clientY > innerHeight - edge) sb.scrollBy(0, 10);
  d.row.style.transform = `translateY(${e.clientY - d.y0}px)`;
  let t = null, after = false;
  for (const r of gripRows()) {
    if (r === d.row) continue;
    const b = r.getBoundingClientRect();
    if (e.clientY >= b.top && e.clientY < b.bottom) { t = r; after = e.clientY > b.top + b.height / 2; break; }
  }
  if (t && d.kind === 'area') {   // areas only move among areas: a project row stands for its area
    if (t.dataset.proj) { const aid = t.dataset.area; t = aid ? document.querySelector(`#sidebar .nav-area-row[data-drop-area="${aid}"]`) : null; after = true; }
    if (t === d.row) t = null;
  }
  if (t && d.kind === 'project' && !t.dataset.proj) after = true;   // onto an area's title: first in that area
  d.t = t; d.after = after; gripMark(t, after);
}, { passive: false });
// Put area `id` just before or after area `targetId`. The order is saved on the area, so it syncs.
function moveArea(id, targetId, after) {
  if (!targetId || targetId === id) return;
  const areas = S.list('area', a => a.id !== id), i = areas.findIndex(a => a.id === targetId);
  if (i < 0) return;
  const target = areas[i], nb = after ? areas[i + 1] : areas[i - 1];
  S.update(id, { order: nb ? (nb.order + target.order) / 2 : target.order + (after ? 1000 : -1000) });
}
// The area row a drag is over: a project row stands for its area (below it); loose projects for none.
function areaRowAt(el) {
  const r = el && el.closest && el.closest('#sidebar [data-proj], #sidebar .nav-area-row'); if (!r) return null;
  if (!r.dataset.proj) return r;
  return r.dataset.area ? document.querySelector(`#sidebar .nav-area-row[data-drop-area="${r.dataset.area}"]`) : null;
}
function startGripDrag(row, e) {
  gripDrag = { row, id: row.dataset.proj || row.dataset.dropArea, kind: row.dataset.proj ? 'project' : 'area', y0: e.clientY, t: null, after: false };
  row.classList.add('lifting');
}
// phone: hold an area's title bar for a moment, then drag it up or down (same as the grip)
let areaPress = null;
document.addEventListener('pointerdown', e => {
  if (e.pointerType !== 'touch' || gripDrag) return;
  const row = e.target.closest && e.target.closest('#sidebar .nav-area-row');
  if (!row || e.target.closest('button, .side-grip')) return;
  const xy = [e.clientX, e.clientY];
  areaPress = { xy, timer: setTimeout(() => { areaPress = null; haptic(); startGripDrag(row, { clientY: xy[1] }); }, 450) };
});
document.addEventListener('pointermove', e => { if (areaPress && Math.hypot(e.clientX - areaPress.xy[0], e.clientY - areaPress.xy[1]) > 8) { clearTimeout(areaPress.timer); areaPress = null; } });
const endAreaPress = () => { if (areaPress) { clearTimeout(areaPress.timer); areaPress = null; } };
document.addEventListener('pointerup', endAreaPress); document.addEventListener('pointercancel', endAreaPress);
// while dragging with a finger, the sidebar must not scroll under it
document.addEventListener('touchmove', e => { if (gripDrag) e.preventDefault(); }, { passive: false });
document.addEventListener('contextmenu', e => { if (e.target.closest && e.target.closest('#sidebar .nav-area-row') && (gripDrag || matchMedia('(hover: none)').matches)) e.preventDefault(); });
function gripEnd(drop) {
  const d = gripDrag; if (!d) return;
  gripDrag = null; gripClick = Date.now();
  d.row.classList.remove('lifting'); d.row.style.transform = ''; gripMark(null);
  const t = d.t;
  if (drop && t) {
    if (d.kind === 'project') {
      if (t.dataset.proj) {
        const target = S.get(t.dataset.proj), areaId = target.areaId && S.get(target.areaId) ? target.areaId : null;
        const sibs = S.list('project', p => p.status === 'open' && ((p.areaId && S.get(p.areaId)) ? p.areaId : null) === areaId && p.id !== d.id);
        const i = sibs.findIndex(p => p.id === target.id);
        const nb = d.after ? sibs[i + 1] : sibs[i - 1];
        const order = nb ? (nb.order + target.order) / 2 : target.order + (d.after ? 1000 : -1000);
        S.update(d.id, { areaId, order });
      } else {
        const areaId = t.dataset.dropArea;
        const first = S.list('project', p => p.status === 'open' && p.areaId === areaId && p.id !== d.id)[0];
        S.update(d.id, { areaId, order: first ? first.order - 1000 : Date.now() });
        if (prefs.collapsed?.[areaId]) { delete prefs.collapsed[areaId]; savePrefs(); }
      }
    } else moveArea(d.id, t.dataset.dropArea, d.after);
  }
  if (d.stale || !(drop && t)) renderSidebar();
}
document.addEventListener('pointerup', () => gripEnd(true));
document.addEventListener('pointercancel', () => gripEnd(false));
document.addEventListener('click', e => { if (Date.now() - gripClick < 400 && e.target.closest('#sidebar')) { e.preventDefault(); e.stopPropagation(); } }, true);

// ---------- drag to-dos ----------
document.addEventListener('dragstart', e => {
  const row = e.target.closest && e.target.closest('#main .task');
  if (!row) return;
  e.dataTransfer.setData('text/x-daybook-task', row.dataset.id);
  e.dataTransfer.effectAllowed = 'move';
  requestAnimationFrame(() => { row.classList.add('dragging-row'); document.body.classList.add('dragging-task'); });
});
document.addEventListener('dragend', () => { document.body.classList.remove('dragging-task'); document.querySelectorAll('.dragging-row, .drop-before').forEach(x => x.classList.remove('dragging-row', 'drop-before')); });
function taskTarget(e) {
  const t = e.target.closest && e.target.closest('#main .task, #main [data-drop-heading], #main .g-head.heading, #sidebar [data-proj], #sidebar [data-drop-area]:not([data-drop-area=""]), #sidebar [data-drop-list]');
  if (t && t.matches('[data-drop-list]') && !TASK_LIST_DROPS[t.dataset.dropList]) return null;
  return t;
}
const TASK_LIST_DROPS = {
  inbox: () => ({ projectId: null, areaId: null, headingId: null, when: null }),
  today: () => ({ when: T() }),
  upcoming: () => ({ when: S.addDays(T(), 1) }),
  week: () => ({ when: T() }),
  someday: () => ({ when: 'someday' }),
  logbook: () => ({ status: 'done', completedAt: Date.now() }),
};
document.addEventListener('dragover', e => {
  if (!e.dataTransfer.types.includes('text/x-daybook-task')) return;
  const t = taskTarget(e); if (!t) return;
  e.preventDefault();
  document.querySelectorAll('.drop-on, .drop-before').forEach(x => x !== t && x.classList.remove('drop-on', 'drop-before'));
  t.classList.add(t.matches('.task') ? 'drop-before' : 'drop-on');
});
document.addEventListener('drop', e => {
  const id = e.dataTransfer.getData('text/x-daybook-task');
  const t = taskTarget(e);
  if (!id || !t) return;
  e.preventDefault();
  const task = S.get(id); if (!task) return;
  if (t.matches('.task')) {
    if (t.dataset.id === id) return;
    const target = S.get(t.dataset.id);
    const prevEl = t.previousElementSibling && t.previousElementSibling.matches('.task') ? t.previousElementSibling : null;
    const prev = prevEl && prevEl.dataset.id !== id ? S.get(prevEl.dataset.id) : null;
    const patch = { order: prev ? (prev.order + target.order) / 2 : target.order - 1000 };
    if (state.route.name === 'project') patch.headingId = target.headingId || null;
    S.update(id, patch);
  } else if (t.dataset.proj) {
    S.update(id, { projectId: t.dataset.proj, areaId: null, headingId: null }); toast(`Moved to ${S.get(t.dataset.proj).title}`);
  } else if (t.dataset.dropArea) {
    S.update(id, { areaId: t.dataset.dropArea, projectId: null, headingId: null }); toast(`Moved to ${S.get(t.dataset.dropArea).title}`);
  } else if (t.dataset.dropList) {
    S.update(id, TASK_LIST_DROPS[t.dataset.dropList]()); toast(`Moved to ${LISTS[t.dataset.dropList].title}`);
  } else {
    const hid = t.dataset.dropHeading ?? t.closest('[data-drop-heading]')?.dataset.dropHeading ?? '';
    const last = S.list('task', x => x.projectId === task.projectId && (x.headingId || '') === hid && x.id !== id).pop();
    S.update(id, { headingId: hid || null, order: last ? last.order + 1000 : task.order });
  }
});

// ---------- drag notes onto a notes folder (sidebar) ----------
document.addEventListener('dragstart', e => {
  const r = e.target.closest && e.target.closest('#main .note-row');
  if (r) { e.dataTransfer.setData('text/x-daybook-note', r.dataset.nid); e.dataTransfer.effectAllowed = 'move'; }
});
document.addEventListener('dragover', e => {
  if (!e.dataTransfer.types.includes('text/x-daybook-note')) return;
  const t = e.target.closest && e.target.closest('[data-drop-folder]'); if (!t) return;
  e.preventDefault();
  document.querySelectorAll('.drop-on').forEach(x => x !== t && x.classList.remove('drop-on'));
  t.classList.add('drop-on');
});
document.addEventListener('drop', e => {
  const id = e.dataTransfer.getData('text/x-daybook-note');
  const t = e.target.closest && e.target.closest('[data-drop-folder]');
  if (!id || !t) return;
  e.preventDefault(); t.classList.remove('drop-on');
  S.update(id, { folderId: t.dataset.dropFolder }); toast(`Moved to ${S.get(t.dataset.dropFolder).title || 'folder'}`);
});

// ---------- headings: drag to reorder (to-dos come along) or onto a sidebar project ----------
function moveHeadingTo(hid, projectId) {
  const hd = S.get(hid); if (!hd || hd.projectId === projectId) return;
  const last = S.list('heading', h => h.projectId === projectId).pop();
  S.update(hid, { projectId, order: last ? last.order + 1000 : hd.order });
  for (const t of S.list('task', t => t.headingId === hid)) S.update(t.id, { projectId, areaId: null });
  toast(`Moved "${hd.title || 'Heading'}" to ${S.get(projectId).title || 'project'}`);
}
async function moveHeadingMenu(hid) {
  const hd = S.get(hid);
  const r = await ask({ title: `Move "${hd.title || 'Heading'}" to`, fields: [{ type: 'choice', stack: true, options: S.list('project', p => p.status === 'open' && p.id !== hd.projectId).map(p => ({ value: p.id, label: p.title || 'New Project' })) }] });
  if (r) moveHeadingTo(hid, r.value);
}
document.addEventListener('dragstart', e => {
  const h = e.target.closest && e.target.closest('#main [data-hd]');
  if (!h) return;
  e.dataTransfer.setData('text/x-daybook-heading', h.dataset.hd);
  e.dataTransfer.effectAllowed = 'move';
  requestAnimationFrame(() => h.closest('.group').classList.add('dragging-row'));
});
document.addEventListener('dragend', () => document.querySelectorAll('.group.dragging-row').forEach(x => x.classList.remove('dragging-row')));
function headingTarget(e) { return e.target.closest && (e.target.closest('#sidebar [data-proj]') || e.target.closest('#main [data-drop-heading]')); }
document.addEventListener('dragover', e => {
  if (!e.dataTransfer.types.includes('text/x-daybook-heading')) return;
  const t = headingTarget(e); if (!t) return;
  e.preventDefault();
  document.querySelectorAll('.drop-on, .drop-before').forEach(x => x !== t && x.classList.remove('drop-on', 'drop-before'));
  t.classList.add(t.matches('[data-proj]') ? 'drop-on' : 'drop-before');
});
document.addEventListener('drop', e => {
  const hid = e.dataTransfer.getData('text/x-daybook-heading');
  const t = headingTarget(e);
  if (!hid || !t) return;
  e.preventDefault();
  document.querySelectorAll('.drop-on, .drop-before').forEach(x => x.classList.remove('drop-on', 'drop-before'));
  if (t.dataset.proj) { moveHeadingTo(hid, t.dataset.proj); return; }
  const hd = S.get(hid); const target = t.dataset.dropHeading;
  const heads = S.list('heading', h => h.projectId === hd.projectId && h.id !== hid);
  if (!target) { S.update(hid, { order: (heads[0]?.order ?? hd.order) - 1000 }); return; }   // dropped on the top section: first heading
  if (target === hid) return;
  const i = heads.findIndex(h => h.id === target);
  const before = i > 0 ? heads[i - 1].order : heads[i].order - 1000;
  S.update(hid, { order: (before + heads[i].order) / 2 });
});

// ---------- drag areas up and down (sidebar, Mac/PC) ----------
const clearAreaDrop = () => document.querySelectorAll('.area-drop-above, .area-drop-below').forEach(x => x.classList.remove('area-drop-above', 'area-drop-below'));
document.addEventListener('dragstart', e => {
  const row = e.target.closest && e.target.closest('#sidebar .nav-area-row');
  if (!row) return;
  e.dataTransfer.setData('text/x-daybook-area', row.dataset.dropArea);
  e.dataTransfer.effectAllowed = 'move';
  requestAnimationFrame(() => row.classList.add('dragging-area'));
});
document.addEventListener('dragend', () => { clearAreaDrop(); document.querySelectorAll('.dragging-area').forEach(x => x.classList.remove('dragging-area')); });
const areaSide = (t, e) => { const r = t.getBoundingClientRect(); return e.clientY < r.top + r.height / 2 ? 'above' : 'below'; };
document.addEventListener('dragover', e => {
  if (!e.dataTransfer.types.includes('text/x-daybook-area')) return;
  const over = e.target.closest && e.target.closest('#sidebar [data-proj], #sidebar .nav-area-row');
  const t = areaRowAt(e.target); if (!t) return;
  e.preventDefault();
  const below = !!(over && over.dataset.proj) || areaSide(t, e) === 'below';
  let mark = t;   // "below" lands after the area's projects, so draw the line under its last one
  if (below) while (mark.nextElementSibling && mark.nextElementSibling.matches('[data-proj]')) mark = mark.nextElementSibling;
  const cls = 'area-drop-' + (below ? 'below' : 'above');
  if (mark.classList.contains(cls)) return;
  clearAreaDrop(); mark.classList.add(cls);
});
document.addEventListener('drop', e => {
  if (!e.dataTransfer.types.includes('text/x-daybook-area')) return;
  const id = e.dataTransfer.getData('text/x-daybook-area');
  const over = e.target.closest && e.target.closest('#sidebar [data-proj], #sidebar .nav-area-row');
  const t = areaRowAt(e.target);
  e.preventDefault(); clearAreaDrop();
  if (id && t) moveArea(id, t.dataset.dropArea, !!(over && over.dataset.proj) || areaSide(t, e) === 'below');
});

// ---------- drag projects between areas (sidebar) ----------
document.addEventListener('dragstart', e => {
  const p = e.target.closest && e.target.closest('[data-proj]');
  if (!p) return;
  e.dataTransfer.setData('text/x-daybook-project', p.dataset.proj);
  e.dataTransfer.effectAllowed = 'move';
  requestAnimationFrame(() => $('#sidebar').classList.add('dragging'));
});
const clearProjDrop = () => document.querySelectorAll('.drop-on, .drop-above, .drop-below').forEach(x => x.classList.remove('drop-on', 'drop-above', 'drop-below'));
document.addEventListener('dragend', () => { $('#sidebar').classList.remove('dragging'); clearProjDrop(); });
function dropTarget(e) { return e.target.closest && (e.target.closest('[data-proj]') || e.target.closest('[data-drop-area]')); }
// Over a project: a line above or below it (where it will go). Over an area: drop into that area.
const projSide = (t, e) => { const r = t.getBoundingClientRect(); return e.clientY < r.top + r.height / 2 ? 'above' : 'below'; };
document.addEventListener('dragover', e => {
  if (!e.dataTransfer.types.includes('text/x-daybook-project')) return;
  const t = dropTarget(e); if (!t) return;
  e.preventDefault();
  const cls = t.dataset.proj ? 'drop-' + projSide(t, e) : 'drop-on';
  if (t.classList.contains(cls)) return;
  clearProjDrop(); t.classList.add(cls);
});
document.addEventListener('drop', e => {
  const id = e.dataTransfer.getData('text/x-daybook-project');
  const t = dropTarget(e);
  if (!id || !t) return;
  e.preventDefault(); clearProjDrop();
  if (t.dataset.proj) {
    if (t.dataset.proj === id) return;
    const target = S.get(t.dataset.proj), below = projSide(t, e) === 'below';
    const sibs = S.list('project', p => p.status === 'open' && (p.areaId || null) === (target.areaId || null) && p.id !== id);
    const i = sibs.findIndex(p => p.id === target.id);
    const order = below
      ? (i < sibs.length - 1 ? (target.order + sibs[i + 1].order) / 2 : target.order + 1000)
      : ((i > 0 ? sibs[i - 1].order : target.order - 1000) + target.order) / 2;
    S.update(id, { areaId: target.areaId || null, order });
  } else {
    const areaId = t.dataset.dropArea || null;
    const last = S.list('project', p => (p.areaId || null) === areaId).pop();
    S.update(id, { areaId, order: last ? last.order + 1000 : Date.now() });
  }
});



document.addEventListener('change', async e => {
  const el = e.target;
  const tid = state.openTask;
  if (el.dataset.f) {
    const f = el.dataset.f;
    if (f === 'title' || f === 'notes') { S.update(tid, { [f]: el.value }); if (f === 'title') pullTags(tid); }
    else if (f === 'rep-every' || f === 'rep-unit' || f === 'rep-after') {
      const t = S.get(tid), r = { every: 1, unit: 'week', ...(t.repeat || {}) };
      if (f === 'rep-every') r.every = Math.max(1, Math.min(99, +el.value || 1));
      if (f === 'rep-unit') { r.unit = el.value; delete r.dow; delete r.dom; if (r.unit === 'week') r.dow = D(isDated(t) ? t.when : T()).getDay(); if (r.unit === 'month') r.dom = D(isDated(t) ? t.when : T()).getDate(); }
      if (f === 'rep-after') r.after = el.checked;
      S.update(tid, { repeat: r, ...(isDated(t) ? {} : { when: T() }) }); renderSheet();
    }
    else if (f === 'when') { S.update(tid, { when: el.value || null }); state.panel = null; renderSheet(); }
    else if (f === 'remind') { setReminder(tid, el.value); renderSheet(); }
    else if (f === 'deadline') { S.update(tid, { deadline: el.value || null }); state.panel = null; renderSheet(); }
    else if (f === 'headingId') S.update(tid, { headingId: el.value || null });
    else if (f === 'list') {
      const [kind, id] = el.value.split(':');
      S.update(tid, { projectId: kind === 'project' ? id : null, areaId: kind === 'area' ? id : null, headingId: null });
      renderSheet();
    } else if (f === 'estimate') {
      const m = Math.round(+el.value); S.update(tid, { estimate: m > 0 ? Math.min(m, 1440) : null }); state.panel = null; renderSheet();
    } else if (f === 'who' || f === 'since') {
      const t = S.get(tid);
      let v = { [f]: el.value };
      if (f === 'who') {   // "@Mike" or "Mike" becomes that person, so they can be told
        const email = Team.personNamed(el.value, waitPool(t));
        v = email ? { who: Team.plainName(email), email } : { who: el.value.replace(/^@/, '').trim(), email: null };
      }
      S.update(tid, { waitingOn: { who: '', since: T(), ...t.waitingOn, ...v } });
      if (f === 'who') { state.panel = null; renderSheet(); }
    }
    return;
  }
  if (el.dataset.field) {
    const id = state.route.id; const f = el.dataset.field;
    if (f === 'ptitle' || f === 'atitle') S.update(id, { title: el.value.trim() });
    if (f === 'pnotes') S.update(id, { notes: el.value });
    if (f === 'parea') S.update(id, { areaId: el.value || null });
    if (f === 'pdeadline') S.update(id, { deadline: el.value || null });
    return;
  }
  if (el.dataset.heading && el.matches('.h2-input')) { S.update(el.dataset.heading, { title: el.value.trim() }); return; }
  if (el.dataset.clTitle) {
    const t = S.get(tid);
    S.update(tid, { checklist: t.checklist.map(c => c.id === el.dataset.clTitle ? { ...c, title: el.value } : c) }); return;
  }
  if (el.matches('[data-note-folder]')) {
    const id = state.route.id;
    if (el.value === '__new') { const f = await newFolder(false); S.update(id, { folderId: f ? f.id : S.get(id).folderId }); renderMain(); return; }
    S.update(id, { folderId: el.value || null }); el.blur(); return;
  }
  if (el.matches('[data-note-project]')) { S.update(state.route.id, { projectId: el.value || null, areaId: null }); el.blur(); return; }
  if (el.dataset.folderTitle) { S.update(el.dataset.folderTitle, { title: el.value.trim() }); return; }
  if (el.dataset.act === 'day-hours') { prefs.dayHours = +el.value; savePrefs(); renderMain(); return; }
  if (el.dataset.act === 'badge-mode') { prefs.badge = el.value; savePrefs(); badgeNow = -1; updateBadge(); toast('Badge updated'); return; }
  if (el.dataset.act === 'feature') { prefs.features = { ...(prefs.features || {}), [el.dataset.k]: el.checked }; savePrefs(); renderSidebar(); return; }
  if (el.dataset.act === 'focus-pref') { const v = Math.max(1, Math.min(+el.max, Math.round(+el.value) || F.DEFAULTS[el.dataset.k])); el.value = v; F.setPrefs({ [el.dataset.k]: v }); return; }
  if (el.dataset.act === 'push-pref') {
    const pp = { ...pushPrefs(), [el.dataset.k]: el.checked }; localStorage.setItem('daybook.pushPrefs', JSON.stringify(pp));
    if (pushState?.sub) Y.pushApi('push_prefs', { endpoint: pushState.sub.endpoint, prefs: pp }).catch(err => toast(err.message));
    return;
  }
  if (el.dataset.act === 'my-name') { el.disabled = true; Y.setName(el.value).then(n => toast(n ? `Saved. Others now see you as ${n}` : 'Name removed'), err => toast(err.message)).finally(() => { el.disabled = false; }); return; }
  if (el.dataset.act === 'people-open') { loadPeople({ do: 'open', open: el.checked }); return; }
  if (el.dataset.orgPick) { el.checked ? orgPicked.add(el.dataset.orgPick) : orgPicked.delete(el.dataset.orgPick); return; }
  if (el.dataset.act === 'haptics') { localStorage.setItem('daybook.haptics', el.checked ? 'on' : 'off'); if (el.checked) haptic(); return; }
  if (el.dataset.act === 'toggle-list') { prefs.hidden[el.dataset.list] = !el.checked; savePrefs(); renderSidebar(); return; }
  if (el.dataset.tagname) { S.update(el.dataset.tagname, { title: el.value.trim() }); return; }
  if (el.dataset.act === 'import' && el.files[0]) {
    try {
      const f = el.files[0];
      const text = /\.gz$/i.test(f.name) ? await new Response(f.stream().pipeThrough(new DecompressionStream('gzip'))).text() : await f.text();
      await S.importAll(JSON.parse(text)); toast('Backup imported');
    }
    catch (err) { toast('Could not import: ' + err.message); }
    el.value = '';
  }
});

document.addEventListener('input', e => { if (e.target.matches?.('[data-act="comment-new"]')) updateMentionPop(e.target); });
document.addEventListener('mousedown', e => { if (e.target.closest('.mention-opt')) e.preventDefault(); });
document.addEventListener('click', e => {
  const o = e.target.closest('[data-act="mention-pick"]'); if (!o) return;
  const el = o.closest('.cmt-wrap').querySelector('.cmt-new'); pickMention(el, o.dataset.email);
});
document.addEventListener('input', e => {
  if (e.target.matches('textarea')) autoGrow(e.target);
  if (e.target.matches('[data-ai-ramble], [data-ai-title]')) A.input(e.target);
  if (e.target.matches('[data-note-search]')) { state.noteQuery = e.target.value; state.noteSel = null; refreshNoteList(); }
});
// Notes toolbar: keep the caret in the note while clicking buttons, then apply the style.
document.addEventListener('mousedown', e => { if (e.target.closest('.n-tools button')) e.preventDefault(); });
document.addEventListener('click', e => {
  const b = e.target.closest('.n-tools [data-fmt]'); if (!b) return;
  const root = $('[data-note-ed]'); if (!root) return;
  E.format(root, b.dataset.fmt);
  const m = $('.n-aa'); if (m) m.hidden = true;
  root.dispatchEvent(new Event('input'));
});
document.addEventListener('change', e => { if (e.target.matches('[data-ai-keep]')) A.input(e.target); });
document.addEventListener('change', e => {
  if (!e.target.matches('[data-note-photo]')) return;
  const root = $('[data-note-ed]'); if (root && e.target.files.length) addPhotos(root, e.target.files);
  e.target.value = '';
});

$('#sheet').addEventListener('close', () => {
  // save whatever field still has focus
  const a = document.activeElement;
  if (a && a.closest('#sheet') && a.dataset.f) a.dispatchEvent(new Event('change', { bubbles: true }));
  const t = S.get(state.openTask);
  if (t && !t.title.trim() && !t.notes.trim() && !t.checklist.length) S.remove(t.id); // drop empty to-dos
  state.openTask = null; state.panel = null; state.compose = false;
});
// click on the dimmed backdrop closes the sheet
$('#sheet').addEventListener('click', e => { if (e.target === e.currentTarget) e.currentTarget.close(); });

window.addEventListener('hashchange', () => { if (quickEntryFromHash()) return; takeOpenHash(); state.keep.clear(); state.sel = null; state.multi.clear(); state.pick = false; renderSelbar(); state.tags.clear(); state.showDone = false; state.noteSel = null; if (noteEd) noteEd.flush(); const was = state.openNoteId; if (was && parseRoute().id !== was) dropIfEmpty(was); if (!NOTE_ROUTES.includes(parseRoute().name)) $('#app').classList.remove('n-focus'); render(); window.scrollTo(0, 0); $('#main').scrollTop = 0; openFromHash(); });
// Switching between phone and wide layouts: save the open note first and keep the editor focused.
matchMedia(PHONE_MQ).addEventListener('change', () => {
  const typing = document.activeElement?.closest?.('[data-note-ed]');
  if (noteEd) noteEd.flush();
  render();
  if (typing) focusEditor();
});
// iOS sometimes leaves the page zoomed or shifted sideways after turning the phone: snap it back.
addEventListener('orientationchange', () => setTimeout(() => { if (window.scrollX) window.scrollTo(0, window.scrollY); }, 300));

// Re-render on data change, but never while typing in the main pane (it would steal focus).
let pending = false, dirty = false, pointerDown = false;
S.subscribe(() => { queueMicrotask(sweepCaptured); queueMicrotask(sweepRepeats); queueMicrotask(sweepAttachments); });
S.subscribe(() => {
  if (pending) return; pending = true;
  requestAnimationFrame(() => {
    pending = false;
    renderSidebar();
    if (typingInMain()) { dirty = true; return; }
    renderMain();
  });
});
function typingInMain() {
  const a = document.activeElement;
  return a && a.closest('#main') && a.matches('input:not([type=date]):not(.quick input), textarea, select, [contenteditable="true"]');
}
function flush() { if (dirty && !typingInMain()) { dirty = false; renderMain(); } }
// After typing in the main pane, refresh once focus leaves (after any click finishes).
document.addEventListener('pointerdown', () => { pointerDown = true; }, true);
document.addEventListener('pointerup', () => { pointerDown = false; setTimeout(flush, 0); }, true);
document.addEventListener('focusout', () => { if (!pointerDown) setTimeout(flush, 0); });

// A new day starts while the app is open: refresh Today.
let lastDay = T();
setInterval(() => { if (T() !== lastDay) { lastDay = T(); render(); } }, 60000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && T() !== lastDay) { lastDay = T(); render(); } });

// ---------- boot ----------
initCalendar({ esc, I, openSheet, toggleTask, toast, go, feat });
Pr.initPrayer({ esc, linkify, I, toast, go, ask, fileBlob, shrinkImage, uploadSoon, attUrls, render: () => renderMain(),
  remindDaily: hhmm => {   // one repeating "Pray" to-do with a daily reminder, reused if it exists
    let t = S.list('task', t => !t.deleted && t.status === 'open' && t.title === 'Pray 🙏' && t.repeat)[0];
    if (!t) t = S.create('task', { title: 'Pray 🙏', repeat: { every: 1, unit: 'day' }, when: T(), order: Date.now() });
    setReminder(t.id, hhmm);
  } });
Mx.initMatrix({ esc, I, toast, ask, prefs, savePrefs, taskRow, projectActive, inToday, blocker, sel: () => state.sel, render: () => renderMain() });
Gl.initGoals({ esc, I, toast, go, ask, feat, render: () => renderMain(), organize: () => { state.orgOpen = true; go('#/today'); renderMain(); } });
A.initAI({ esc, I, toast, feat, fmtDate, render: () => renderMain(), todayEvents: () => feat('todayEvents') ? Cal.eventsOn(T()) : [] });
Jr.initJournal({ esc, linkify, I, toast, go, ask, fileBlob, shrinkImage, uploadSoon, attUrls, openAttachment, maxFile: MAX_FILE, fmtSize, render: () => renderMain(), isJournal: () => state.mode === 'journal' && !$('#sheet').open && !$('#prompt').open });
Feeds.initFeeds(() => { const n = state.route.name; if ((n === 'calendar' || n === 'settings') && !typingInMain()) renderMain(); });
// Open on Today: every fresh launch (new session) starts there, unless it is an invite link.
// A reload in the same session keeps the current view.
takeOpenHash();
const fromAlert = /^#\/project\/[^/]+\/./.test(location.hash);
if (!fromAlert && !location.hash.startsWith('#/join/') && !location.hash.startsWith('#/add') && (!sessionStorage.getItem('daybook-session') || !location.hash || location.hash === '#' || location.hash === '#/')) history.replaceState(null, '', '#/today');
sessionStorage.setItem('daybook-session', '1');
// Coming back to the app after 30+ minutes away also returns to Today (the home-screen app often resumes instead of relaunching).
let hiddenAt = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { hiddenAt = Date.now(); return; }
  if (hiddenAt && Date.now() - hiddenAt > 30 * 60000 && !/^#\/project\/[^/]+\/./.test(location.hash) && state.mode === 'tasks' && !$('#sheet').open && location.hash !== '#/today') go('#/today');
});
await S.init();
if (prefs.sideHidden) $('#app').classList.add('no-side');
F.initFocus({ esc, toast, selected: () => (state.sel && S.get(state.sel) ? state.sel : state.openTask && S.get(state.openTask) ? state.openTask : null),
  openTask: id => { if (S.get(id)) openSheet(id); },
  tasks: () => S.list('task', t => t.status === 'open').sort((a, b) => (isDated(b) && b.when <= T()) - (isDated(a) && a.when <= T())).slice(0, 300) });
if (location.hash.startsWith('#/join/')) { Y.setPendingInvite(location.hash.slice(7)); history.replaceState(null, '', location.pathname + '#/settings'); }
const authRedirect = await Y.init();
Y.onStatus(st => { if (st.state === 'ok') uploadSoon(); renderSidebar(); if (state.route.name === 'settings' && !typingInMain()) renderMain(); });
applyTextSize();
render();
quickEntryFromHash();
openFromHash();
if (S.firstRun || Y.pendingInvite()) setTimeout(() => showWelcome(), 300);
// Offline / online: the sidebar line and a small badge at the top.
function netBadge() { const b = $('#net'); if (b) b.hidden = navigator.onLine; }
addEventListener('online', () => { netBadge(); renderSidebar(); Y.user() && Y.syncNow(); });
addEventListener('offline', () => { netBadge(); renderSidebar(); });
netBadge();
setInterval(() => { const el = $('#sync-line'); if (el && !document.hidden) el.outerHTML = syncLine(); }, 60000);
matchMedia('(pointer: coarse)').addEventListener?.('change', applyTextSize);
if (authRedirect?.error) toast(authRedirect.error);
else if (authRedirect?.ok || (Y.user() && (await Y.needsFirstSync() || Y.pendingInvite()))) { go('#/settings'); afterSignIn(); }
// ---------- updates ----------
// Home-screen apps (iPhone, Mac Dock) can keep an old copy open for days.
// When the app opens or comes back to the front, ask the server which version
// is live; if it is newer, show a banner that reloads into it.
// Chrome/Edge: keep the install offer so Settings can show an Install button.
let installEvt = null;
const standaloneNow = () => matchMedia('(display-mode: standalone)').matches || !!navigator.standalone;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; if (state.route.name === 'settings') renderMain(); });
window.addEventListener('appinstalled', () => { installEvt = null; toast('Daybook is installed. Find it in your Dock or Launchpad.'); });
let swReg = null;
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').then(r => { swReg = r; }).catch(() => {});
async function liveVersion() {
  const res = await fetch('sw.js?check=' + Date.now(), { cache: 'no-store' });
  const m = (await res.text()).match(/daybook-([\d.]+)/);
  return m ? m[1] : null;
}
async function checkForUpdate(manual = false) {
  try {
    const v = await liveVersion();
    if (v && v !== APP_VERSION) showUpdate(v);
    else if (manual) toast(`You have the latest version (v${APP_VERSION})`);
  } catch { if (manual) toast('Could not check. Are you online?'); }
}
function showUpdate(v) {
  let b = $('#update-bar');
  if (!b) { b = document.createElement('div'); b.id = 'update-bar'; b.className = 'update-bar'; document.body.appendChild(b); }
  b.innerHTML = `<span>Daybook v${esc(v)} is ready.</span><button class="btn primary" data-act="do-update">Update now</button>`;
}
async function doUpdate() {
  try { if (swReg) await swReg.update(); } catch {}
  location.reload();
}
checkForUpdate();
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkForUpdate(); });
setInterval(() => { if (!document.hidden) checkForUpdate(); }, 30 * 60000);

// Exposed for debugging and, later, for automation.
window.daybook = S;
