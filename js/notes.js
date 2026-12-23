// Daybook Notes: a light Markdown notes tab next to Tasks.
// Notes are "note" records in the same store as tasks (see docs/data-model.md).
// They live in their own folders ("folder" records the user creates, like Apple Notes),
// and can optionally link to a project or a to-do.
// This module builds HTML; events are wired in app.js.
import * as S from './store.js';
import { see, isShut } from './lock.js';

export const NOTE_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="#e0a100" stroke-width="2"><path d="M6 3h9l4 4v14H6z"/><path d="M15 3v4h4M9 12h7M9 16h5"/></svg>';
const SEARCH_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>';
const LOCK_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';
const UNLOCK_ICON = LOCK_ICON.replace('0 0 1 8 0v3', '0 0 1 7.6-1.8');
export const FOLDER_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="#e0a100" stroke-width="2"><path d="M3 6h6l2 2h10v11H3z"/></svg>';
const PIN_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 4h6l-1 6 4 3v2H6v-2l4-3zM12 15v6"/></svg>';

// ---------- folders ----------
// Keys used in routes: all | pinned | folder:<id> | project:<id> (notes linked to a project) | area:<id>
export function folderFilter(key) {
  if (!key || key === 'all') return () => true;
  if (key === 'pinned') return n => n.pinned;
  const [kind, id] = key.split(':');
  if (kind === 'folder') return n => n.folderId === id;
  if (kind === 'project') return n => n.projectId === id;
  if (kind === 'area') return n => n.areaId === id && !n.projectId;
  return () => false;
}
export function folderTitle(key) {
  if (!key || key === 'all') return 'All Notes';
  if (key === 'pinned') return 'Pinned';
  const r = S.get(key.split(':')[1]);
  return r ? (r.title || 'New Folder') : 'Notes';
}
export function folderFields(key) {
  if (!key || !key.includes(':')) return {};
  const [kind, id] = key.split(':');
  return kind === 'folder' ? { folderId: id } : kind === 'project' ? { projectId: id } : kind === 'area' ? { areaId: id } : {};
}
export const folders = () => S.list('folder');

const byRecent = (a, b) => (b.pinned - a.pinned) || (b.updatedAt - a.updatedAt);
export function notesIn(key) { return S.list('note', folderFilter(key)).sort(byRecent); }

// Accent- and case-insensitive search ("cozinha" finds "Cozinha", "forro" finds "fôrro").
const fold = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const IMG_MD = /!\[[^\]]*\]\([^)]*\)/g, FILE_MD = /\[([^\]\n]+)\]\(att:[^)]*\)/g;
const plain = body => body.replace(IMG_MD, '').replace(FILE_MD, '$1');   // without photos, files by name only
// Folding thousands of notes on every keystroke is slow, so each note's searchable text is kept until it changes.
const hays = new WeakMap();
function hayOf(n) {
  if (n.enc) { n = see(n); return fold(n.title + '\n' + plain(n.body)); }   // never kept: a locked note's words go when it closes
  const c = hays.get(n);
  if (c && c.t === n.title && c.b === n.body) return c.hay;
  const hay = fold(n.title + '\n' + plain(n.body));
  hays.set(n, { t: n.title, b: n.body, hay });
  return hay;
}
export function search(q) {
  const terms = fold(q).split(/\s+/).filter(Boolean);
  return S.list('note', n => { const hay = hayOf(n); return terms.every(t => hay.includes(t)); }).sort(byRecent);
}

export function noteTitle(n) { n = see(n); return n.title.trim() || plain(n.body).trim().split('\n')[0].replace(/^[#>\-*\s[\]x]+/i, '').slice(0, 80) || 'New Note'; }

// ---------- Markdown (small, safe subset) ----------
// # ## ### headings, - / * bullets, 1. lists, - [ ] checkboxes, > quotes, --- rule,
// **bold**, *italic*, `code`, ~~strike~~, plus clickable links and Finder paths (via linkify).
function inline(esc) {
  return s => esc(s)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
    .replace(/~~([^~]+)~~/g, '<s>$1</s>')
    .replace(/(^|[^*\w])\*([^*\s][^*]*)\*(?!\w)/g, '$1<i>$2</i>')
    .replace(/(^|[^_\w])_([^_\s][^_]*)_(?!\w)/g, '$1<i>$2</i>');
}
export function markdown(text, { esc, linkify }) {
  const fmt = s => linkify(s, inline(esc));
  const out = [];
  text.split('\n').forEach((line, i) => {
    let m;
    if ((m = line.match(/^(#{1,3})\s+(.*)/))) out.push(`<div class="md-h${m[1].length}">${fmt(m[2])}</div>`);
    else if ((m = line.match(/^(\s*)[-*]\s+\[( |x|X)\]\s?(.*)/))) {
      const on = m[2] !== ' ';
      out.push(`<div class="md-task${on ? ' on' : ''}" style="--ind:${Math.floor(m[1].length / 2)}"><button type="button" class="cb small${on ? ' on' : ''}" data-act="md-check" data-line="${i}" aria-label="${on ? 'Uncheck' : 'Check'}"><svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3.5"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></button><span>${fmt(m[3])}</span></div>`);
    }
    else if ((m = line.match(/^(\s*)[-*•]\s+(.*)/))) out.push(`<div class="md-li" style="--ind:${Math.floor(m[1].length / 2)}">${fmt(m[2])}</div>`);
    else if ((m = line.match(/^(\s*)(\d+)[.)]\s+(.*)/))) out.push(`<div class="md-ol" style="--ind:${Math.floor(m[1].length / 2)}"><span class="md-n">${m[2]}.</span>${fmt(m[3])}</div>`);
    else if ((m = line.match(/^>\s?(.*)/))) out.push(`<div class="md-q">${fmt(m[1])}</div>`);
    else if (/^\s*(---+|\*\*\*+)\s*$/.test(line)) out.push('<hr>');
    else if (!line.trim()) out.push('<div class="md-gap"></div>');
    else out.push(`<div class="md-p">${fmt(line)}</div>`);
  });
  return out.join('');
}
export function toggleCheck(body, lineNo) {
  const lines = body.split('\n');
  lines[lineNo] = lines[lineNo].replace(/\[( |x|X)\]/, (_, c) => c === ' ' ? '[x]' : '[ ]');
  return lines.join('\n');
}

// ---------- views ----------
function fmtWhen(ts) {
  const d = new Date(ts), today = S.today(), day = S.iso(d);
  if (day === today) return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  if (day === S.addDays(today, -1)) return 'Yesterday';
  return d.toLocaleDateString([], { month: 'short', day: 'numeric', year: d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' });
}
function snippet(n) {
  const lines = plain(n.body).split('\n').filter(l => !/^\s*\|?\s*:?-{2,}/.test(l)).map(l => l.replace(/\|/g, ' ')).map(l => l.replace(/^[#>\s]+|^\s*[-*]\s+(\[.\]\s*)?/g, '').replace(/[*_`~]/g, '').trim()).filter(Boolean);
  if (!n.title.trim()) lines.shift();
  return lines.join(' ').slice(0, 140);
}

const COMPOSE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 4H5v15h15v-7"/><path d="M17.5 3.5l3 3L12 15H9v-3z"/></svg>';
const T_ICONS = {
  task: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="6" cy="7" r="2.5"/><circle cx="6" cy="17" r="2.5"/><path d="M11 7h10M11 17h10"/></svg>',
  ul: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1" fill="currentColor"/><circle cx="4.5" cy="12" r="1" fill="currentColor"/><circle cx="4.5" cy="18" r="1" fill="currentColor"/></svg>',
  ol: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M10 6h10M10 12h10M10 18h10"/><path d="M4 5h1.5v3M3.5 12.5h2.2L3.5 15h2.5" stroke-width="1.4"/></svg>',
  table: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M3 15h18M9 4v16M15 4v16"/></svg>',
  photo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="1.8"/><path d="M21 16l-5-5-8 8"/></svg>',
};

function dateGroup(ts) {
  const d = S.iso(new Date(ts)), t = S.today();
  if (d === t) return 'Today';
  if (d === S.addDays(t, -1)) return 'Yesterday';
  if (d > S.addDays(t, -7)) return 'Previous 7 Days';
  if (d > S.addDays(t, -30)) return 'Previous 30 Days';
  const dt = new Date(ts);
  return dt.getFullYear() === new Date().getFullYear() ? dt.toLocaleDateString([], { month: 'long' }) : String(dt.getFullYear());
}

const FIRST_IMG = /!\[[^\]]*\]\(((?:att:[A-Za-z0-9-]{8,64})|(?:data:image\/(?:png|jpe?g|gif|webp);base64,[A-Za-z0-9+/=]+)|https:\/\/[^\s)]+)\)/;
export function noteRow(n, { esc, sel, showFolder }) {
  const shut = isShut(n); n = see(n);
  const fo = n.folderId && S.get(n.folderId);
  const img = (n.body.match(FIRST_IMG) || [])[1];
  return `<a class="note-row${sel ? ' sel' : ''}${img ? ' has-thumb' : ''}" href="#/note/${n.id}" data-nid="${n.id}">${img ? `<img class="n-thumb" ${img.startsWith('att:') ? `data-att-img="${img.slice(4)}"` : `src="${img}"`} alt="" loading="lazy">` : ''}
    <span class="n-row-title">${n.enc ? `<span class="n-lock" role="img" aria-label="${shut ? 'Locked' : 'Locked note, open now'}">${shut ? LOCK_ICON : UNLOCK_ICON}</span>` : ''}${esc(noteTitle(n))}</span>
    <span class="n-row-sub"><span class="n-date">${fmtWhen(n.updatedAt)}</span><span class="n-snip">${shut ? 'Locked' : esc(snippet(n)) || 'No additional text'}</span></span>
    ${showFolder && fo ? `<span class="n-row-folder">${FOLDER_ICON}${esc(fo.title || 'New Folder')}</span>` : ''}
  </a>`;
}

// Only the first `limit` rows are drawn; reaching the end of the list asks for more (app.js growNoteList).
export const PAGE = 150;
export function listRows(all, { esc, sel, showFolder, q, key, limit = PAGE }) {
  const notes = all.slice(0, limit), more = all.length > limit ? '<div class="n-more" data-n-more></div>' : '';
  if (!notes.length) return `<div class="n-empty-list">${q ? 'No notes match.' : key === 'pinned' ? 'Pin a note to keep it here.' : 'No notes yet. Press N to write one.'}</div>`;
  const row = n => noteRow(n, { esc, sel: sel === n.id, showFolder });
  if (q) return notes.map(row).join('') + more;
  let h = '';
  const pinned = notes.filter(n => n.pinned);
  if (pinned.length) h += `<h3 class="n-group">Pinned</h3>${pinned.map(row).join('')}`;
  let g = null;
  for (const n of notes.filter(n => !n.pinned)) {
    const k = dateGroup(n.updatedAt);
    if (k !== g) { h += `<h3 class="n-group">${esc(k)}</h3>`; g = k; }
    h += row(n);
  }
  return h + more;
}

// The Notes page: note list + editor (Mac), or one of them at a time (iPhone).
export function page({ key, note, query, esc, I, editorHTML }) {
  const q = query.trim();
  const notes = q ? search(q) : notesIn(key);
  const fo = key.startsWith('folder:') && S.get(key.slice(7));
  const count = q ? notesIn(key).length : notes.length;
  const list = `<section class="n-col-list">
    <div class="n-list-head">
      <a class="n-up" href="#/">${I.back}Folders</a>
      <div class="n-list-title">${fo
        ? `<input class="n-folder-name" data-folder-title="${fo.id}" value="${esc(fo.title)}" placeholder="New Folder" aria-label="Folder name"><button class="icon-btn" data-act="folder-menu" aria-label="Folder options" title="Folder options">${I.more}</button>`
        : `<h1>${esc(folderTitle(key))}</h1>`}</div>
      <span class="n-count">${count} note${count === 1 ? '' : 's'}</span>
      <button class="icon-btn n-compose" data-act="new-note" aria-label="New note" title="New note (N)">${COMPOSE}</button>
    </div>
    <label class="n-search">${SEARCH_ICON}<input type="search" data-note-search value="${esc(query)}" placeholder="Search" aria-label="Search all notes" autocomplete="off"></label>
    <div class="n-list" id="n-list">${listRows(notes, { esc, sel: note && note.id, showFolder: !!q || !key.startsWith('folder:'), q, key })}</div>
  </section>`;
  return `<div class="notes3${note ? ' show-ed' : ''}">${list}<section class="n-col-ed">${note ? editorPane(note, { key, esc, I, editorHTML }) : `<div class="n-none"><p>No note selected</p><button class="btn" data-act="new-note">${COMPOSE}New Note</button></div>`}</section></div>`;
}

function editorPane(n, { key, esc, I, editorHTML }) {
  if (isShut(n)) return `<div class="n-tools"><a class="n-back" href="#/notes${key && key !== 'all' ? '/' + key : ''}">${I.back}${esc(folderTitle(key))}</a></div>
    <div class="n-none n-shut"><span class="n-shut-ic">${LOCK_ICON}</span><h2>This note is locked</h2><p>Enter your notes password to read it.</p><button class="btn primary" data-act="lock-open">View note</button></div>`;
  n = see(n);
  const opt = (v, l, on) => `<option value="${v}"${on ? ' selected' : ''}>${esc(l)}</option>`;
  const fo = folders().map(f => opt(f.id, f.title || 'New Folder', n.folderId === f.id)).join('');
  const po = S.list('project', p => p.status === 'open' || p.id === n.projectId).map(p => opt(p.id, p.title || 'New Project', n.projectId === p.id)).join('');
  const task = n.taskId && S.get(n.taskId);
  const tb = (cmd, icon, label) => `<button type="button" class="ntb" data-fmt="${cmd}" aria-label="${label}" title="${label}">${icon}</button>`;
  const when = new Date(n.updatedAt).toLocaleString([], { day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit' });
  return `<div class="n-tools" role="toolbar" aria-label="Formatting">
      <a class="n-back" href="#/notes${key && key !== 'all' ? '/' + key : ''}">${I.back}${esc(folderTitle(key))}</a>
      <div class="n-aa-wrap"><button type="button" class="ntb n-aa-btn" data-act="aa" aria-label="Text styles" title="Text styles">Aa</button>
        <div class="n-aa" hidden>
          <button type="button" data-fmt="title" class="aa-title">Title</button>
          <button type="button" data-fmt="h2" class="aa-h">Heading</button>
          <button type="button" data-fmt="h3" class="aa-sh">Subheading</button>
          <button type="button" data-fmt="p">Body</button>
          <button type="button" data-fmt="q" class="aa-q">Quote</button>
          <div class="aa-row"><button type="button" data-fmt="bold" title="Bold (⌘B)"><b>B</b></button><button type="button" data-fmt="italic" title="Italic (⌘I)"><i>I</i></button><button type="button" data-fmt="strikeThrough" title="Strikethrough"><s>S</s></button></div>
        </div></div>
      ${tb('task', T_ICONS.task, 'Checklist (⇧⌘L)')}${tb('ul', T_ICONS.ul, 'Bulleted list (⇧⌘7)')}${tb('ol', T_ICONS.ol, 'Numbered list (⇧⌘9)')}${tb('table', T_ICONS.table, 'Table (⌥⌘T)')}
      <label class="ntb" title="Add photo or file" aria-label="Add photo or file">${T_ICONS.photo}<input type="file" multiple data-note-photo hidden></label>
      <span class="flex"></span>
      <div class="n-info-wrap"><button type="button" class="ntb" data-act="note-info" aria-label="Note details" title="Folder and links">ⓘ</button>
        <div class="n-info" hidden>
          <div class="n-info-when">Edited ${esc(when)}</div>
          <label class="n-pick" title="Folder">${FOLDER_ICON}<select data-note-folder aria-label="Folder">${opt('', 'No folder', !n.folderId)}${fo}<option value="__new">New folder…</option></select></label>
          <label class="n-pick" title="Link to a project (optional)">${I.project('#6b7079')}<select data-note-project aria-label="Linked project">${opt('', 'No project link', !n.projectId)}${po}</select></label>
          ${task ? `<button class="n-pick n-task" data-act="open-task" data-id="${task.id}" title="Open the linked to-do">${I.list}${esc(task.title || 'To-do')}</button>` : ''}
          <button type="button" class="n-pick" data-act="${n.enc ? 'lock-remove' : 'lock-note'}">${n.enc ? UNLOCK_ICON : LOCK_ICON}${n.enc ? 'Remove lock…' : 'Lock note…'}</button>
          <button type="button" class="n-pick" data-act="note-focus">Focus mode <kbd>⌘.</kbd></button>
        </div></div>
      ${n.enc ? `<button type="button" class="ntb on" data-act="lock-now" aria-label="Close locked notes" title="Close all locked notes">${UNLOCK_ICON}</button>` : ''}
      <button type="button" class="ntb${n.pinned ? ' on' : ''}" data-act="note-pin" aria-label="${n.pinned ? 'Unpin' : 'Pin'}" title="${n.pinned ? 'Unpin note' : 'Pin note'}">${PIN_ICON}</button>
      <button type="button" class="ntb" data-act="note-delete" aria-label="Delete note" title="Delete note">${I.trash}</button>
    </div>
    <div class="n-page">
      <div class="n-when">${esc(when)}</div>
      <div class="ned" contenteditable="true" spellcheck="true" data-note-ed="${n.id}" aria-label="Note" role="textbox" aria-multiline="true">${editorHTML(n)}</div>
    </div>`;
}

export function sidebar({ route, esc, navItem, I, brand, switcher }) {
  const all = S.list('note');
  const count = key => all.filter(folderFilter(key)).length || '';
  let h = brand + switcher;
  h += navItem('notes', 'All Notes', NOTE_ICON, all.length || '', '#/notes');
  if (all.some(n => n.pinned)) h += navItem('notes/pinned', 'Pinned', `<span class="n-side-pin">${PIN_ICON}</span>`, count('pinned'), '#/notes/pinned');
  h += `<div class="n-side-row"><span class="n-side-head">Folders</span><button class="area-plus" data-act="new-folder" aria-label="New folder" title="New folder (Shift N)">${I.plus}</button></div>`;
  for (const f of folders()) h += navItem('notes/folder:' + f.id, f.title || 'New Folder', FOLDER_ICON, count('folder:' + f.id), '#/notes/folder:' + f.id).replace('<a class="nav-item', `<a data-drop-folder="${f.id}" class="nav-item`);
  if (!folders().length) h += `<button class="n-side-hint" data-act="new-folder">${I.plus}New folder</button>`;
  return h;
}

// A to-do becomes a note: title, notes and checklist carry over, filed in the same place.
export function noteFromTask(t) {
  const lines = [];
  if (t.notes.trim()) lines.push(t.notes.trim());
  if (t.checklist.length) { if (lines.length) lines.push(''); for (const c of t.checklist) lines.push(`- [${c.done ? 'x' : ' '}] ${c.title}`); }
  return { title: t.title, body: lines.join('\n'), projectId: t.projectId, areaId: t.projectId ? null : t.areaId, folderId: null };
}
