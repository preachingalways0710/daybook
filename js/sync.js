// Daybook sync: sign-in and two-way sync with the Daybook API (api/ in this
// repo, running at todo.brazilministry.com on PHP + MariaDB).
//
// Offline-first: the app always reads and writes the local IndexedDB copy.
// This module uploads records changed here (`_dirty`) and downloads records
// changed elsewhere, merging field by field (store.js mergeMany here, and
// merge_record() in api/lib.php on the server).

import * as S from './store.js';
import { API_URL } from './config.js';

const SESSION_KEY = 'daybook-session';
const TYPE_ORDER = ['area', 'tag', 'folder', 'project', 'heading', 'task', 'time', 'entry', 'lock', 'note', 'attachment', 'feed', 'goal', 'prayerlist', 'prayer'];

export const configured = () => !!API_URL;

let session = null;   // { token, user: {id, email} }
let status = { state: 'off', at: 0, error: '' };   // off | syncing | ok | offline | error
let running = null, again = false, timer = null;
const listeners = new Set();
export function onStatus(fn) { listeners.add(fn); }
function setStatus(st) { status = { ...status, ...st }; listeners.forEach(fn => fn(status)); }
export const getStatus = () => status;
export const user = () => session ? session.user : null;

function saveSession(s) {
  session = s;
  if (s) localStorage.setItem(SESSION_KEY, JSON.stringify(s)); else localStorage.removeItem(SESSION_KEY);
  // Keep a second copy in IndexedDB: iPhone home-screen apps can lose localStorage
  // (e.g. after an update) while IndexedDB survives, which signed people out.
  S.setMeta('session', s || null).catch(() => {});
}

class ApiError extends Error { constructor(msg, code) { super(msg); this.code = code; } }

async function api(action, { body, query = '' } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (session) headers.Authorization = `Bearer ${session.token}`;
  const res = await fetch(`${API_URL}index.php?a=${action}${query}`, {
    method: body === undefined ? 'GET' : 'POST', headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && session && action !== 'login') { saveSession(null); }
    throw new ApiError(data.error || `Server error ${res.status}`, res.status);
  }
  return data;
}

// ---------- attachment files (stored on the server's disk, not in the database) ----------
export async function uploadFile(id, blob) {
  const res = await fetch(`${API_URL}index.php?a=file_put&id=${encodeURIComponent(id)}`, {
    method: 'POST', headers: { Authorization: `Bearer ${session.token}`, 'Content-Type': blob.type || 'application/octet-stream' }, body: blob });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.error || `Server error ${res.status}`, res.status);
  return data;
}
// Old readable copies of files that are locked now: off the server's disk and out of Dropbox (js/lock.js).
export const dropFiles = ids => api('file_drop', { body: { ids } });
// A calendar subscription's .ics text, fetched by the server (see feeds.js).
export async function icalText(id) {
  const res = await fetch(`${API_URL}index.php?a=ical&id=${encodeURIComponent(id)}`, { headers: { Authorization: `Bearer ${session.token}` } });
  if (!res.ok) { const data = await res.json().catch(() => ({})); throw new ApiError(data.error || `Server error ${res.status}`, res.status); }
  return res.text();
}
export async function downloadFile(id) {
  const res = await fetch(`${API_URL}index.php?a=file&id=${encodeURIComponent(id)}`, { headers: { Authorization: `Bearer ${session.token}` } });
  if (!res.ok) throw new ApiError(`Server error ${res.status}`, res.status);
  return res.blob();
}

// ---------- auth ----------
const deviceLabel = () => (/iPhone|iPad/.test(navigator.userAgent) ? 'iPhone/iPad' : /Mac/.test(navigator.userAgent) ? 'Mac' : 'Browser');

export async function signIn(email, password) {
  const d = await api('login', { body: { email: email.trim(), password, label: deviceLabel() } });
  if (d.kids) {   // the kids' login: this device shows their page, not a Daybook (js/kids.js)
    localStorage.setItem('daybook-kids-key', d.token); location.replace('kids.html');
    return new Promise(() => {});
  }
  saveSession({ token: d.token, user: d.user });
  return d.user;
}

export async function signUp(email, password) {
  const d = await api('signup', { body: { email: email.trim(), password, label: deviceLabel(), invite: pendingInvite() || undefined } });
  saveSession({ token: d.token, user: d.user });
  return 'signed-in';
}

export async function signOut() {
  if (session) api('logout', { body: {} }).catch(() => {});
  saveSession(null);
  await S.reconcileDirect([]);
  shared = {}; localStorage.removeItem('daybook-shared'); setKidsList([]); setOther(null);
  await S.setMeta('syncCursor', null);
  await S.setMeta('syncUser', null);
  setStatus({ state: 'off', error: '' });
}

// ---------- sync ----------
// The server refuses a record over 1 MB (MAX_RECORD_BYTES in api/lib.php). Such a record stays on this
// device, still marked as not uploaded, and status.tooBig names it so the app can say so.
const MAX_RECORD = 990000, MAX_BATCH = 4e6;
const bytes = r => new Blob([JSON.stringify(r)]).size;
async function push() {
  let rejected = 0;
  const tooBig = S.list('note', n => n.body.length + (n.enc?.ct.length || 0) > MAX_RECORD / 4 && bytes(S.forUpload(n)) > MAX_RECORD);
  const skip = new Set(tooBig.map(n => n.id));
  setStatus({ tooBig: tooBig.map(n => n.title || 'New Note') });
  const dirty = S.dirtyRecords().filter(r => !skip.has(r.id))
    .sort((x, y) => TYPE_ORDER.indexOf(x.type) - TYPE_ORDER.indexOf(y.type));
  for (let i = 0; i < dirty.length;) {
    const batch = [];
    for (let size = 0; i < dirty.length && batch.length < 400; i++) {
      const r = S.forUpload(dirty[i]); size += bytes(r);
      if (batch.length && size > MAX_BATCH) break;
      batch.push(r);
    }
    const result = await api('push', { body: { records: batch } });
    const accepted = new Set(result.accepted || []);
    const clean = batch.filter(r => accepted.has(r.id) ||
      (!result.accepted && result.skipped === 0 && !r.directTo && !r._received));
    S.markClean(clean);
    rejected += batch.length - clean.length;
  }
  return rejected;
}

// Cache the capability so offline assignment still works after a successful sync.
export const supportsHandoffs = () => localStorage.getItem('daybook.handoffs') === '1';

async function pull() {
  let since = (await S.getMeta('syncCursor')) || 0;
  for (;;) {
    const account = session;
    const d = await api('pull', { query: `&since=${since}` });
    if (!session || account !== session) return;
    if (d.records.length) S.mergeMany(d.records);
    since = d.seq;
    await S.setMeta('syncCursor', since);
    if (!d.more) {
      localStorage.setItem('daybook.handoffs', Array.isArray(d.direct) ? '1' : '0');
      if (Array.isArray(d.direct)) await S.reconcileDirect(d.direct);
      break;
    }
  }
}

// Tell the server what went wrong (message only), so a sync problem can be looked into without screenshots.
let lastReport = 0;
function reportError(e) {
  if (Date.now() - lastReport < 10 * 60000) return; lastReport = Date.now();
  api('clienterr', { body: { msg: String(e && e.message || e).slice(0, 500), status: e && e.code || 0, where: 'sync', v: document.querySelector('.ver')?.textContent || '' } }).catch(() => {});
}
export function syncNow() {
  if (!configured() || !session) return Promise.resolve();
  if (running) { again = true; return running; }
  running = (async () => {
    setStatus({ state: 'syncing' });
    try {
      do {
        again = false;
        const rejected = await push();
        await pull();
        if (rejected) throw new Error(rejected + ' changes rejected. Check account emails and access.');
      } while (again);
      await refreshShared();
      setStatus({ state: 'ok', at: Date.now(), error: '' });
    } catch (e) {
      const offline = !navigator.onLine || e instanceof TypeError;
      setStatus({ state: offline ? 'offline' : 'error', error: offline ? '' : (session ? e.message : 'Signed out. Please sign in again.') });
      if (!offline && session) reportError(e);
    } finally { running = null; }
  })();
  return running;
}

// First sync on this device for this account: upload everything here.
export async function needsFirstSync() {
  return !!session && (await S.getMeta('syncUser')) !== session.user.id;
}
export async function firstSync({ removeSamples }) {
  if (removeSamples) S.removeSamples();
  S.markAllDirty();
  await S.setMeta('syncCursor', 0);
  await S.setMeta('syncUser', session.user.id);
  await syncNow();
}

function schedule(ms = 2500) { clearTimeout(timer); timer = setTimeout(syncNow, ms); }

export async function init() {
  try { session = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null'); } catch { session = null; }
  if (!session) {
    const saved = await S.getMeta('session').catch(() => null);
    if (saved && saved.token) { session = saved; localStorage.setItem(SESSION_KEY, JSON.stringify(saved)); }
  } else if (!(await S.getMeta('session').catch(() => null))) S.setMeta('session', session).catch(() => {});
  // Ask the browser not to clear Daybook's storage when space runs low.
  try { navigator.storage?.persist?.(); } catch {}
  if (!configured()) return;
  S.subscribe(() => { if (session && S.dirtyRecords().length) schedule(); });
  setInterval(() => { if (!document.hidden) syncNow(); }, 60_000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) syncNow(); });
  addEventListener('online', () => syncNow());
  if (session && !(await needsFirstSync())) syncNow();
}

// ---------- sharing ----------
// Invite links: #/join/<code> opens Daybook, keeps the code until the person is signed in, then joins.
export const pendingInvite = () => localStorage.getItem('daybook-invite') || '';
export const setPendingInvite = code => code ? localStorage.setItem('daybook-invite', code) : localStorage.removeItem('daybook-invite');
export async function inviteLink(projectId) {
  await syncNow();   // the project must be on the server first
  const { code } = await api('invite', { body: { project: projectId } });
  return location.origin + location.pathname + '#/join/' + code;
}
export async function join(code) {
  const d = await api('join', { body: { code } });
  setPendingInvite('');
  await syncNow();
  return d;
}

// Shared projects and their people ({projectId: [ownerEmail, ...members]}), kept for offline use.
let shared = {};
try { shared = JSON.parse(localStorage.getItem('daybook-shared') || '{}'); } catch {}
export const people = projectId => shared[projectId] || [];
export const isShared = projectId => !!projectId && people(projectId).length > 1;
// Display names people chose ("Mike"), by email: for @mentions, Waiting On and alerts.
let names = {};
try { names = JSON.parse(localStorage.getItem('daybook-names') || '{}'); } catch {}
export const nameFor = email => names[email] || '';
// The children on the kids' login ([{name, also}]), kept for offline use.
let kids = [];
try { kids = JSON.parse(localStorage.getItem('daybook-kids') || '[]'); } catch {}
export const kidsList = () => kids;
export function setKidsList(list) { kids = list || []; localStorage.setItem('daybook-kids', JSON.stringify(kids)); }
// What the other parent gave the kids (view only, never stored as records): { with: [names], tasks: [{id, title, kids, by, …}] }.
let other = null;
try { other = JSON.parse(localStorage.getItem('daybook-other-parent') || 'null'); } catch {}
export const otherParent = () => other || { with: [], tasks: [] };
function setOther(o) { other = o || null; if (other) localStorage.setItem('daybook-other-parent', JSON.stringify(other)); else localStorage.removeItem('daybook-other-parent'); }
export const kidsApi = body => api('kids', body ? { body } : {});
export const knownPeople = () => [...new Set(Object.values(shared).flat())];
export async function setName(name) {
  const r = await api('name', { body: { name } });
  const u = user(); if (u) { names = { ...names, [u.email]: r.name }; if (!r.name) delete names[u.email]; localStorage.setItem('daybook-names', JSON.stringify(names)); }
  setStatus({});
  return r.name;
}
async function refreshShared() {
  const res = await api('shared');
  if (JSON.stringify(res.kids || []) !== JSON.stringify(kids)) setKidsList(res.kids);
  if (JSON.stringify(res.otherParent || null) !== JSON.stringify(other)) { setOther(res.otherParent); setStatus({}); }
  const next = res.projects || {}, nextNames = res.names || {};
  if (JSON.stringify(next) !== JSON.stringify(shared) || JSON.stringify(nextNames) !== JSON.stringify(names)) {
    shared = next; localStorage.setItem('daybook-shared', JSON.stringify(shared));
    names = nextNames; localStorage.setItem('daybook-names', JSON.stringify(names));
    setStatus({});   // re-render
  }
}

export async function members(projectId) {
  return (await api('members', { query: `&project=${encodeURIComponent(projectId)}` })).members.map(email => ({ email }));
}
export async function share(projectId, email) {
  await syncNow();   // the project must be on the server first
  await api('share', { body: { project: projectId, email } });
  await refreshShared();
}
// Assistants and connectors (Settings > Connect an assistant). Every signed-in
// device, assistant token and Claude connector is one token on the server.
export const pushApi = (action, body) => api(action, body === undefined ? {} : { body });
export const peopleAdmin = (body = {}) => api('people', { body });
export const tokens = async () => (await api('tokens')).tokens;
export const newToken = async name => (await api('token', { body: { name } })).token;
export const revokeToken = async id => api('revoke', { body: { id } });

export async function unshare(projectId, email) {
  await api('unshare', { body: { project: projectId, email } });
  await refreshShared();
}

// ---------- daily server backups (api/backup.php) and Dropbox (api/dropbox.php) ----------
export const dropbox = (body) => api('dropbox', body ? { body } : {});
export const ai = (body) => api('ai', body ? { body } : {});  // your own AI key (api/ai.php)
// Ramble's record button: the recording goes to the server, which asks Whisper for the words.
export async function aiAudio(blob) {
  const res = await fetch(`${API_URL}index.php?a=ai_audio`, {
    method: 'POST', headers: { Authorization: `Bearer ${session.token}`, 'Content-Type': (blob.type || 'audio/webm').split(';')[0] }, body: blob });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.error || `Server error ${res.status}`, res.status);
  return data;
}
export const backups = () => api('backups');
export const backupNow = () => api('backup_now', { body: {} });
export async function backupText(name) {
  const res = await fetch(`${API_URL}index.php?a=backup&name=${encodeURIComponent(name)}`, { headers: { Authorization: `Bearer ${session.token}` } });
  if (!res.ok) throw new ApiError(`Server error ${res.status}`, res.status);
  return res.text();
}
