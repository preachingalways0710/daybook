// Daybook data layer.
//
// Every object (task, project, area, heading, tag, note, folder) is a "record" in one
// IndexedDB store. Records are built to sync later (step 2):
//   - ids are random UUIDs, so two devices never collide
//   - every field change stamps clock[field] with a timestamp, so a sync
//     server can merge two edited copies field by field (last writer wins
//     per field, not per record)
//   - deletes are tombstones (deleted: true) so a delete can sync too
//   - updatedAt lets a sync pull "everything changed since X"
// The same functions (create/update/remove/list) are what a Claude/MCP
// connector will call in step 3.

const DB_NAME = 'daybook';
const DB_VERSION = 1;

let db;
export let firstRun = false;   // true on the very first launch on this device (sample data was just added)
let deviceId;
let lastStamp = 0;
const records = new Map();
const listeners = new Set();

export function uuid() {
  return crypto.randomUUID ? crypto.randomUUID()
    : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
        const r = Math.random() * 16 | 0;
        return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16);
      });
}

// Monotonic timestamp: never goes backwards on this device, even if the
// clock does. Ties between devices are broken by deviceId during merge.
function stamp() {
  lastStamp = Math.max(Date.now(), lastStamp + 1);
  return lastStamp;
}

function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const d = req.result;
      if (!d.objectStoreNames.contains('records')) {
        const s = d.createObjectStore('records', { keyPath: 'id' });
        s.createIndex('type', 'type');
        s.createIndex('updatedAt', 'updatedAt');
      }
      if (!d.objectStoreNames.contains('meta')) d.createObjectStore('meta');
    };
    req.onsuccess = () => {
      const d = req.result;
      // iOS closes IndexedDB connections when the app sits in the background.
      // Forget the handle so the next read or write opens a fresh one.
      d.onclose = () => { if (db === d) db = null; };
      d.onversionchange = () => { d.close(); if (db === d) db = null; };
      resolve(d);
    };
    req.onerror = () => reject(req.error);
  });
}

// An object store in a fresh transaction. Reopens the database if the old
// connection was closed (Safari: "The database connection is closing").
let opening = null;
const reopen = () => (opening ||= openDB().then(d => { db = d; return d; }).finally(() => { opening = null; }));
async function tx(storeName, mode = 'readonly') {
  if (!db) await reopen();
  try { return db.transaction(storeName, mode).objectStore(storeName); }
  catch (e) {
    if (e.name !== 'InvalidStateError') throw e;
    db = null; await reopen();
    return db.transaction(storeName, mode).objectStore(storeName);
  }
}

function reqP(req) {
  return new Promise((res, rej) => { req.onsuccess = () => res(req.result); req.onerror = () => rej(req.error); });
}

async function getMeta(key) { return reqP((await tx('meta')).get(key)); }
async function setMeta(key, val) { return reqP((await tx('meta', 'readwrite')).put(val, key)); }
export async function delMeta(key) { return reqP((await tx('meta', 'readwrite')).delete(key)); }

// Other windows of Daybook on this device (an entry in its own window) see each change at once.
const peers = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('daybook-store') : null;
peers?.unref?.();   // Node (tests): don't keep the process alive
let fromPeer = false;
async function persist(rec) {
  if (peers && !fromPeer) try { peers.postMessage(rec); } catch {}
  return reqP((await tx('records', 'readwrite')).put(rec));
}

// Listeners get the ids of the records that changed, or nothing when it could be any of them.
function emit(ids) { listeners.forEach(fn => fn(ids)); }

// Typing in one window holds back redraws in the others: windows opened from each other share one
// thread, so a big redraw there would freeze the typing here.
const TYPING_PAUSE = 1500;
let peerTypedAt = -Infinity, saidAt = -Infinity;
export function sayTyping() {
  const now = Date.now(); if (!peers || now - saidAt < 300) return;
  saidAt = now; try { peers.postMessage({ typing: true }); } catch {}
}
// How long (ms) until typing in another window counts as paused; 0 when nobody is typing there.
export const peerTypingFor = () => Math.max(0, peerTypedAt + TYPING_PAUSE - Date.now());

export async function init() {
  await reopen();
  deviceId = await getMeta('deviceId');
  if (!deviceId) { deviceId = uuid(); await setMeta('deviceId', deviceId); }
  const all = await reqP((await tx('records')).getAll());
  for (const r of all) { records.set(r.id, r); lastStamp = Math.max(lastStamp, r.updatedAt || 0); }
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  if (!(await getMeta('seeded'))) { await seed(); await setMeta('seeded', true); firstRun = true; }
  undoStack.length = 0;
}

export function subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); }

const DEFAULTS = {
  task: {
    title: '', notes: '',
    when: null,          // null | 'YYYY-MM-DD' | 'someday'
    nextAt: null,        // when it was put on the Next list (ms); only counts while `when` is empty
    deadline: null,      // null | 'YYYY-MM-DD'
    projectId: null, headingId: null, areaId: null,
    tagIds: [],
    checklist: [],       // [{id, title, done}]
    waitingOn: null,     // null | {who, since: 'YYYY-MM-DD'}
    assignee: null,      // email of the person doing it (shared projects)
    focusMin: 0,         // minutes of focus logged before v1.67 (now `time` records, see js/time.js)
    repeat: null,        // null | {every, unit: day|weekday|week|month|year, dow?, dom?, after?}
    nextId: null,        // the next repeat, once this one is done
    evening: false,      // This Evening (in Today)
    quad: null,          // Eisenhower matrix box 1-4 (matrix.js), quadOrder = order inside it
    goalId: null,        // linked yearly goal (goals.js)
    status: 'open',      // 'open' | 'done' | 'canceled'
    completedAt: null,
    order: 0,
  },
  project: { title: '', notes: '', areaId: null, when: null, deadline: null, tagIds: [], status: 'open', completedAt: null, order: 0, color: '#2f6fe4' },
  area: { title: '', order: 0, color: null },
  heading: { title: '', projectId: null, order: 0 },
  tag: { title: '', order: 0 },
  // Markdown note, filed under a project or area (or neither), optionally linked to a to-do.
  // Locked: enc holds the sealed title and body (js/lock.js), and title/body only say "Locked note".
  note: { title: '', body: '', folderId: null, projectId: null, areaId: null, taskId: null, pinned: false, enc: null, order: 0 },
  // The key for locked notes, wrapped with the person's password (js/lockbox.js). Never deleted: without it the notes can't be opened.
  lock: { wrap: null, hint: '', order: 0 },
  folder: { title: '', order: 0 },
  // Shared projects: a comment on a to-do, and an activity entry ("who changed what").
  comment: { taskId: null, projectId: null, body: '', author: '', order: 0 },
  activity: { taskId: null, projectId: null, text: '', by: '', order: 0 },
  // A photo or file on a to-do. The file itself is kept on the device (IndexedDB) and on the server's disk (api file_put), not in the record. projectId follows the to-do so shared projects get it.
  // On a note (noteId), taskId holds the note's id too: app versions before 1.57 delete attachments whose taskId leads nowhere.
  attachment: { taskId: null, entryId: null, prayerId: null, noteId: null, projectId: null, name: '', mime: '', size: 0, stored: false, order: 0 },
  // A calendar subscription (Google / Apple / .ics address), shown in Calendar. Private to its owner.
  feed: { title: '', url: '', color: '#8e8e93', order: 0 },
  // kind: week (Weekly Big 3) | year (a yearly goal) | review (a weekly/quarterly/year preview); see goals.js
  goal: { kind: 'week', title: '', week: '', done: false, goalId: null, order: 0 },
  // Journal entry (Journal add-on). Private to its owner. Photos are attachments with entryId. template: true = the daily template.
  // Prayer add-on: a list (category) and a subject in it. every: rotate | daily | weekday (dow) | monthly (dom).
  // One session of work (js/time.js): minutes on a day, on a to-do and/or a project. startedAt is empty when added by hand.
  time: { taskId: null, projectId: null, date: '', min: 0, startedAt: null, by: '', order: 0 },
  prayerlist: { title: '', icon: '', perDay: 1, pick: 'turn', always: false, inbox: false, hidden: false, order: 0 },
  prayer: { listId: null, title: '', notes: '', points: [], phone: '', email: '', icon: '', on: null, history: [], every: 'rotate', dow: 0, dom: 1, dows: [], doms: [], dates: [], priority: 0, added: null, contacted: null, lastPrayed: null, count: 0, answered: false, answeredAt: null, answer: '', archived: false, order: 0 },
  entry: { title: '', body: '', date: '', time: '', starred: false, tags: [], place: '', lat: null, lng: null, weather: null, madeTodos: [], goalTasks: [], template: false, order: 0 },
};

export const defaultsOf = type => structuredClone(DEFAULTS[type]);
// `at`: the time the new record counts as written. A copy another device made and changed since then wins over it.
export function create(type, fields = {}, at = 0) {
  const t = at || stamp();
  if (type === 'task' && fields.when && fields.nextAt) fields = { ...fields, nextAt: null };
  const rec = { ...structuredClone(DEFAULTS[type]), ...fields, id: fields.id || uuid(), type, createdAt: t, updatedAt: t, deviceId, deleted: false, clock: {} };
  if (rec.order === 0) rec.order = t;
  for (const k of Object.keys({ ...DEFAULTS[type], ...fields })) if (k !== 'id') rec.clock[k] = t;
  rec._dirty = true;
  records.set(rec.id, rec);
  persist(rec);
  track(rec.id, null, true, null);
  hooks.forEach(fn => fn(rec, Object.keys(fields), true));
  emit([rec.id]);
  return rec;
}

// Called after each local create/update: fn(record, changedKeys, isNew).
const hooks = [];
export function onLocalChange(fn) { hooks.push(fn); }

export function update(id, patch) {
  const rec = records.get(id);
  if (!rec) return null;
  if (rec._received) patch = Object.fromEntries(Object.entries(patch).filter(([k]) =>
    ['title', 'notes', 'checklist', 'when', 'deadline', 'status', 'completedAt'].includes(k)));
  // Setting or clearing the date takes a to-do off Next, unless the change says otherwise.
  if (rec.type === 'task' && 'when' in patch && !('nextAt' in patch) && rec.nextAt) patch = { ...patch, nextAt: null };
  const t = stamp();
  const keys = [], prev = {};
  for (const [k, v] of Object.entries(patch)) {
    if (JSON.stringify(rec[k]) === JSON.stringify(v)) continue;
    prev[k] = structuredClone(rec[k] ?? null);
    rec[k] = v; rec.clock[k] = t; keys.push(k);
  }
  if (!keys.length) return rec;
  track(id, prev, false, keys.join(','));
  rec.updatedAt = t; rec.deviceId = deviceId; rec._dirty = true;
  persist(rec);
  hooks.forEach(fn => fn(rec, keys, false));
  emit([id]);
  return rec;
}

export function remove(id) {
  const rec = records.get(id);
  if (!rec) return;
  // Removing a project/area/heading also removes or detaches what is in it.
  if (rec.type === 'project') {
    for (const r of records.values()) {
      if (r.deleted) continue;
      if (r.projectId === id && (r.type === 'task' || r.type === 'heading' || r.type === 'time')) remove(r.id);
      // notes are kept: they move up to the project's area (or Unfiled)
      if (r.projectId === id && r.type === 'note') update(r.id, { projectId: null, areaId: rec.areaId || null });
    }
  }
  if (rec.type === 'area') {
    for (const r of records.values()) if (!r.deleted && r.areaId === id) update(r.id, { areaId: null });
  }
  if (rec.type === 'heading') {
    for (const r of records.values()) if (!r.deleted && r.headingId === id) update(r.id, { headingId: null });
  }
  if (rec.type === 'folder') {
    for (const r of records.values()) if (!r.deleted && r.folderId === id) update(r.id, { folderId: null });
  }
  if (rec.type === 'tag') {
    for (const r of records.values()) if (!r.deleted && r.tagIds && r.tagIds.includes(id)) update(r.id, { tagIds: r.tagIds.filter(x => x !== id) });
  }
  update(id, { deleted: true });
}

// ---------- undo / redo (⌘Z, ⇧⌘Z, and the Undo button in toasts) ----------
// Local changes made in the same moment form one step. Repeated edits of the
// same fields on one record within 1.5 s (typing a title) also form one step.
// Changes from other devices are never undone.
const undoStack = [], redoStack = [];
let step = null, replaying = false;
function track(id, prev, isNew, sig) {
  if (replaying) return;
  const now = Date.now(), last = undoStack[undoStack.length - 1];
  if (!step && last && sig && last.sig === id + ':' + sig && now - last.at < 1500) { last.at = now; return; }
  if (!step) {
    step = { items: [], at: now, sig: null };
    undoStack.push(step); if (undoStack.length > 200) undoStack.shift();
    redoStack.length = 0;
    setTimeout(() => { step = null; }, 0);
  }
  step.items.push({ id, prev: isNew ? { deleted: false } : prev, isNew });
  step.sig = step.items.length === 1 && sig ? id + ':' + sig : null;
  step.at = now;
}
function replay(s) {
  const inverse = { items: [], at: 0, sig: null };
  replaying = true;
  try {
    for (const it of [...s.items].reverse()) {
      const rec = records.get(it.id); if (!rec) continue;
      const patch = it.isNew && !rec.deleted ? { deleted: true } : it.prev;
      inverse.items.push({ id: it.id, prev: Object.fromEntries(Object.keys(patch).map(k => [k, structuredClone(rec[k] ?? null)])), isNew: false });
      update(it.id, patch);
    }
  } finally { replaying = false; }
  return inverse;
}
// Undo must never bring back what a note said before it was locked: drop these records from the history.
export function forgetUndo(ids) {
  const gone = new Set(ids);
  for (const stack of [undoStack, redoStack]) {
    for (const s of stack) { s.items = s.items.filter(it => !gone.has(it.id)); s.sig = null; }
    stack.splice(0, stack.length, ...stack.filter(s => s.items.length));
  }
  step = null;
}
// Changes that only follow from another change (a to-do keeping up with its journal line) are not undo steps of their own.
export function quietly(fn) { const was = replaying; replaying = true; try { return fn(); } finally { replaying = was; } }
export function canUndo() { return undoStack.length > 0; }
export function canRedo() { return redoStack.length > 0; }
export function undo() { const s = undoStack.pop(); if (!s) return false; step = null; redoStack.push(replay(s)); return true; }
export function redo() { const s = redoStack.pop(); if (!s) return false; step = null; undoStack.push(replay(s)); return true; }

// The earliest due date among a to-do's open checklist steps (checklist[].due), or null.
export function stepDue(t) {
  let d = null;
  for (const c of t.checklist || []) if (!c.done && c.due && (!d || c.due < d)) d = c.due;
  return d;
}
// When a to-do is due: the earlier of its own deadline and its first open step's due date.
export function dueOf(t) {
  const s = stepDue(t);
  return t.deadline && s ? (t.deadline < s ? t.deadline : s) : t.deadline || s;
}

// Where a to-do lives: in one project, or one area, or neither (Inbox / loose), never two at once.
// Any move takes it out of its heading. Returns the patch; moveTask applies it.
export function taskHome(kind, id) {
  return { projectId: kind === 'project' ? id : null, areaId: kind === 'area' ? id : null, headingId: null };
}
export function moveTask(taskId, kind, id) { update(taskId, taskHome(kind, id)); }

// The Next list: needs doing, just not today. No date; project, tags and deadline stay.
export const isNext = t => !!t.nextAt && !t.when;
export const toNext = () => ({ when: null, evening: false, nextAt: Date.now() });

export const peek = id => records.get(id);   // deleted ones too
export const wasDeleted = id => !!records.get(id)?.deleted;
export function get(id) { const r = records.get(id); return r && !r.deleted ? r : null; }

export function list(type, filter) {
  const out = [];
  for (const r of records.values()) if (r.type === type && !r.deleted && (!filter || filter(r))) out.push(r);
  return out.sort((a, b) => a.order - b.order);
}

export function tagByName(name, createIfMissing = true) {
  const n = name.trim().toLowerCase();
  const found = list('tag').find(t => t.title.toLowerCase() === n);
  if (found || !createIfMissing) return found;
  return create('tag', { title: name.trim() });
}

// Merge a record that came from another device or the sync server.
// Field-level last-writer-wins using the per-field clocks; ties go to the
// higher deviceId (the server's push_records uses the same rule).
// `_dirty` is a local-only flag: "changed here, not uploaded yet".
function mergeOne(remote, markDirty) {
  const changed = mergeFields(remote, markDirty), r = records.get(remote.id);
  // A file replaced by a locked copy (js/lock.js): its readable contents leave this device too.
  if (changed && r.type === 'attachment' && r.deleted && r.gone) delMeta('file:' + r.id).catch(() => {});
  return changed;
}
// Attachments replaced by a new copy, whose old file is still on the server.
export const goneFiles = () => [...records.values()].filter(r => r.type === 'attachment' && r.deleted && r.gone && !r.dropped);
function mergeFields(remote, markDirty) {
  remote = { ...remote }; delete remote._dirty;
  const local = records.get(remote.id);
  if (!local || !!local._received !== !!remote._received) {
    if (!remote.clock) remote.clock = {};
    if (markDirty) remote._dirty = true;
    records.set(remote.id, remote); persist(remote);
    lastStamp = Math.max(lastStamp, remote.updatedAt || 0);
    return true;
  }
  let changed = false;
  for (const [k, rt] of Object.entries(remote.clock || {})) {
    const lt = local.clock[k] || 0;
    if (rt > lt || (rt === lt && remote.deviceId > local.deviceId)) {
      local[k] = remote[k]; local.clock[k] = rt; changed = true;
    }
  }
  if (changed) {
    local.updatedAt = Math.max(local.updatedAt || 0, remote.updatedAt || 0);
    lastStamp = Math.max(lastStamp, remote.updatedAt || 0);
    if (markDirty) local._dirty = true;
    persist(local);
  }
  return changed;
}
export function mergeRemote(remote, markDirty = false) { if (mergeOne(remote, markDirty)) emit([remote.id]); }
if (peers) peers.onmessage = ev => {
  const r = ev.data; if (r?.typing) { peerTypedAt = Date.now(); return; }
  if (!r || !r.id || !r.type) return;
  fromPeer = true;
  let changed = false;
  try { changed = mergeOne(r, !!r._dirty); } finally { fromPeer = false; }
  if (changed) emit([r.id]);
};
export async function reconcileDirect(snapshot) {
  const ids = new Set(snapshot.map(t => t.id));
  for (const t of records.values()) {
    if (!t._received || ids.has(t.id)) continue;
    records.delete(t.id);
    forgetUndo([t.id]);
    await reqP((await tx('records', 'readwrite')).delete(t.id));
    emit();
  }
  mergeMany(snapshot);
}

export function mergeMany(list, markDirty = false) {
  const ids = [];
  for (const r of list) if (mergeOne(r, markDirty)) ids.push(r.id);
  if (ids.length) emit(ids);
  return ids.length > 0;
}

// ---------- sync helpers (used by sync.js) ----------
export function dirtyRecords() { return [...records.values()].filter(r => r._dirty); }
export function forUpload(r) { const c = structuredClone(r); delete c._dirty; return c; }
// Clear the flag only if the record has not changed again since it was sent.
export function markClean(sent) {
  for (const s of sent) {
    const r = records.get(s.id);
    if (r && r._dirty && r.updatedAt === s.updatedAt) { r._dirty = false; persist(r); }
  }
}
export function markAllDirty() { for (const r of records.values()) if (!r._dirty) { r._dirty = true; persist(r); } }
export function count() { let n = 0; for (const r of records.values()) if (!r.deleted) n++; return n; }
export { getMeta, setMeta };

export function changedSince(ts) {
  return [...records.values()].filter(r => r.updatedAt > ts);
}

export function exportAll() {
  return { app: 'daybook', version: 1, exportedAt: new Date().toISOString(), records: [...records.values()].map(forUpload) };
}

export async function importAll(data) {
  if (!data || data.app !== 'daybook' || !Array.isArray(data.records)) throw new Error('Not a Daybook backup file');
  for (const [id, url] of Object.entries(data.files || {})) await setMeta('file:' + id, await (await fetch(url)).blob());   // attachment files, as data: URLs
  mergeMany(data.records, true);   // imported items count as local changes, so they upload
  if (data.removeSamples) removeSamples();
}

// Notes brought in from another app carry importId, importName and importAt (their updatedAt on arrival),
// so one import can be taken out again without touching anything else.
export function imports() {
  const by = new Map();
  for (const n of list('note', n => n.importId)) {
    const g = by.get(n.importId) || { id: n.importId, name: n.importName || 'Import', notes: 0, edited: 0 };
    g.notes++; if (n.updatedAt !== n.importAt) g.edited++;
    by.set(n.importId, g);
  }
  return [...by.values()];
}
export function removeImport(importId) {
  const gone = new Set(list('note', n => n.importId === importId).map(n => n.id));
  for (const id of gone) remove(id);
  for (const a of list('attachment', a => gone.has(a.noteId))) remove(a.id);
  for (const f of list('folder', f => f.importId === importId)) if (!list('note', n => n.folderId === f.id).length) remove(f.id);
  return gone.size;
}

// The first-run sample data (see seed() below). Imported records use
// name-based (v5) UUIDs, so only this device's random (v4) sample records match.
// Titles from older versions stay here so those devices are still cleaned.
const SAMPLES = {
  area: ['Ministry', 'Home'],
  tag: ['Sermon', 'Errand', 'Phone'],
  project: ['Welcome to Daybook', 'Sermon series: John', 'Christmas at home', 'Plan a family trip'],
  task: ['Outline John 3', 'Pick up printer ink', 'Hear back about the van repair quote', 'Call the dentist about a checkup'],
};
export function removeSamples() {
  for (const r of [...records.values()]) {
    if (r.deleted || r.id[14] === '5') continue;
    if ((SAMPLES[r.type] || []).includes(r.title)) remove(r.id);
  }
}

// ---------- dates ----------
export function iso(d) {
  const y = d.getFullYear(), m = String(d.getMonth() + 1).padStart(2, '0'), day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
// An order that puts a new to-do above every open one (new to-dos go to the top).
export const topOrder = () => list('task', t => t.status === 'open').reduce((m, t) => Math.min(m, t.order || 0), Date.now()) - 1000;
export function today() { return iso(new Date()); }
export const isoDay = ms => iso(new Date(ms || Date.now()));
export function addDays(isoStr, n) { const d = new Date(isoStr + 'T12:00:00'); d.setDate(d.getDate() + n); return iso(d); }

// ---------- first-run sample data ----------
async function seed() {
  const home = create('area', { title: 'Home' });
  const errand = create('tag', { title: 'Errand' });
  const phone = create('tag', { title: 'Phone' });
  const p = create('project', { title: 'Welcome to Daybook', areaId: null, notes: 'A few sample tasks to show how things work. Delete this project when you are ready.' });
  const h1 = create('heading', { title: 'Try these', projectId: p.id });
  create('task', { title: 'Tap a task to open it', projectId: p.id, headingId: h1.id, notes: 'Add notes, a date, a deadline, tags, a checklist, or mark it as waiting on someone.' });
  create('task', { title: 'Check this one off', projectId: p.id, headingId: h1.id, when: today() });
  create('task', { title: 'Add the app to your Home Screen', projectId: p.id, headingId: h1.id, notes: 'iPhone: open in Safari, tap Share, then "Add to Home Screen".\nMac: in Safari, File > Add to Dock. In Chrome, the install icon in the address bar.' });
  create('task', { title: 'Back up your tasks now and then', projectId: p.id, notes: 'Settings > Export backup saves a file. Turn on sync in Settings to keep your devices in step.' });
  create('project', { title: 'Plan a family trip', areaId: home.id });
  create('task', { title: 'Call the dentist about a checkup', when: today(), tagIds: [phone.id] });
  create('task', { title: 'Pick up printer ink', tagIds: [errand.id] });
  create('task', { title: 'Hear back about the van repair quote', waitingOn: { who: 'Mechanic', since: addDays(today(), -3) } });
}
