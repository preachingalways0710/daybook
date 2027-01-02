// Daybook Journal: a private diary in the style of Day One (Settings › Features › Journal).
//
// Each entry is an `entry` record { title, body (Markdown, same editor as Notes), date
// 'YYYY-MM-DD', time 'HH:MM', starred, tags[], place }. Entries have no project, so the
// server keeps them private to their owner. Photos are ordinary `attachment` records with
// entryId set: the file stays on the device and on the server's disk, like to-do attachments.
//
// Routes: #/journal (timeline), #/journal/calendar, #/journal/media, #/journal/onthisday,
// #/entry/<id> (one entry).
import * as S from './store.js';
import * as E from './noteeditor.js';
import { tidyRows } from './dayrows.js';
import { planGoals, plain as goalText } from './daygoals.js';
import { GAP, between } from './order.js';

const $ = (sel, el = document) => el.querySelector(sel);
let C = null;   // context from app.js: esc, linkify, I, toast, go, ask, fileBlob, shrinkImage, uploadSoon, attUrls, openAttachment, maxFile, fmtSize, isJournal

export const ROUTES = ['journal', 'entry'];
export const ICON = '<svg viewBox="0 0 24 24" fill="none" style="stroke:var(--ic-journal,#2d9cdb)" stroke-width="2" stroke-linejoin="round"><path d="M6 3h11a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6z"/><path d="M6 3v18M9.5 8h6M9.5 11.5h6"/></svg>';
const J = {
  win: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="14" height="14" rx="2"/><path d="M14 3h7v7M21 3l-8 8"/></svg>',
  list: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/></svg>',
  cal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',
  media: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="1.8"/><path d="M21 16l-5-5-8 8"/></svg>',
  otd: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/></svg>',
  star: on => `<svg viewBox="0 0 24 24" fill="${on ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/></svg>`,
  pin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 21s-7-6.2-7-12a7 7 0 0 1 14 0c0 5.8-7 12-7 12z"/><circle cx="12" cy="9" r="2.5"/></svg>',
  left: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M15 5l-7 7 7 7"/></svg>',
  right: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M9 5l7 7-7 7"/></svg>',
  pen: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 4H5v15h15v-7"/><path d="M17.5 3.5l3 3L12 15H9v-3z"/></svg>',
  tpl: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/></svg>',
  todo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M8 12.5l3 3 5-6"/></svg>',
  loc: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/><circle cx="12" cy="12" r="7"/></svg>',
  book: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M3 5.5C5.5 4 8.5 4 12 6c3.5-2 6.5-2 9-.5V19c-2.5-1.5-5.5-1.5-9 .5-3.5-2-6.5-2-9-.5z"/><path d="M12 6v13.5"/></svg>',
  clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  imp: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 3v12M7 10l5 5 5-5M4 19h16"/></svg>',
};
const MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const D = s => new Date(s + 'T12:00:00');
const nowTime = () => { const d = new Date(); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
// One formatter each: making a new one per entry is slow in a long journal.
const TIME = new Intl.DateTimeFormat([], { hour: 'numeric', minute: '2-digit' });
const LONG = new Intl.DateTimeFormat([], { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
const fmtTime = hhmm => { if (!hhmm) return ''; const [h, m] = hhmm.split(':').map(Number); return TIME.format(new Date(2000, 0, 1, h, m)); };
const longDate = s => LONG.format(D(s));

// ---------- data ----------
const key = e => (e.date || '') + ' ' + (e.time || '');
export const entries = () => S.list('entry', e => !e.template).sort((a, b) => key(b).localeCompare(key(a)) || b.createdAt - a.createdAt);
let photoIndex = null;   // entry id -> its photos, until something changes
S.subscribe(() => { photoIndex = null; });
function photosOf(id) {
  if (!photoIndex) {
    photoIndex = new Map();
    for (const a of S.list('attachment', a => a.entryId && a.mime.startsWith('image/'))) photoIndex.has(a.entryId) ? photoIndex.get(a.entryId).push(a) : photoIndex.set(a.entryId, [a]);
  }
  return photoIndex.get(id) || [];
}
const IMG_MD = /!\[[^\]]*\]\([^)]*\)/g;
const plain = s => s.replace(IMG_MD, '').replace(/^\s*\|?\s*:?-{2,}.*$/gm, '').replace(/^[#>\s]+|^\s*[-*]\s+(\[.\]\s*)?|^\s*\d+[.)]\s+/gm, '').replace(/[*_`~|]/g, '');
function entryTitle(e) { return longDate(e.date); }
function snippet(e) {
  const body = e.body.split('\n').filter(line => !/^#{1,6}\s/.test(line)).join('\n');
  return plain(body).split('\n').map(line => line.trim()).filter(Boolean).join(' ').slice(0, 220);
}
const wordsOf = e => (e.title + ' ' + plain(e.body)).split(/\s+/).filter(w => /\w/.test(w)).length;
const fold = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

function stats() {
  const all = entries(), days = new Set(all.map(e => e.date));
  let streak = 0, d = S.today();
  if (!days.has(d)) d = S.addDays(d, -1);   // today not written yet: the streak still counts until tonight
  while (days.has(d)) { streak++; d = S.addDays(d, -1); }
  return { entries: all.length, days: days.size, photos: S.list('attachment', a => a.entryId && a.mime.startsWith('image/')).length, streak };
}

// ---------- module state ----------
const ui = { q: '', otd: null, tab: 'list', sel: null };
// ?win=1: this entry in its own small window (double-click a day on the Mac), to write beside another app.
export const WIN = new URLSearchParams(location.search).has('win');
const wide = () => !WIN && !matchMedia('(max-width: 760px), (pointer: coarse) and (max-height: 500px)').matches;
const TABS = [['info', 'Journal', J.book], ['list', 'List'], ['calendar', 'Calendar'], ['media', 'Media'], ['map', 'Map']];

// ---------- sidebar (Mac): like Day One's ----------
export function sidebar({ route, navItem, brand, switcher }) {
  const st = stats();
  let h = brand + switcher;
  h += navItem('journal/onthisday', 'On This Day', `<span class="jr-side-ic">${J.otd}</span>`, onThisDay(S.today().slice(5)).length || '', '#/journal/onthisday');
  h += '<div class="gap"></div>';
  h += navItem('journal/list', 'Journal', `<span class="jr-sq"></span>`, st.entries || '', '#/journal/list').replace('nav-item', `nav-item${route.name === 'entry' || (route.name === 'journal' && route.id !== 'onthisday') ? ' active' : ''}`);
  h += navItem('journal/starred', 'Starred', `<span class="jr-side-ic jr-side-star">${J.star(true)}</span>`, entries().filter(e => e.starred).length || '', '#/journal/starred');
  h += navItem('entry/' + (template()?.id || 'template'), 'Daily Template', `<span class="jr-side-ic">${J.tpl}</span>`, '', '#/journal/template');
  h += `<button class="n-side-hint" data-jact="import">${J.imp}Import from Day One</button>`;
  return h;
}

// ---------- pages ----------
// Mac: Day One's columns (the chosen tab on the left, the entry on the right). iPhone: one at a time.
export function view(r) {
  if (r.name === 'journal' && r.id === 'template') {
    const t = template() || S.create('entry', { template: true, title: '', body: STARTER, date: S.today() });
    return wide() ? `<div class="jr jr-split jr-tpl-only">${editorView(t.id)}</div>` : `<div class="jr jr-phone">${editorView(t.id)}</div>`;
  }
  if (r.name === 'journal' && r.id !== 'calendar') ui.calScrolled = false;
  if (r.name === 'journal') ui.tab = ['info', 'list', 'calendar', 'media', 'map', 'onthisday', 'starred'].includes(r.id) ? r.id : 'list';
  if (r.name === 'entry') { const e = S.get(r.id); if (e && !e.template) ui.sel = r.id; }
  const entryId = r.name === 'entry' ? r.id : (ui.sel && S.get(ui.sel) ? ui.sel : null);
  if (!wide()) return r.name === 'entry' ? `<div class="jr jr-phone">${editorView(r.id)}</div>` : `<div class="jr jr-phone">${column()}</div>`;
  if (r.name === 'entry' && S.get(r.id)?.template) return `<div class="jr jr-split jr-tpl-only">${editorView(r.id)}</div>`;
  return `<div class="jr jr-split"><section class="jr-col">${column()}</section><section class="jr-pane">${entryId ? editorView(entryId) : `<div class="jr-none"><p>No entry selected</p><button class="btn" data-jact="new">${J.pen}New Entry</button></div>`}</section></div>`;
}

function header() {
  const tab = ui.tab;
  return `<header class="jr-head">
      <div class="jr-head-bar"><a class="jr-round" href="#/" aria-label="Back to lists">${C.I.back}</a><span class="flex"></span>
        <a class="jr-round${tab === 'onthisday' ? ' on' : ''}" href="#/journal/onthisday" aria-label="On This Day" title="On This Day">${J.otd}</a>
        <button class="jr-round" data-jact="new" aria-label="New entry" title="New entry (N)">${C.I.plus}</button></div>
      <h1>${tab === 'starred' ? 'Starred' : tab === 'onthisday' ? 'On This Day' : 'Journal'}</h1>
      <div class="jr-sub">${(() => { const s = stats(); return `${s.entries} ${s.entries === 1 ? 'entry' : 'entries'} · ${s.days} ${s.days === 1 ? 'day' : 'days'}`; })()}</div>
    </header>
    <nav class="jr-tabs" role="tablist">${TABS.map(([k, l, ic]) => `<a role="tab" href="#/journal/${k}" aria-selected="${tab === k}"${ic ? ` aria-label="${l}" title="Journal info and stats"` : ''}>${ic || l}</a>`).join('')}</nav>`;
}
function column() {
  const tab = ui.tab;
  const body = tab === 'calendar' ? calendarView() : tab === 'media' ? mediaView() : tab === 'map' ? '<div class="jr-mapview" id="jr-mapview"></div>' : tab === 'info' ? infoView() : tab === 'onthisday' ? otdView() : listView(tab === 'starred');
  return `${header()}<div class="jr-sheet${tab === 'map' ? ' jr-sheet-map' : ''}">${body}</div>`;
}

const thumbs = ph => ph.length > 1 ? `<span class="jr-thumbs n${Math.min(ph.length, 4)}">${ph.slice(0, 4).map(p => `<img data-jimg="${p.id}" alt="">`).join('')}</span>` : `<img class="jr-thumb" data-jimg="${ph[0].id}" alt="">`;
function checks(e) { const all = e.body.match(/^\s*[-*]\s+\[( |x|X)\][ \t]*\S/gm) || []; return all.length ? `☑ ${all.filter(x => /\[x/i.test(x)).length}/${all.length}` : ''; }
const placeKey = e => C.esc(key(e) + (e.starred ? ' *' : ''));   // what decides where its row is
function rowHTML(e, showDay) {
  const ph = photosOf(e.id), t = entryTitle(e), sn = snippet(e), d = D(e.date);
  const meta = [e.starred && J.star(true), fmtTime(e.time), checks(e), e.place && C.esc(e.place), e.weather && weatherText(e.weather), ...(e.tags || []).map(x => C.esc(x))].filter(Boolean);
  return `<a class="jr-row${ph.length ? ' has-ph' : ''}${ui.sel === e.id && wide() ? ' sel' : ''}" href="#/entry/${e.id}" data-place="${placeKey(e)}">
    <span class="jr-day">${showDay ? `<span class="jr-badge"><span class="jr-dow">${DOW[d.getDay()]}</span><span class="jr-dnum">${String(d.getDate()).padStart(2, '0')}</span></span>` : ''}</span>
    <span class="jr-main">${t ? `<span class="jr-rtitle">${C.esc(t)}</span>` : ''}
      ${sn ? `<span class="jr-snip">${C.esc(sn)}</span>` : t ? '' : '<span class="jr-snip muted">Empty entry</span>'}
      <span class="jr-meta">${meta.join('<i>·</i>')}</span></span>
    ${ph.length ? thumbs(ph) : ''}
  </a>`;
}
function rows(list, { months = true } = {}) {
  let h = '', month = null, day = null;
  for (const e of list) {
    const m = e.date.slice(0, 7);
    if (months && m !== month) { month = m; day = null; const d = D(e.date); h += `<h3 class="jr-month">${MON[d.getMonth()]} ${d.getFullYear()}</h3>`; }
    h += rowHTML(e, e.date !== day); day = e.date;
  }
  return h;
}
function listView(starred) {
  const q = ui.q.trim();
  let list = entries();
  if (starred) list = list.filter(e => e.starred);
  if (q) { const terms = fold(q).split(/\s+/); list = list.filter(e => { const hay = fold(e.title + '\n' + e.body + '\n' + (e.tags || []).join(' ') + '\n' + (e.place || '')); return terms.every(t => hay.includes(t)); }); }
  let h = `<label class="n-search jr-search">${C.I.search}<input type="search" data-jsearch value="${C.esc(ui.q)}" placeholder="Search" aria-label="Search entries" autocomplete="off"></label>`;
  h += `<div id="jr-list">${list.length ? rows(list) : q ? '<p class="jr-empty">No entries match.</p>' : starred ? '<p class="jr-empty">Star an entry to keep it here.</p>' : `<div class="jr-empty"><p>Your journal is empty.</p><button class="btn" data-jact="new">${J.pen}Write the first entry</button><p class="muted small">Coming from Day One? Use <b>Import from Day One</b> on a Mac.</p><button class="btn-small" data-jact="import">${J.imp}Import from Day One</button></div>`}</div>`;
  return h;
}

// Calendar: months one under another, days with an entry filled in the journal color or with a photo (Day One).
function calendarView() {
  const all = entries(), byDay = new Map();
  for (const e of all) { if (!byDay.has(e.date)) byDay.set(e.date, []); byDay.get(e.date).push(e); }
  const today = S.today();
  const first = all.length ? all[all.length - 1].date.slice(0, 7) : today.slice(0, 7);
  let [y, mo] = today.split('-').map(Number);
  const months = [];
  for (let i = 0; i < 240; i++) { const m = `${y}-${String(mo).padStart(2, '0')}`; months.push(m); if (m <= first && i >= 11) break; if (--mo === 0) { mo = 12; y--; } }
  let h = `<div class="jr-cal"><div class="jr-grid jr-dhs">${DOW.map(d => `<span class="jr-dh">${d}</span>`).join('')}</div>`;
  for (const m of months.reverse()) {
    const [yy, mm] = m.split('-').map(Number), start = new Date(yy, mm - 1, 1).getDay(), n = new Date(yy, mm, 0).getDate();
    h += `<h3 class="jr-cal-m">${MON[mm - 1]} ${yy}</h3><div class="jr-grid">`;
    for (let i = 0; i < start; i++) h += '<span class="jr-cell off"></span>';
    for (let d = 1; d <= n; d++) {
      const iso = `${m}-${String(d).padStart(2, '0')}`, list = byDay.get(iso) || [];
      const ph = list.map(e => photosOf(e.id)[0]).find(Boolean);
      h += `<button type="button" class="jr-cell${list.length ? ' has' : ''}${ph ? ' ph' : ''}${iso === today ? ' today' : ''}${iso > today ? ' future' : ''}" data-jday="${iso}" aria-label="${longDate(iso)}${list.length ? `, ${list.length} ${list.length === 1 ? 'entry' : 'entries'}` : ''}">${ph ? `<img data-jimg="${ph.id}" alt="">` : ''}<span>${d}</span></button>`;
    }
    h += '</div>';
  }
  return h + '</div>';
}

// Media: photos edge to edge, with the day on each (Day One).
function mediaView() {
  const list = [];
  for (const e of entries()) for (const p of photosOf(e.id)) list.push([e, p]);
  if (!list.length) return '<p class="jr-empty">Photos you add to entries show up here.</p>';
  return `<div class="jr-media">${list.map(([e, p]) => { const d = D(e.date); return `<a href="#/entry/${e.id}" title="${C.esc(longDate(e.date))}"><img data-jimg="${p.id}" alt=""><span class="jr-mday"><b>${String(d.getDate()).padStart(2, '0')}</b>${MON[d.getMonth()].slice(0, 3).toUpperCase()} ${d.getFullYear()}</span></a>`; }).join('')}</div>`;
}

// Journal info: stats like Day One's journal page.
function infoView() {
  const s = stats(), otd = onThisDay(S.today().slice(5)).length;
  const words = entries().reduce((n, e) => n + wordsOf(e), 0);
  const places = new Set(entries().map(e => e.place).filter(Boolean)).size;
  const tile = (k, v, wide2) => `<div class="jr-stat${wide2 ? ' big' : ''}"><span>${k}</span><b>${v}</b>${wide2 ? '<small>Days</small>' : ''}</div>`;
  return `<div class="jr-info">
    <h3 class="jr-info-h">Stats</h3>
    <div class="jr-stats">${tile('Streak', s.streak, true)}${tile('Entries', s.entries)}${tile('Media', s.photos)}${tile('Days', s.days)}${tile('On This Day', otd)}${tile('Words', words.toLocaleString())}${tile('Places', places)}</div>
    <h3 class="jr-info-h">Settings</h3>
    <div class="jr-set">
      <a class="jr-set-row" href="#/journal/template">${J.tpl}<span>Daily template</span><span class="jr-chev">${J.right}</span></a>
      <label class="jr-set-row">${J.pin}<span>Add my location and weather to new entries</span><input type="checkbox" class="sw" data-jloc${locOn() ? ' checked' : ''}></label>
      <label class="jr-set-row"><span class="jr-deg">°</span><span>Temperature</span><select data-junit>${['auto', 'C', 'F'].map(u => `<option value="${u}"${unitPref() === u ? ' selected' : ''}>${u === 'auto' ? 'Automatic' : '°' + u}</option>`).join('')}</select></label>
      <button class="jr-set-row" data-jact="import">${J.imp}<span>Import from Day One</span></button>
    </div></div>`;
}

function onThisDay(md) { const y = S.today().slice(0, 4); return entries().filter(e => e.date.slice(5) === md && e.date.slice(0, 4) < y); }
const AGO = n => n === 1 ? 'One Year Ago' : `${['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'][n] || n} Years Ago`;
function otdView() {
  const md = ui.otd || S.today().slice(5);
  const label = D(S.today().slice(0, 4) + '-' + md).toLocaleDateString([], { day: 'numeric', month: 'long' });
  const list = onThisDay(md), years = new Set(list.map(e => e.date.slice(0, 4))).size;
  const thisYear = entries().filter(e => e.date === S.today().slice(0, 4) + '-' + md);
  let h = `<div class="jr-otd-top"><span class="muted small">On This Day (${years} ${years === 1 ? 'Year' : 'Years'}, ${list.length} ${list.length === 1 ? 'Entry' : 'Entries'})</span>
    <div class="jr-otd-head"><button class="icon-btn" data-jact="otd-prev" aria-label="Previous day">${J.left}</button><h2>${C.esc(label)}</h2><button class="icon-btn" data-jact="otd-next" aria-label="Next day">${J.right}</button></div>
    ${md !== S.today().slice(5) ? '<button class="btn-small" data-jact="otd-today">Today</button>' : ''}</div>`;
  h += `<div class="jr-otd-sec"><b>This Year</b>${thisYear.length ? '' : `<button class="btn-small" data-jact="new" data-date="${S.today().slice(0, 4)}-${md}">${C.I.plus}Write</button>`}</div>${rows(thisYear, { months: false })}`;
  let year = null;
  for (const e of list) {
    const y = e.date.slice(0, 4);
    if (y !== year) { year = y; h += `<div class="jr-otd-sec"><b>${AGO(new Date().getFullYear() - +y)}</b><span class="muted">${y}</span></div>`; }
    h += rowHTML(e, true);
  }
  if (!list.length) h += `<p class="jr-empty">Nothing written on ${C.esc(label)} in earlier years yet.</p>`;
  return h;
}

// ---------- one entry ----------
// The day's goals show as ruled rows (js/dayrows.js). In entries older than a week, a goals section of ordinary text stays text.
const fresh = e => !!e.template || e.date >= S.addDays(S.today(), -7);
const pageBody = e => tidyRows(e.body, fresh(e));
function entryHTML(e) {
  const ctx = { esc: C.esc, linkify: C.linkify }, body = pageBody(e);
  return e.template ? E.editorHTML({ ...e, body }, ctx) : E.bodyHTML(body, ctx);
}

function editorView(id) {
  const e = S.get(id);
  if (!e || e.type !== 'entry') return `<div class="jr-none"><p class="muted">This entry no longer exists.</p><a href="#/journal">Back to Journal</a></div>`;
  const ph = photosOf(e.id);
  if (e.template) return `<div class="jr-edit">
    <div class="jr-edbar"><a class="jr-back" href="#/journal/info">${C.I.back}Journal</a><span class="jr-edbar-date">Daily Template</span><span class="flex"></span></div>
    <div class="jr-page">
    <div class="jr-tpl-note"><b>Daily template.</b> New entries start with this text. <code>{date}</code> becomes the entry's date. Lines under a heading with “today” become to-dos for Today when you tap ${J.todo} To-dos in an entry; other lists go to your Inbox.</div>
    <div class="ned jr-ned" contenteditable="true" spellcheck="true" data-entry-ed="${e.id}" data-goals="all" role="textbox" aria-multiline="true" aria-label="Daily template">${entryHTML(e)}</div></div>
  </div>`;
  const ago = (() => { const n = Math.round((D(S.today()) - D(e.date)) / 86400000); return n <= 0 ? '' : n < 30 ? `${n} day${n === 1 ? '' : 's'} ago` : n < 365 ? `${Math.round(n / 30)} month${Math.round(n / 30) === 1 ? '' : 's'} ago` : `${Math.floor(n / 365)} year${Math.floor(n / 365) === 1 ? '' : 's'} ago`; })();
  return `<div class="jr-edit">
    <div class="jr-edbar">
      <a class="jr-back" href="#/journal/${ui.tab}">${C.I.back}<span>Journal</span></a>
      <span class="flex"></span>
      <button type="button" class="ntb jr-todo-btn" data-jact="todos" aria-label="Make to-dos from this entry" title="Make to-dos from the lines you highlight, or from the lists in this entry">${J.todo}<span>To-dos</span></button>
      <button type="button" class="ntb jr-star-btn${e.starred ? ' on' : ''}" data-jact="star" aria-label="${e.starred ? 'Remove star' : 'Star this entry'}" title="${e.starred ? 'Starred' : 'Star'}">${J.star(e.starred)}</button>
      <label class="ntb" title="Add photos" aria-label="Add photos">${J.media}<input type="file" accept="image/*" multiple data-entry-photo data-note-photo hidden></label>
      <button type="button" class="ntb" data-jact="del" aria-label="Delete entry" title="Delete entry">${C.I.trash}</button>
      ${wide() ? `<button type="button" class="ntb" data-jact="window" aria-label="Open in its own window" title="Open in its own window (or double-click the day)">${J.win}</button>` : ''}
      <button type="button" class="ntb jr-plus" data-jact="new" aria-label="New entry" title="New entry (N)">${C.I.plus}</button>
    </div>
    <div class="jr-page">
      <h1 class="jr-entry-date"><time datetime="${C.esc(e.date)}">${C.esc(entryTitle(e))}</time></h1>
      ${e.title.trim() && e.title.trim() !== entryTitle(e) ? `<p class="jr-entry-preface">${C.esc(e.title)}</p>` : ''}
      <div class="ned jr-ned" contenteditable="true" spellcheck="true" data-entry-ed="${e.id}" data-body-only data-goals="${fresh(e) ? 'all' : 'lists'}" role="textbox" aria-multiline="true" aria-label="Journal entry">${entryHTML(e)}</div>
      ${ph.length ? `<div class="jr-photos n${Math.min(ph.length, 3)}">${ph.map(p => `<div class="jr-ph"><button type="button" data-jact="photo-open" data-id="${p.id}" aria-label="Open photo"><img data-jimg="${p.id}" alt=""></button><button type="button" class="img-x" data-jact="photo-del" data-id="${p.id}" aria-label="Remove photo">×</button></div>`).join('')}</div>` : ''}
      ${e.lat != null ? mapHTML(e) : ''}
      <div class="jr-meta-card">
        <label class="jr-mrow"><span class="jr-mk">${C.I.calPlain || J.cal}</span><span class="jr-ml">${C.esc(longDate(e.date))}${ago ? ` <span class="muted">· ${ago}</span>` : ''}</span><input type="date" data-entry-date value="${e.date}" aria-label="Date"></label>
        <label class="jr-mrow"><span class="jr-mk">${J.clock}</span><span class="jr-ml">${C.esc(fmtTime(e.time) || 'Add a time')}</span><input type="time" data-entry-time value="${e.time || ''}" aria-label="Time"></label>
        <div class="jr-mrow jr-mfield"><span class="jr-mk">${J.pin}</span><input data-entry-place value="${C.esc(e.place || '')}" placeholder="Add a place" aria-label="Place"><button type="button" class="jr-here" data-jact="here" title="Use where I am now" aria-label="Use my current location">${J.loc}</button></div>
        ${e.weather ? `<div class="jr-mrow"><span class="jr-mk">${wIcon(e.weather.code)}</span><span class="jr-ml">${weatherText(e.weather)}</span><button type="button" class="jr-here" data-jact="unweather" aria-label="Remove weather" title="Remove weather">${C.I.x}</button></div>` : ''}
        <div class="jr-mrow jr-mfield"><span class="jr-mk jr-hash">#</span><input data-entry-tags value="${C.esc((e.tags || []).join(', '))}" placeholder="Add tags, separated by commas" aria-label="Tags"></div>
        <div class="jr-mrow"><span class="jr-mk">${J.list}</span><span class="jr-ml jr-words">${wordsOf(e)} words</span></div>
      </div>
    </div>
  </div>`;
}

// ---------- Map tab: every entry with a place, on OpenStreetMap (Leaflet, loaded the first time) ----------
let leaflet = null;
function loadLeaflet() {
  if (leaflet) return leaflet;
  leaflet = new Promise((ok, no) => {
    const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css'; document.head.append(css);
    const js = document.createElement('script'); js.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js'; js.onload = () => ok(window.L); js.onerror = () => { leaflet = null; no(); }; document.head.append(js);
  });
  return leaflet;
}
async function showMap() {
  const el = $('#jr-mapview'); if (!el) return;
  const pts = entries().filter(e => e.lat != null);
  if (!pts.length) { el.innerHTML = '<p class="jr-empty">Entries with a place show up here. New entries get one when location is on.</p>'; return; }
  let L; try { L = await loadLeaflet(); } catch { el.innerHTML = '<p class="jr-empty">The map needs an internet connection.</p>'; return; }
  if (!el.isConnected) return;
  const map = L.map(el, { zoomControl: true, attributionControl: true });
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, attribution: '© OpenStreetMap' }).addTo(map);
  const groups = new Map();
  for (const e of pts) { const k = e.lat.toFixed(3) + ',' + e.lng.toFixed(3); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(e); }
  const icon = n => L.divIcon({ className: 'jr-mpin', html: `<span>${n > 1 ? n : ''}</span>`, iconSize: [26, 26], iconAnchor: [13, 13] });
  for (const list of groups.values()) {
    const e = list[0];
    L.marker([e.lat, e.lng], { icon: icon(list.length) }).addTo(map).bindPopup(`<b>${C.esc(e.place || 'Here')}</b><br>${list.slice(0, 8).map(x => `<a href="#/entry/${x.id}">${C.esc(D(x.date).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' }))}: ${C.esc(entryTitle(x) || 'Entry')}</a>`).join('<br>')}`);
  }
  map.fitBounds(L.latLngBounds(pts.map(e => [e.lat, e.lng])).pad(0.3), { maxZoom: 13 });
}

// ---------- weather (Open-Meteo, free and keyless), added with the location like Day One ----------
const unitPref = () => localStorage.getItem('daybook.jrUnit') || 'auto';
const useF = () => unitPref() === 'F' || (unitPref() === 'auto' && /-(US|LR|MM)$/i.test(navigator.language || ''));
const WMO = [[0, 'Clear', '☀️'], [1, 'Mostly Clear', '🌤️'], [2, 'Partly Cloudy', '⛅'], [3, 'Cloudy', '☁️'], [48, 'Fog', '🌫️'], [57, 'Drizzle', '🌦️'], [67, 'Rain', '🌧️'], [77, 'Snow', '🌨️'], [82, 'Rain Showers', '🌦️'], [86, 'Snow Showers', '🌨️'], [99, 'Thunderstorm', '⛈️']];
const wInfo = code => WMO.find(([c]) => code <= c) || WMO[0];
const wIcon = code => `<span class="jr-wi">${wInfo(code)[2]}</span>`;
export function weatherText(w) { const t = useF() ? Math.round(w.t * 9 / 5 + 32) + '°F' : Math.round(w.t) + '°C'; return `${t} ${wInfo(w.code)[1]}`; }
async function fetchWeather(id, lat, lng) {
  try {
    const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,weather_code`);
    const j = await r.json();
    if (j.current && S.get(id)) S.update(id, { weather: { t: j.current.temperature_2m, code: j.current.weather_code } });
  } catch {}
}

// Only these records changed: redraw those rows and the open entry instead of the whole journal.
// False when that isn't enough (a new, moved or deleted entry, photos, another tab): draw it all.
export function refreshEntries(ids) {
  const list = $('#jr-list');
  if (!list || ui.q.trim()) return false;
  const rowsToDo = [];
  for (const id of ids) {
    const r = S.peek(id);
    if (!r || r.type === 'attachment') return false;
    if (r.type !== 'entry') continue;   // nothing else shows in the Journal
    const row = list.querySelector(`.jr-row[href="#/entry/${CSS.escape(id)}"]`);
    if (!row || r.deleted || r.template || C.esc(row.dataset.place) !== placeKey(r)) return false;
    rowsToDo.push([row, r]);
  }
  for (const [row, e] of rowsToDo) {
    row.outerHTML = rowHTML(e, !!$('.jr-badge', row));
    const pane = $('.jr-pane');
    if (e.id === edId && pane) { const top = pane.scrollTop; pane.innerHTML = editorView(e.id); mount(); pane.scrollTop = top; }
  }
  hydrate();
  return true;
}

let ed = null, edId = null, focusNew = null, blank = null, seen = null;
const squash = s => String(s || '').replace(/[\s\-\[\]#*]/g, '');
export function mount() {
  hydrate();
  if ($('#jr-mapview')) showMap();
  const cal = $('.jr-cal'); if (cal && !ui.calScrolled) { ui.calScrolled = true; setTimeout(() => { const t = $('.jr-cal .jr-cell.today'); if (t) t.scrollIntoView({ block: 'center' }); }, 30); }
  const root = $('[data-entry-ed]');
  if (edId && (!root || root.dataset.entryEd !== edId)) leave(true);
  ed = null; edId = null;
  if (!root) return;
  const id = root.dataset.entryEd;
  E.normalize(root);
  ed = E.attach(root, {
    ctx: { esc: C.esc, linkify: C.linkify },
    onChange: ({ title, body }) => {
      const e = S.get(id); if (!e) return;
      if (!e.template) title = e.title;
      if (e.title === title && body === pageBody(e).replace(/(\n[ \t]*)+$/, '')) return;   // only the empty rows were added
      seen = title + '\u0000' + body;
      if (e.title !== title || e.body !== body) S.update(id, { title, body });
      const w = $('.jr-words'); if (w) w.textContent = wordsOf(S.get(id)) + ' words';
    },
    onImages: files => addPhotos(id, files),
  });
  edId = id;
  { const e = S.get(id); seen = e ? e.title + '\u0000' + e.body : null; }
  if (WIN) { const e = S.get(id); if (e) document.title = longDate(e.date); }
  if (focusNew === id) {
    focusNew = null;
    root.focus();
    const first = root.firstElementChild;
    const target = first?.matches('.b-h1, .b-h2, .b-h3') ? first.nextElementSibling || first : first;
    if (target) {
      const range = document.createRange(); range.selectNodeContents(target); range.collapse(false);
      const selection = getSelection(); selection.removeAllRanges(); selection.addRange(range);
    }
  }
}

export function newEntry(date = S.today(), { replace = false } = {}) {
  let t = template();
  if (t && squash(t.title + t.body) === squash(OLD_STARTER)) t = S.update(t.id, { body: STARTER });   // the first starter, never edited: use the new one
  const fill = s => s.replace(/\{date\}/g, longDate(date));
  const e = S.create('entry', { date, time: date === S.today() ? nowTime() : '12:00', title: t ? fill(t.title) : '', body: fill(t ? t.body : STARTER) });
  if (date === S.today() && locOn()) locate(e.id, true);
  focusNew = e.id; blank = { id: e.id, text: squash(e.title + e.body) };
  if (replace) location.replace('#/entry/' + e.id); else C.go('#/entry/' + e.id);
  return e;
}
// Add a section to today's entry (made from the daily template if needed), e.g. "Prayed for" from Prayer.
export function appendToday(heading, lines) {
  if (!lines.length) return false;
  const today = S.today();
  let e = entries().find(x => x.date === today);
  if (!e) {
    const t = template(), fill = s => s.replace(/\{date\}/g, longDate(today));
    e = S.create('entry', { date: today, time: nowTime(), title: t ? fill(t.title) : '', body: fill(t ? t.body : STARTER) });
  }
  const body = e.body.replace(/\s+$/, ''), add = lines.map(l => '- ' + l).join('\n');
  const h = body.split('\n').findIndex(l => l.replace(/^#+\s*/, '').trim().toLowerCase() === heading.toLowerCase() && /^#/.test(l));
  let out;
  if (h < 0) out = `${body}\n\n## ${heading}\n${add}\n`;
  else {
    const ls = body.split('\n'); let end = ls.findIndex((l, i) => i > h && /^#/.test(l)); if (end < 0) end = ls.length;
    while (end > h + 1 && !ls[end - 1].trim()) end--;
    ls.splice(end, 0, add); out = ls.join('\n') + '\n';
  }
  S.update(e.id, { body: out });
  return true;
}
// Opening the Journal lands on today's entry, started from the daily template if there isn't one yet.
export function openToday() {
  const e = entries().find(x => x.date === S.today());
  if (e) C.go('#/entry/' + e.id); else newEntry();
}
// Its own small window, like Day One's "open in new window" (double-click a day).
export function openWindow(id) {
  const w = window.open(location.pathname + '?win=1#/entry/' + id, 'daybook-entry-' + id, 'popup=yes,width=440,height=860');
  if (!w) C.toast('Your browser blocked the window. Allow pop-ups for Daybook.');
}

// ---------- goals for the day: each line is an ordinary to-do on Today (js/daygoals.js) ----------
// Entries whose lines and to-dos can still change each other: today's, and older ones with a to-do not finished yet.
let syncing = false, syncTimer;
export function syncGoals() {
  if (syncing || !C?.goalsOn()) return;
  const today = S.today(), make = C.goalsToToday();
  syncing = true;
  try {
    S.quietly(() => {
      for (const e of entries()) {
        const links = e.goalTasks || [];
        if (e.date === today ? make || links.length : links.length) syncEntry(e, links, make && e.date === today);
      }
    });
  } finally { syncing = false; }
}
function syncEntry(e, links, create) {
  const body = pageBody(e);
  const p = planGoals({ entryId: e.id, body, links, create, get: S.peek,
    find: (title, used) => S.list('task', t => t.status === 'open' && !t._received && !used.has(t.id) && t.when && t.when <= S.today() && goalText(t.title) === title)[0]?.id });
  // Typing in this entry right now: its text waits, or the caret would jump (the next pass does it).
  if (p.body !== body && edId === e.id && $('[data-entry-ed]')?.contains(document.activeElement)) return;
  const at = e.createdAt;   // older than any later change, so a to-do another device already checked off or moved stays that way
  // New lines go under the goal above them; the first ones go on top of the list, in order.
  const open = S.list('task', t => t.status === 'open' && t.when && t.when <= S.today()), fresh = new Set(p.make.map(m => m.id));
  let top = S.topOrder() - GAP * p.make.length, prev = null;
  for (const m of p.make) {
    const near = m.after && !fresh.has(m.after) ? open.find(t => t.id === m.after) : prev;
    const order = near ? between(near, open.filter(t => t.order > near.order).sort((a, b) => a.order - b.order)[0]) : (top += GAP);
    prev = S.create('task', { id: m.id, title: m.title, when: S.today(), order }, at); open.push(prev);
  }
  for (const [id, x] of p.set) S.update(id, 'status' in x ? { ...x, completedAt: x.status === 'done' ? Date.now() : null } : x);
  for (const id of p.drop) S.remove(id);
  for (const id of p.took) {   // written again today: it belongs to today's entry now
    S.update(id, { when: S.today() });
    for (const o of entries()) if (o.id !== e.id && o.goalTasks?.some(l => l.id === id)) S.update(o.id, { goalTasks: o.goalTasks.filter(l => l.id !== id) });
  }
  S.update(e.id, { goalTasks: p.links, ...(p.body !== body ? { body: p.body } : {}) });
}

// ---------- daily template ----------
const OLD_STARTER = '## 5 things to do today\n- [ ] \n- [ ] \n- [ ] \n- [ ] \n- [ ] \n\n## This week\n- [ ] \n\n## Notes\n';
// Mike's Day One daily template: every new entry starts with it, no asking.
const STARTER = '## What did I do yesterday?\n- \n\n## Passage\n\n\n## Reflection\n- \n\n## 5 goals for the day\n- [ ] \n- [ ] \n- [ ] \n- [ ] \n- [ ] \n\n## General thoughts\n';
export const template = () => S.list('entry', e => e.template)[0] || null;

// ---------- location (like Day One: where you were when you wrote it) ----------
const locOn = () => localStorage.getItem('daybook.jrLoc') !== 'off';
function locate(id, quiet) {
  if (!navigator.geolocation) { if (!quiet) C.toast('This device can’t share its location'); return; }
  navigator.geolocation.getCurrentPosition(async pos => {
    const lat = Math.round(pos.coords.latitude * 1e5) / 1e5, lng = Math.round(pos.coords.longitude * 1e5) / 1e5;
    if (!S.get(id)) return;
    S.update(id, { lat, lng });
    if (!S.get(id).weather) fetchWeather(id, lat, lng);
    try {   // place name from OpenStreetMap
      const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=16&lat=${lat}&lon=${lng}&accept-language=${encodeURIComponent(navigator.language || 'en')}`);
      const j = await r.json(), a = j.address || {};
      const near = a.amenity || a.building || a.church || a.road || a.neighbourhood || a.suburb || '';
      const town = a.city || a.town || a.village || a.municipality || a.county || '';
      const place = [near, town, a.state].filter(Boolean).filter((x, i, l) => l.indexOf(x) === i).join(', ');
      const e = S.get(id); if (e && place && (!e.place || !quiet)) S.update(id, { place });
    } catch {}
  }, err => { if (!quiet) C.toast(err.code === 1 ? 'Location is off for Daybook. Allow it in your browser or iPhone Settings.' : 'Couldn’t find your location'); }, { enableHighAccuracy: false, timeout: 15000, maximumAge: 300000 });
}
// A small map like Day One's: OpenStreetMap tiles around the spot, with a pin.
function mapHTML(e) {
  const z = 14, n = 2 ** z, lat = e.lat * Math.PI / 180;
  const x = (e.lng + 180) / 360 * n, y = (1 - Math.log(Math.tan(lat) + 1 / Math.cos(lat)) / Math.PI) / 2 * n;
  const tx = Math.floor(x), ty = Math.floor(y), fx = (x - tx) * 256, fy = (y - ty) * 256;
  let tiles = '';
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) tiles += `<img alt="" loading="lazy" style="left:${(dx + 1) * 256}px;top:${(dy + 1) * 256}px" src="https://tile.openstreetmap.org/${z}/${(tx + dx + n) % n}/${ty + dy}.png">`;
  const q = encodeURIComponent(e.place || `${e.lat},${e.lng}`);
  return `<a class="jr-map" href="https://maps.apple.com/?ll=${e.lat},${e.lng}&q=${q}" target="_blank" rel="noopener" title="Open in Maps">
    <span class="jr-tiles" style="left:calc(50% - ${256 + fx}px);top:calc(50% - ${256 + fy}px)">${tiles}</span><span class="jr-pin">${J.pin}</span>
    ${e.place ? `<span class="jr-map-label">${C.esc(e.place)}</span>` : ''}<span class="jr-osm">© OpenStreetMap</span></a>`;
}

// ---------- to-dos from an entry ("5 things to do today", "This week") ----------
function todoLines(e) {
  const out = []; let section = '';
  for (const line of pageBody(e).split('\n')) {
    let m;
    if ((m = line.match(/^#{1,3}\s+(.*)/)) || (m = line.match(/^\*\*(.+)\*\*\s*:?\s*$/))) { section = m[1].replace(/[*_]/g, '').trim(); continue; }
    if ((m = line.match(/^\s*(?:[-*•]\s+(?:\[( |x|X)\]\s*)?|\d+[.)]\s+)(.*)/))) {
      if (m[1] && m[1] !== ' ') continue;   // already checked off
      const text = m[2].replace(/[*_~`]/g, '').trim();
      if (text) out.push({ text, section });
    }
  }
  return out;
}
const isToday = s => /today|\bday\b|hoje|\bdia\b|daily/i.test(s);
const isPast = s => /yesterday|ontem/i.test(s);   // what was done yesterday is not a to-do
const isPrayer = s => /pray|ora[çc][aã]o|orar|pedidos/i.test(s);
let picked = [];   // the lines highlighted when the To-dos button was pressed
async function makeTodos(id) {
  const marked = picked; picked = [];
  if (ed && edId === id) ed.flush();   // what was typed a moment ago counts
  const e = S.get(id); if (!e) return;
  syncGoals();
  const goals = new Set((S.get(id).goalTasks || []).map(l => goalText(l.text)));   // these are to-dos already
  const all = marked.length ? marked : todoLines(S.get(id)), lines = all.filter(l => !goals.has(goalText(l.text))), made = new Set(e.madeTodos || []);
  if (all.length && !lines.length) { C.toast('Your goals are already to-dos.'); return; }
  if (!lines.length) { C.toast('Highlight the lines you want as to-dos, or write them in your goals for the day.'); return; }
  let h = '<div class="jr-mklist">', sec = null;
  lines.forEach((l, i) => {
    if (l.section !== sec) { sec = l.section; h += `<div class="jr-mk-sec"><b>${C.esc(sec || 'Lists')}</b><select data-mksec="${i}" aria-label="Where these go">${[['today', 'Today'], ['inbox', 'Inbox'], ['tomorrow', 'Tomorrow'], ...(C.prayerOn?.() ? [['prayer', 'Prayer list']] : [])].map(([v, t]) => `<option value="${v}"${(isPrayer(sec) && C.prayerOn?.() ? 'prayer' : isToday(sec) ? 'today' : 'inbox') === v ? ' selected' : ''}>${t}</option>`).join('')}</select></div>`; }
    h += `<label class="chk"><input type="checkbox" data-mk="${i}"${!marked.length && (made.has(l.text) || isPast(l.section)) ? '' : ' checked'}> ${C.esc(l.text)}${made.has(l.text) ? ' <span class="muted small">(added before)</span>' : ''}</label>`;
  });
  const r = await C.ask({ title: 'Make to-dos', ok: 'Add to-dos', extra: h + '</div>' });
  if (!r) return;
  const dlg = document.getElementById('prompt');
  let dest = 'inbox', n = 0;
  const tasks = [];
  const ticked = new Set([...dlg.querySelectorAll('input[data-mk]:checked')].map(x => +x.dataset.mk));
  const secDest = new Map([...dlg.querySelectorAll('select[data-mksec]')].map(x => [+x.dataset.mksec, x.value]));
  lines.forEach((l, i) => {
    if (secDest.has(i)) dest = secDest.get(i);
    if (!ticked.has(i)) return;
    if (dest === 'prayer') { C.toPrayer(l.text); made.add(l.text); n++; return; }
    const when = dest === 'today' ? S.today() : dest === 'tomorrow' ? S.addDays(S.today(), 1) : null;
    tasks.push({ title: l.text, when, captured: true });
    made.add(l.text); n++;
  });
  for (const t of tasks.reverse()) S.create('task', { ...t, order: S.topOrder() });   // the first line ends up on top
  if (n) { S.update(id, { madeTodos: [...made].slice(-200) }); C.toast(`Added ${n} to-do${n === 1 ? '' : 's'}`); }
}

// Files dropped on the open entry (js/filedrop.js).
export function dropPhotos(files) {
  const photos = files.filter(f => f.type.startsWith('image/'));
  if (photos.length < files.length) C.toast('The journal only takes photos');
  if (edId && photos.length) addPhotos(edId, photos);
}
async function addPhotos(id, files) {
  for (const f of files) {
    let blob = f, mime = f.type || 'image/jpeg', name = f.name || 'photo.jpg';
    if (!mime.startsWith('image/')) continue;
    const b = await C.shrinkImage(f).catch(() => null);
    if (b) { blob = b; mime = 'image/jpeg'; name = name.replace(/\.\w+$/, '') + '.jpg'; }
    if (blob.size > C.maxFile) { C.toast(`${name} is too big (${C.fmtSize(blob.size)}). The limit is 25 MB.`); continue; }
    const a = S.create('attachment', { entryId: id, name, mime, size: blob.size, stored: false });
    await S.setMeta('file:' + a.id, blob);
    C.attUrls.set(a.id, URL.createObjectURL(blob));
  }
  if (edId === id) { if (ed) ed.flush(); C.render(); }   // show the new photos now, even while typing
  C.uploadSoon();
}

// Thumbnails load as they scroll into view (other devices download them from the server).
let io = null;
async function load(img) {
  const id = img.dataset.jimg;
  if (!C.attUrls.has(id)) { const b = await C.fileBlob(id); if (!b) return; C.attUrls.set(id, URL.createObjectURL(b)); }
  img.src = C.attUrls.get(id);
}
function hydrate() {
  if (!io && 'IntersectionObserver' in window) io = new IntersectionObserver(es => { for (const x of es) if (x.isIntersecting) { io.unobserve(x.target); load(x.target); } }, { rootMargin: '300px' });
  for (const img of document.querySelectorAll('#main img[data-jimg]:not([src])')) {
    if (C.attUrls.has(img.dataset.jimg)) img.src = C.attUrls.get(img.dataset.jimg);
    else if (io) io.observe(img); else load(img);
  }
}

// Leaving an entry: save it, and throw it away if nothing was written (like Notes).
export function leaveEditor() { if (edId) leave(true); }

function leave(force) {
  const id = edId;
  if (id && !force && document.querySelector(`[data-entry-ed="${id}"]`)) return;   // still on screen (Mac columns)
  if (id && (force || !location.hash.startsWith('#/entry/' + id))) {
    if (ed) ed.flush();
    const e = S.get(id);
    if (e && !e.template && (!(e.title.trim() || e.body.trim()) || (blank?.id === id && squash(e.title + e.body) === blank.text))&& !photosOf(id).length && !(e.tags || []).length && !(e.madeTodos || []).length) S.remove(id);
    edId = null; ed = null;
  }
}

// ---------- Day One import ----------
// A Day One export (Settings › Import/Export › Export › JSON in Day One) is a .zip with
// Journal.json and a photos folder. Unzip it, then choose that folder here.
const uuidFrom = hex => { const h = String(hex).replace(/[^0-9a-f]/gi, '').toLowerCase().padEnd(32, '0').slice(0, 32); return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`; };
function localParts(iso, tz) {
  const d = new Date(iso);
  try {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: tz || undefined, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(d).map(x => [x.type, x.value]));
    return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
  } catch { return { date: S.iso(d), time: String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') }; }
}
function cleanText(t) {
  return String(t || '')
    .replace(/!\[[^\]]*\]\(dayone-moment:[^)]*\)/g, '')
    .replace(/\\([\\`*_{}[\]()#+\-.!>|~])/g, '$1')
    .replace(/\n{3,}/g, '\n\n').trim();
}
export function pickImport() {
  let inp = $('#jr-import');
  if (!inp) {
    inp = document.createElement('input');
    inp.type = 'file'; inp.id = 'jr-import'; inp.hidden = true; inp.multiple = true;
    if ('webkitdirectory' in inp && !matchMedia('(pointer: coarse)').matches) inp.webkitdirectory = true; else inp.accept = '.json,application/json,image/*';
    inp.addEventListener('change', () => { const f = [...inp.files]; inp.value = ''; if (f.length) importDayOne(f); });
    document.body.append(inp);
  }
  C.ask({ title: 'Import from Day One', ok: 'Choose folder', extra: `<ol class="jr-steps small">
      <li>In Day One on your Mac: <b>File › Export › JSON</b> (or Settings › Import/Export on iPhone), pick the journal, and save the .zip.</li>
      <li>Double-click the .zip to unzip it.</li>
      <li>Click <b>Choose folder</b> and pick the unzipped folder (it has Journal.json and a photos folder).</li></ol>
      <p class="muted small">Entries you imported before are skipped, so you can import again safely. Photos upload in the background.</p>` })
    .then(ok => { if (ok) inp.click(); });
}
async function importDayOne(files) {
  const jsons = files.filter(f => /\.json$/i.test(f.name));
  if (!jsons.length) { C.toast('No Day One .json file in that folder. Unzip the export first.'); return; }
  const byName = new Map(files.map(f => [f.name.toLowerCase(), f]));
  let added = 0, skipped = 0, photos = 0, missing = 0, n = 0;
  for (const jf of jsons) {
    let data;
    try { data = JSON.parse(await jf.text()); } catch { C.toast(`Couldn't read ${jf.name}`); continue; }
    const list = Array.isArray(data.entries) ? data.entries : [];
    for (const de of list) {
      n++;
      if (n % 25 === 0) C.toast(`Importing… ${n} entries`);
      const id = uuidFrom(de.uuid || crypto.randomUUID());
      if (S.get(id)) { skipped++; continue; }
      const { date, time } = localParts(de.creationDate || new Date().toISOString(), de.timeZone);
      const lines = cleanText(de.text).split('\n');
      while (lines.length && !lines[0].trim()) lines.shift();
      const title = (lines.shift() || '').replace(/^#+\s*/, '').trim();
      const loc = de.location || {};
      const place = loc.placeName || [loc.localityName, loc.administrativeArea].filter(Boolean).join(', ') || '';
      S.create('entry', { id, title, body: lines.join('\n').trim(), date, time, starred: !!de.starred, tags: Array.isArray(de.tags) ? de.tags.map(String) : [], place, order: Date.parse(de.creationDate) || Date.now() });
      added++;
      for (const p of de.photos || []) {
        const f = byName.get(`${p.md5}.${p.type}`.toLowerCase()) || [...byName.values()].find(x => x.name.startsWith(p.md5 + '.'));
        if (!f) { missing++; continue; }
        let blob = f, mime = f.type || 'image/' + (p.type === 'jpg' ? 'jpeg' : p.type), name = f.name;
        const b = await C.shrinkImage(f).catch(() => null);
        if (b) { blob = b; mime = 'image/jpeg'; name = name.replace(/\.\w+$/, '') + '.jpg'; }
        if (blob.size > C.maxFile) { missing++; continue; }
        const a = S.create('attachment', { id: uuidFrom(p.identifier || crypto.randomUUID()), entryId: id, name, mime, size: blob.size, stored: false, order: (p.orderInEntry || 0) + 1 });
        await S.setMeta('file:' + a.id, blob);
        photos++;
      }
    }
  }
  C.uploadSoon();
  C.toast(`Imported ${added} ${added === 1 ? 'entry' : 'entries'} and ${photos} photo${photos === 1 ? '' : 's'}${skipped ? `, skipped ${skipped} already here` : ''}${missing ? `, ${missing} photo${missing === 1 ? '' : 's'} not found` : ''}.`);
  C.go('#/journal');
}

// ---------- events ----------
export function initJournal(ctx) {
  C = ctx;
  document.addEventListener('click', async ev => {
    const b = ev.target.closest('[data-jact], [data-jday]');
    if (!b) return;
    if (b.dataset.jday) { const d = b.dataset.jday, n = entries().filter(e => e.date === d); if (n.length) C.go('#/entry/' + n[n.length - 1].id); else if (d <= S.today()) newEntry(d); return; }
    const id = b.dataset.id;
    switch (b.dataset.jact) {
      case 'new': newEntry(b.dataset.date || S.today()); break;
      case 'import': pickImport(); break;
      case 'unweather': if (edId) S.update(edId, { weather: null }); break;
      case 'otd-prev': case 'otd-next': { const y = S.today().slice(0, 4), d = S.addDays(y + '-' + (ui.otd || S.today().slice(5)), b.dataset.jact === 'otd-prev' ? -1 : 1); ui.otd = d.slice(5); C.render(); break; }
      case 'otd-today': ui.otd = null; C.render(); break;
      case 'todos': makeTodos(edId); break;
      case 'window': if (edId) openWindow(edId); break;
      case 'here': if (edId) locate(edId, false); break;
      case 'star': { const e = S.get(edId); if (e) S.update(e.id, { starred: !e.starred }); break; }
      case 'photo-open': C.openAttachment(id); break;
      case 'photo-del': S.remove(id); C.toast('Photo removed', () => S.undo()); break;
      case 'del': {
        const e = S.get(edId); if (!e) break;
        const ok = await C.ask({ title: 'Delete this entry?', ok: 'Delete', danger: true, extra: `<p class="muted small">${C.esc(entryTitle(e) || longDate(e.date))}${photosOf(e.id).length ? ' and its photos' : ''} will be deleted.</p>` });
        if (!ok) break;
        for (const p of S.list('attachment', a => a.entryId === e.id)) S.remove(p.id);
        S.remove(e.id); edId = null; ed = null; ui.sel = null; C.go('#/journal/' + ui.tab); break;
      }
    }
  });
  // Pressing To-dos: note what is highlighted first, because the press can clear it.
  document.addEventListener('pointerdown', ev => {
    if (!ev.target.closest('[data-jact="todos"]')) return;
    const root = $('[data-entry-ed]'); picked = root ? E.selectedLines(root) : [];
  }, true);
  document.addEventListener('mousedown', ev => { if (ev.target.closest('[data-jact="todos"]')) ev.preventDefault(); });
  // Capture phase: runs before the Notes photo handler, which clears the picker.
  document.addEventListener('change', ev => {
    const el = ev.target;
    if (el.matches?.('[data-entry-photo]')) { const f = [...el.files]; if (edId && f.length) addPhotos(edId, f); return; }
    if (el.matches?.('[data-junit]')) { localStorage.setItem('daybook.jrUnit', el.value); C.render(); return; }
    if (el.matches?.('[data-jloc]')) { localStorage.setItem('daybook.jrLoc', el.checked ? 'on' : 'off'); return; }
    if (!edId) return;
    if (el.matches?.('[data-entry-date]') && el.value) S.update(edId, { date: el.value });
    else if (el.matches?.('[data-entry-time]')) S.update(edId, { time: el.value || '' });
    else if (el.matches?.('[data-entry-place]')) S.update(edId, { place: el.value.trim() });
    else if (el.matches?.('[data-entry-tags]')) S.update(edId, { tags: [...new Set(el.value.split(',').map(s => s.replace(/^#/, '').trim()).filter(Boolean))] });
  }, true);
  document.addEventListener('input', ev => {
    if (!ev.target.matches?.('[data-jsearch]')) return;
    ui.q = ev.target.value;
    const l = $('#jr-list'); if (l) { const tmp = document.createElement('div'); tmp.innerHTML = listView(ui.tab === 'starred'); l.replaceWith(tmp.querySelector('#jr-list')); hydrate(); }
  });
  window.addEventListener('hashchange', () => leave(false));
  // Double-click a day (list row or calendar) on the Mac: that entry in its own resizable window.
  document.addEventListener('dblclick', ev => {
    if (!wide()) return;
    const row = ev.target.closest('.jr-row[href^="#/entry/"]'), day = ev.target.closest('[data-jday]');
    const id = row ? row.getAttribute('href').slice(8) : day ? entries().filter(e => e.date === day.dataset.jday).pop()?.id : null;
    if (id) { ev.preventDefault(); getSelection()?.removeAllRanges(); openWindow(id); }
  });
  // The same entry changed in another window (or a goal was checked on Today) while you type here: show it.
  S.subscribe(() => {
    if (!edId || !ed) return;
    const e = S.get(edId), root = document.querySelector(`[data-entry-ed="${edId}"]`);
    if (!e || !root || e.title + '\u0000' + e.body === seen) return;
    seen = e.title + '\u0000' + e.body;
    if (root.contains(document.activeElement)) { root.innerHTML = entryHTML(e); E.normalize(root); ed.reset(); }
  });
  // Lines and to-dos follow each other shortly after a change on either side, from any device.
  const soon = () => { if (syncing) return; clearTimeout(syncTimer); syncTimer = setTimeout(syncGoals, 1200); };
  S.subscribe(soon);
  document.addEventListener('focusout', ev => { if (ev.target.matches?.('[data-entry-ed]')) soon(); });
  // N writes a new entry while you are in the Journal.
  window.addEventListener('keydown', ev => {
    if (!C.isJournal() || ev.metaKey || ev.ctrlKey || ev.altKey) return;
    if (ev.target.closest?.('input, textarea, select, [contenteditable], dialog')) return;
    if (ev.key === 'n' || ev.key === 'N') { ev.preventDefault(); ev.stopImmediatePropagation(); newEntry(); }
    else if (ev.key === 'Escape' && (location.hash.startsWith('#/entry/') || location.hash === '#/journal/template')) { ev.preventDefault(); C.go('#/journal/' + ui.tab); }
  }, true);
}
