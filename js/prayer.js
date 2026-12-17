// Daybook Prayer: a prayer list in the style of PrayerMate (Settings › Features › Prayer list).
//
// `prayerlist` = a list (My Family, My Church…) with how many subjects it gives each day
// (perDay) and whether they come in turn or at random (pick: 'turn' | 'random').
// `prayer` = a subject (a person or a cause) in a list, holding several prayer points
// (points: [{id, text, answered, answeredAt, answer}]), a photo (an attachment with
// prayerId), a phone number for WhatsApp, a schedule and a history of the days it was prayed for:
//   every: rotate (whenever it is its turn) | daily | weekday (dow) | monthly (dom) | date (on)
//   archived = paused. answered = the whole subject was answered.
// Today's session is worked out from these the same way on every device.
//
// Routes: #/prayer (today's session), #/prayer/go (praying, one card at a time), #/prayer/lists,
// #/prayer/answered, #/prayer/l:<listId>, #/prayer/p:<id>
import * as S from './store.js';

const $ = (sel, el = document) => el.querySelector(sel);
let C = null;   // esc, linkify, I, toast, go, ask, render, fileBlob, shrinkImage, uploadSoon, attUrls, remindDaily

export const ICON = '<svg viewBox="0 0 24 24" fill="none" style="stroke:var(--ic-prayer,#d99a1e)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3c-1.5 3-4 4.5-4 8a4 4 0 0 0 8 0c0-3.5-2.5-5-4-8z"/><path d="M12 15v6M8 21h8"/></svg>';
const P = {
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  next: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M9 5l7 7-7 7"/></svg>',
  prev: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M15 5l-7 7 7 7"/></svg>',
  star: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/></svg>',
  wa: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2a8.2 8.2 0 0 1-4.2-1.1l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1-.7.8-.8 1-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6a2.7 2.7 0 0 0 1.8-1.3 2.2 2.2 0 0 0 .2-1.3c-.1-.1-.2-.2-.4-.3z"/></svg>',
  msg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M4 5h16v11H9l-5 4z"/></svg>',
  mail: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg>',
  cam: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>',
  bell: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 21h4"/></svg>',
  gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/></svg>',
  shuffle: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/></svg>',
};
const DOW = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const STARTER = [['My Family', '👨‍👩‍👧'], ['My Church', '⛪'], ['Missionaries', '🌎'], ['Friends', '🤝'], ['The Lost', '✝️'], ['My Walk With God', '🙏'], ['Government', '🏛️']];

// ---------- data ----------
export const lists = () => S.list('prayerlist');
const D = s => new Date(s + 'T12:00:00');
const sched = p => p.every || 'rotate';
const live = p => !p.answered && !p.archived;
const subjects = lid => S.list('prayer', p => p.listId === lid && live(p));
export const pointsOf = p => (p.points && p.points.length) ? p.points : (p.notes || '').trim() ? [{ id: 'n', text: p.notes.trim() }] : [];
const openPoints = p => pointsOf(p).filter(x => !x.answered);
function dueToday(p, today) {
  const d = D(today);
  if (sched(p) === 'daily') return true;
  if (sched(p) === 'weekday') return d.getDay() === +p.dow;
  if (sched(p) === 'monthly') { const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); return d.getDate() === Math.min(+p.dom || 1, last); }
  if (sched(p) === 'date') return p.on === today;
  return false;
}
// Same "random" order on every device for a given day.
const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
// Each list's subjects in the order they would come up today.
function candidates(l, today) {
  const items = subjects(l.id);
  const fixed = items.filter(p => sched(p) !== 'rotate' && dueToday(p, today));
  const rot = items.filter(p => sched(p) === 'rotate');
  const doneToday = rot.filter(p => p.lastPrayed === today);
  let rest = rot.filter(p => p.lastPrayed !== today);
  if (l.pick === 'random') {
    // Random, but never the same ones two days running when the list is big enough.
    const recent = new Set(rest.filter(p => p.lastPrayed && (D(today) - D(p.lastPrayed)) / 86400000 < Math.min(7, Math.floor(rest.length / Math.max(1, +(l.perDay ?? 1))))).map(p => p.id));
    rest = rest.sort((a, b) => (recent.has(a.id) - recent.has(b.id)) || hash(today + a.id) - hash(today + b.id));
  } else rest = rest.sort((a, b) => (a.lastPrayed || '').localeCompare(b.lastPrayed || '') || a.order - b.order);
  return { fixed, list: [...doneToday, ...rest], base: Math.max(+(l.perDay ?? 1), doneToday.length) };
}
const sizeKey = 'daybook.praySize';
function sessionSize() { try { const s = JSON.parse(localStorage.getItem(sizeKey) || 'null'); return s && s.day === S.today() ? s.n : null; } catch { return null; } }
// Today's session: every list's share (fixed ones first), then more in turn if you asked for more.
export function session(today = S.today()) {
  const cs = lists().map((l, li) => ({ l, li, ...candidates(l, today) }));
  const fixed = cs.flatMap(c => c.fixed);
  const seq = [];
  for (const c of cs) c.list.forEach((p, r) => seq.push({ p, extra: r >= c.base ? 1 : 0, r, li: c.li }));
  seq.sort((a, b) => a.extra - b.extra || a.r - b.r || a.li - b.li);
  const base = fixed.length + seq.filter(x => !x.extra).length;
  const want = sessionSize() ?? base;
  const picked = new Set(seq.slice(0, Math.max(0, want - fixed.length)).map(x => x.p.id));
  const total = fixed.length + seq.length;
  const order = lists().map(l => l.id);
  const out = [...fixed, ...seq.filter(x => picked.has(x.p.id)).map(x => x.p)];
  out.sort((a, b) => order.indexOf(a.listId) - order.indexOf(b.listId));
  return Object.assign(out, { total, base });
}
export const leftToday = () => session().filter(p => p.lastPrayed !== S.today()).length;
const schedText = p => p.archived ? 'Paused' : sched(p) === 'daily' ? 'Every day' : sched(p) === 'weekday' ? `Every ${DOW[+p.dow || 0]}` : sched(p) === 'monthly' ? `Day ${p.dom || 1} of each month` : sched(p) === 'date' ? `On ${p.on ? D(p.on).toLocaleDateString([], { month: 'short', day: 'numeric' }) : 'a date'}` : 'Whenever it is its turn';
const fmtD = d => D(d).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });

// ---------- people: photo, initials, WhatsApp ----------
const photoOf = p => S.list('attachment', a => a.prayerId === p.id && a.mime.startsWith('image/'))[0] || null;
const initials = t => (t || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase();
function avatar(p, big) {
  const ph = photoOf(p), l = S.get(p.listId);
  if (ph) return `<span class="pr-av${big ? ' big' : ''}"><img data-primg="${ph.id}" alt=""></span>`;
  return `<span class="pr-av${big ? ' big' : ''}${p.icon || l?.icon ? ' emo' : ''}">${C.esc(p.icon || (initials(p.title).length && !l?.icon ? initials(p.title) : l?.icon || initials(p.title)))}</span>`;
}
const digits = s => String(s || '').replace(/\D/g, '');
const PT = n => digits(n).startsWith('55') || (!digits(n) && /^pt/i.test(navigator.language || ''));
const msgPrefs = () => Object.assign({ en: 'Hi {name}, I prayed for you today. 🙏', pt: 'Oi {name}, orei por você hoje. 🙏' }, JSON.parse(localStorage.getItem('daybook.prayMsg') || '{}'));
function prayedMsg(p) { const first = (p.title || '').split(/\s+/)[0]; return (PT(p.phone) ? msgPrefs().pt : msgPrefs().en).replace(/\{name\}/g, first); }
function contactButtons(p) {
  const text = encodeURIComponent(prayedMsg(p)), ph = digits(p.phone);
  let h = `<a class="pr-cbtn wa" href="https://wa.me/${ph}?text=${text}" target="_blank" rel="noopener" title="Tell them on WhatsApp that you prayed">${P.wa}<span>${ph ? 'WhatsApp' : 'WhatsApp…'}</span></a>`;
  if (ph) h += `<a class="pr-cbtn" href="sms:+${ph}&body=${text}" title="Text message">${P.msg}<span>Text</span></a>`;
  if (p.email) h += `<a class="pr-cbtn" href="mailto:${encodeURIComponent(p.email)}?subject=${encodeURIComponent(PT(p.phone) ? 'Orei por você' : 'Praying for you')}&body=${text}" title="Email">${P.mail}<span>Email</span></a>`;
  return h;
}

// ---------- module state ----------
let idx = 0, sessionDay = null, subTab = 'items';

// ---------- pages ----------
export function view(r) {
  const id = r.id || '';
  if (sessionDay !== S.today()) { sessionDay = S.today(); idx = 0; }
  if (id === 'go') return `<div class="prm pr-go">${goView()}</div>`;
  if (id.startsWith('p:')) return `<div class="prm pr-sub">${subjectView(id.slice(2))}</div>`;
  const tabs = `<nav class="pr-tabs">${[['', 'Pray'], ['lists', 'My Lists'], ['answered', 'Answered']].map(([k, l]) => `<a href="#/prayer${k ? '/' + k : ''}" aria-selected="${id === k || (k === 'lists' && id.startsWith('l:'))}">${l}</a>`).join('')}</nav>`;
  const body = id === 'lists' ? listsView() : id === 'answered' ? answeredView() : id.startsWith('l:') ? listView(id.slice(2)) : sessionView();
  return `<div class="prm${id === 'lists' ? ' pr-gold' : ''}"><div class="pr-wrap"><a class="back" href="#/">${C.I.back}Lists</a>${tabs}${body}</div></div>`;
}

// Today's Prayer Session (PrayerMate's start screen): what is coming up, and how many.
function sessionView() {
  if (!lists().length) return `<div class="pr-hello"><h1>Pray for everyone, a few each day</h1><p>Make prayer lists (family, church, missionaries…) and add the people and causes in each, with what to pray for. Every day Daybook picks a few from each list, so over time you pray for all of them.</p>
    <button class="btn primary" data-pact="starter">Start with suggested lists</button> <button class="btn" data-pact="new-list">Make my own list</button></div>`;
  const today = S.today(), s = session(today);
  const prayed = s.filter(p => p.lastPrayed === today).length;
  let h = `<div class="pr-today"><h1>Today's<br>Prayer Session</h1><div class="pr-date">${D(today).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })}</div></div>`;
  if (!s.total) return h + `<p class="pr-hint">Nothing to pray through yet. Add people and causes to <a href="#/prayer/lists">your lists</a>.</p>`;
  h += `<ul class="pr-items-today">${s.map(p => `<li class="${p.lastPrayed === today ? 'done' : ''}"><button type="button" class="pr-it" data-pact="open-at" data-i="${s.indexOf(p)}" data-id="${p.id}">${avatar(p)}<span>${C.esc(p.title || 'Untitled')}</span>${p.lastPrayed === today ? `<i class="pr-tick">${P.check}</i>` : ''}</button></li>`).join('')}</ul>`;
  h += `<div class="pr-stepper"><button type="button" data-pact="size" data-d="-1" aria-label="Fewer"${s.length <= 1 ? ' disabled' : ''}>−</button><span><b>${s.length} items</b><small>chosen from ${s.total}</small></span><button type="button" data-pact="size" data-d="1" aria-label="More"${s.length >= s.total ? ' disabled' : ''}>+</button></div>
    <a class="pr-swipe" href="#/prayer/go" data-pact="start">${prayed && prayed < s.length ? 'Keep praying' : prayed === s.length ? 'Pray through again' : 'Swipe to pray'} ${P.next}</a>
    <p class="pr-hint">${prayed ? `${prayed} of ${s.length} prayed for today. ` : ''}Or tap and hold an item to mark it as prayed for.</p>
    <div class="pr-bar"><button class="btn-small" data-pact="quick">${C.I.plus}Quick add</button><button class="btn-small" data-pact="remind">${P.bell}Remind me to pray</button></div>`;
  return h;
}

// Praying: one index card at a time, swipe or arrow to move on. Moving on counts as prayed for.
function goView() {
  const today = S.today(), s = session(today);
  if (!s.length) return `<div class="pr-wrap"><a class="pr-up" href="#/prayer">${C.I.back}Prayer</a><p class="pr-hint">Nothing to pray through today.</p></div>`;
  if (idx >= s.length) {
    return `<div class="pr-wrap pr-done"><div class="pr-done-ic">${P.check}</div><h2>Amen</h2><p>You prayed for ${s.filter(p => p.lastPrayed === today).length} of ${s.length} today.</p>
      <a class="btn primary" href="#/prayer">Done</a> <button class="btn" data-pact="again">Go through again</button></div>`;
  }
  const p = s[idx], l = S.get(p.listId), pts = openPoints(p);
  return `<div class="pr-gobar"><a class="pr-up" href="#/prayer">${C.I.x}</a><div class="pr-progress">${s.map((c, i) => `<i class="${c.lastPrayed === today ? 'on' : ''}${i === idx ? ' cur' : ''}"></i>`).join('')}</div><span class="pr-n">${idx + 1}/${s.length}</span></div>
    <article class="pr-card" data-pswipe>
      <div class="pr-card-head">${avatar(p, true)}<h2>${C.esc(p.title || 'Untitled')}</h2><div class="pr-inlist">in list ${C.esc(l?.title || '')}</div></div>
      <div class="pr-points">${pts.length ? pts.map(x => `<div class="pr-point">${C.linkify(x.text).replace(/\n/g, '<br>')}</div>`).join('') : '<div class="pr-point muted">No prayer points yet. Pray as the Spirit leads.</div>'}</div>
      <div class="pr-contact">${contactButtons(p)}</div>
      <div class="pr-card-foot">${p.count ? `Prayed for ${p.count} time${p.count === 1 ? '' : 's'}` : 'First time praying for this'}${p.lastPrayed && p.lastPrayed !== today ? ` · last ${fmtD(p.lastPrayed)}` : ''} · <a href="#/prayer/p:${p.id}">Edit</a></div>
    </article>
    <div class="pr-actions">
      <button class="pr-nav" data-pact="prev" aria-label="Previous card"${idx ? '' : ' disabled'}>${P.prev}</button>
      <button class="btn pr-ans-btn" data-pact="answered" data-id="${p.id}">${P.star}Answered</button>
      <button class="pr-nav pr-next" data-pact="next" data-id="${p.id}" aria-label="Prayed, next card">${P.next}</button>
    </div>
    <p class="pr-hint">Swipe or press → when you've prayed. <button class="linkish" data-pact="skip">Skip without marking</button></p>`;
}

// My Lists (PrayerMate's golden list screen).
function listsView() {
  const ls = lists();
  let h = `<h1 class="pr-h">My Lists</h1><div class="pr-lists">`;
  for (const l of ls) {
    const n = subjects(l.id).length;
    h += `<a class="pr-list" href="#/prayer/l:${l.id}"><span class="pr-lic">${C.esc(l.icon || '🙏')}</span><span class="pr-list-t">${C.esc(l.title || 'New list')}</span><span class="pr-list-n">${n} · ${+(l.perDay ?? 1)}/day${l.pick === 'random' ? ` ${P.shuffle}` : ''}</span></a>`;
  }
  h += `<button class="pr-list pr-addlist" data-pact="new-list">Add a list</button></div>`;
  h += `<div class="pr-bar"><a class="btn primary" href="#/prayer/go">Pray</a><button class="btn-small" data-pact="quick">${C.I.plus}Quick add</button><button class="btn-small" data-pact="msg-set">${P.wa}“I prayed” message</button>${ls.length ? '' : ' <button class="btn-small" data-pact="starter">Suggested lists</button>'}</div>`;
  return h;
}

function listView(lid) {
  const l = S.get(lid);
  if (!l) return '<p class="muted">This list no longer exists.</p>';
  const all = S.list('prayer', p => p.listId === lid && !p.answered).sort((a, b) => a.order - b.order);
  let h = `<a class="pr-up" href="#/prayer/lists">${C.I.back}My Lists</a>
    <div class="pr-lhead"><button class="pr-lic big" data-pact="list-icon" data-id="${l.id}" title="Change icon">${C.esc(l.icon || '🙏')}</button><input class="h2-input" data-plist-title="${l.id}" value="${C.esc(l.title)}" placeholder="List name" aria-label="List name">
    <button class="icon-btn" data-pact="del-list" data-id="${l.id}" aria-label="Delete list" title="Delete list">${C.I.trash}</button></div>
    <div class="pr-lset">
      <label>Pray for <select data-plist-per="${l.id}" aria-label="How many each day">${[0, 1, 2, 3, 4, 5, 6, 7, 8, 10, 12, 15].map(n => `<option${+(l.perDay ?? 1) === n ? ' selected' : ''}>${n}</option>`).join('')}</select> each day</label>
      <label>Order <select data-plist-pick="${l.id}" aria-label="Order"><option value="turn"${l.pick !== 'random' ? ' selected' : ''}>In turn (longest since prayed first)</option><option value="random"${l.pick === 'random' ? ' selected' : ''}>Random</option></select></label>
    </div>
    <form class="pr-add" data-pact-form="add" data-list="${l.id}"><input name="t" placeholder="Add a person or cause" aria-label="Add a person or cause" autocomplete="off"><button class="btn">Add</button></form>`;
  if (!all.length) return h + '<p class="pr-hint">Nothing in this list yet.</p>';
  h += '<div class="pr-subs">' + all.map(p => `<a class="pr-subrow${p.archived ? ' paused' : ''}" href="#/prayer/p:${p.id}">${avatar(p)}<span class="pr-subt"><b>${C.esc(p.title || 'Untitled')}</b><small>${C.esc(schedText(p))} · ${p.count ? `prayed ${p.count}×` : 'not prayed for yet'}${p.lastPrayed ? ', last ' + D(p.lastPrayed).toLocaleDateString([], { month: 'short', day: 'numeric' }) : ''}</small></span></a>`).join('') + '</div>';
  return h;
}

// A person or cause: prayer points and history (PrayerMate's subject page).
function subjectView(id) {
  const p = S.get(id);
  if (!p) return '<div class="pr-wrap"><p class="muted">This no longer exists.</p></div>';
  const l = S.get(p.listId), pts = pointsOf(p);
  const opt = (v, t, on) => `<option value="${v}"${on ? ' selected' : ''}>${t}</option>`;
  let h = `<div class="pr-wrap"><a class="pr-up" href="#/prayer/l:${p.listId}">${C.I.back}${C.esc(l?.title || 'List')}</a>
    <div class="pr-card-head"><label class="pr-avpick" title="Add a photo">${avatar(p, true)}<span class="pr-camera">${P.cam}</span><input type="file" accept="image/*" data-prphoto hidden></label>
      <input class="pr-name" data-pf="title" value="${C.esc(p.title)}" placeholder="Name" aria-label="Name"><div class="pr-inlist">in list ${C.esc(l?.title || '')}</div>
      <div class="pr-contact">${contactButtons(p)}</div></div>
    <nav class="pr-subtabs"><button data-pact="subtab" data-t="items" aria-selected="${subTab === 'items'}">Prayer items</button><button data-pact="subtab" data-t="history" aria-selected="${subTab === 'history'}">History</button><button data-pact="subtab" data-t="settings" aria-selected="${subTab === 'settings'}">Settings</button></nav>`;
  if (subTab === 'history') {
    const hist = (p.history || []).slice().reverse();
    h += `<div class="pr-hist"><div class="pr-hist-n"><b>${p.count || 0}</b> time${p.count === 1 ? '' : 's'} prayed for</div>${hist.length ? hist.map(d => `<div class="pr-hist-row">${C.esc(fmtD(d))}</div>`).join('') : '<p class="pr-hint">Not prayed for yet.</p>'}
      ${pts.filter(x => x.answered).map(x => `<div class="pr-point answered"><b>Answered ${x.answeredAt ? fmtD(x.answeredAt) : ''}</b><br>${C.esc(x.text)}${x.answer ? `<br><i>${C.esc(x.answer)}</i>` : ''}</div>`).join('')}</div>`;
  } else if (subTab === 'settings') {
    h += `<div class="pr-form">
      <label class="pr-field">${P.wa}<input data-pf="phone" value="${C.esc(p.phone || '')}" placeholder="WhatsApp / phone, e.g. +55 69 9 9999-9999" inputmode="tel" aria-label="Phone"></label>
      <label class="pr-field">${P.mail}<input data-pf="email" value="${C.esc(p.email || '')}" placeholder="Email" inputmode="email" aria-label="Email"></label>
      <label class="pr-field">List <select data-pf="listId">${lists().map(x => opt(x.id, C.esc(x.title || 'List'), x.id === p.listId)).join('')}</select></label>
      <label class="pr-field">When <select data-pf="every">${opt('rotate', 'Whenever it is its turn', sched(p) === 'rotate')}${opt('daily', 'Every day', sched(p) === 'daily')}${opt('weekday', 'One day a week', sched(p) === 'weekday')}${opt('monthly', 'One day a month', sched(p) === 'monthly')}${opt('date', 'On one date', sched(p) === 'date')}</select></label>
      ${sched(p) === 'weekday' ? `<label class="pr-field">Day <select data-pf="dow">${DOW.map((d, i) => opt(i, d, +(p.dow || 0) === i)).join('')}</select></label>` : ''}
      ${sched(p) === 'monthly' ? `<label class="pr-field">Day of month <input type="number" min="1" max="31" data-pf="dom" value="${+p.dom || 1}"></label>` : ''}
      ${sched(p) === 'date' ? `<label class="pr-field">Date <input type="date" data-pf="on" value="${p.on || ''}"></label>` : ''}
      <label class="pr-field"><input type="checkbox" class="sw" data-pf="archived"${p.archived ? ' checked' : ''}> Paused (left out of sessions)</label>
      <div class="pr-row"><button class="btn" data-pact="answered" data-id="${p.id}">${P.star}The whole thing was answered</button><button class="btn-small" data-pact="del" data-id="${p.id}">${C.I.trash}Delete</button></div></div>`;
  } else {
    h += `<div class="pr-points">${pts.filter(x => !x.answered).map(x => `<div class="pr-point"><textarea data-ppoint="${x.id}" rows="2" aria-label="Prayer point">${C.esc(x.text)}</textarea><div class="pr-point-tools"><button class="linkish" data-pact="point-ans" data-id="${p.id}" data-x="${x.id}">${P.star}Answered</button><button class="linkish" data-pact="point-del" data-id="${p.id}" data-x="${x.id}">Remove</button></div></div>`).join('') || '<p class="pr-hint">What should you pray for? Add each request as its own item.</p>'}</div>
      <button class="pr-additem" data-pact="point-add" data-id="${p.id}">${C.I.plus}Add item</button>`;
  }
  return h + '</div>';
}

function answeredView() {
  const rows = [];
  for (const p of S.list('prayer')) {
    if (p.answered) rows.push({ p, when: p.answeredAt || '', text: '', answer: p.answer });
    for (const x of pointsOf(p)) if (x.answered) rows.push({ p, when: x.answeredAt || '', text: x.text, answer: x.answer });
  }
  rows.sort((a, b) => b.when.localeCompare(a.when));
  if (!rows.length) return '<p class="pr-hint">When God answers a prayer, tap Answered on its card or item. It stays here so you can look back and give thanks.</p>';
  return `<h1 class="pr-h">Answered</h1><div class="pr-subs">${rows.map(r => `<div class="pr-subrow pr-ansrow">${avatar(r.p)}<span class="pr-subt"><b>${C.esc(r.p.title)}</b>${r.text ? `<span>${C.esc(r.text)}</span>` : ''}${r.answer ? `<i>${C.esc(r.answer)}</i>` : ''}<small>${r.when ? 'Answered ' + C.esc(fmtD(r.when)) : ''}</small></span>${!r.text ? `<button class="btn-small" data-pact="unanswer" data-id="${r.p.id}">Pray again</button>` : ''}</div>`).join('')}</div>`;
}

// ---------- actions ----------
function markPrayed(id) {
  const p = S.get(id), today = S.today();
  if (!p || p.lastPrayed === today) return;
  S.update(id, { lastPrayed: today, count: (p.count || 0) + 1, history: [...(p.history || []), today].slice(-200) });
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
  const pts = structuredClone(pointsOf(p)).map(x => x.id === 'n' ? { ...x, id: crypto.randomUUID().slice(0, 8) } : x);
  S.update(id, { points: fn(pts), notes: '' });
}
async function quickAdd() {
  if (!lists().length) { C.toast('Make a list first'); return; }
  const d = document.getElementById('prompt');
  const r = await C.ask({ title: 'Quick add', ok: 'Add', fields: [{ name: 't', placeholder: 'Name or cause' }, { name: 'n', placeholder: 'What to pray for (optional)' }],
    extra: `<label class="pr-field">List <select data-qa-list>${lists().map(l => `<option value="${l.id}">${C.esc(l.title)}</option>`).join('')}</select></label>` });
  if (!r || !r.t.trim()) return;
  const lid = d.querySelector('[data-qa-list]')?.value || lists()[0].id;
  S.create('prayer', { listId: lid, title: r.t.trim(), points: r.n.trim() ? [{ id: crypto.randomUUID().slice(0, 8), text: r.n.trim() }] : [] });
  C.toast('Added to ' + (S.get(lid)?.title || 'list'));
}
async function addPhoto(id, file) {
  const b = await C.shrinkImage(file).catch(() => null); if (!b) { C.toast('Could not read that photo'); return; }
  for (const a of S.list('attachment', a => a.prayerId === id)) S.remove(a.id);
  const a = S.create('attachment', { prayerId: id, name: 'photo.jpg', mime: 'image/jpeg', size: b.size, stored: false });
  await S.setMeta('file:' + a.id, b);
  C.attUrls.set(a.id, URL.createObjectURL(b));
  C.uploadSoon(); C.render();
}
export async function hydrate() {
  for (const img of document.querySelectorAll('#main img[data-primg]:not([src])')) {
    const id = img.dataset.primg;
    if (!C.attUrls.has(id)) { const b = await C.fileBlob(id); if (!b) continue; C.attUrls.set(id, URL.createObjectURL(b)); }
    img.src = C.attUrls.get(id);
  }
}
const step = d => { const s = session(); if (d > 0 && idx < s.length) markPrayed(s[idx].id); idx = Math.max(0, idx + d); C.render(); };

export function initPrayer(ctx) {
  C = ctx;
  document.addEventListener('click', async ev => {
    const b = ev.target.closest('[data-pact]'); if (!b) return;
    const id = b.dataset.id;
    switch (b.dataset.pact) {
      case 'start': { const s = session(); const i = s.findIndex(p => p.lastPrayed !== S.today()); idx = i < 0 ? 0 : i; break; }
      case 'open-at': if (holdFired) { holdFired = false; break; } idx = +b.dataset.i; C.go('#/prayer/go'); break;
      case 'next': step(1); break;
      case 'skip': idx++; C.render(); break;
      case 'prev': step(-1); break;
      case 'again': idx = 0; C.render(); break;
      case 'size': { const s = session(); const n = Math.max(1, Math.min(s.total, s.length + +b.dataset.d)); localStorage.setItem(sizeKey, JSON.stringify({ day: S.today(), n })); C.render(); break; }
      case 'answered': markAnswered(id); break;
      case 'unanswer': S.update(id, { answered: false, answeredAt: null }); break;
      case 'subtab': subTab = b.dataset.t; C.render(); break;
      case 'point-add': setPoints(id, pts => [...pts, { id: crypto.randomUUID().slice(0, 8), text: '' }]); setTimeout(() => { const t = [...document.querySelectorAll('[data-ppoint]')].pop(); if (t) t.focus(); }, 60); break;
      case 'point-del': setPoints(id, pts => pts.filter(x => x.id !== b.dataset.x)); break;
      case 'point-ans': {
        const r = await C.ask({ title: 'Answered!', ok: 'Save', fields: [{ name: 'a', placeholder: 'How did God answer? (optional)' }] });
        if (r) { setPoints(id, pts => pts.map(x => x.id === b.dataset.x ? { ...x, answered: true, answeredAt: S.today(), answer: (r.a || '').trim() } : x)); C.toast('Kept in Answered. Praise God!'); }
        break;
      }
      case 'quick': quickAdd(); break;
      case 'remind': {
        const r = await C.ask({ title: 'Remind me to pray', ok: 'Set reminder', fields: [{ name: 't', placeholder: 'Time, like 06:30', value: '06:30' }], extra: '<p class="muted small">Adds a daily to-do “Pray” with a reminder at this time. Turn on notifications in Settings to get it on this device.</p>' });
        if (r && /^\d{1,2}:\d{2}$/.test(r.t.trim())) { C.remindDaily(r.t.trim().padStart(5, '0')); C.toast('Daily reminder set'); }
        break;
      }
      case 'msg-set': {
        const m = msgPrefs();
        const r = await C.ask({ title: '“I prayed for you” message', ok: 'Save', fields: [{ name: 'en', value: m.en, placeholder: 'English' }, { name: 'pt', value: m.pt, placeholder: 'Português' }], extra: '<p class="muted small">{name} becomes their first name. Portuguese is used for Brazilian numbers (+55).</p>' });
        if (r) localStorage.setItem('daybook.prayMsg', JSON.stringify({ en: r.en.trim() || m.en, pt: r.pt.trim() || m.pt }));
        break;
      }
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
        const ok = await C.ask({ title: `Delete “${p.title}”?`, ok: 'Delete', danger: true, extra: '<p class="muted small">Its prayer items and history go too. To stop praying for now, use Paused instead.</p>' });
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
  let sx = null, sy = 0;
  document.addEventListener('pointerdown', ev => { if (ev.target.closest('[data-pswipe]') && !ev.target.closest('a, button')) { sx = ev.clientX; sy = ev.clientY; } });
  document.addEventListener('pointerup', ev => {
    if (sx === null) return;
    const dx = ev.clientX - sx, dy = ev.clientY - sy; sx = null;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) step(dx < 0 ? 1 : -1);
  });
  window.addEventListener('keydown', ev => {
    if (!location.hash.startsWith('#/prayer/go') || ev.target.closest?.('input, textarea, select, dialog')) return;
    if (ev.key === 'ArrowRight' || ev.key === ' ') { ev.preventDefault(); ev.stopImmediatePropagation(); step(1); }
    else if (ev.key === 'ArrowLeft') { ev.preventDefault(); ev.stopImmediatePropagation(); step(-1); }
    else if (ev.key === 'Escape') { ev.preventDefault(); C.go('#/prayer'); }
  }, true);
  document.addEventListener('submit', ev => {
    const f = ev.target.closest('[data-pact-form="add"]'); if (!f) return;
    ev.preventDefault();
    const t = f.t.value.trim(); if (!t) return;
    S.create('prayer', { listId: f.dataset.list, title: t, points: [] });
    f.t.value = ''; f.t.focus();
  });
  document.addEventListener('change', ev => {
    const el = ev.target;
    if (el.dataset.plistTitle) { S.update(el.dataset.plistTitle, { title: el.value.trim() }); return; }
    if (el.dataset.plistPer) { S.update(el.dataset.plistPer, { perDay: +el.value }); return; }
    if (el.dataset.plistPick) { S.update(el.dataset.plistPick, { pick: el.value }); return; }
    const m = location.hash.match(/p:([^/?]+)/); const pid = m && S.get(m[1]) ? m[1] : null;
    if (el.matches?.('[data-prphoto]')) { if (pid && el.files[0]) addPhoto(pid, el.files[0]); el.value = ''; return; }
    if (el.dataset.ppoint && pid) { const v = el.value.trim(), x = el.dataset.ppoint; setPoints(pid, pts => v ? pts.map(p => p.id === x ? { ...p, text: v } : p) : pts.filter(p => p.id !== x)); return; }
    const f = el.dataset.pf; if (!f || !pid) return;
    const v = f === 'archived' ? el.checked : f === 'dow' || f === 'dom' ? +el.value : f === 'title' || f === 'phone' || f === 'email' ? el.value.trim() : el.value;
    S.update(pid, { [f]: v });
    if (['every', 'listId', 'phone', 'email'].includes(f)) C.render();
  });
}
