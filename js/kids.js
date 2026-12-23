// The kids' page (kids.html): sign in once with the shared kids' login, tap your
// name, see what is waiting on you, check it off. It has its own key and its own
// server calls (api/kids.php) and never opens the parent's Daybook data.
import { API_URL } from './config.js';

const KEY = 'daybook-kids-key', DATA = 'daybook-kids-page';
const COLORS = ['#2f6fe4', '#c2571a', '#2c8a4b', '#8a4fd0', '#c43d78', '#14808c', '#9a6b00', '#5d6675'];
const main = document.getElementById('kids'), toastEl = document.getElementById('toast');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const CHECK = '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>';
const BACK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 6-6 6 6 6"/></svg>';

let key = localStorage.getItem(KEY) || '';
let data = null, offline = false, busy = 0, just = '', version = 0;
try { data = JSON.parse(localStorage.getItem(DATA) || 'null'); } catch {}

async function api(action, body) {
  const res = await fetch(`${API_URL}index.php?a=${action}`, { method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', ...(key ? { Authorization: `Bearer ${key}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const d = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && action !== 'kids_login') forget();
    throw Object.assign(new Error(d.error || 'Something went wrong. Try again.'), { status: res.status });
  }
  return d;
}
function forget() { key = ''; data = null; localStorage.removeItem(KEY); localStorage.removeItem(DATA); }
function keep() { localStorage.setItem(DATA, JSON.stringify(data)); }
let toastTimer;
function toast(msg) { toastEl.textContent = msg; toastEl.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => toastEl.classList.remove('show'), 3500); }

// ---------- dates ----------
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const day = n => { const d = new Date(); d.setDate(d.getDate() + n); return iso(d); };
function dayName(s) {
  if (s === day(0)) return 'today';
  if (s === day(1)) return 'tomorrow';
  if (s === day(-1)) return 'yesterday';
  const d = new Date(s + 'T12:00');
  return s > day(0) && s < day(7) ? d.toLocaleDateString('en', { weekday: 'long' }) : d.toLocaleDateString('en', { weekday: 'short', month: 'short', day: 'numeric' });
}
const dated = t => t.when && t.when !== 'someday' ? t.when : null;
// The day it counts for: the earlier of its date and its deadline.
const dayOf = t => [dated(t), t.deadline].filter(Boolean).sort()[0] || null;

// ---------- screens ----------
const mine = kid => (data?.tasks || []).filter(t => t.kids.includes(kid));
const isDone = t => !!t.doneBy;
const color = kid => COLORS[Math.max(0, data.kids.indexOf(kid)) % COLORS.length];
const av = kid => `<span class="k-av" style="--kc:${color(kid)}" aria-hidden="true">${esc([...kid][0].toUpperCase())}</span>`;
const who = () => { let k = ''; try { k = decodeURIComponent(location.hash.replace(/^#\/?/, '')); } catch {} return data?.kids.includes(k) ? k : ''; };
const foot = right => `<div class="k-foot"><span>${offline ? 'No internet. This is the last list we saw.' : ''}</span>${right || ''}</div>`;

function row(t, kid) {
  const d = isDone(t), dl = t.deadline, meta = [];
  if (!d && dl) meta.push(`<span class="${dl < day(0) ? 'late' : ''}">${dl < day(0) ? 'Was due' : 'Due'} ${esc(dayName(dl))}</span>`);
  else if (!d && dated(t) && dated(t) !== day(0)) meta.push(`<span>${dated(t) < day(0) ? 'From' : 'For'} ${esc(dayName(dated(t)))}</span>`);
  const others = t.kids.filter(k => k !== kid);
  if (others.length) meta.push(`<span>With ${esc(others.join(' and '))}</span>`);
  if (d && t.doneBy !== kid) meta.push(`<span>Done by ${esc(t.doneBy)}</span>`);
  return `<button class="task${d ? ' done' : ''}${just === t.id ? ' just' : ''}" role="checkbox" aria-checked="${d}" data-id="${esc(t.id)}">
    <span class="cb">${CHECK}</span><span class="t-body"><span class="t-title">${esc(t.title || 'To-do')}</span>
    ${meta.length ? `<span class="t-meta">${meta.join('<span aria-hidden="true">·</span>')}</span>` : ''}
    ${t.notes ? `<span class="k-notes">${esc(t.notes)}</span>` : ''}
    ${t.steps?.length ? `<span class="k-steps">${t.steps.map(s => `<span class="${s.done ? 'done' : ''}">${esc(s.title)}</span>`).join('')}</span>` : ''}</span></button>`;
}
function listScreen(kid) {
  const all = mine(kid), open = all.filter(t => !isDone(t)).sort((a, b) => (dayOf(a) || '9').localeCompare(dayOf(b) || '9'));
  const done = all.filter(t => isDone(t) && iso(new Date(t.doneAt)) === day(0));
  const group = (title, list, cls = '') => list.length ? `<section class="group"><h2 class="g-head ${cls}">${title}</h2>${list.map(t => row(t, kid)).join('')}</section>` : '';
  const d0 = day(0), at = t => dayOf(t);
  return `<div class="k-top"><button class="k-back" data-go="">${BACK}Names</button></div>
    <header class="k-head">${av(kid)}<h1 tabindex="-1">${esc(kid)}</h1></header>
    ${open.length ? '' : `<div class="k-clear"><b>${done.length ? 'All done!' : 'Nothing to do'}</b>${done.length ? 'You finished everything on your list.' : 'There is nothing on your list right now.'}</div>`}
    ${group('Late', open.filter(t => at(t) && at(t) < d0), 'late')}
    ${group('Today', open.filter(t => at(t) === d0))}
    ${group('Any day', open.filter(t => !at(t)))}
    ${group('Coming up', open.filter(t => at(t) > d0))}
    ${group('Done today', done)}
    ${foot()}`;
}
function namesScreen() {
  return `<h1 tabindex="-1">Who are you?</h1><div class="k-names">${data.kids.map(k => {
    const n = mine(k).filter(t => !isDone(t)).length;
    return `<button class="k-name" data-go="${esc(k)}">${av(k)}<span>${esc(k)}</span><span class="k-count">${n ? `${n} to do` : 'All clear'}</span></button>`;
  }).join('')}</div>${foot('<button data-act="out">Sign out</button>')}`;
}
const loginScreen = () => `<div class="k-login"><img src="icons/icon.svg" alt=""><h1>Kids’ to-dos</h1>
  <form class="sync-form"><label>Email or username<input name="login" autocomplete="username" autocapitalize="off" autocorrect="off" spellcheck="false" required></label>
  <label>Password<input name="password" type="password" autocomplete="current-password" required></label>
  <p class="k-err" role="alert"></p><button class="btn primary">Sign in</button></form></div>`;

function render(moved = false) {
  if (!key) { if (!main.querySelector('form')) main.innerHTML = loginScreen(); return; }
  if (!data) { main.innerHTML = `<p class="k-clear">${offline ? 'No internet right now. Try again in a little while.' : 'Loading…'}</p>`; return; }
  const kid = who(), focused = document.activeElement?.dataset?.id;
  main.innerHTML = kid ? listScreen(kid) : namesScreen();
  if (moved) { scrollTo(0, 0); main.querySelector('h1').focus({ preventScroll: true }); }
  else if (focused) main.querySelector(`.task[data-id="${CSS.escape(focused)}"]`)?.focus({ preventScroll: true });
}

async function refresh() {
  if (!key || busy) return;
  const v = version;
  try { const d = await api('kids_list'); offline = false; if (busy || v !== version) return; data = d; keep(); }
  catch (e) { offline = !e.status; }
  render();
}
async function toggle(id) {
  const kid = who(), t = data.tasks.find(x => x.id === id); if (!kid || !t) return;
  const done = !isDone(t), was = { doneBy: t.doneBy, doneAt: t.doneAt };
  Object.assign(t, done ? { doneBy: kid, doneAt: Date.now() } : { doneBy: '', doneAt: null });
  just = done ? id : ''; render(); just = '';
  busy++; version++;
  try { await api('kids_done', { id, kid, done }); offline = false; keep(); }
  catch (e) {
    Object.assign(t, was);
    toast(e.status ? e.message : 'No internet, so that didn’t save. Try again later.');
  } finally { busy--; }
  render(); refresh();
}

main.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.id) toggle(b.dataset.id);
  else if ('go' in b.dataset) location.hash = b.dataset.go ? '/' + encodeURIComponent(b.dataset.go) : '';
  else if (b.dataset.act === 'out') { api('kids_logout', {}).catch(() => {}); forget(); render(); }
});
main.addEventListener('submit', async e => {
  e.preventDefault();
  const f = e.target, btn = f.querySelector('button'), err = f.querySelector('.k-err');
  btn.disabled = true; err.textContent = '';
  try {
    key = (await api('kids_login', { login: f.login.value, password: f.password.value })).token;
    localStorage.setItem(KEY, key); history.replaceState(null, '', location.pathname); main.innerHTML = ''; render(); refresh();
  } catch (x) { err.textContent = x.status ? x.message : 'No internet right now. Try again in a little while.'; btn.disabled = false; }
});
addEventListener('hashchange', () => render(true));
document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
addEventListener('online', refresh);
setInterval(() => { if (!document.hidden) refresh(); }, 60_000);
render(); refresh();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
