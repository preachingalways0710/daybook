// Daybook Prayer: a prayer list in the style of PrayerMate (Settings › Features › Prayer).
//
// `prayerlist` records are categories (Family, Church, Missionaries…), each giving a few
// subjects to each day's session. `prayer` records are the subjects: a person or request,
// with notes and a schedule:
//   rotate  (default) taken in turn, least recently prayed first, `perDay` from its list
//   daily   every day
//   weekday on one day of the week (dow 0-6)
//   monthly on one day of the month (dom 1-31)
// Answered requests stay, with the answer, in Answered. Everything is private to its owner.
//
// Routes: #/prayer (today's cards), #/prayer/lists, #/prayer/answered, #/prayer/l:<listId>, #/prayer/p:<id>
import * as S from './store.js';

const $ = (sel, el = document) => el.querySelector(sel);
let C = null;   // esc, linkify, I, toast, go, ask, render

export const ICON = '<svg viewBox="0 0 24 24" fill="none" style="stroke:var(--ic-prayer,#b8742a)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3c-1.5 3-4 4.5-4 8a4 4 0 0 0 8 0c0-3.5-2.5-5-4-8z"/><path d="M12 15v6M8 21h8"/></svg>';
const P = {
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  next: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M9 5l7 7-7 7"/></svg>',
  prev: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M15 5l-7 7 7 7"/></svg>',
  star: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/></svg>',
  lists: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 9h8M8 13h8M8 17h5"/></svg>',
};
const DOW = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const STARTER = ['Family', 'Church', 'Missionaries', 'Friends', 'The lost', 'Government'];

// ---------- data ----------
export const lists = () => S.list('prayerlist');
const active = l => S.list('prayer', p => p.listId === l && !p.answered && !p.archived);
const D = s => new Date(s + 'T12:00:00');
const sched = p => p.every || 'rotate';
function dueToday(p, today = S.today()) {
  const d = D(today);
  if (sched(p) === 'daily') return true;
  if (sched(p) === 'weekday') return d.getDay() === +p.dow;
  if (sched(p) === 'monthly') { const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); return d.getDate() === Math.min(+p.dom || 1, last); }
  return false;
}
// Today's cards: the same on every device all day. Rotating subjects already prayed today
// keep their place; the rest of the list's share goes to those prayed longest ago.
export function session(today = S.today()) {
  const out = [];
  for (const l of lists()) {
    const items = active(l.id);
    const fixed = items.filter(p => sched(p) !== 'rotate' && dueToday(p, today));
    const rot = items.filter(p => sched(p) === 'rotate');
    const n = Math.max(0, +(l.perDay ?? 1));
    const done = rot.filter(p => p.lastPrayed === today);
    const rest = rot.filter(p => p.lastPrayed !== today).sort((a, b) => (a.lastPrayed || '').localeCompare(b.lastPrayed || '') || a.order - b.order);
    const pick = [...done, ...rest].slice(0, Math.max(n, done.length));
    for (const p of [...fixed, ...pick]) out.push(p);
  }
  return out;
}
export const leftToday = () => session().filter(p => p.lastPrayed !== S.today()).length;
const schedText = p => sched(p) === 'daily' ? 'Every day' : sched(p) === 'weekday' ? `Every ${DOW[+p.dow || 0]}` : sched(p) === 'monthly' ? `Day ${p.dom || 1} of each month` : 'In turn';
const ago = d => { if (!d) return 'Not prayed for yet'; const n = Math.round((D(S.today()) - D(d)) / 86400000); return n <= 0 ? 'Prayed today' : n === 1 ? 'Prayed yesterday' : `Prayed ${n} days ago`; };

// ---------- module state ----------
let idx = 0;           // card shown in today's session
let sessionDay = null;

// ---------- pages ----------
export function view(r) {
  const id = r.id || '';
  const head = (title, extra = '') => `<a class="back" href="#/">${C.I.back}Lists</a>
    <header class="v-head"><span class="v-ic">${ICON}</span><h1>${C.esc(title)}</h1>${extra}</header>`;
  const tabs = `<nav class="pr-tabs">${[['', 'Today'], ['lists', 'Prayer lists'], ['answered', 'Answered']].map(([k, l]) => `<a href="#/prayer${k ? '/' + k : ''}" aria-selected="${id === k || (k === 'lists' && /^[lp]:/.test(id))}">${l}</a>`).join('')}</nav>`;
  let body;
  if (id === 'lists') body = listsView();
  else if (id === 'answered') body = answeredView();
  else if (id.startsWith('l:')) body = listView(id.slice(2));
  else if (id.startsWith('p:')) body = itemView(id.slice(2));
  else body = sessionView();
  return `<div class="view pr">${head('Prayer')}${tabs}${body}</div>`;
}

function sessionView() {
  if (!lists().length) return `<div class="pr-empty"><p>Make a few prayer lists (Family, Church, Missionaries…) and add the people and requests in each. Every day Daybook picks a few from each list, like cards in a card box, so over time you pray for everyone.</p>
    <button class="btn primary" data-pact="starter">Start with suggested lists</button> <button class="btn" data-pact="new-list">Make my own list</button></div>`;
  const today = S.today();
  if (sessionDay !== today) { sessionDay = today; idx = 0; }
  const cards = session(today);
  if (!cards.length) return `<div class="pr-empty"><p>Nothing to pray through today. Add people and requests to your lists.</p><a class="btn" href="#/prayer/lists">Prayer lists</a></div>`;
  const prayed = cards.filter(p => p.lastPrayed === today).length;
  if (idx >= cards.length) {
    return `<div class="pr-done"><div class="pr-done-ic">${P.check}</div><h2>Amen</h2><p class="muted">${prayed} of ${cards.length} prayed for today.</p>
      <button class="btn" data-pact="again">Go through them again</button></div>`;
  }
  const p = cards[idx], l = S.get(p.listId);
  const notes = (p.notes || '').trim();
  return `<div class="pr-progress" aria-label="Card ${idx + 1} of ${cards.length}">${cards.map((c, i) => `<i class="${c.lastPrayed === today ? 'on' : ''}${i === idx ? ' cur' : ''}"></i>`).join('')}</div>
    <article class="pr-card" data-pid="${p.id}">
      <div class="pr-card-top"><span class="pr-cat">${C.esc(l?.title || 'Prayer')}</span><a class="pr-edit" href="#/prayer/p:${p.id}">Edit</a></div>
      <h2 class="pr-title">${C.esc(p.title || 'Untitled')}</h2>
      ${notes ? `<div class="pr-notes">${C.linkify(notes).replace(/\n/g, '<br>')}</div>` : '<p class="pr-notes muted">No notes yet.</p>'}
      <div class="pr-card-foot muted small">${C.esc(schedText(p))} · ${C.esc(ago(p.lastPrayed))}${p.count ? ` · ${p.count}×` : ''}</div>
    </article>
    <div class="pr-actions">
      <button class="icon-btn pr-nav" data-pact="prev" aria-label="Previous card"${idx ? '' : ' disabled'}>${P.prev}</button>
      <button class="btn primary pr-prayed" data-pact="prayed" data-id="${p.id}">${P.check}${p.lastPrayed === today ? 'Prayed' : 'I prayed'}</button>
      <button class="btn" data-pact="answered" data-id="${p.id}">${P.star}Answered</button>
      <button class="icon-btn pr-nav" data-pact="next" aria-label="Next card">${P.next}</button>
    </div>
    <p class="muted small pr-hint">${prayed} of ${cards.length} prayed today</p>`;
}

function listsView() {
  const ls = lists();
  let h = '<div class="pr-lists">';
  for (const l of ls) {
    const n = active(l.id).length;
    h += `<a class="pr-list" href="#/prayer/l:${l.id}"><span class="pr-list-t">${C.esc(l.title || 'New list')}</span><span class="muted small">${n} ${n === 1 ? 'subject' : 'subjects'} · ${+(l.perDay ?? 1)} a day</span></a>`;
  }
  h += '</div>';
  return h + `<div class="row"><button class="btn-small" data-pact="new-list">${C.I.plus}New list</button>${ls.length ? '' : ' <button class="btn-small" data-pact="starter">Suggested lists</button>'}</div>`;
}

function listView(lid) {
  const l = S.get(lid);
  if (!l) return '<p class="muted">This list no longer exists.</p>';
  const items = active(lid).sort((a, b) => a.order - b.order);
  let h = `<div class="pr-lhead"><input class="h2-input" data-plist-title="${l.id}" value="${C.esc(l.title)}" placeholder="List name" aria-label="List name">
    <label class="small muted">Each day <select data-plist-per="${l.id}" aria-label="How many a day">${[0, 1, 2, 3, 4, 5, 7, 10].map(n => `<option${+(l.perDay ?? 1) === n ? ' selected' : ''}>${n}</option>`).join('')}</select></label>
    <button class="icon-btn" data-pact="del-list" data-id="${l.id}" aria-label="Delete list" title="Delete list">${C.I.trash}</button></div>
    <form class="row pr-add" data-pact-form="add" data-list="${l.id}"><input name="t" placeholder="Add a person or request" aria-label="Add a person or request" autocomplete="off"><button class="btn">Add</button></form>`;
  if (!items.length) return h + '<p class="muted">Nothing here yet.</p>';
  h += '<div class="pr-items">' + items.map(p => `<a class="pr-item" href="#/prayer/p:${p.id}"><span class="pr-item-t">${C.esc(p.title || 'Untitled')}</span><span class="muted small">${C.esc(schedText(p))} · ${C.esc(ago(p.lastPrayed))}</span></a>`).join('') + '</div>';
  return h;
}

function itemView(id) {
  const p = S.get(id);
  if (!p) return '<p class="muted">This prayer no longer exists.</p>';
  const opt = (v, l, on) => `<option value="${v}"${on ? ' selected' : ''}>${l}</option>`;
  return `<a class="pr-up" href="#/prayer/l:${p.listId}">${C.I.back}${C.esc(S.get(p.listId)?.title || 'List')}</a>
    <div class="pr-form">
      <input class="h2-input" data-pf="title" value="${C.esc(p.title)}" placeholder="Name or request" aria-label="Name or request">
      <textarea data-pf="notes" rows="6" placeholder="What to pray for. Add updates as they come." aria-label="Notes">${C.esc(p.notes || '')}</textarea>
      <div class="row"><button type="button" class="btn-small" data-pact="stamp" data-id="${p.id}">Add a dated update</button></div>
      <label class="pr-field">List <select data-pf="listId">${lists().map(l => opt(l.id, C.esc(l.title || 'List'), l.id === p.listId)).join('')}</select></label>
      <label class="pr-field">When <select data-pf="every">${opt('rotate', 'In turn with the rest of the list', sched(p) === 'rotate')}${opt('daily', 'Every day', sched(p) === 'daily')}${opt('weekday', 'One day a week', sched(p) === 'weekday')}${opt('monthly', 'One day a month', sched(p) === 'monthly')}</select></label>
      ${sched(p) === 'weekday' ? `<label class="pr-field">Day <select data-pf="dow">${DOW.map((d, i) => opt(i, d, +(p.dow || 0) === i)).join('')}</select></label>` : ''}
      ${sched(p) === 'monthly' ? `<label class="pr-field">Day of month <input type="number" min="1" max="31" data-pf="dom" value="${+p.dom || 1}"></label>` : ''}
      <p class="muted small">${C.esc(ago(p.lastPrayed))}${p.count ? ` · prayed ${p.count} times` : ''}</p>
      <div class="row"><button class="btn" data-pact="answered" data-id="${p.id}">${P.star}Mark answered</button><button class="btn-small" data-pact="del" data-id="${p.id}">${C.I.trash}Delete</button></div>
    </div>`;
}

function answeredView() {
  const items = S.list('prayer', p => p.answered).sort((a, b) => (b.answeredAt || '').localeCompare(a.answeredAt || ''));
  if (!items.length) return '<p class="pr-empty muted">When God answers a prayer, tap Answered on its card. It is kept here so you can look back.</p>';
  return '<div class="pr-items">' + items.map(p => `<div class="pr-item pr-ans"><span class="pr-item-t">${C.esc(p.title)}</span>
    <span class="muted small">${C.esc(S.get(p.listId)?.title || '')}${p.answeredAt ? ' · answered ' + D(p.answeredAt).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' }) : ''}</span>
    ${p.answer ? `<span class="pr-answer">${C.esc(p.answer)}</span>` : ''}
    <button class="btn-small" data-pact="unanswer" data-id="${p.id}">Pray again</button></div>`).join('') + '</div>';
}

// ---------- actions ----------
async function markAnswered(id) {
  const p = S.get(id); if (!p) return;
  const r = await C.ask({ title: 'Answered!', ok: 'Save', fields: [{ name: 'a', placeholder: 'How was it answered? (optional)' }] });
  if (!r) return;
  S.update(id, { answered: true, answeredAt: S.today(), answer: (r.a || '').trim() });
  C.toast('Kept in Answered. Praise God!');
  if (location.hash.includes('p:')) C.go('#/prayer/answered');
}

export function initPrayer(ctx) {
  C = ctx;
  document.addEventListener('click', async ev => {
    const b = ev.target.closest('[data-pact]'); if (!b) return;
    const id = b.dataset.id, today = S.today();
    switch (b.dataset.pact) {
      case 'prayed': { const p = S.get(id); if (p && p.lastPrayed !== today) S.update(id, { lastPrayed: today, count: (p.count || 0) + 1 }); idx++; C.render(); break; }
      case 'next': idx++; C.render(); break;
      case 'prev': idx = Math.max(0, idx - 1); C.render(); break;
      case 'again': idx = 0; C.render(); break;
      case 'answered': markAnswered(id); break;
      case 'unanswer': S.update(id, { answered: false, answeredAt: null }); break;
      case 'starter': STARTER.forEach((t, i) => S.create('prayerlist', { title: t, perDay: 1, order: Date.now() + i })); C.go('#/prayer/lists'); break;
      case 'new-list': { const r = await C.ask({ title: 'New prayer list', ok: 'Create', fields: [{ name: 't', placeholder: 'Family, Church, Missionaries…' }] }); if (r && r.t.trim()) { const l = S.create('prayerlist', { title: r.t.trim(), perDay: 1 }); C.go('#/prayer/l:' + l.id); } break; }
      case 'del-list': {
        const l = S.get(id), n = S.list('prayer', p => p.listId === id).length;
        const ok = await C.ask({ title: `Delete “${l?.title || 'list'}”?`, ok: 'Delete', danger: true, extra: n ? `<p class="muted small">Its ${n} prayer${n === 1 ? '' : 's'} will be deleted too.</p>` : '' });
        if (!ok) break;
        for (const p of S.list('prayer', p => p.listId === id)) S.remove(p.id);
        S.remove(id); C.go('#/prayer/lists'); break;
      }
      case 'del': { const p = S.get(id); if (!p) break; S.remove(id); C.go('#/prayer/l:' + p.listId); C.toast('Deleted', () => S.undo()); break; }
      case 'stamp': {
        const ta = $('[data-pf="notes"]'); if (!ta) break;
        const stamp = D(today).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' }) + ': ';
        ta.value = (ta.value.trim() ? ta.value.trimEnd() + '\n' : '') + stamp;
        ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); break;
      }
    }
  });
  document.addEventListener('submit', ev => {
    const f = ev.target.closest('[data-pact-form="add"]'); if (!f) return;
    ev.preventDefault();
    const t = f.t.value.trim(); if (!t) return;
    S.create('prayer', { listId: f.dataset.list, title: t });
    f.t.value = ''; f.t.focus();
  });
  document.addEventListener('change', ev => {
    const el = ev.target;
    if (el.dataset.plistTitle) { S.update(el.dataset.plistTitle, { title: el.value.trim() }); return; }
    if (el.dataset.plistPer) { S.update(el.dataset.plistPer, { perDay: +el.value }); return; }
    const f = el.dataset.pf; if (!f) return;
    const m = location.hash.match(/p:([^/?]+)/); if (!m || !S.get(m[1])) return;
    const v = f === 'dow' || f === 'dom' ? +el.value : f === 'title' ? el.value.trim() : el.value;
    S.update(m[1], { [f]: v });
    if (f === 'every' || f === 'listId') C.render();
  });
}
