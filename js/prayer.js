// Daybook Prayer: a prayer list in the style of PrayerMate (Settings › Features › Prayer list).
//
// `prayerlist` = a list (My Family, My Church…): how many subjects it gives each session (perDay),
// in turn or at random (pick: 'turn' | 'random'), always: every subject in every session,
// inbox: the list Quick add drops things into.
// `prayer` = a subject (a person or a cause) in a list, holding several prayer points
// (points: [{id, text, answered, answeredAt, answer, archived}]), a phone number for WhatsApp,
// a schedule, a priority and a count + history of the days it was prayed for:
//   every: rotate (whenever it is its turn) | daily (every session) | weekday (dows) | monthly (doms) | date (dates)
//   priority: 1 high (comes up first in its list) | 0 | -1 low. archived = in the Archive, left out of sessions.
//   answered = the whole subject was answered. added = date added (kept from a PrayerMate import).
//   contacted = {at, via}: the last "I prayed for you" message sent from here.
// Today's session is worked out from these the same way on every device.
//
// Routes: #/prayer (today's session), #/prayer/go (praying, one card at a time), #/prayer/praise,
// #/prayer/lists, #/prayer/answered, #/prayer/archive, #/prayer/schedule, #/prayer/l:<listId>, #/prayer/p:<id>
import * as S from './store.js';

let C = null;   // esc, linkify, I, toast, go, ask, render, remindDaily, journalOn, journalAppend

export const ICON = '<svg viewBox="0 0 24 24" fill="none" style="stroke:var(--ic-prayer,#d99a1e)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3c-1.5 3-4 4.5-4 8a4 4 0 0 0 8 0c0-3.5-2.5-5-4-8z"/><path d="M12 15v6M8 21h8"/></svg>';
const P = {
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  next: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M9 5l7 7-7 7"/></svg>',
  prev: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M15 5l-7 7 7 7"/></svg>',
  star: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/></svg>',
  wa: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2a8.2 8.2 0 0 1-4.2-1.1l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1-.7.8-.8 1-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6a2.7 2.7 0 0 0 1.8-1.3 2.2 2.2 0 0 0 .2-1.3c-.1-.1-.2-.2-.4-.3z"/></svg>',
  msg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M4 5h16v11H9l-5 4z"/></svg>',
  mail: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg>',
  bell: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 21h4"/></svg>',
  shuffle: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/></svg>',
  inbox: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M3 13h5l1.5 3h5L16 13h5M5 5h14l2 8v6H3v-6z"/></svg>',
  cal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',
  box: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M3 4h18v5H3zM5 9v11h14V9M10 13h4"/></svg>',
  praise: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 21V12l3-8 1 .5V10h6.5a2 2 0 0 1 2 2.3l-1.2 6.7a2 2 0 0 1-2 1.7H7zM3 12h4v9H3z"/></svg>',
  todo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M8 12.5l3 3 5-6"/></svg>',
  book: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M4 4h7a3 3 0 0 1 3 3v13a2 2 0 0 0-2-2H4zM20 4h-5a3 3 0 0 0-3 3"/></svg>',
  back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M4 12a8 8 0 1 0 2.4-5.7M4 4v4h4"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
};
const DOW = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const STARTER = [['My Family', '👨‍👩‍👧'], ['My Church', '⛪'], ['Missionaries', '🌎'], ['Friends', '🤝'], ['The Lost', '✝️'], ['My Walk With God', '🙏'], ['Government', '🏛️']];
const newId = () => crypto.randomUUID().slice(0, 8);

// ---------- data ----------
export const lists = () => S.list('prayerlist');
const D = s => new Date(s + 'T12:00:00');
const sched = p => p.every || 'rotate';
const live = p => !p.answered && !p.archived;
const subjects = lid => S.list('prayer', p => p.listId === lid && live(p));
export const pointsOf = p => (p.points && p.points.length) ? p.points : (p.notes || '').trim() ? [{ id: 'n', text: p.notes.trim() }] : [];
const openPoints = p => pointsOf(p).filter(x => !x.answered && !x.archived);
const dowsOf = p => (p.dows && p.dows.length ? p.dows : [+p.dow || 0]).map(Number);
const domsOf = p => (p.doms && p.doms.length ? p.doms : [+p.dom || 1]).map(Number);
const datesOf = p => p.dates && p.dates.length ? p.dates : p.on ? [p.on] : [];
function dueToday(p, today) {
  const d = D(today);
  if (sched(p) === 'daily') return true;
  if (sched(p) === 'weekday') return dowsOf(p).includes(d.getDay());
  if (sched(p) === 'monthly') { const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); return domsOf(p).some(n => d.getDate() === Math.min(n, last)); }
  if (sched(p) === 'date') return datesOf(p).includes(today);
  return false;
}
// Same "random" order on every device for a given day.
const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
// Each list's subjects in the order they would come up today.
function candidates(l, today) {
  const items = subjects(l.id);
  if (l.always) return { fixed: items.sort((a, b) => a.order - b.order), list: [], base: 0 };
  const fixed = items.filter(p => sched(p) !== 'rotate' && dueToday(p, today));
  const rot = items.filter(p => sched(p) === 'rotate');
  const doneToday = rot.filter(p => p.lastPrayed === today);
  let rest = rot.filter(p => p.lastPrayed !== today);
  if (l.pick === 'random') {
    // Random, but never the same ones two days running when the list is big enough.
    const recent = new Set(rest.filter(p => p.lastPrayed && (D(today) - D(p.lastPrayed)) / 86400000 < Math.min(7, Math.floor(rest.length / Math.max(1, +(l.perDay ?? 1))))).map(p => p.id));
    rest = rest.sort((a, b) => ((b.priority || 0) - (a.priority || 0)) || (recent.has(a.id) - recent.has(b.id)) || hash(today + a.id) - hash(today + b.id));
  } else rest = rest.sort((a, b) => ((b.priority || 0) - (a.priority || 0)) || (a.lastPrayed || '').localeCompare(b.lastPrayed || '') || a.order - b.order);
  return { fixed, list: [...doneToday, ...rest], base: Math.max(+(l.perDay ?? 1), doneToday.length) };
}
// How many items you want in a session (the − / + under today's list). It stays until you change it.
const sizeKey = 'daybook.praySize', setKey = 'daybook.praySet', onlyKey = 'daybook.prayOnly';
const readLS = (k, d = null) => { try { return JSON.parse(localStorage.getItem(k) || 'null') ?? d; } catch { return d; } };
const sessionSize = () => { const s = readLS(sizeKey); return s && Number.isFinite(+s.n) ? +s.n : null; };
// "Pray for specific lists" and "Pray for a new set" only last for the day they were chosen.
const onlyLists = () => { const o = readLS(onlyKey); return o && o.day === S.today() && o.ids?.length ? o.ids : null; };
const newSetIds = () => { const o = readLS(setKey); return o && o.day === S.today() ? o.ids : null; };
function sessionLists() { const only = onlyLists(); return lists().filter(l => !only || only.includes(l.id)); }
// Today's session: every list's share (fixed ones first), then more in turn if you asked for more.
export function session(today = S.today()) {
  const ls = sessionLists(), order = ls.map(l => l.id);
  const cs = ls.map((l, li) => ({ l, li, ...candidates(l, today) }));
  const fixed = cs.flatMap(c => c.fixed);
  const seq = [];
  for (const c of cs) c.list.forEach((p, r) => seq.push({ p, extra: r >= c.base ? 1 : 0, r, li: c.li }));
  seq.sort((a, b) => a.extra - b.extra || a.r - b.r || a.li - b.li);
  const total = fixed.length + seq.length;
  const set = today === S.today() ? newSetIds() : null;
  if (set) { const out = set.map(id => S.get(id)).filter(p => p && live(p)); return Object.assign(out, { total, base: out.length, fresh: true }); }
  const base = fixed.length + seq.filter(x => !x.extra).length;
  const want = Math.min(total, sessionSize() ?? base);
  const picked = new Set(seq.slice(0, Math.max(0, want - fixed.length)).map(x => x.p.id));
  const out = [...fixed, ...seq.filter(x => picked.has(x.p.id)).map(x => x.p)];
  out.sort((a, b) => order.indexOf(a.listId) - order.indexOf(b.listId));
  return Object.assign(out, { total, base });
}
// A fresh batch for today: the next ones in turn that you have not prayed for yet today.
function newSet() {
  const today = S.today(), cur = session(today), n = Math.max(1, cur.length);
  localStorage.removeItem(setKey);
  const ls = sessionLists();
  const pool = ls.flatMap(l => { const c = candidates(l, today); return [...c.fixed, ...c.list]; }).filter(p => p.lastPrayed !== today);
  const byList = new Map(ls.map(l => [l.id, pool.filter(p => p.listId === l.id)]));
  const ids = [];
  for (let r = 0; ids.length < n && r < pool.length; r++) for (const l of ls) { const p = byList.get(l.id)[r]; if (p && ids.length < n) ids.push(p.id); }
  if (!ids.length) { C.toast('You have prayed for everyone in these lists today'); return false; }
  localStorage.setItem(setKey, JSON.stringify({ day: today, ids }));
  return true;
}
export const leftToday = () => session().filter(p => p.lastPrayed !== S.today()).length;
const shortD = d => D(d).toLocaleDateString([], { day: 'numeric', month: 'short', year: d.slice(0, 4) === S.today().slice(0, 4) ? undefined : '2-digit' });
const fmtD = d => D(d).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
const ord = n => n + (n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th');
function schedText(p) {
  if (p.archived) return 'Archived';
  const s = sched(p);
  if (s === 'daily') return 'Every session';
  if (s === 'weekday') return 'Every ' + dowsOf(p).map(d => DOW[d].slice(0, 3)).join(', ');
  if (s === 'monthly') return domsOf(p).map(ord).join(', ') + ' of each month';
  if (s === 'date') return datesOf(p).length ? 'On ' + datesOf(p).map(shortD).join(', ') : 'On a date';
  return p.priority > 0 ? 'In turn · high priority' : p.priority < 0 ? 'In turn · low priority' : 'Whenever it is its turn';
}
const addedOf = p => p.added || S.iso(new Date(p.createdAt || Date.now()));

// ---------- people: initials or list icon, messages ----------
const initials = t => (t || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase();
function avatar(p) {
  const l = S.get(p.listId), ic = p.icon || l?.icon;
  return `<span class="pr-av${ic ? ' emo' : ''}">${C.esc(ic || initials(p.title))}</span>`;
}
const digits = s => String(s || '').replace(/\D/g, '');
// Message language follows where you are now (this device's time zone), unless you pick one.
const PT_TZ = /^America\/(Sao_Paulo|Porto_Velho|Manaus|Cuiaba|Campo_Grande|Fortaleza|Recife|Bahia|Belem|Maceio|Araguaina|Santarem|Boa_Vista|Rio_Branco|Eirunepe|Noronha)$|^Europe\/Lisbon$|^Atlantic\/(Azores|Madeira)$|^Africa\/(Luanda|Maputo)$/;
const tz = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch { return ''; } };
const DEF_MSG = {
  en: ['I’ve been praying for you, {name}. 🙏', 'Hi {name}, I prayed for you today. Is there anything specific I can pray for?', 'Thinking of you and praying for you today, {name}. God bless!'],
  pt: ['Tenho orado por você, {name}. 🙏', 'Oi {name}, orei por você hoje. Tem algum pedido específico pelo qual eu possa orar?', 'Lembrei de você e orei por você hoje, {name}. Deus abençoe!'],
};
function msgPrefs() {
  const m = readLS('daybook.prayMsg', {}) || {};
  const arr = (v, d) => Array.isArray(v) ? (v.filter(Boolean).length ? v.filter(Boolean) : d) : typeof v === 'string' && v.trim() ? [v, ...d.slice(1)] : d;
  return { lang: m.lang || 'auto', en: arr(m.en, DEF_MSG.en), pt: arr(m.pt, DEF_MSG.pt) };
}
const hereLang = () => PT_TZ.test(tz()) ? 'pt' : 'en';
const msgLang = () => { const l = msgPrefs().lang; return l === 'en' || l === 'pt' ? l : hereLang(); };
const LANG = { en: 'English', pt: 'Português' };
const firstName = p => (p.title || '').split(/\s+(and|e|&)\s+|\s+/)[0] || '';
const fill = (t, p) => t.replace(/\{name\}/g, firstName(p)).replace(/,\s*\./g, '.').replace(/\s{2,}/g, ' ');
const onPhone = () => matchMedia('(pointer: coarse)').matches;
function contactHref(p, via, text) {
  const t = encodeURIComponent(text), ph = digits(p.phone);
  if (via === 'sms') return `sms:${ph ? '+' + ph : ''}&body=${t}`;
  if (via === 'mail') return `mailto:${encodeURIComponent(p.email || '')}?subject=${encodeURIComponent(msgLang() === 'pt' ? 'Orando por você' : 'Praying for you')}&body=${t}`;
  // On a phone, straight into the app: a wa.me page would be left open on top of Daybook when you come back.
  return onPhone() ? `whatsapp://send?${ph ? `phone=${ph}&` : ''}text=${t}` : `https://wa.me/${ph}?text=${t}`;
}
function contactButtons(p) {
  let h = `<button type="button" class="pr-cbtn wa" data-pact="contact" data-via="wa" data-id="${p.id}" title="Tell them on WhatsApp that you prayed">${P.wa}<span>WhatsApp</span></button>`;
  h += `<button type="button" class="pr-cbtn" data-pact="contact" data-via="sms" data-id="${p.id}" title="Text message">${P.msg}<span>SMS</span></button>`;
  if (p.email) h += `<button type="button" class="pr-cbtn" data-pact="contact" data-via="mail" data-id="${p.id}" title="Email">${P.mail}<span>Email</span></button>`;
  return h;
}
const VIA = { wa: 'WhatsApp', sms: 'SMS', mail: 'Email' };
const contactedText = p => p.contacted?.at ? `Last contacted ${shortD(p.contacted.at)}, ${VIA[p.contacted.via] || p.contacted.via}` : '';
// "Send a message": pick one of your messages, in the language for where you are (the other one below it).
async function chooseMessage(id, via) {
  const p = S.get(id); if (!p) return;
  const m = msgPrefs(), here = msgLang(), other = here === 'pt' ? 'en' : 'pt';
  // Only web pages get a new tab: with one, sms: and whatsapp: links leave an empty page over the iPhone app.
  const opts = lang => m[lang].map(t => contactHref(p, via, fill(t, p))).map((href, i) => `<a class="pr-msgopt" href="${C.esc(href)}"${href.startsWith('https:') ? ' target="_blank" rel="noopener"' : ''} data-pcontact="${p.id}" data-via="${via}">${C.esc(fill(m[lang][i], p))}</a>`).join('');
  const why = m.lang === 'auto' ? (here === 'pt' ? ' · you’re in a Portuguese-speaking country' : ' · from where you are now') : '';
  await C.ask({ title: `Send a message on ${VIA[via]}`, ok: 'Close', info: true,
    extra: `<div class="pr-msgs"><div class="pr-msg-h">${LANG[here]}<small>${why}</small></div>${opts(here)}
      <details class="pr-msg-other"><summary>${LANG[other]}</summary>${opts(other)}</details>
      ${!digits(p.phone) && via !== 'mail' ? '<p class="muted small">No number saved, so you’ll pick the person in the app. Add their number under Settings on their page.</p>' : ''}
      ${contactedText(p) ? `<p class="muted small">${C.esc(contactedText(p))}</p>` : ''}
      ${IOS ? '<p class="pr-msg-back">To come back to your prayer list, tap <b>◀&nbsp;Daybook</b> at the top left of the screen, or swipe right along the bottom edge.</p>' : ''}
      <button type="button" class="linkish" data-pact="msg-set">Edit these messages</button></div>` });
}
async function editMessages() {
  const m = msgPrefs(), d = document.getElementById('prompt');
  const ta = (k, label) => `<label class="pr-field col">${label}<textarea data-msg="${k}" rows="4">${C.esc(m[k].join('\n'))}</textarea></label>`;
  const r = await C.ask({ title: '“I prayed for you” messages', ok: 'Save',
    extra: `<p class="muted small">One message per line. {name} becomes their first name.</p>
      <label class="pr-field">Language <select data-msg-lang><option value="auto"${m.lang === 'auto' ? ' selected' : ''}>Where I am now (${LANG[hereLang()]} here)</option><option value="pt"${m.lang === 'pt' ? ' selected' : ''}>Always Português</option><option value="en"${m.lang === 'en' ? ' selected' : ''}>Always English</option></select></label>
      ${ta('pt', 'Português')}${ta('en', 'English')}` });
  if (!r) return;
  const lines = k => (d.querySelector(`[data-msg="${k}"]`)?.value || '').split('\n').map(s => s.trim()).filter(Boolean);
  localStorage.setItem('daybook.prayMsg', JSON.stringify({ lang: d.querySelector('[data-msg-lang]')?.value || 'auto', en: lines('en'), pt: lines('pt') }));
  C.toast('Messages saved');
}

// ---------- module state ----------
let idx = 0, sessionDay = null, subTab = 'items', pIdx = 0;

// ---------- coming back after a message ----------
// Leaving Daybook from a Prayer screen (to text someone) remembers the spot, because an iPhone may close
// the app meanwhile, and it would then open on the Inbox. Kept on this device, for two hours of the same day.
const IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const spotKey = 'daybook.praySpot', SPOT_MS = 2 * 3600000;
let resumeCard = null;
function saveSpot() {
  if (!/^#\/prayer(\/|$)/.test(location.hash)) { localStorage.removeItem(spotKey); return; }
  const card = location.hash === '#/prayer/go' ? session()[idx]?.id || 'end' : null;
  localStorage.setItem(spotKey, JSON.stringify({ at: Date.now(), day: S.today(), hash: location.hash, card, subTab }));
}
// The Prayer screen to reopen, or null. Its card is found once the data has loaded.
export function lastSpot() {
  const s = readLS(spotKey), age = s ? Date.now() - s.at : -1;
  if (!s || s.day !== S.today() || !(age >= 0 && age < SPOT_MS) || !/^#\/prayer(\/|$)/.test(s.hash)) return null;
  resumeCard = s.card; subTab = s.subTab || 'items';
  return s.hash;
}

// ---------- pages ----------
export function view(r) {
  const id = r.id || '';
  if (sessionDay !== S.today()) { sessionDay = S.today(); idx = 0; }
  if (resumeCard) {
    const s = session(), i = s.findIndex(p => p.id === resumeCard);
    if (id === 'go') idx = resumeCard === 'end' ? s.length : Math.max(0, i);
    resumeCard = null;
  }
  if (id === 'go') return `<div class="prm pr-go">${goView()}</div>`;
  if (id === 'praise') return `<div class="prm pr-go">${praiseView()}</div>`;
  if (id.startsWith('p:')) return `<div class="prm pr-sub">${subjectView(id.slice(2))}</div>`;
  const tabs = `<nav class="pr-tabs">${[['', 'Pray'], ['lists', 'My Lists'], ['answered', 'Answered']].map(([k, l]) => `<a href="#/prayer${k ? '/' + k : ''}" aria-selected="${id === k || (k === 'lists' && (id.startsWith('l:') || ['archive', 'schedule'].includes(id)))}">${l}</a>`).join('')}</nav>`;
  const body = id === 'lists' ? listsView() : id === 'answered' ? answeredView() : id === 'archive' ? archiveView() : id === 'schedule' ? scheduleView() : id.startsWith('l:') ? listView(id.slice(2)) : sessionView();
  return `<div class="prm${id === 'lists' ? ' pr-gold' : ''}"><div class="pr-wrap"><a class="back" href="#/">${C.I.back}Lists</a>${tabs}${body}</div></div>`;
}

// Today's Prayer Session (PrayerMate's start screen): what is coming up, and how many.
function sessionView() {
  if (!lists().length) return `<div class="pr-hello"><h1>Pray for everyone, a few each day</h1><p>Make prayer lists (family, church, missionaries…) and add the people and causes in each, with what to pray for. Every day Daybook picks a few from each list, so over time you pray for all of them.</p>
    <button class="btn primary" data-pact="starter">Start with suggested lists</button> <button class="btn" data-pact="new-list">Make my own list</button> <button class="btn" data-pact="import">Import from PrayerMate</button></div>`;
  const today = S.today(), s = session(today), only = onlyLists();
  const prayed = s.filter(p => p.lastPrayed === today).length;
  let h = `<div class="pr-today"><h1>Today's<br>Prayer Session</h1><div class="pr-date">${D(today).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })}</div></div>`;
  if (only || s.fresh) h += `<div class="pr-filter">${only ? `Only ${only.map(id => C.esc(S.get(id)?.title || '')).join(', ')}` : 'A new set of subjects'} <button class="linkish" data-pact="all-lists">Back to all my lists</button></div>`;
  if (!s.total) return h + `<p class="pr-hint">Nothing to pray through yet. Add people and causes to <a href="#/prayer/lists">your lists</a>.</p>`;
  h += `<ul class="pr-items-today">${s.map((p, i) => `<li class="${p.lastPrayed === today ? 'done' : ''}"><button type="button" class="pr-it" data-pact="open-at" data-i="${i}" data-id="${p.id}">${avatar(p)}<span>${C.esc(p.title || 'Untitled')}</span>${p.lastPrayed === today ? `<i class="pr-tick">${P.check}</i>` : ''}</button></li>`).join('')}</ul>`;
  h += `<div class="pr-stepper"><button type="button" data-pact="size" data-d="-1" aria-label="Fewer"${s.length <= 1 || s.fresh ? ' disabled' : ''}>−</button><span><b>${s.length} item${s.length === 1 ? '' : 's'}</b><small>chosen from ${s.total}</small></span><button type="button" data-pact="size" data-d="1" aria-label="More"${s.length >= s.total || s.fresh ? ' disabled' : ''}>+</button></div>
    <a class="pr-swipe" href="#/prayer/go" data-pact="start">${prayed && prayed < s.length ? 'Keep praying' : prayed === s.length ? 'Pray through again' : 'Swipe to pray'} ${P.next}</a>
    <p class="pr-hint">${prayed ? `${prayed} of ${s.length} prayed for today. ` : ''}Or tap and hold an item to mark it as prayed for.</p>
    <div class="pr-bar"><button class="btn-small" data-pact="only">Pray for specific lists</button><button class="btn-small" data-pact="quick">${C.I.plus}Quick add</button><button class="btn-small" data-pact="remind">${P.bell}Remind me</button></div>`;
  return h;
}

// Praying: one index card at a time, swipe or arrow to move on. Moving on counts as prayed for.
function goView() {
  const today = S.today(), s = session(today);
  if (!s.length) return `<div class="pr-wrap"><a class="pr-up" href="#/prayer">${C.I.back}Prayer</a><p class="pr-hint">Nothing to pray through today.</p></div>`;
  if (idx >= s.length) return endView(s, today);
  const p = s[idx], l = S.get(p.listId), pts = openPoints(p);
  return `<div class="pr-gobar"><a class="pr-up" href="#/prayer">${C.I.x}</a><div class="pr-progress">${s.map((c, i) => `<i class="${c.lastPrayed === today ? 'on' : ''}${i === idx ? ' cur' : ''}"></i>`).join('')}</div><span class="pr-n">${idx + 1}/${s.length}</span></div>
    <article class="pr-card" data-pswipe>
      <div class="pr-card-head"><h2>${C.esc(p.title || 'Untitled')}</h2><div class="pr-inlist">${C.esc(l?.icon || '')} ${C.esc(l?.title || '')}</div></div>
      <div class="pr-points">${pts.length ? pts.map(x => `<div class="pr-point">${C.linkify(x.text).replace(/\n/g, '<br>')}</div>`).join('') : '<div class="pr-point muted">No prayer points yet. Pray as the Spirit leads.</div>'}</div>
      <div class="pr-contact">${contactButtons(p)}<button type="button" class="pr-cbtn" data-pact="todo" data-id="${p.id}" title="Make a to-do, like a follow-up">${P.todo}<span>To-do</span></button></div>
      <div class="pr-card-foot">${p.count ? `Prayed for ${p.count} time${p.count === 1 ? '' : 's'}` : 'First time praying for this'}${p.lastPrayed && p.lastPrayed !== today ? ` · last ${shortD(p.lastPrayed)}` : ''}${p.contacted?.at ? ` · ${C.esc(contactedText(p))}` : ''} · <a href="#/prayer/p:${p.id}">Edit</a></div>
    </article>
    <div class="pr-actions">
      <button class="pr-nav" data-pact="prev" aria-label="Previous card"${idx ? '' : ' disabled'}>${P.prev}</button>
      <button class="btn pr-ans-btn" data-pact="answered" data-id="${p.id}">${P.star}Answered</button>
      <button class="pr-nav pr-next" data-pact="next" data-id="${p.id}" aria-label="Prayed, next card">${P.next}</button>
    </div>
    <p class="pr-hint">Swipe or press → when you've prayed. <button class="linkish" data-pact="skip">Skip without marking</button></p>`;
}
// After the last card (PrayerMate): a blessing, then back to the start, a new set, praise, or finish.
function endView(s, today) {
  const n = s.filter(p => p.lastPrayed === today).length, answered = praiseItems().length;
  return `<div class="pr-wrap pr-done"><p class="pr-bless">Now may the peace of God, which surpasses all understanding, guard your heart and mind in Christ Jesus.</p>
    <p class="pr-hint">You prayed for ${n} of ${s.length} today.</p>
    <div class="pr-end">
      <button class="pr-endbtn" data-pact="again">${P.back}Go back to start of session</button>
      <button class="pr-endbtn" data-pact="new-set">${P.plus}Pray for a new set of subjects</button>
      ${answered ? `<a class="pr-endbtn praise" href="#/prayer/praise" data-pact="praise">${P.praise}Start a praise session</a>` : ''}
      ${C.journalOn() ? `<button class="pr-endbtn" data-pact="to-journal">${P.book}Add to today's journal</button>` : ''}
      <a class="pr-endbtn finish" href="#/prayer">${P.check}Finish praying</a>
    </div></div>`;
}
// Praise session: go through answered prayers and give thanks.
function praiseItems() {
  const rows = [];
  for (const p of S.list('prayer')) {
    if (p.answered) rows.push({ p, when: p.answeredAt || '', text: openPoints(p).map(x => x.text).join('\n'), answer: p.answer });
    for (const x of pointsOf(p)) if (x.answered) rows.push({ p, when: x.answeredAt || '', text: x.text, answer: x.answer });
  }
  return rows.sort((a, b) => b.when.localeCompare(a.when));
}
function praiseView() {
  const rows = praiseItems();
  if (!rows.length) return `<div class="pr-wrap"><a class="pr-up" href="#/prayer">${C.I.back}Prayer</a><p class="pr-hint">No answered prayers yet.</p></div>`;
  if (pIdx >= rows.length) return `<div class="pr-wrap pr-done"><h2>Praise the Lord!</h2><p class="pr-hint">${rows.length} answered prayer${rows.length === 1 ? '' : 's'}.</p><div class="pr-end"><button class="pr-endbtn" data-pact="praise-again">${P.back}Start again</button><a class="pr-endbtn finish" href="#/prayer">${P.check}Finish</a></div></div>`;
  const r = rows[pIdx], l = S.get(r.p.listId);
  return `<div class="pr-gobar"><a class="pr-up" href="#/prayer">${C.I.x}</a><div class="pr-progress">${rows.map((_, i) => `<i class="${i < pIdx ? 'on' : ''}${i === pIdx ? ' cur' : ''}"></i>`).join('')}</div><span class="pr-n">${pIdx + 1}/${rows.length}</span></div>
    <article class="pr-card praise" data-pswipe="praise">
      <div class="pr-card-head"><div class="pr-inlist">Praise · answered ${r.when ? fmtD(r.when) : ''}</div><h2>${C.esc(r.p.title)}</h2><div class="pr-inlist">${C.esc(l?.icon || '')} ${C.esc(l?.title || '')}</div></div>
      <div class="pr-points">${r.text ? `<div class="pr-point">${C.linkify(r.text).replace(/\n/g, '<br>')}</div>` : ''}${r.answer ? `<div class="pr-point answered"><b>How God answered</b><br>${C.esc(r.answer)}</div>` : ''}</div>
    </article>
    <div class="pr-actions"><button class="pr-nav" data-pact="pprev" aria-label="Previous"${pIdx ? '' : ' disabled'}>${P.prev}</button><button class="pr-nav pr-next" data-pact="pnext" aria-label="Next">${P.next}</button></div>`;
}

// My Lists (PrayerMate's golden list screen).
function listsView() {
  const ls = lists(), inbox = ls.find(l => l.inbox);
  const nArch = S.list('prayer', p => p.archived && !p.answered).length;
  let h = `<h1 class="pr-h">My Lists</h1>
    <div class="pr-chips"><a class="pr-chip" href="${inbox ? '#/prayer/l:' + inbox.id : '#/prayer/lists'}" data-pact="${inbox ? '' : 'inbox'}">${P.inbox}Inbox${inbox ? ` <b>${subjects(inbox.id).length}</b>` : ''}</a><a class="pr-chip" href="#/prayer/schedule">${P.cal}Schedules</a><a class="pr-chip" href="#/prayer/answered">${P.praise}Answered</a><a class="pr-chip" href="#/prayer/archive">${P.box}Archive${nArch ? ` <b>${nArch}</b>` : ''}</a></div>
    <div class="pr-lists">`;
  for (const l of ls.filter(l => !l.inbox && !l.hidden)) {
    const n = subjects(l.id).length;
    h += `<a class="pr-list" href="#/prayer/l:${l.id}"><span class="pr-lic">${C.esc(l.icon || '🙏')}</span><span class="pr-list-t">${C.esc(l.title || 'New list')}</span><span class="pr-list-n">${l.always ? 'every session' : `${+(l.perDay ?? 1)}/session`}${l.pick === 'random' ? ` ${P.shuffle}` : ''}<b>${n}</b></span></a>`;
  }
  h += `<button class="pr-list pr-addlist" data-pact="new-list">Add a list</button></div>`;
  h += `<div class="pr-bar"><a class="btn primary" href="#/prayer/go">Pray</a><button class="btn-small" data-pact="quick">${C.I.plus}Quick add</button><button class="btn-small" data-pact="msg-set">${P.wa}Messages</button><button class="btn-small" data-pact="import">Import from PrayerMate</button>${ls.length ? '' : ' <button class="btn-small" data-pact="starter">Suggested lists</button>'}</div>`;
  return h;
}

function listView(lid) {
  const l = S.get(lid);
  if (!l) return '<p class="muted">This list no longer exists.</p>';
  const all = S.list('prayer', p => p.listId === lid && !p.answered && !p.archived).sort((a, b) => a.order - b.order);
  let h = `<a class="pr-up" href="#/prayer/lists">${C.I.back}My Lists</a>
    <div class="pr-lhead"><button class="pr-lic big" data-pact="list-icon" data-id="${l.id}" title="Change icon">${C.esc(l.icon || '🙏')}</button><input class="h2-input" data-plist-title="${l.id}" value="${C.esc(l.title)}" placeholder="List name" aria-label="List name">
    ${l.inbox ? '' : `<button class="icon-btn" data-pact="del-list" data-id="${l.id}" aria-label="Delete list" title="Delete list">${C.I.trash}</button>`}</div>
    <div class="pr-lset">
      <label><input type="checkbox" class="sw" data-plist-always="${l.id}"${l.always ? ' checked' : ''}> Pray for all of them every session</label>
      ${l.always ? '' : `<label>Pray for <select data-plist-per="${l.id}" aria-label="How many each session">${[0, 1, 2, 3, 4, 5, 6, 7, 8, 10, 12, 15, 20].map(n => `<option${+(l.perDay ?? 1) === n ? ' selected' : ''}>${n}</option>`).join('')}</select> each session</label>
      <label>Order <select data-plist-pick="${l.id}" aria-label="Order"><option value="turn"${l.pick !== 'random' ? ' selected' : ''}>In turn (longest since prayed first)</option><option value="random"${l.pick === 'random' ? ' selected' : ''}>Random</option></select></label>`}
    </div>
    <form class="pr-add" data-pact-form="add" data-list="${l.id}"><input name="t" placeholder="Add a person or cause" aria-label="Add a person or cause" autocomplete="off"><button class="btn">Add</button><button type="button" class="btn" data-pact="add-many" data-id="${l.id}" title="Paste a list of names, one per line">Several…</button></form>`;
  if (!all.length) return h + '<p class="pr-hint">Nothing in this list yet.</p>';
  h += '<div class="pr-subs">' + all.map(p => `<a class="pr-subrow" href="#/prayer/p:${p.id}">${avatar(p)}<span class="pr-subt"><b>${C.esc(p.title || 'Untitled')}</b><small>${C.esc(schedText(p))} · ${p.count ? `prayed ${p.count}×` : 'not prayed for yet'}${p.lastPrayed ? ', last ' + shortD(p.lastPrayed) : ''}</small></span></a>`).join('') + '</div>';
  return h;
}

// A person or cause: prayer items, history, settings with scheduling and stats (PrayerMate's subject page).
function subjectView(id) {
  const p = S.get(id);
  if (!p) return '<div class="pr-wrap"><p class="muted">This no longer exists.</p></div>';
  const l = S.get(p.listId), pts = pointsOf(p);
  const opt = (v, t, on) => `<option value="${v}"${on ? ' selected' : ''}>${t}</option>`;
  let h = `<div class="pr-wrap"><a class="pr-up" href="#/prayer/l:${p.listId}">${C.I.back}${C.esc(l?.title || 'List')}</a>
    <div class="pr-card-head"><input class="pr-name" data-pf="title" value="${C.esc(p.title)}" placeholder="Name" aria-label="Name"><div class="pr-inlist">${p.archived ? 'Archived · ' : ''}in list ${C.esc(l?.title || '')}</div>
      <div class="pr-contact">${contactButtons(p)}<button type="button" class="pr-cbtn" data-pact="todo" data-id="${p.id}">${P.todo}<span>To-do</span></button></div>
      ${p.contacted?.at ? `<div class="pr-inlist">${C.esc(contactedText(p))}</div>` : ''}</div>
    <nav class="pr-subtabs"><button data-pact="subtab" data-t="items" aria-selected="${subTab === 'items'}">Prayer items</button><button data-pact="subtab" data-t="history" aria-selected="${subTab === 'history'}">History</button><button data-pact="subtab" data-t="settings" aria-selected="${subTab === 'settings'}">Settings</button></nav>`;
  if (subTab === 'history') {
    const hist = (p.history || []).slice().reverse();
    h += `<div class="pr-hist"><div class="pr-hist-n"><b>${p.count || 0}</b> time${p.count === 1 ? '' : 's'} prayed for</div>${hist.length ? hist.map(d => `<div class="pr-hist-row">${C.esc(fmtD(d))}</div>`).join('') : `<p class="pr-hint">${p.count ? 'Dates are kept from now on.' : 'Not prayed for yet.'}</p>`}
      ${pts.filter(x => x.answered).map(x => `<div class="pr-point answered"><b>Answered ${x.answeredAt ? fmtD(x.answeredAt) : ''}</b><br>${C.esc(x.text)}${x.answer ? `<br><i>${C.esc(x.answer)}</i>` : ''}</div>`).join('')}
      ${pts.filter(x => x.archived && !x.answered).map(x => `<div class="pr-point archived"><b>Archived</b><br>${C.esc(x.text)}<div class="pr-point-tools"><button class="linkish" data-pact="point-unarch" data-id="${p.id}" data-x="${x.id}">Restore</button></div></div>`).join('')}</div>`;
  } else if (subTab === 'settings') {
    const s = sched(p), dows = dowsOf(p), doms = domsOf(p);
    h += `<div class="pr-form">
      <label class="pr-field">${P.wa}<input data-pf="phone" value="${C.esc(p.phone || '')}" placeholder="WhatsApp / phone, e.g. +55 69 9 9999-9999" inputmode="tel" aria-label="Phone"></label>
      <label class="pr-field">${P.mail}<input data-pf="email" value="${C.esc(p.email || '')}" placeholder="Email" inputmode="email" aria-label="Email"></label>
      <label class="pr-field">List <select data-pf="listId">${lists().map(x => opt(x.id, C.esc(x.title || 'List'), x.id === p.listId)).join('')}</select></label>
      <h3 class="pr-sec">Scheduling options</h3>
      <label class="pr-field">Pray <select data-pf="every">${opt('rotate', 'Whenever it is its turn', s === 'rotate')}${opt('daily', 'Every session', s === 'daily')}${opt('weekday', 'On days of the week', s === 'weekday')}${opt('monthly', 'On days of the month', s === 'monthly')}${opt('date', 'On dates', s === 'date')}</select></label>
      ${s === 'weekday' ? `<div class="pr-days">${DOW.map((d, i) => `<label class="pr-day"><input type="checkbox" data-pdow="${i}"${dows.includes(i) ? ' checked' : ''}><span>${d.slice(0, 3)}</span></label>`).join('')}</div>` : ''}
      ${s === 'monthly' ? `<label class="pr-field">Days <input data-pdoms value="${doms.join(', ')}" placeholder="1, 15" aria-label="Days of the month"></label>` : ''}
      ${s === 'date' ? `<div class="pr-dates">${datesOf(p).map(d => `<span class="pr-datechip">${C.esc(shortD(d))}<button type="button" data-pact="date-del" data-d="${d}" aria-label="Remove date">×</button></span>`).join('')}<label class="pr-field">Add a date <input type="date" data-pdate></label></div>` : ''}
      ${s === 'rotate' ? `<label class="pr-field">Priority <select data-pf="priority">${opt(1, 'High: comes up first in its list', +p.priority > 0)}${opt(0, 'Normal', !+p.priority)}${opt(-1, 'Low: comes up last', +p.priority < 0)}</select></label>` : ''}
      <h3 class="pr-sec">Stats &amp; more</h3>
      <div class="pr-stats"><div><span>Date added</span><b>${shortD(addedOf(p))}</b></div><div><span>Times prayed for</span><b>${p.count || 0}</b></div><div><span>Last prayed for</span><b>${p.lastPrayed ? shortD(p.lastPrayed) : '—'}</b></div><div><span>Last contacted</span><b>${p.contacted?.at ? `${shortD(p.contacted.at)}, ${VIA[p.contacted.via] || ''}` : '—'}</b></div></div>
      <div class="pr-row"><button class="btn" data-pact="answered" data-id="${p.id}">${P.star}The whole thing was answered</button>${p.archived ? `<button class="btn" data-pact="unarchive" data-id="${p.id}">${P.box}Restore from Archive</button>` : `<button class="btn" data-pact="archive" data-id="${p.id}">${P.box}Archive</button>`}<button class="btn-small" data-pact="del" data-id="${p.id}">${C.I.trash}Delete</button></div></div>`;
  } else {
    const open = pts.filter(x => !x.answered && !x.archived);
    h += `<div class="pr-points">${open.map(x => `<div class="pr-point"><textarea data-ppoint="${x.id}" rows="2" aria-label="Prayer point">${C.esc(x.text)}</textarea><div class="pr-point-tools"><button class="linkish" data-pact="point-ans" data-id="${p.id}" data-x="${x.id}">${P.star}Answered</button><button class="linkish" data-pact="point-arch" data-id="${p.id}" data-x="${x.id}">Archive</button><button class="linkish" data-pact="point-del" data-id="${p.id}" data-x="${x.id}">Remove</button></div></div>`).join('') || '<p class="pr-hint">What should you pray for? Add each request as its own item.</p>'}</div>
      <button class="pr-additem" data-pact="point-add" data-id="${p.id}">${C.I.plus}Add item</button>`;
  }
  return h + '</div>';
}

function answeredView() {
  const rows = praiseItems();
  if (!rows.length) return '<p class="pr-hint">When God answers a prayer, tap Answered on its card or item. It stays here so you can look back and give thanks.</p>';
  return `<h1 class="pr-h">Answered</h1><div class="pr-bar left"><a class="btn primary" href="#/prayer/praise" data-pact="praise">${P.praise}Start a praise session</a></div><div class="pr-subs">${rows.map(r => `<div class="pr-subrow pr-ansrow">${avatar(r.p)}<span class="pr-subt"><b>${C.esc(r.p.title)}</b>${r.text ? `<span>${C.esc(r.text)}</span>` : ''}${r.answer ? `<i>${C.esc(r.answer)}</i>` : ''}<small>${r.when ? 'Answered ' + C.esc(fmtD(r.when)) : ''}</small></span>${r.p.answered ? `<button class="btn-small" data-pact="unanswer" data-id="${r.p.id}">Pray again</button>` : ''}</div>`).join('')}</div>`;
}
function archiveView() {
  const subs = S.list('prayer', p => p.archived && !p.answered).sort((a, b) => (a.title || '').localeCompare(b.title || ''));
  const pts = S.list('prayer', p => !p.answered).flatMap(p => pointsOf(p).filter(x => x.archived && !x.answered).map(x => ({ p, x })));
  let h = `<a class="pr-up" href="#/prayer/lists">${C.I.back}My Lists</a><h1 class="pr-h">Archive</h1><p class="pr-hint left">Archived people, causes and prayer items stay out of your sessions. Restore them any time.</p>`;
  if (!subs.length && !pts.length) return h + '<p class="pr-hint">Nothing archived.</p>';
  if (subs.length) h += `<div class="pr-subs">${subs.map(p => `<div class="pr-subrow">${avatar(p)}<a class="pr-subt" href="#/prayer/p:${p.id}"><b>${C.esc(p.title || 'Untitled')}</b><small>${C.esc(S.get(p.listId)?.title || '')} · prayed ${p.count || 0}×</small></a><button class="btn-small" data-pact="unarchive" data-id="${p.id}">Restore</button></div>`).join('')}</div>`;
  if (pts.length) h += `<h3 class="pr-sec">Prayer items</h3><div class="pr-subs">${pts.map(({ p, x }) => `<div class="pr-subrow"><span class="pr-subt"><b>${C.esc(p.title)}</b><span>${C.esc(x.text)}</span></span><button class="btn-small" data-pact="point-unarch" data-id="${p.id}" data-x="${x.id}">Restore</button></div>`).join('')}</div>`;
  return h;
}
// Scheduling overview (PrayerMate): what is set to come up when.
function scheduleView() {
  const all = S.list('prayer', p => live(p));
  const row = p => `<a class="pr-subrow" href="#/prayer/p:${p.id}">${avatar(p)}<span class="pr-subt"><b>${C.esc(p.title)}</b><small>${C.esc(schedText(p))} · ${C.esc(S.get(p.listId)?.title || '')}</small></span></a>`;
  const always = lists().filter(l => l.always), groups = [
    ['Pray every time', 'Set to be prayed for every session', all.filter(p => sched(p) === 'daily'), always],
    ['Pray on days of the week', 'Only on the days you pick', all.filter(p => sched(p) === 'weekday')],
    ['Pray on days of the month', 'Only on those days each month', all.filter(p => sched(p) === 'monthly')],
    ['Pray on dates', 'Birthdays, trips, events', all.filter(p => sched(p) === 'date')],
    ['Custom priority', 'Come up sooner or later in their list', all.filter(p => sched(p) === 'rotate' && +p.priority)],
  ];
  let h = `<a class="pr-up" href="#/prayer/lists">${C.I.back}My Lists</a><div class="pr-schead"><h1 class="pr-h">Scheduling overview</h1><button class="btn-small" data-pact="reset-sched">Reset all</button></div>`;
  for (const [t, sub, ps, ls] of groups) {
    const n = ps.length + (ls?.length || 0);
    h += `<details class="pr-sched"${n ? ' open' : ''}><summary><b>${t}</b><small>${n ? [ps.length ? `${ps.length} subject${ps.length === 1 ? '' : 's'}` : '', ls?.length ? `${ls.length} list${ls.length === 1 ? '' : 's'}` : ''].filter(Boolean).join(' and ') : 'None'} · ${sub}</small></summary>
      ${n ? `<div class="pr-subs">${(ls || []).map(l => `<a class="pr-subrow" href="#/prayer/l:${l.id}"><span class="pr-av emo">${C.esc(l.icon || '🙏')}</span><span class="pr-subt"><b>${C.esc(l.title)}</b><small>Whole list, every session</small></span></a>`).join('')}${ps.map(row).join('')}</div>` : ''}</details>`;
  }
  return h;
}

// ---------- actions ----------
function markPrayed(id) {
  const p = S.get(id), today = S.today();
  if (!p || p.lastPrayed === today) return;
  S.update(id, { lastPrayed: today, count: (p.count || 0) + 1, history: [...(p.history || []), today].slice(-400) });
}
async function markAnswered(id) {
  const p = S.get(id); if (!p) return;
  const r = await C.ask({ title: 'Answered!', ok: 'Save', fields: [{ name: 'a', placeholder: 'How did God answer? (optional)' }] });
  if (!r) return;
  S.update(id, { answered: true, answeredAt: S.today(), answer: (r.a || '').trim() });
  C.toast('Kept in Answered. Praise God!');
  if (location.hash.includes('/p:')) C.go('#/prayer/answered'); else C.render();
}
function setPoints(id, fn) {
  const p = S.get(id); if (!p) return;
  const pts = structuredClone(pointsOf(p)).map(x => x.id === 'n' ? { ...x, id: newId() } : x);
  S.update(id, { points: fn(pts), notes: '' });
}
function inboxList() {
  return lists().find(l => l.inbox) || S.create('prayerlist', { title: 'Inbox', icon: '📥', inbox: true, perDay: 1, pick: 'turn', order: 1 });
}
// Something to pray for, from elsewhere in Daybook (a journal entry's "Pray for" list): into the Prayer Inbox.
export function addToInbox(text) {
  const t = String(text || '').trim(); if (!t) return null;
  return S.create('prayer', { listId: inboxList().id, title: t, points: [], added: S.today() });
}
async function quickAdd() {
  const d = document.getElementById('prompt'), inbox = lists().find(l => l.inbox);
  const r = await C.ask({ title: 'Quick add', ok: 'Add', fields: [{ name: 't', placeholder: 'Name or cause' }, { name: 'n', placeholder: 'What to pray for (optional)' }],
    extra: `<label class="pr-field">List <select data-qa-list>${inbox ? '' : '<option value="">Inbox</option>'}${lists().map(l => `<option value="${l.id}">${C.esc(l.title)}</option>`).join('')}</select></label>` });
  if (!r || !r.t.trim()) return;
  const lid = d.querySelector('[data-qa-list]')?.value || inboxList().id;
  S.create('prayer', { listId: lid, title: r.t.trim(), points: r.n.trim() ? [{ id: newId(), text: r.n.trim() }] : [], added: S.today() });
  C.toast('Added to ' + (S.get(lid)?.title || 'list'));
}
async function addMany(lid) {
  const d = document.getElementById('prompt');
  const r = await C.ask({ title: 'Enter a list of names', ok: 'Add all', extra: '<p class="muted small">One per line. A line starting with a dash goes under the name above it as something to pray for.</p><textarea class="pr-many" data-many rows="8" placeholder="Joshua\nCaleb\n- school exams\nGrace"></textarea>' });
  if (!r) return;
  const lines = (d.querySelector('[data-many]')?.value || '').split('\n');
  let last = null, n = 0;
  for (const raw of lines) {
    const t = raw.trim(); if (!t) continue;
    if (/^[-•*]\s*/.test(t) && last) { const pts = [...(S.get(last).points || []), { id: newId(), text: t.replace(/^[-•*]\s*/, '') }]; S.update(last, { points: pts }); continue; }
    last = S.create('prayer', { listId: lid, title: t, points: [], added: S.today() }).id; n++;
  }
  if (n) C.toast(`Added ${n}`);
}
async function chooseLists() {
  const d = document.getElementById('prompt'), only = onlyLists() || [];
  const r = await C.ask({ title: 'Pray for specific lists', ok: 'Pray', extra: `<div class="pr-pick">${lists().filter(l => !l.hidden).map(l => `<label class="chk"><input type="checkbox" data-only="${l.id}"${only.includes(l.id) ? ' checked' : ''}> ${C.esc(l.icon || '🙏')} ${C.esc(l.title)}</label>`).join('')}</div><p class="muted small">Just for today. Your other lists wait until tomorrow.</p>` });
  if (!r) return;
  const ids = [...d.querySelectorAll('[data-only]:checked')].map(x => x.dataset.only);
  localStorage.removeItem(setKey);
  if (ids.length) localStorage.setItem(onlyKey, JSON.stringify({ day: S.today(), ids })); else localStorage.removeItem(onlyKey);
  idx = 0; C.render();
}
async function makeTodo(id) {
  const p = S.get(id); if (!p) return;
  const r = await C.ask({ title: 'Make a to-do', ok: 'Add to Today', fields: [{ name: 't', value: (msgLang() === 'pt' ? 'Falar com ' : 'Follow up with ') + (p.title || '') }] });
  if (!r || !r.t.trim()) return;
  S.create('task', { title: r.t.trim(), notes: openPoints(p).map(x => '- ' + x.text).join('\n'), when: S.today(), order: S.topOrder() });
  C.toast('Added to Today');
}
function toJournal() {
  const today = S.today(), s = session(today).filter(p => p.lastPrayed === today);
  if (!s.length) { C.toast('Mark some as prayed for first'); return; }
  const lines = s.map(p => { const l = S.get(p.listId), pts = openPoints(p).map(x => x.text.split('\n')[0]).slice(0, 2).join('; '); return `${p.title}${pts ? ': ' + pts : ''}${l?.title ? ` (${l.title})` : ''}`; });
  if (C.journalAppend('Prayed for', lines)) C.toast(`Added ${lines.length} to today's journal`);
}
const step = d => { const s = session(); if (d > 0 && idx < s.length) markPrayed(s[idx].id); idx = Math.max(0, idx + d); C.render(); };
export function hydrate() {}

// ---------- PrayerMate backup import ----------
// PrayerMate's export (Settings › Backup, or Dropbox › Apps/PrayerMate/Export_<date>.json) is JSON,
// UTF-16 on iPhone: { Categories: [{ name, createdDate, visible, pinned, itemsPerSession, manualSessionLimit,
// subjects: [{ name, createdDate, lastPrayed, seenCount, priorityLevel (10000 = every time), schedulingMode,
// dayOfTheWeekMask, isInbox, cards: [{ text, archived, createdDate, lastPrayed, seenCount, schedulingMode
// 0 turn | 1 weekdays (mask Sun=1…Sat=64) | 2 dates (scheduledDates "YYYY-MM-DDT00:00,…") | 3 days of month
// (scheduledDaysOfMonth) }] }] }] }. Ids come from PrayerMate's syncID, so importing again updates, not duplicates.
function decodeText(buf) {
  const b = new Uint8Array(buf);
  if (b[0] === 0xFF && b[1] === 0xFE) return new TextDecoder('utf-16le').decode(b);
  if (b[0] === 0xFE && b[1] === 0xFF) return new TextDecoder('utf-16be').decode(b);
  if (b.length > 3 && b[1] === 0 && b[3] === 0) return new TextDecoder('utf-16le').decode(b);
  return new TextDecoder('utf-8').decode(b).replace(/^\uFEFF/, '');
}
async function uuidFrom(s) {
  const h = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('prayermate:' + s)))].map(x => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}
// Older backups write local time ("2020-05-22T09:37"), newer ones UTC ("…T09:37:58.000Z"): use the local date.
const pmDate = s => typeof s !== 'string' || !/^\d{4}-\d\d-\d\d/.test(s) ? null : /Z$|[+-]\d\d:?\d\d$/.test(s) && !isNaN(new Date(s)) ? S.iso(new Date(s)) : s.slice(0, 10);
function pmSchedule(src) {
  const m = +src.schedulingMode || 0;
  if (m === 1 && src.dayOfTheWeekMask) return { every: 'weekday', dows: DOW.map((_, i) => i).filter(i => src.dayOfTheWeekMask & (1 << i)) };
  if (m === 2) { const ds = String(src.scheduledDates || src.scheduledDate || '').split(',').map(pmDate).filter(Boolean); if (ds.length) return { every: 'date', dates: ds }; }
  if (m === 3 && Array.isArray(src.scheduledDaysOfMonth) && src.scheduledDaysOfMonth.length) return { every: 'monthly', doms: src.scheduledDaysOfMonth.map(Number) };
  return null;
}
// A first icon for an imported list, from its name (PrayerMate's icons aren't in the backup). Change it any time.
const ICONS = [[/fam[ií]l/i, '👨‍👩‍👧'], [/igreja|church/i, '⛪'], [/mission/i, '🌎'], [/friend|amig/i, '🤝'], [/unsaved|lost|perdid|salva[çc]/i, '✝️'], [/newly|novo convert|saved/i, '🌱'], [/jove|youth|teen/i, '🧑‍🤝‍🧑'], [/support|sustent|apoio|promised/i, '🤲'], [/gov|na[çc][aã]o|nation|countr|pa[ií]s/i, '🏛️'], [/personal|pessoal|me\b|myself/i, '🙏']];
const iconFor = n => (ICONS.find(([re]) => re.test(n || '')) || [0, '🙏'])[1];
const later = (a, b) => (a || '') > (b || '') ? a : b;
export function pickImport() {
  const inp = document.createElement('input');
  inp.type = 'file'; inp.accept = '.json,application/json';
  inp.onchange = async () => { const f = inp.files[0]; if (f) importBackup(await f.arrayBuffer()).catch(e => { console.error(e); C.toast('That file could not be read as a PrayerMate backup'); }); };
  inp.click();
}
async function importBackup(buf) {
  const data = JSON.parse(decodeText(buf));
  const cats = Array.isArray(data.Categories) ? data.Categories : null;
  if (!cats) throw new Error('No Categories');
  const shown = cats.filter(c => c.visible !== false), nSub = shown.reduce((n, c) => n + (c.subjects || []).length, 0), nArch = cats.filter(c => c.visible === false).reduce((n, c) => n + (c.subjects || []).filter(s => !s.isInbox).length, 0);
  const ok = await C.ask({ title: 'Import from PrayerMate?', ok: 'Import', extra: `<p class="muted small">${shown.length} lists and ${nSub} people and causes${nArch ? `, plus ${nArch} from your PrayerMate Archive (they stay archived)` : ''}, with how many times you prayed for each and when you last did. Importing the same backup again updates them instead of making copies.</p>` });
  if (!ok) return;
  let made = 0, updated = 0;
  for (const [ci, c] of cats.entries()) {
    // PrayerMate keeps its Archive as a hidden list (visible: false). Its people come in archived, in a hidden list.
    const subs = (c.subjects || []).filter(s => !(s.isInbox && !(s.cards || []).length) && !/^\+\+\+/.test(s.name || ''));
    const archive = c.visible === false;
    const lid = await uuidFrom('c|' + (c.syncID || (c.name || '') + '|' + (c.createdDate || '')));
    // Items per session: manualSessionLimit (newer: -1 = all of them every session, missing = none) or itemsPerSession (older backups).
    const lim = c.manualSessionLimit, per = lim === -1 ? 0 : lim ?? ('itemsPerSession' in c ? c.itemsPerSession : 0);
    const lf = { title: archive ? 'PrayerMate archive' : c.name || 'List', perDay: archive ? 0 : Math.max(0, +per || 0), always: !archive && (lim === -1 || !!c.pinned), hidden: archive, order: ci + 2 };
    if (S.get(lid)) S.update(lid, lf); else S.create('prayerlist', { id: lid, icon: archive ? '🗄️' : iconFor(c.name), pick: 'turn', ...lf });
    for (const [si, s] of subs.entries()) {
      const sid = await uuidFrom('s|' + (s.syncID || (c.name || '') + '/' + s.name + '/' + (s.createdDate || '')));
      const cards = s.cards || [];
      const points = [];
      for (const k of cards) {
        if (!String(k.text || '').trim()) continue;
        points.push({ id: (await uuidFrom('k|' + (k.syncID || k.threadId || sid + k.text))).slice(0, 8), text: String(k.text).trim(), archived: !!k.archived });
      }
      const sch = pmSchedule(s) || cards.map(pmSchedule).find(Boolean) || (s.priorityLevel >= 10000 ? { every: 'daily' } : { every: 'rotate' });
      const pr = s.priorityLevel >= 10000 ? 0 : s.priorityLevel > 0 ? 1 : s.priorityLevel < 0 ? -1 : 0;
      const last = pmDate(s.lastPrayed) || cards.map(k => pmDate(k.lastPrayed)).reduce(later, null);
      const cur = S.get(sid);
      if (cur) {
        const keep = new Set(pointsOf(cur).map(x => x.id));
        S.update(sid, { count: Math.max(cur.count || 0, +s.seenCount || 0), lastPrayed: later(cur.lastPrayed, last), ...(archive ? { archived: true } : {}), points: [...pointsOf(cur), ...points.filter(x => !keep.has(x.id))] });
        updated++;
      } else {
        S.create('prayer', { id: sid, listId: lid, title: String(s.name || 'Untitled').trim(), points, archived: archive, count: +s.seenCount || 0, lastPrayed: last, added: pmDate(s.createdDate) || S.today(), priority: pr, order: si + 1, ...sch });
        made++;
      }
    }
  }
  C.toast(`Imported ${made} new${updated ? `, updated ${updated}` : ''}`);
  C.go('#/prayer/lists');
}

export function initPrayer(ctx) {
  C = ctx;
  document.addEventListener('visibilitychange', () => { if (document.hidden) saveSpot(); });
  document.addEventListener('click', async ev => {
    const c = ev.target.closest('[data-pcontact]');
    if (c) {   // a message was picked: remember when, and close the chooser (the link opens WhatsApp / SMS / mail)
      S.update(c.dataset.pcontact, { contacted: { at: S.today(), via: c.dataset.via } });
      document.getElementById('prompt')?.close('');
      return;
    }
    const b = ev.target.closest('[data-pact]'); if (!b || !b.dataset.pact) return;
    const id = b.dataset.id;
    switch (b.dataset.pact) {
      case 'start': { const s = session(); const i = s.findIndex(p => p.lastPrayed !== S.today()); idx = i < 0 ? 0 : i; break; }
      case 'open-at': if (holdFired) { holdFired = false; break; } idx = +b.dataset.i; C.go('#/prayer/go'); break;
      case 'next': step(1); break;
      case 'skip': idx++; C.render(); break;
      case 'prev': step(-1); break;
      case 'again': idx = 0; C.render(); break;
      case 'new-set': if (newSet()) { idx = 0; C.render(); } break;
      case 'praise': pIdx = 0; break;
      case 'pnext': pIdx++; C.render(); break;
      case 'pprev': pIdx = Math.max(0, pIdx - 1); C.render(); break;
      case 'praise-again': pIdx = 0; C.render(); break;
      case 'to-journal': toJournal(); break;
      case 'all-lists': localStorage.removeItem(onlyKey); localStorage.removeItem(setKey); idx = 0; C.render(); break;
      case 'only': chooseLists(); break;
      case 'size': { const s = session(); const n = Math.max(1, Math.min(s.total, s.length + +b.dataset.d)); localStorage.setItem(sizeKey, JSON.stringify({ n })); C.render(); break; }
      case 'answered': markAnswered(id); break;
      case 'unanswer': S.update(id, { answered: false, answeredAt: null }); break;
      case 'archive': S.update(id, { archived: true }); C.toast('Moved to the Archive', () => S.update(id, { archived: false })); break;
      case 'unarchive': {
        S.update(id, { archived: false });
        if (S.get(S.get(id)?.listId)?.hidden) { subTab = 'settings'; C.go('#/prayer/p:' + id); C.toast('Restored. Choose which list it goes in.'); }
        else C.toast('Restored');
        break;
      }
      case 'contact': chooseMessage(id, b.dataset.via); break;
      case 'todo': makeTodo(id); break;
      case 'subtab': subTab = b.dataset.t; C.render(); break;
      case 'point-add': setPoints(id, pts => [...pts, { id: newId(), text: '' }]); setTimeout(() => { const t = [...document.querySelectorAll('[data-ppoint]')].pop(); if (t) t.focus(); }, 60); break;
      case 'point-del': setPoints(id, pts => pts.filter(x => x.id !== b.dataset.x)); break;
      case 'point-arch': setPoints(id, pts => pts.map(x => x.id === b.dataset.x ? { ...x, archived: true } : x)); C.toast('Prayer item archived'); break;
      case 'point-unarch': setPoints(id, pts => pts.map(x => x.id === b.dataset.x ? { ...x, archived: false } : x)); break;
      case 'point-ans': {
        const r = await C.ask({ title: 'Answered!', ok: 'Save', fields: [{ name: 'a', placeholder: 'How did God answer? (optional)' }] });
        if (r) { setPoints(id, pts => pts.map(x => x.id === b.dataset.x ? { ...x, answered: true, answeredAt: S.today(), answer: (r.a || '').trim() } : x)); C.toast('Kept in Answered. Praise God!'); }
        break;
      }
      case 'date-del': { const m = location.hash.match(/p:([^/?]+)/); const p = m && S.get(m[1]); if (p) S.update(p.id, { dates: datesOf(p).filter(d => d !== b.dataset.d), on: null }); break; }
      case 'reset-sched': {
        const ok = await C.ask({ title: 'Reset all schedules?', ok: 'Reset', danger: true, extra: '<p class="muted small">Every person and cause goes back to “whenever it is its turn” with normal priority, and no list is prayed for in full every session.</p>' });
        if (!ok) break;
        for (const p of S.list('prayer', p => sched(p) !== 'rotate' || +p.priority)) S.update(p.id, { every: 'rotate', priority: 0 });
        for (const l of lists().filter(l => l.always)) S.update(l.id, { always: false });
        break;
      }
      case 'quick': quickAdd(); break;
      case 'add-many': addMany(id); break;
      case 'inbox': ev.preventDefault(); C.go('#/prayer/l:' + inboxList().id); break;
      case 'import': pickImport(); break;
      case 'remind': {
        const r = await C.ask({ title: 'Remind me to pray', ok: 'Set reminder', fields: [{ name: 't', placeholder: 'Time, like 06:30', value: '06:30' }], extra: '<p class="muted small">Adds a daily to-do “Pray” with a reminder at this time. Turn on notifications in Settings to get it on this device.</p>' });
        if (r && /^\d{1,2}:\d{2}$/.test(r.t.trim())) { C.remindDaily(r.t.trim().padStart(5, '0')); C.toast('Daily reminder set'); }
        break;
      }
      case 'msg-set': document.getElementById('prompt')?.open && document.getElementById('prompt').close(''); setTimeout(editMessages, 0); break;
      case 'starter': STARTER.forEach(([t, icon], i) => S.create('prayerlist', { title: t, icon, perDay: 1, pick: 'turn', order: Date.now() + i })); C.go('#/prayer/lists'); break;
      case 'new-list': { const r = await C.ask({ title: 'New prayer list', ok: 'Create', fields: [{ name: 't', placeholder: 'My Family, My Church, Missionaries…' }, { name: 'i', placeholder: 'Icon (an emoji, optional)' }] }); if (r && r.t.trim()) { const l = S.create('prayerlist', { title: r.t.trim(), icon: r.i.trim().slice(0, 4) || '🙏', perDay: 1, pick: 'turn' }); C.go('#/prayer/l:' + l.id); } break; }
      case 'list-icon': { const l = S.get(id); const r = await C.ask({ title: 'List icon', ok: 'Save', fields: [{ name: 'i', value: l?.icon || '', placeholder: 'An emoji, like ⛪' }] }); if (r) S.update(id, { icon: r.i.trim().slice(0, 4) || '🙏' }); break; }
      case 'del-list': {
        const l = S.get(id), n = S.list('prayer', p => p.listId === id).length;
        const ok = await C.ask({ title: `Delete “${l?.title || 'list'}”?`, ok: 'Delete', danger: true, extra: n ? `<p class="muted small">Its ${n} ${n === 1 ? 'person or cause' : 'people and causes'} will be deleted too.</p>` : '' });
        if (!ok) break;
        for (const p of S.list('prayer', p => p.listId === id)) S.remove(p.id);
        S.remove(id); C.go('#/prayer/lists'); break;
      }
      case 'del': {
        const p = S.get(id); if (!p) break;
        const ok = await C.ask({ title: `Delete “${p.title}”?`, ok: 'Delete', danger: true, extra: '<p class="muted small">Its prayer items and history go too. To stop praying for now, use Archive instead.</p>' });
        if (!ok) break;
        S.remove(id); C.go('#/prayer/l:' + p.listId); break;
      }
    }
  });
  // Tap and hold an item on the session screen: mark it prayed for (PrayerMate).
  let holdT = null, holdFired = false;
  document.addEventListener('pointerdown', ev => {
    const it = ev.target.closest('.pr-it'); if (!it) return;
    holdFired = false;
    holdT = setTimeout(() => { holdFired = true; markPrayed(it.dataset.id); navigator.vibrate?.(15); C.render(); }, 550);
  });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(t => document.addEventListener(t, () => clearTimeout(holdT), true));
  document.addEventListener('contextmenu', ev => { if (ev.target.closest('.pr-it')) ev.preventDefault(); });
  // Swipe the card left (next, prayed) or right (back).
  let sx = null, sy = 0, praise = false;
  document.addEventListener('pointerdown', ev => { const c = ev.target.closest('[data-pswipe]'); if (c && !ev.target.closest('a, button')) { sx = ev.clientX; sy = ev.clientY; praise = c.dataset.pswipe === 'praise'; } });
  document.addEventListener('pointerup', ev => {
    if (sx === null) return;
    const dx = ev.clientX - sx, dy = ev.clientY - sy; sx = null;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) { if (praise) { pIdx = Math.max(0, pIdx + (dx < 0 ? 1 : -1)); C.render(); } else step(dx < 0 ? 1 : -1); }
  });
  window.addEventListener('keydown', ev => {
    const pr = location.hash.startsWith('#/prayer/praise');
    if (!(location.hash.startsWith('#/prayer/go') || pr) || ev.target.closest?.('input, textarea, select, dialog')) return;
    if (ev.key === 'ArrowRight' || ev.key === ' ') { ev.preventDefault(); ev.stopImmediatePropagation(); if (pr) { pIdx++; C.render(); } else step(1); }
    else if (ev.key === 'ArrowLeft') { ev.preventDefault(); ev.stopImmediatePropagation(); if (pr) { pIdx = Math.max(0, pIdx - 1); C.render(); } else step(-1); }
    else if (ev.key === 'Escape') { ev.preventDefault(); C.go('#/prayer'); }
  }, true);
  document.addEventListener('submit', ev => {
    const f = ev.target.closest('[data-pact-form="add"]'); if (!f) return;
    ev.preventDefault();
    const t = f.t.value.trim(); if (!t) return;
    S.create('prayer', { listId: f.dataset.list, title: t, points: [], added: S.today() });
    f.t.value = ''; f.t.focus();
  });
  document.addEventListener('change', ev => {
    const el = ev.target;
    if (el.dataset.plistTitle) { S.update(el.dataset.plistTitle, { title: el.value.trim() }); return; }
    if (el.dataset.plistPer) { S.update(el.dataset.plistPer, { perDay: +el.value }); return; }
    if (el.dataset.plistPick) { S.update(el.dataset.plistPick, { pick: el.value }); return; }
    if (el.dataset.plistAlways) { S.update(el.dataset.plistAlways, { always: el.checked }); C.render(); return; }
    const m = location.hash.match(/p:([^/?]+)/); const pid = m && S.get(m[1]) ? m[1] : null;
    if (!pid) return;
    const p = S.get(pid);
    if (el.dataset.ppoint) { const v = el.value.trim(), x = el.dataset.ppoint; setPoints(pid, pts => v ? pts.map(q => q.id === x ? { ...q, text: v } : q) : pts.filter(q => q.id !== x)); return; }
    if (el.dataset.pdow !== undefined) { const ds = [...document.querySelectorAll('[data-pdow]:checked')].map(x => +x.dataset.pdow); S.update(pid, { dows: ds.length ? ds : [+el.dataset.pdow], dow: ds[0] ?? +el.dataset.pdow }); return; }
    if (el.matches('[data-pdoms]')) { const ns = [...new Set(el.value.split(/[^\d]+/).map(Number).filter(n => n >= 1 && n <= 31))].sort((a, b) => a - b); S.update(pid, { doms: ns.length ? ns : [1], dom: ns[0] || 1 }); C.render(); return; }
    if (el.matches('[data-pdate]') && el.value) { S.update(pid, { dates: [...new Set([...datesOf(p), el.value])].sort(), on: null }); C.render(); return; }
    const f = el.dataset.pf; if (!f) return;
    const v = f === 'priority' ? +el.value : f === 'title' || f === 'phone' || f === 'email' ? el.value.trim() : el.value;
    S.update(pid, { [f]: v });
    if (['every', 'listId', 'phone', 'email', 'priority'].includes(f)) C.render();
  });
}
