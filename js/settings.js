// Settings: the Settings screen and the cards on it (calendars, notifications,
// assistant connector, email-in, people, Siri, backups and Dropbox, install).
// Each card keeps its own server data cache here and registers its own buttons
// with js/actions.js, so app.js only has to call settingsView().
import { isTablet } from './tablet.js';
import * as S from './store.js';
import * as Y from './sync.js';
import * as Feeds from './feeds.js';
import * as F from './focus.js';
import * as A from './ai.js';
import { API_URL } from './config.js';
import { registerActions } from './actions.js';
import { lockCard, isLockedImport, runLockedImport } from './lock.js';
import { parseKids, kidsText } from './kidnames.js';

// Helpers and constants that live in app.js (handed over once at start-up).
let $, esc, I, toast, ask, pickColor, download, renderMain, typingInMain, state, prefs, feat, fmtDate, fmtSize, syncText, T,
  PROJECT_COLORS, FEATURES, TEXT_SIZES, PALETTES, LISTS, ICON_SETS, BADGE_MODES, APP_VERSION;
export function initSettings(c) {
  ({ $, esc, I, toast, ask, pickColor, download, renderMain, typingInMain, state, prefs, feat, fmtDate, fmtSize, syncText, T,
    PROJECT_COLORS, FEATURES, TEXT_SIZES, PALETTES, LISTS, ICON_SETS, BADGE_MODES, APP_VERSION } = c);
}

// ---------- closed sections: one row each (name, short status); the rest shows when it is opened ----------
// Every section starts closed. What was opened or closed by hand is kept while Settings is on screen,
// because the screen is redrawn whenever server data arrives.
const opened = new Map();   // key -> true/false
document.addEventListener('toggle', e => { const k = e.target.dataset?.sec; if (k) opened.set(k, e.target.open); }, true);
window.addEventListener('hashchange', () => { if (!/^#\/settings/.test(location.hash)) opened.clear(); });
function section(key, title, status, body, { open = false, cls = '' } = {}) {
  return `<details class="set-sec ${cls}" data-sec="${key}"${opened.get(key) ?? open ? ' open' : ''}>
    <summary><span class="set-name">${title}</span><span class="set-st">${status || ''}</span><span class="set-chev">${CHEV}</span></summary>
    <div class="set-body">${body}</div></details>`;
}
const CHEV = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>';
const group = (title, ...rows) => rows.some(Boolean) ? `<section class="card set-card"><h2>${title}</h2><div class="set-list">${rows.join('')}</div></section>` : '';
// One line inside a box: its name (and a short hint) on the left, the control on the right.
const label = (name, hint) => `<span class="feat-txt"><span>${name}</span>${hint ? `<small>${hint}</small>` : ''}</span>`;
const row = (name, hint, control) => `<div class="set-row">${label(name, hint)}${control}</div>`;
const switchRow = (name, hint, attrs) => `<label class="feat-row">${label(name, hint)}<input type="checkbox" class="sw" role="switch" ${attrs}></label>`;
const seg = (act, items, on) => `<div class="set-seg">${items.map(([v, l]) => `<button type="button" data-act="${act}" data-v="${v}" class="${v === on ? 'on' : ''}" aria-pressed="${v === on}">${l}</button>`).join('')}</div>`;
const swatches = (act, items, on) => `<div class="palettes">${items.map(([k, l, cs]) => `<button type="button" class="pal${k === on ? ' on' : ''}" data-act="${act}" data-v="${k}" aria-pressed="${k === on}"><span class="pal-dots">${cs.map(c => `<i style="background:${c}"></i>`).join('')}</span>${l}</button>`).join('')}</div>`;
const many = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;

// ---------- install (Chrome/Edge keep the install offer so Settings can show an Install button) ----------
let installEvt = null;
const standaloneNow = () => matchMedia('(display-mode: standalone)').matches || !!navigator.standalone;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; if (state?.route.name === 'settings') renderMain(); });
window.addEventListener('appinstalled', () => { installEvt = null; toast('Daybook is installed. Find it in your Dock or Launchpad.'); });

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
  const list = Feeds.feeds(), bad = list.some(f => Feeds.feedError(f.id) || (googleShareId(f.url) !== null && !/\/ical\//.test(f.url)));
  return section('calendars', 'Calendars', bad ? '<span class="feed-err">Needs a fix</span>' : list.length ? many(list.length, 'calendar') : 'None yet', `
    <p>Show your Google or Apple calendar in Calendar, next to your to-dos. Events are read-only and refresh every 15 minutes.</p>
    ${rows}
    <div class="row"><button class="btn" data-act="feed-add">Add a calendar</button></div>`);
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

// Someone who opened an invite link: signing up is the first thing on the page.
function joinCard() {
  if (!Y.configured() || Y.user() || !Y.pendingInvite()) return '';
  return `<section class="card join-card">
      <h2>Join the shared project</h2>
      <p>Choose an email and password for your own Daybook. The project appears in your sidebar as soon as you’re in.</p>
      <form class="sync-form" data-act="sync-auth">
        <input name="email" type="email" autocomplete="username" placeholder="Email" aria-label="Email" required>
        <input name="password" type="password" autocomplete="new-password" placeholder="Password (8+ characters)" aria-label="Password" minlength="8" required>
        <div class="row"><button class="btn primary" name="mode" value="up">Create account</button><button class="btn" name="mode" value="in">I already have one</button></div>
      </form>
    </section>`;
}
function syncCard() {
  if (!Y.configured()) return section('sync', 'Sync', 'Off', '<p>Sync between your devices is being set up. Until then, tasks live only on this device.</p>');
  const u = Y.user();
  if (!u) return Y.pendingInvite() ? '' : section('sync', 'Sync', 'Not signed in', `
      <p>Sign in to keep your Mac and iPhone in step and to share projects. Your tasks still work offline.</p>
      <form class="sync-form" data-act="sync-auth">
        <input name="email" type="email" autocomplete="username" placeholder="Email" aria-label="Email" required>
        <input name="password" type="password" autocomplete="current-password" placeholder="Password (8+ characters)" aria-label="Password" minlength="8" required>
        <div class="row"><button class="btn primary" name="mode" value="in">Sign in</button><button class="btn" name="mode" value="up">Create account</button></div>
      </form>`, { open: true });
  const st = Y.getStatus();
  const bad = st.state === 'error';
  return section('sync', 'Sync', bad ? '<span class="feed-err">Sync problem</span>' : esc(u.email), `
    <p>Signed in as <b>${esc(u.email)}</b>.</p>
    <label class="name-row">Your name <input data-act="my-name" value="${esc(Y.nameFor(u.email))}" placeholder="First name" maxlength="60" autocomplete="given-name" enterkeyhint="done"></label>
    <p class="muted small">People you share with see this name and can @mention you by your first name.</p>
    <p class="sync-status ${st.state}">${esc(syncText())}</p>
    <div class="row"><button class="btn" data-act="sync-now">Sync now</button><button class="btn" data-act="sync-signout">Sign out</button></div>
    <p class="muted small">Share a project from its ••• menu, or right-click it in the sidebar (long-press on iPhone). People you invite see only that project.</p>`, { open: bad });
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
  return section('notifications', 'Notifications', pushOk() && pushState ? (pushState.sub ? 'On for this device' : 'Off') : '', body);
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

// ---------- Connect an assistant (Claude connector, Duet, Apple Shortcut) ----------
const MCP_URL = API_URL.replace(/api\/?$/, 'mcp');
let tokenCache = null, tokenLoading = false;
function keysCard() {
  if (!Y.configured() || !Y.user()) { tokenCache = null; return ''; }
  if (!tokenCache) loadTokens();
  const rows = (tokenCache || []).map(t => `<div class="tok-row"><span><b>${esc(t.label)}</b>${t.current ? ' (this device)' : ''}<br><span class="muted small">Last used ${esc(t.lastUsed ? t.lastUsed.slice(0, 10) : 'never')}</span></span>
      ${t.current ? '' : `<button class="btn-small" data-act="tok-revoke" data-id="${esc(t.id)}" data-label="${esc(t.label)}">Disconnect</button>`}</div>`).join('');
  return section('keys', 'Devices and keys', tokenCache ? `${tokenCache.length} connected` : '', `
    <p>Every device, assistant and Shortcut that can open your Daybook. Disconnect any you no longer use.</p>
    ${tokenCache ? rows : '<p class="muted small">Loading…</p>'}
    <p>For an Apple Shortcut or another app, make a personal token:</p>
    <div class="row"><button class="btn" data-act="tok-new">New token</button></div>`);
}
function assistantCard() {
  if (!Y.configured() || !Y.user()) return '';
  return section('assistant', 'Claude and Duet', '', `
    <p>Let Claude (and Duet) read, add, complete and reschedule your to-dos and notes. In Claude, add a custom connector with this address, then sign in with your Daybook email and password:</p>
    <div class="row"><input readonly value="${esc(MCP_URL)}" aria-label="Connector address"><button class="btn" data-act="copy" data-text="${esc(MCP_URL)}">Copy</button></div>
    <p class="muted small">In Claude, the <b>+</b> menu › Daybook has two ready prompts: <b>Morning brief</b> (what's due, late and waiting, plus a top 3) and <b>Ramble to to-dos</b> (type or dictate everything on your mind, in English or Portuguese, and Claude turns it into to-dos after you say yes).</p>`);
}
function siriCard() {
  if (!Y.configured() || !Y.user()) return '';
  return section('siri', 'Siri and Reminders', 'Set up', `
    <p>Say “Hey Siri, Add to Daybook”, or let anything you tell Siri to “remind me” move into Daybook. Typed dates and #tags work, like “Call Pedro friday #church” or “Pagar luz amanhã”.</p>
    <div class="row">${REMINDERS_SHORTCUT ? '<button class="btn" data-act="rem-setup">Set up Reminders</button>' : ''}<button class="btn" data-act="siri-setup">Set up Siri</button></div>
    <p class="muted small">Or, while Daybook is open in that browser, open <code>${esc(location.origin + location.pathname)}#/add?t=Your%20to-do</code>.</p>`);
}
// ---------- Kids' login: one shared sign-in for kids.html, which shows only what is Waiting On them ----------
const KIDS_URL = API_URL.replace(/api\/?$/, 'kids');
let kidsCache = null, kidsLoading = false;
function kidsCard() {
  if (!Y.configured() || !Y.user()) { kidsCache = null; return ''; }
  if (!kidsCache) loadKids();
  const K = kidsCache;
  if (!K) return section('kids', 'Kids’ login', '', '<p class="muted small">Loading…</p>');
  if (K.failed) return section('kids', 'Kids’ login', '', `<p class="muted small">${esc(K.failed)}</p><div class="row"><button class="btn" data-act="kids-retry">Try again</button></div>`);
  if (K.linked) return section('kids', 'Kids’ login', K.on ? 'On' : 'Off', `
    <p>You and ${esc(K.linked)} can both give the kids to-dos. Open a to-do, tap <b>@</b> or <b>Waiting on</b>, and choose ${esc(K.kids.map(k => k.name).join(', '))}.</p>
    <p>The kids’ page shows only the to-dos you mark that way${K.notes ? ', with their notes and steps' : ''}. The rest of your Daybook stays private.</p>
    <p>You and ${esc(K.linked)} see what each other gave the kids, in <b>Assigned to Others</b>, so you don’t give them too much.</p>
    <div class="row"><button class="btn" data-act="kids-leave">Stop sharing mine</button></div>
    <p class="muted small">${esc(K.linked)} looks after the names and the password.</p>`);
  return section('kids', 'Kids’ login', K.on ? 'On' : 'Off', `
    <p>One login for all your kids. They tap their name and see the to-dos you marked <b>Waiting on</b> them, and can check them off. They see nothing else in your Daybook. Use it on as many phones as you like.</p>
    ${K.on ? `<p>On each phone, open this address, choose Share › Add to Home Screen, then open it from its new icon and sign in once:</p><div class="row"><input readonly value="${esc(KIDS_URL)}" aria-label="Address of the kids’ page"><button class="btn" data-act="copy" data-text="${esc(KIDS_URL)}">Copy</button></div>` : ''}
    <form class="sync-form kids-form" data-act="kids-save">
      <label>Kids’ names, one per line<textarea name="kids" rows="${Math.max(3, K.kids.length + 1)}" placeholder="Tom / Tommy" required>${esc(kidsText(K.kids))}</textarea></label>
      <p class="muted small">After a slash, add other ways you write a name, like Tom / Tommy.</p>
      <label>Email or username<input name="login" value="${esc(K.login)}" placeholder="For example smithkids" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" required></label>
      <label>${K.on ? 'New password (empty keeps the one you have)' : 'Password (8+ characters)'}<input name="password" type="text" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" minlength="8"${K.on ? '' : ' required'}></label>
      <label class="chk"><input type="checkbox" name="notes"${K.notes ? ' checked' : ''}> Also show them each to-do’s notes and steps</label>
      <div class="row"><button class="btn primary">${K.on ? 'Save' : 'Turn on'}</button>${K.on ? '<button type="button" class="btn" data-act="kids-off">Turn off</button>' : ''}</div>
    </form>
    ${K.on ? `<p class="muted small">Signed in on ${many(K.devices, 'device')}. A new password signs them all out.</p>` : ''}
    ${(K.parents || []).map(p => `<div class="tok-row"><span><b>${esc(p.name)}</b><br><span class="muted small">Gives the kids to-dos too. You see each other’s in Assigned to Others.</span></span><button class="btn-small" data-act="kids-unparent" data-email="${esc(p.email)}">Remove</button></div>`).join('')}`);
}
async function loadKids(body, btn) {
  if (kidsLoading && !body) return; kidsLoading = true;
  if (btn) btn.disabled = true;
  try {
    kidsCache = await Y.kidsApi(body); Y.setKidsList(kidsCache.kids);
    if (body) toast({ leave: 'Your to-dos no longer show on the kids’ page', unparent: 'Removed' }[body.do] || (kidsCache.on ? 'Saved. The kids’ login is on.' : 'The kids’ login is off'));
    if (state.route.name === 'settings' && (body || !typingInMain())) renderMain();
  } catch (err) {
    if (body) toast(err.message);   // keep what was typed
    else { kidsCache = { failed: 'The kids’ login can’t be reached right now.' }; if (state.route.name === 'settings' && !typingInMain()) renderMain(); }
    if (btn) btn.disabled = false;
  }
  kidsLoading = false;
}
// ---------- Email to Inbox: forward an email to a mailbox, it becomes a to-do ----------
let mailCache = null, mailLoading = false;
function mailCard() {
  if (!feat('emailIn') || !Y.configured() || !Y.user()) { if (!Y.user()) mailCache = null; return ''; }
  if (!mailCache) { loadMail(); return ''; }
  const M = mailCache, me = esc(Y.user().email);
  if (M.address && !M.editing) return section('mail', 'Email to Inbox', 'On', `
    <p>Send or forward an email to <b>${esc(M.address)}</b> from <b>${me}</b>. The subject becomes a to-do in your Inbox and the message goes in its notes, usually within a minute.</p>
    <div class="row"><button type="button" class="btn" data-act="copy" data-text="${esc(M.address)}">Copy address</button>${M.owner ? '<button type="button" class="btn" data-act="mail-edit">Change</button>' : ''}</div>
    ${M.msg ? `<p class="mail-status good" role="status">${esc(M.msg)}</p>` : ''}
    <p class="muted small">Only emails from a Daybook account's own address are accepted. Anything else is deleted.</p>`);
  if (!M.owner) return '';
  return section('mail', 'Email to Inbox', M.address ? 'On' : 'Not set up', `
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
    <p class="muted small">The password is kept on your server only, so it can read that mailbox.</p>`);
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
      const st = btn?.closest('details')?.querySelector('.mail-status');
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
  return section('people', 'People', P.open ? 'Anyone can sign up' : P.allowed.length ? many(P.allowed.length, 'person').replace('persons', 'people') : 'Just you', `
    <p>Add someone's email so they can create their own Daybook account, without sharing a project first. They see only what you share with them.</p>
    <form class="row" data-act="people-add"><input name="email" type="email" placeholder="Their email" aria-label="Email to allow"><button class="btn">Allow</button></form>
    ${P.allowed.map(a => `<div class="tok-row"><span><b>${esc(a.email)}</b><br><span class="muted small">${a.joined ? 'Has an account' : 'Can sign up'}</span></span><button class="btn-small" data-act="people-remove" data-email="${esc(a.email)}">Remove</button></div>`).join('')}
    <label class="chk"><input type="checkbox" data-act="people-open"${P.open ? ' checked' : ''}> Allow anyone to sign up</label>
    <p class="muted small">Leave this off. Anyone who finds the link could make an account on your server (they still can't see your to-dos).</p>`);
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
// iCloud link of the ready-made "Reminders to Daybook" Shortcut (made once in the Shortcuts app; iOS installs
// shared Shortcuts only from icloud.com links). Its import question asks for the Authorization value.
const REMINDERS_SHORTCUT = 'https://www.icloud.com/shortcuts/777a98b5e3a848fbb1fca3da08641d1e';
async function remSetup(btn) {
  if (btn) { btn.disabled = true; btn.textContent = 'Making a key…'; }
  let tok;
  try { tok = await Y.newToken('Reminders Shortcut'); }
  catch (err) { toast(err.message); return; }
  finally { if (btn) { btn.disabled = false; btn.textContent = 'Set up Reminders'; } }
  tokenCache = null;
  await ask({ title: 'Set up Reminders', info: true, ok: 'Done', extra: `<div class="siri-steps">
    <p>Do this on your iPhone. Anything you tell Siri to “remind me” then moves into Daybook, keeping its date and time; reminders without a date go to the Inbox. Repeating reminders come over once, without the repeat.</p>
    <ol>
      <li>Tap the button below. It copies your Daybook key and opens Shortcuts.</li>
      <li>Tap <b>Add Shortcut</b>. If you had an older “Reminders to Daybook”, delete that one.</li>
      <li>Run the new one right away and tap <b>Allow</b> each time it asks. It saves the key it finds on the clipboard, so you never paste it.</li>
      <li>To make it run by itself: Automation tab › <b>+</b> › <b>Time of Day</b> › Daily › <b>Run Immediately</b> › Reminders to Daybook. Add a few times, plus <b>Charger</b> › <i>Is Connected</i>.</li>
    </ol>
    <div class="row"><button type="button" class="btn" data-act="rem-open" data-text="${esc('Bearer ' + tok)}">Copy key and add Shortcut</button></div>
  </div>` });
  if (state.route.name === 'settings') renderMain();
}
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
      <li>Easiest: tap <b>Set up Reminders</b> in Settings › Siri and Reminders for a ready-made copy of this Shortcut. Then make it run by itself: Automation tab › <b>+</b> › <b>Time of Day</b> › 7:00 AM › Daily › <b>Run Immediately</b> › this shortcut. Repeat for a few more times (say 10 AM, 1 PM, 4 PM, 7 PM, 10 PM).</li>
      <li>Also add <b>Charger</b> › <i>Is Connected</i>, and <b>App</b> › Reminders › <i>Is Opened</i> and <i>Is Closed</i>, each <b>Run Immediately</b> › this shortcut.</li>
    </ol>
    <p class="muted small">iPhone can't run a Shortcut the moment Siri adds a reminder, so these triggers sweep them over: “Hey Siri, remind me to call Pedro tomorrow” lands in your Inbox within a few hours, or right away when you plug in or open Reminders. For instant capture, say “Hey Siri, Add to Daybook” instead.</p>
  </div>` });
  if (state.route.name === 'settings') renderMain();
}

function focusCard() {
  const f = F.getPrefs();
  return section('focus', 'Focus timer', `${f.focus} min, ${f.short} min break`, `
      <p>Start it from a to-do (the timer button, or press F). Focus time is added to the to-do.</p>
      <div class="row focus-prefs">${[['focus', 'Focus'], ['short', 'Break'], ['long', 'Long break'], ['every', 'Long break every']].map(([k, l]) => `<label>${l} <input type="number" min="1" max="${k === 'every' ? 12 : 120}" data-act="focus-pref" data-k="${k}" value="${f[k]}"> ${k === 'every' ? 'focuses' : 'min'}</label>`).join('')}</div>`);
}
function tagsCard() {
  const tags = S.list('tag');
  return section('tags', 'Tags', tags.length ? many(tags.length, 'tag') : 'None yet', `
      ${tags.length ? tags.map(t => `<div class="tag-row"><input data-tagname="${t.id}" value="${esc(t.title)}" aria-label="Tag name"><button class="icon-btn" data-act="del-tag" data-tag="${t.id}" aria-label="Delete tag ${esc(t.title)}">${I.x}</button></div>`).join('') : '<p class="muted">No tags yet. Type #name when adding a to-do.</p>'}
      <form class="row" data-act="add-tag"><input name="t" placeholder="New tag" aria-label="New tag"><button class="btn">Add</button></form>`);
}
function installCard() {
  return section('install', 'Install on your devices', standaloneNow() ? 'Installed here' : '', `
      <p><b>iPhone or iPad:</b> open this page in Safari, tap Share, then <i>Add to Home Screen</i>.</p>
      ${installEvt ? '<p><button class="btn" data-act="install-app">Install Daybook as an app</button></p>' : ''}
      ${standaloneNow() ? '<p><b>This window is the installed app.</b></p>' : ''}
      <p><b>Mac, Chrome:</b> click the install icon at the right end of the address bar (a screen with a down arrow), or ⋮ › <i>Cast, save, and share</i> › <i>Install page as app…</i>. Then right-click Daybook in the Dock › Options › <i>Keep in Dock</i>.</p>
      <p><b>Mac, Safari (macOS Sonoma or later):</b> File › <i>Add to Dock…</i></p>
      <p class="muted">Once installed it opens like an app and works without internet.</p>`);
}

const categories = [
  ['general', 'General'], ['navigation', 'Navigation'], ['tasks', 'Tasks & planning'],
  ['account', 'Account & family'], ['integrations', 'Integrations'],
  ['data', 'Data & backups'], ['about', 'About']
];
const featureGroups = (...groups) => `<section class="card set-card">
  ${groups.map(g => `<h3 class="feat-group">${g === 'Projects' ? 'Projects &amp; more' : g}</h3><div class="feat-list">${FEATURES.filter(f => f[3] === g).map(([k, l, , , hint]) => switchRow(l, hint, `data-act="feature" data-k="${k}"${feat(k) ? ' checked' : ''}`)).join('')}</div>`).join('')}
</section>`;

export function selectCategory(id) {
  const root = $('#main .settings');
  const selected = categories.some(([k]) => k === id) ? id : '';
  const active = selected || (Y.user() ? 'general' : 'account');
  root.classList.toggle('drill', !!selected);
  for (const panel of root.querySelectorAll('[data-panel]')) panel.hidden = panel.dataset.panel !== active;
  for (const link of root.querySelectorAll('[data-category]'))
    link.setAttribute('aria-current', link.dataset.category === active ? 'page' : 'false');
  root.querySelector('h1').textContent = categories.find(([k]) => k === selected)?.[1] || 'Settings';
}

// Keep pending edits in the same account's forms across sync and theme repaints.
export function renderSettings(main) {
  const owner = Y.user()?.id || 'guest';
  const prior = main.querySelector('.settings');
  const drafts = new Map();
  if (prior?.dataset.owner === owner) {
    for (const form of prior.querySelectorAll('form[data-act]')) {
      if (form.dataset.draft) drafts.set(form.dataset.act, form);
    }
  }
  main.innerHTML = settingsView();
  const root = main.querySelector('.settings');
  root.dataset.owner = owner;
  for (const form of root.querySelectorAll('form[data-act]')) {
    const draft = drafts.get(form.dataset.act);
    if (!draft) continue;
    // Do not restore a form whose underlying server values or access changed.
    const original = draft.cloneNode(true);
    delete original.dataset.draft;
    if (original.isEqualNode(form)) form.replaceWith(draft);
  }
  root.addEventListener('input', e => {
    const form = e.target.form;
    if (form) form.dataset.draft = '1';
  });
  root.addEventListener('submit', e => { delete e.target.dataset.draft; }, true);
  selectCategory(state.route.id);
}

export function settingsView() {
  const ai = A.settingsCard(), touch = matchMedia('(pointer: coarse)').matches;
  return `<div class="view settings">
    <a class="back set-lists" href="#/">${I.back}Lists</a>
    <a class="set-back" href="#/settings" aria-label="Back to Settings">${I.back}Back</a>
    <header class="v-head"><span class="v-ic">${I.settings}</span><h1>Settings</h1></header>
    <div class="set-summary"><span><b>${esc(Y.user()?.email || 'On this device')}</b>
      <small>${Y.user() ? esc(syncText()) : 'Not signed in'} · Daybook v${APP_VERSION}</small></span>
      <button class="btn-small" data-act="check-update">Check for updates</button></div>
    ${joinCard()}
    <div class="set-layout">
      <nav class="set-menu" aria-label="Settings categories">
      ${categories.map(([key,name]) => `<a data-category="${key}" href="#/settings/${key}"><span>${esc(name)}${key==='data'?'<small>Import, export, recovery</small>':''}</span>${CHEV}</a>`).join('')}
      </nav>
      <div class="set-content">
      <div data-panel="general">
    <section class="card set-card">
      <h2>Appearance</h2>
      <div class="set-list">
        ${row('Theme', '', seg('theme', [['light', 'Light'], ['dark', 'Dark'], ['auto', 'Auto']], prefs.theme || 'auto'))}
        ${row('Opening screen', 'Choose what Daybook shows when it starts. On desktop, Lists shows the sidebar with Today open.', `<select data-act="opening-screen" aria-label="Opening screen"><option value="inbox"${(prefs.openScreen || 'inbox') === 'inbox' ? ' selected' : ''}>Inbox</option><option value="today"${prefs.openScreen === 'today' ? ' selected' : ''}>Today</option><option value="lists"${prefs.openScreen === 'lists' ? ' selected' : ''}>Lists</option></select>`)}
        ${row('Text size', touch ? `Auto follows your ${isTablet() ? 'iPad' : 'iPhone'}'s Text Size setting.` : '', seg('text-size', TEXT_SIZES, prefs.textSize || 'auto'))}
        ${row('App icon badge', touch ? 'Needs notifications turned on' : 'The number on Daybook’s icon in the Dock', `<select data-act="badge-mode" aria-label="App icon badge">${BADGE_MODES.map(([v, l]) => `<option value="${v}"${(prefs.badge || 'today') === v ? ' selected' : ''}>${l}</option>`).join('')}</select>`)}
        ${touch && !isTablet() ? switchRow('Haptic taps', 'When you complete, swipe or drag', `data-act="haptics"${localStorage.getItem('daybook.haptics') === 'off' ? '' : ' checked'}`) : ''}
        <div class="set-row col"><span class="feat-txt">Colors</span>${swatches('palette', PALETTES, prefs.palette || 'classic')}</div>
        <div class="set-row col"><span class="feat-txt">Sidebar icons</span>${swatches('icons', ICON_SETS, prefs.icons || 'color')}</div>
      </div>
    </section>
      </div>
      <div data-panel="navigation">
      ${featureGroups('Tabs')}
    <section class="card set-card">
      <h2>Sidebar</h2>
      <p>Choose which lists show. Hidden lists still work, they just stay out of the way.</p>
      <div class="set-list side-lists">${['next', 'upcoming', 'anytime', 'someday', 'waiting', 'goals', 'logbook'].map(k => switchRow(LISTS[k]?.title || 'Goals', '', `data-act="toggle-list" data-list="${k}"${prefs.hidden[k] ? '' : ' checked'}`)).join('')}</div>
    </section>
      </div>
      <div data-panel="tasks">${featureGroups('Today','To-dos','Projects')}${group('To-dos', focusCard(), tagsCard())}</div>
      <div data-panel="account">${group('Account and sharing', syncCard(), notifyCard(), peopleCard(), kidsCard(), lockCard(section), keysCard())}</div>
      <div data-panel="integrations">${featureGroups('AI')}${group('Connections', siriCard(), calendarsCard(), mailCard(), ai && section('ai', 'AI', ai.status, ai.body, { cls: 'ai-set' }), assistantCard())}</div>
      <div data-panel="data">${importCard()}${group('Backups',backupCard())}</div>
      <div data-panel="about">${group('Using Daybook', installCard(), section('shortcuts', 'Keyboard shortcuts', '', '<p>Press <kbd>?</kbd> anywhere to see them. <button class="btn-small" data-act="shortcuts">Show shortcuts</button></p>', { cls: 'kbd-only' }))}
        <div class="set-foot">Daybook v${APP_VERSION}<button class="btn-small" data-act="welcome">Show the welcome tour</button></div>
      </div>
      </div>
    </div>
  </div>`;
}

// ---------- Import: notes from another app, or a backup file; Take out undoes an import of notes ----------
function importCard() {
  const done = S.imports();
  return `<section class="card set-card">
      <h2>Import</h2>
      <div class="set-list"><div class="set-pad"><p>Bring in a file: notes from another app (like Apple Notes), or a Daybook backup (.json or .json.gz). It only adds, nothing you have is removed.</p>
      <div class="row">${importing ? '<span class="muted" role="status">Importing… keep Daybook open.</span>' : '<label class="btn">Choose a file to import<input type="file" accept="application/json,.json,.gz,application/gzip" data-act="import" hidden></label>'}</div></div>
      ${done.length ? `${section('imported', 'Imported so far', many(done.reduce((n, g) => n + g.notes, 0), 'note'), `
        <p>Take out removes everything that came in with that import.</p>
        ${done.map(g => `<div class="tok-row"><span><b>${esc(g.name)}</b> <span class="muted small">${many(g.notes, 'note')} imported</span></span><button class="btn-small" data-act="import-undo" data-id="${esc(g.id)}">Take out</button></div>`).join('')}`)}` : ''}</div>
    </section>`;
}

// One file at a time. The result stays on screen until it is closed, so a file that did not go in is never missed.
let importing = false;
async function importFile(f) {
  if (importing) { ask({ title: 'Still importing the last file', ok: 'OK', info: true, extra: '<p>Choose this one again when the last one says it is done.</p>' }); return; }
  importing = true; renderMain();
  let title, extra;
  try {
    const text = /\.gz$/i.test(f.name) ? await new Response(f.stream().pipeThrough(new DecompressionStream('gzip'))).text() : await f.text();
    const data = JSON.parse(text);
    if (isLockedImport(data)) { await runLockedImport(data); return; }   // shows its own result
    const had = new Set(S.list('note').map(n => n.id));
    await S.importAll(data);
    const inFile = new Set((data.records || []).filter(r => r.type === 'note' && !r.deleted).map(r => r.id));
    const now = S.list('note').filter(n => inFile.has(n.id)), added = now.filter(n => !had.has(n.id)).length, there = now.length - added, out = inFile.size - now.length;
    title = inFile.size ? (added ? `${many(added, 'note')} imported` : 'No new notes in this file') : 'File imported';
    extra = `<p class="muted">${esc(f.name)}</p>`
      + (there ? `<p>${many(there, 'note')} ${there === 1 ? 'was' : 'were'} already in Daybook.</p>` : '')
      + (out ? `<p>${many(out, 'note')} you deleted earlier stayed deleted.</p>` : '')
      + (added && Y.user() ? '<p>Keep Daybook open while photos and files upload.</p>' : '');
  } catch (err) {
    title = 'This file could not be imported';
    extra = `<p class="muted">${esc(f.name)}</p><p>${esc(err instanceof SyntaxError ? 'It isn’t a file Daybook can read.' : err.message)}</p>`;
  } finally { importing = false; renderMain(); }
  ask({ title, extra, ok: 'Done', info: true });
}

// ---------- backups: on this device (export), daily on the server, and to Dropbox ----------
let backupCache = null, backupLoading = false, dbx = null, dbxLoading = false, dbxList = null;
function backupCard() {
  const on = Y.configured() && Y.user();
  if (on && !backupCache && !backupLoading) loadBackups();
  if (on && !dbx && !dbxLoading) loadDropbox();
  if (!on) { backupCache = null; dbx = null; dbxList = null; }
  const list = backupCache?.backups || [];
  const server = on ? `<h3 class="small">Daily server backups</h3>
      <p>Every night your server keeps a full copy of your Daybook (the last 14 days). Download one, then use Import (under Features) to restore it.</p>
      ${backupCache ? (list.length ? list.slice(0, 5).map(b => `<div class="tok-row"><span><b>${esc(fmtDate(b.name.slice(8, 18)))}</b> <span class="muted small">${fmtSize(b.size)}</span></span><button class="btn-small" data-act="backup-get" data-name="${esc(b.name)}">Download</button></div>`).join('') : '<p class="muted small">No server backup yet. The first one is made tonight, or now:</p>') : '<p class="muted small">Loading…</p>'}
      <div class="row"><button class="btn" data-act="backup-now">Server backup now</button></div>` : '<p class="muted small">Turn on sync to get automatic daily backups on your server and in Dropbox.</p>';
  const status = !on ? '' : dbx?.connected ? (dbx.error ? '<span class="feed-err">Dropbox problem</span>' : 'Dropbox, every night') : backupCache ? 'Server, every night' : '';
  return section('backup', 'Backup', status, `
      ${on ? dropboxPart() : ''}
      <h3 class="small">On this device</h3>
      <p>Export saves everything on this device to a file. To put a backup back, use <b>Import</b>, its own box under Features.</p>
      <div class="row"><button class="btn" data-act="export">Export backup</button></div>
      ${server}`);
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


// Reminders need notifications on this device: true when they could be on but are not.
export function pushMissing() { return pushOk() && !(pushState && pushState.sub); }

// ---------- what the buttons, forms and switches on these cards do ----------
registerActions('click', {
  'install-app': () => { if (installEvt) { const ev = installEvt; ev.prompt(); ev.userChoice.then(c => { if (c.outcome === 'accepted') { installEvt = null; renderMain(); } }).catch(() => {}); } },
  'feed-add': () => addFeed(),
  'feed-fix': el => { const f = S.get(el.dataset.id); if (f) fixFeed(f); },
  'feed-del': async el => { const f = S.get(el.dataset.id); if (f && await ask({ title: `Remove “${f.title}”?`, extra: '<p class="muted">Its events leave your Calendar. The calendar itself is not touched.</p>', ok: 'Remove', danger: true })) { S.remove(f.id); renderMain(); } },
  'feed-color': async el => { const f = S.get(el.dataset.id); const c = f && await pickColor('Calendar color', PROJECT_COLORS, f.color); if (c) { S.update(f.id, { color: c }); renderMain(); } },
  'push-on': el => pushOn(el),
  'push-off': () => pushOff(),
  'push-test': async el => { el.disabled = true; el.textContent = 'Sending…'; try { const r = await Y.pushApi('push_test', {}); toast(r.sent ? 'Test sent. It should appear in a moment.' : 'Nothing was sent. Try turning notifications off and on.'); } catch (err) { toast(err.message); } el.disabled = false; el.textContent = 'Send a test'; },
  'tok-new': () => newToken(),
  'tok-revoke': async el => {
    if (await ask({ title: `Disconnect "${el.dataset.label}"?`, extra: '<p class="muted">It can no longer read or change your Daybook. You can connect it again later.</p>', ok: 'Disconnect', danger: true })) {
      try { await Y.revokeToken(el.dataset.id); tokenCache = null; renderMain(); } catch (err) { toast(err.message); }
    }
  },
  'siri-setup': el => siriSetup(el),
  'rem-setup': el => remSetup(el),
  'rem-open': el => {   // copy and open in the same tap: iPhone only allows the copy right after a tap
    navigator.clipboard?.writeText(el.dataset.text).then(() => toast('Key copied'), () => toast('Make a key in Settings › Devices and keys'));
    location.href = REMINDERS_SHORTCUT;
  },
  'mail-edit': () => { mailCache.editing = true; renderMain(); },
  'mail-cancel': () => { mailCache.editing = false; renderMain(); },
  'people-remove': el => loadPeople({ do: 'remove', email: el.dataset.email }),
  'backup-now': async el => { el.disabled = true; el.textContent = 'Backing up…'; try { await Y.backupNow(); toast('Backed up on your server'); backupCache = null; } catch (err) { toast(err.message); } renderMain(); },
  'backup-get': async el => { try { download(el.dataset.name.replace('.gz', ''), await Y.backupText(el.dataset.name)); } catch (err) { toast(err.message); } },
  'import-undo': async el => {
    const g = S.imports().find(g => g.id === el.dataset.id); if (!g) return;
    const edited = g.edited ? ` ${g.edited} of them changed since the import, and those changes go too.` : '';
    if (!(await ask({ title: `Take out “${g.name}”?`, extra: `<p class="muted">This removes its ${g.notes} note${g.notes === 1 ? '' : 's'}, with their photos and files, from Daybook on all your devices.${edited} The app they came from is not touched.</p>`, ok: 'Take out', danger: true }))) return;
    toast(`${S.removeImport(g.id)} notes taken out`); renderMain();
  },
  'export': () => download(`daybook-backup-${T()}.json`, JSON.stringify(S.exportAll(), null, 1)),
  ...Object.fromEntries(['dbx-key', 'dbx-connect', 'dbx-now', 'dbx-list', 'dbx-off', 'dbx-restore'].map(a => [a, el => dropboxAction(a, el)])),
});
registerActions('click', {
  'kids-off': (el) => loadKids({ do: 'off' }, el),
  'kids-leave': (el) => loadKids({ do: 'leave' }, el),
  'kids-unparent': (el) => loadKids({ do: 'unparent', email: el.dataset.email }, el),
  'kids-retry': () => { kidsCache = null; renderMain(); },
});
registerActions('submit', {
  'kids-save': (f, e) => { e.preventDefault(); loadKids({ do: 'save', login: f.login.value, password: f.password.value, kids: parseKids(f.kids.value), notes: f.notes.checked }, f.querySelector('button.primary')); },
  'mail-save': (f, e) => { e.preventDefault(); loadMail({ do: 'save', address: f.address.value.trim(), password: f.password.value }, f.querySelector('button.btn')); },
  'people-add': (f, e) => { e.preventDefault(); const email = f.email.value.trim(); if (email) loadPeople({ do: 'allow', email }).then(() => toast(`${email} can sign up now`)); },
});
registerActions('change', {
  'push-pref': el => {
    const pp = { ...pushPrefs(), [el.dataset.k]: el.checked }; localStorage.setItem('daybook.pushPrefs', JSON.stringify(pp));
    if (pushState?.sub) Y.pushApi('push_prefs', { endpoint: pushState.sub.endpoint, prefs: pp }).catch(err => toast(err.message));
  },
  'import': el => { const f = el.files[0]; el.value = ''; if (f) return importFile(f); },
  'people-open': el => loadPeople({ do: 'open', open: el.checked }),
});
