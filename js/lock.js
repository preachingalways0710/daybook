// Locked notes (like Apple Notes): the password, locking and opening notes, and importing notes already locked.
//
// A locked note keeps its title and text in `enc`, sealed by js/lockbox.js; its record only says "Locked note".
// Its photos and files are new attachment records, sealed the same way. So sync, the server, backups and the
// Claude connector only ever hold sealed text. What has been opened lives in this module's memory and goes away
// when the notes are closed, after a few minutes away, or when Daybook is closed.
import * as S from './store.js';
import * as B from './lockbox.js';
import { registerActions } from './actions.js';

export const LOCKED_TITLE = 'Locked note', LOCKED_FILE = 'Locked file';
const MAX_SEALED = 900000;       // a record over 1 MB does not sync
const AWAY = matchMediaSafe('(any-pointer: coarse)') ? 3 : 8, IDLE = 8;   // minutes, as in Apple Notes
function matchMediaSafe(q) { return typeof matchMedia === 'function' && matchMedia(q).matches; }

let c = {};                      // helpers from app.js: ask, toast, render (redraw now), refresh (redraw unless typing), fileBlob, uploadSoon, flushEditor, dropUrls, feat, I, esc
const keys = new Map();          // lock id -> key, while open
const notes = new Map();         // note id -> { iv, title, body, key, lockId, dirty, saving }
const files = new Map();         // attachment id -> { iv, name, mime, size }

// ---------- what the screens ask ----------
const locks = () => S.list('lock').sort((a, b) => b.createdAt - a.createdAt);
const current = () => locks()[0] || null;   // new notes are locked with the newest password
export const isOpen = () => keys.size > 0;
export const isShut = n => !!n?.enc && !notes.has(n.id);
// The note as it may be shown now: its real title and text while open, else a neutral label.
export function see(n) {
  if (!n.enc) return n;
  const o = notes.get(n.id);
  return o ? { ...n, title: o.title, body: o.body } : { ...n, title: LOCKED_TITLE, body: '' };
}
export const seeFile = a => !a?.enc ? a : { ...a, name: LOCKED_FILE, mime: 'application/octet-stream', ...files.get(a.id) };
// A file's contents as stored on this device, made readable (null while locked).
export async function readable(id, blob) {
  const a = S.get(id);
  if (!a?.enc || !blob) return blob;
  const key = keys.get(a.enc.lock); if (!key) return null;
  try {
    const f = await B.unseal(key, 'attachment:' + id, a.enc);
    const out = await B.unsealFile(key, 'attachment:' + id, blob, f.mime);
    return keys.has(a.enc.lock) ? out : null;   // closed meanwhile
  } catch { return null; }
}

// ---------- opening and closing ----------
let sweeping = false, again = false;
// Open every note and file the keys in memory fit: after unlocking, and when sync brings new or changed ones.
async function sweep() {
  if (!keys.size) return;
  if (sweeping) { again = true; return; }
  sweeping = true;
  let news = false;
  try {
    do {
      again = false;
      for (const a of S.list('attachment', a => a.enc && files.get(a.id)?.iv !== a.enc.iv)) {
        const key = keys.get(a.enc.lock); if (!key) continue;
        try { const f = await B.unseal(key, 'attachment:' + a.id, a.enc); if (keys.has(a.enc.lock)) files.set(a.id, { ...f, iv: a.enc.iv }); } catch {}
      }
      for (const n of S.list('note', n => n.enc && (stray(n) || notes.get(n.id)?.iv !== n.enc.iv))) {
        const sealed = n.enc, key = keys.get(sealed.lock), had = notes.get(n.id);
        if (!key || had?.dirty || had?.saving) continue;
        let v; try { v = await B.unseal(key, 'note:' + n.id, sealed); } catch { continue; }
        if (!keys.has(sealed.lock)) return;
        if (n.enc !== sealed || notes.get(n.id)?.dirty) { again = true; continue; }
        notes.set(n.id, { iv: sealed.iv, title: v.title, body: v.body, key, lockId: sealed.lock });
        news = true;
        if (stray(n)) foldStray(n);
      }
    } while (again);
  } finally { sweeping = false; }
  if (news) c.refresh();
}
// Readable text on a locked note: another device changed it before it knew about the lock. Seal it, below the note's own text.
const stray = n => n.title !== LOCKED_TITLE || !!n.body;
function foldStray(n) {
  const o = notes.get(n.id), extra = [n.title !== LOCKED_TITLE ? n.title : '', n.body].filter(Boolean).join('\n');
  S.update(n.id, { title: LOCKED_TITLE, body: '' }); S.forgetUndo([n.id]);
  if (extra && !o.body.includes(extra)) save(n.id, { title: o.title, body: (o.body ? o.body + '\n\n' : '') + extra });
}

// Typing in an open locked note. Returns false if it is closed.
export function save(id, { title, body }) {
  const o = notes.get(id); if (!o) return false;
  if (o.title === title && o.body === body) return true;
  o.title = title; o.body = body; o.dirty = true;
  if (!o.saving) o.saving = pump(id, o).finally(() => { o.saving = null; });
  return true;
}
let warned = false;
async function pump(id, o) {   // keeps its own hold on the key, so closing the notes never loses the last words
  while (o.dirty) {
    o.dirty = false;
    const sealed = await B.seal(o.key, o.lockId, 'note:' + id, { title: o.title, body: o.body });
    if (!S.get(id)?.enc) return;
    o.iv = sealed.iv;
    S.update(id, { enc: sealed });
    if (sealed.ct.length > MAX_SEALED && !warned) { warned = true; c.toast('This note is too big to sync. Move part of it to another note.'); }
  }
}

export function shut() {
  if (!keys.size) return;
  c.flushEditor?.();
  c.dropUrls?.([...files.keys()]);
  keys.clear(); notes.clear(); files.clear();
  clearTimeout(idleTimer); idleTimer = null;
  c.render?.();
}

const userField = '<input type="text" name="username" autocomplete="username" value="Locked notes" hidden>';   // keeps it apart from the sign-in password in a password manager
// Asks for the password until it fits (or the person cancels). lockId: the lock that must open.
async function unlock(lockId = current()?.id) {
  if (!lockId) return false;
  if (keys.has(lockId)) return true;
  let msg = '';
  for (let tries = 0; ; tries++) {
    const hint = S.get(lockId)?.hint;
    const r = await c.ask({ title: 'Enter your notes password', ok: 'Open',
      fields: [{ type: 'password', name: 'pass', placeholder: 'Password', auto: 'current-password' }],
      extra: `${userField}${msg ? `<p class="lock-err" role="alert">${msg}</p>` : '<p class="muted">This opens all your locked notes until you close them.</p>'}${tries && hint ? `<p class="muted">Hint: ${c.esc(hint)}</p>` : ''}` });
    if (!r) return false;
    let any = false;
    for (const l of locks()) {
      if (keys.has(l.id) || !l.wrap) continue;
      const k = await B.openLock(l.wrap, l.id, r.pass);
      if (k) { keys.set(l.id, k); any = true; }
    }
    if (any) { touched(); await sweep(); c.render(); }
    if (keys.has(lockId)) return true;
    msg = any ? 'That password opened other notes. This one was locked with a different password.' : 'That password doesn’t match. Try again.';
  }
}

const WARN = '<p class="lock-warn"><b>Nobody can recover this password.</b> If you forget it, the notes locked with it can’t be opened again, by you, by Daybook or by Claude. Write it down somewhere safe.</p>';
async function newPassword(title, intro) {
  let msg = '', hint = '';
  for (;;) {
    const r = await c.ask({ title, ok: 'Set password',
      extra: `${userField}<p class="muted">${intro}</p>${WARN}${msg ? `<p class="lock-err" role="alert">${msg}</p>` : ''}`,
      fields: [{ type: 'password', name: 'pass', placeholder: 'New password (8 or more characters)', auto: 'new-password' },
        { type: 'password', name: 'pass2', placeholder: 'Same password again', auto: 'new-password' },
        { name: 'hint', placeholder: 'Hint (optional, not secret)', value: hint }] });
    if (!r) return null;
    hint = r.hint.trim(); msg = B.passwordProblem(r.pass, r.pass2, hint);
    if (!msg) return { pass: r.pass, hint };
  }
}
const INTRO = 'One password for all your locked notes. Use a different one from your Daybook sign-in.';
async function setUp(title = 'Set a notes password', intro = INTRO) {
  const p = await newPassword(title, intro); if (!p) return false;
  const id = crypto.randomUUID(), { wrap, key } = await B.makeLock(id, p.pass);
  S.create('lock', { id, wrap, hint: p.hint }); S.forgetUndo([id]);
  keys.set(id, key); touched();
  return true;
}
// Ready to lock things: a password exists and is open. Returns the lock's id, or null if the person backed out.
async function ready() {
  if (!(current() ? await unlock() : await setUp())) return null;
  return current().id;
}

// ---------- locking a note, and removing the lock ----------
const DATA_IMG = /!\[[^\]]*\]\((data:image\/(?:png|jpe?g|gif|webp);base64,[A-Za-z0-9+/=]+)\)/g;
// Everything a locked note needs, sealed and ready to store: { enc, atts: [{ id, enc, size, blob }] }.
// atts: its files as { id, newId, name, mime, blob }. Photos kept inside older notes become files too.
async function sealNote(lockId, id, title, body, atts) {
  const key = keys.get(lockId); if (!key) throw new Error('The notes were closed. Try again.');
  atts = [...atts];
  for (const m of body.matchAll(DATA_IMG)) {
    const blob = await (await fetch(m[1])).blob();
    atts.push({ url: m[1], newId: crypto.randomUUID(), name: 'photo.' + (blob.type.split('/')[1] || 'jpg').replace('jpeg', 'jpg'), mime: blob.type, blob });
  }
  for (const a of atts) body = body.replaceAll(a.url ? `(${a.url})` : `(att:${a.id})`, `(att:${a.newId})`);
  const out = [];
  for (const a of atts) {
    const tag = 'attachment:' + a.newId, blob = await B.sealFile(key, tag, a.blob);
    out.push({ id: a.newId, blob, size: blob.size, enc: await B.seal(key, lockId, tag, { name: a.name, mime: a.mime, size: a.blob.size }) });
  }
  const enc = await B.seal(key, lockId, 'note:' + id, { title, body });
  return { enc, atts: out, title, body, tooBig: enc.ct.length > MAX_SEALED };
}
const sealedFields = (noteId, a) => ({ noteId, taskId: noteId, name: LOCKED_FILE, mime: 'application/octet-stream', size: a.size, stored: false, enc: a.enc });

// The note's files with their contents, or null if one can't be had right now.
async function filesOf(noteId) {
  const out = [];
  for (const a of S.list('attachment', a => a.noteId === noteId)) {
    const blob = await c.fileBlob(a.id), v = seeFile(a);
    if (!blob) { c.toast('One of this note’s files isn’t on this device yet. Go online and try again.'); return null; }
    out.push({ id: a.id, newId: crypto.randomUUID(), name: v.name, mime: v.mime, blob });
  }
  return out;
}
// The old copies go: from this device now, from other devices when they sync, and from the server once the new ones are there.
function dropFiles(old) {
  for (const a of old) { S.update(a.id, { deleted: true, gone: true, goneTo: a.newId, name: '' }); S.delMeta('file:' + a.id); }
  c.dropUrls(old.map(a => a.id));
}

async function lockNote(id) {
  const first = !current();
  if (!(await c.ask({ title: 'Lock this note?', ok: 'Lock note', extra: lockFacts() }))) return;
  const lockId = await ready(); if (!lockId) return;
  for (let i = 0; i < 3; i++) {
    c.flushEditor();
    const n = S.get(id); if (!n || n.enc) return;
    const { title, body } = n, old = await filesOf(id); if (!old) return;
    const s = await sealNote(lockId, id, title, body, old);
    if (s.tooBig) { c.toast('This note is too long to lock. Split it into shorter notes first.'); return; }
    for (const a of s.atts) await S.setMeta('file:' + a.id, a.blob);
    c.flushEditor();
    if (n.title !== title || n.body !== body) { for (const a of s.atts) S.delMeta('file:' + a.id); continue; }   // typed meanwhile
    // From here to the end nothing waits, so the editor can't save the old text back.
    notes.set(id, { iv: s.enc.iv, title: s.title, body: s.body, key: keys.get(lockId), lockId });
    for (const a of s.atts) S.create('attachment', { id: a.id, ...sealedFields(id, a) });
    S.update(id, { title: LOCKED_TITLE, body: '', enc: s.enc });
    dropFiles(old);
    S.forgetUndo([id, ...old.map(a => a.id), ...s.atts.map(a => a.id)]);
    c.render(); sweep(); c.uploadSoon();
    c.toast(first ? 'Password set and note locked' : 'Note locked');
    return;
  }
}
function lockFacts() {
  return `<p class="muted">Its title, text, photos and files are scrambled on this device before they sync. Claude, search and backups can’t read them.</p>
    ${c.signedIn() ? '<p class="muted">Backups made before now still hold the readable note: up to 14 days on your server, and up to a year in Dropbox if you use it.</p>' : ''}`;
}

async function removeLock(id) {
  const n = S.get(id); if (!n?.enc || !(await unlock(n.enc.lock))) return;
  if (!(await c.ask({ title: 'Remove the lock?', ok: 'Remove lock', extra: '<p class="muted">The note becomes an ordinary note again. It syncs, backs up and can be read by Claude.</p>' }))) return;
  c.flushEditor();
  const o = notes.get(id); if (!o) return;
  await o.saving;
  const sealed = n.enc, old = await filesOf(id); if (!old) return;
  const v = await B.unseal(o.key, 'note:' + id, sealed);   // from the record itself: sync may have just brought a newer text
  for (const a of old) await S.setMeta('file:' + a.newId, a.blob);
  c.flushEditor();
  if (n.enc !== sealed || o.dirty) { for (const a of old) S.delMeta('file:' + a.newId); c.toast('The note just changed. Try again.'); return; }
  let body = v.body;
  for (const a of old) {
    body = body.replaceAll(`(att:${a.id})`, `(att:${a.newId})`);
    S.create('attachment', { id: a.newId, noteId: id, taskId: id, name: a.name, mime: a.mime, size: a.blob.size, stored: false });
  }
  notes.delete(id);
  S.update(id, { title: v.title, body, enc: null });
  dropFiles(old);
  S.forgetUndo([id, ...old.flatMap(a => [a.id, a.newId])]);
  c.render(); c.uploadSoon(); c.toast('Lock removed');
}

// A photo or file added to an open locked note. Returns { id, name, mime } for the editor, or null.
export async function addFile(noteId, blob, { name, mime, size }) {
  const lockId = S.get(noteId)?.enc?.lock, key = keys.get(lockId); if (!key) return null;
  const id = crypto.randomUUID(), tag = 'attachment:' + id;
  const sealed = await B.sealFile(key, tag, blob), enc = await B.seal(key, lockId, tag, { name, mime, size });
  await S.setMeta('file:' + id, sealed);
  if (!keys.has(lockId)) { S.delMeta('file:' + id); return null; }
  files.set(id, { iv: enc.iv, name, mime, size });
  S.create('attachment', { id, ...sealedFields(noteId, { size: sealed.size, enc }) });
  return { id, name, mime };
}

// ---------- notes that arrive locked ----------
// A file whose `app` is "daybook-lock" (docs/data-model.md): readable notes that are sealed here, before
// anything is stored or synced. An ordinary import refuses such a file, and so do older versions of Daybook.
export const isLockedImport = data => data?.app === 'daybook-lock' && Array.isArray(data.records);
const KEEP = { note: ['folderId', 'projectId', 'areaId', 'taskId', 'pinned', 'order', 'importId', 'importName', 'importAt'], folder: ['title', 'order', 'importId', 'importName', 'importAt'] };
export async function importLocked(data) {
  const live = data.records.filter(r => r && r.id && !r.deleted), ns = live.filter(r => r.type === 'note');
  if (!ns.length) throw new Error('There are no notes in this file');
  if (!(await c.ask({ title: `Import ${ns.length} note${ns.length === 1 ? '' : 's'} as locked?`, ok: 'Continue',
    extra: `<p class="muted">They are locked on this device with your notes password before anything is saved or synced.${current() ? '' : ' You choose that password next.'}</p>` }))) return null;
  const lockId = await ready(); if (!lockId) return null;
  const now = Date.now(), device = await S.getMeta('deviceId'), out = [], blobs = [], res = { added: 0, there: 0, tooBig: 0, noFile: 0 };
  // Only known fields are kept, so nothing readable slips through in one Daybook doesn't know.
  const plainRec = (r, extra = {}) => {
    const back = S.wasDeleted(r.id), at = back ? now : r.updatedAt || now;   // taken out before: newer than the deletion, so it returns
    const f = { ...Object.fromEntries(KEEP[r.type].filter(k => r[k] !== undefined).map(k => [k, r[k]])), ...extra, deleted: false };
    if (f.importId) f.importAt = at;
    return { ...S.defaultsOf(r.type), ...f, id: r.id, type: r.type, createdAt: r.createdAt || at, updatedAt: at, deviceId: device, clock: Object.fromEntries(Object.keys({ ...S.defaultsOf(r.type), ...f }).map(k => [k, at])) };
  };
  for (const n of ns) {
    if (S.get(n.id)) { res.there++; continue; }
    const atts = [];
    for (const a of live.filter(a => a.type === 'attachment' && a.noteId === n.id)) {
      const url = data.files?.[a.id]; if (!url) { res.noFile++; continue; }
      atts.push({ id: a.id, newId: crypto.randomUUID(), name: a.name || 'file', mime: a.mime || 'application/octet-stream', blob: await (await fetch(url)).blob() });
    }
    const s = await sealNote(lockId, n.id, n.title || '', n.body || '', atts);
    if (s.tooBig) { res.tooBig++; continue; }
    const rec = plainRec(n, { title: LOCKED_TITLE, body: '', enc: s.enc });
    out.push(rec); res.added++;
    for (const a of s.atts) {
      blobs.push(a);
      const f = { ...S.defaultsOf('attachment'), ...sealedFields(n.id, a), order: rec.updatedAt, deleted: false };
      out.push({ ...f, id: a.id, type: 'attachment', createdAt: now, updatedAt: now, deviceId: device, clock: Object.fromEntries(Object.keys(f).map(k => [k, now])) });
    }
  }
  const used = new Set(out.map(r => r.folderId).filter(Boolean));
  for (const f of live) if (f.type === 'folder' && used.has(f.id) && !S.get(f.id)) out.unshift(plainRec(f));
  for (const a of blobs) await S.setMeta('file:' + a.id, a.blob);
  S.mergeMany(out, true);
  await sweep(); c.render(); c.uploadSoon();
  return res;
}
export async function runLockedImport(data) {
  const r = await importLocked(data); if (!r) return;
  const n = (x, one, many) => x ? `<p>${x} ${x === 1 ? one : many}</p>` : '';
  await c.ask({ title: `${r.added} note${r.added === 1 ? '' : 's'} imported and locked`, ok: 'Done', info: true,
    extra: n(r.there, 'note was already in Daybook and was left as it is.', 'notes were already in Daybook and were left as they are.')
      + n(r.tooBig, 'note was too long to lock and was left out.', 'notes were too long to lock and were left out.')
      + n(r.noFile, 'photo or file was missing from the import file.', 'photos or files were missing from the import file.')
      + '<p class="muted">The file you imported is not locked. Once you’ve checked the notes here, delete it.</p>' });
}

// ---------- Settings › Account and sharing › Locked notes ----------
export function lockCard(section) {
  if (!c.feat('notes')) return '';
  const n = S.list('note', n => n.enc).length, set = !!current();
  const count = `${n} locked note${n === 1 ? '' : 's'}`;
  return section('locked', 'Locked notes', !set ? 'No password yet' : isOpen() ? `${count}, open now` : count, `
    <p>Lock a note with a password only you know: open the note, then <b>ⓘ</b> › <b>Lock note</b>. Its title, text, photos and files are scrambled on your device, so your server, your backups and Claude can’t read them. Its folder and dates stay visible.</p>
    <p>Locked notes close by themselves after ${AWAY} minutes away from Daybook, or ${IDLE} minutes without touching it.</p>
    ${WARN}
    <div class="row">${set ? `${isOpen() ? '<button class="btn" data-act="lock-now">Close locked notes</button>' : ''}<button class="btn" data-act="lock-change">Change password</button><button class="btn-small" data-act="lock-forgot">Forgot password?</button>` : '<button class="btn" data-act="lock-setup">Set a password</button>'}</div>`);
}
async function change() {
  let msg = '';
  for (;;) {
    const l = current();
    const r = await c.ask({ title: 'Your current notes password', ok: 'Continue', fields: [{ type: 'password', name: 'pass', placeholder: 'Current password', auto: 'current-password' }],
      extra: userField + (msg ? `<p class="lock-err" role="alert">${msg}</p>${l.hint ? `<p class="muted">Hint: ${c.esc(l.hint)}</p>` : ''}` : '') });
    if (!r) return;
    if (!(await B.openLock(l.wrap, l.id, r.pass))) { msg = 'That password doesn’t match. Try again.'; continue; }
    const p = await newPassword('Choose a new password', INTRO); if (!p) return;
    const wrap = await B.changePassword(l.wrap, l.id, r.pass, p.pass); if (!wrap) return;
    S.update(l.id, { wrap, hint: p.hint }); S.forgetUndo([l.id]);
    c.toast('Password changed'); c.render(); return;
  }
}
async function forgot() {
  const n = S.list('note', n => n.enc).length;
  if (!(await c.ask({ title: 'Start over with a new password?', ok: 'New password', danger: true,
    extra: `<p>The new password is only for notes you lock from now on. ${n ? `Your ${n} locked note${n === 1 ? ' stays' : 's stay'} closed unless you remember the old password, which will still open ${n === 1 ? 'it' : 'them'}.` : ''}</p>` }))) return;
  if (await setUp()) { c.toast('New password set'); c.render(); }
}

// ---------- closing by itself ----------
let idleTimer = null, awayTimer = null, hiddenAt = 0, lastTouch = 0;
function touched() {
  const t = Date.now(); if (!keys.size || (t - lastTouch < 5000 && idleTimer)) return;
  lastTouch = t; clearTimeout(idleTimer); idleTimer = setTimeout(() => { idleTimer = null; shut(); }, IDLE * 60000);
}
function visibility() {
  clearTimeout(awayTimer);
  if (document.hidden) { hiddenAt = Date.now(); if (keys.size) awayTimer = setTimeout(shut, AWAY * 60000); }
  else if (hiddenAt && Date.now() - hiddenAt >= AWAY * 60000) shut();   // timers sleep with the phone
  else touched();
}

export function initLock(ctx) {
  c = ctx;
  S.subscribe(() => { if (keys.size) queueMicrotask(sweep); });
  document.addEventListener('visibilitychange', visibility);
  for (const ev of ['pointerdown', 'keydown', 'wheel', 'touchmove']) document.addEventListener(ev, touched, { passive: true, capture: true });
}
const noteId = () => location.hash.match(/^#\/note\/([^/]+)/)?.[1];
registerActions('click', {
  'lock-note': () => lockNote(noteId()),
  'lock-remove': () => removeLock(noteId()),
  'lock-open': () => unlock(S.get(noteId())?.enc?.lock),
  'lock-now': () => { shut(); c.toast('Locked notes closed'); },
  'lock-setup': async () => { if (await setUp()) { c.toast('Password set'); c.render(); } },
  'lock-change': () => change(),
  'lock-forgot': () => forgot(),
});
