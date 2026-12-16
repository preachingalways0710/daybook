// Daybook Notes: a light Markdown notes tab next to Tasks.
// Notes are "note" records in the same store as tasks (see docs/data-model.md).
// They live in their own folders ("folder" records the user creates, like Apple Notes),
// and can optionally link to a project or a to-do.
// This module builds HTML; events are wired in app.js.
import * as S from './store.js';

export const NOTE_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="#e0a100" stroke-width="2"><path d="M6 3h9l4 4v14H6z"/><path d="M15 3v4h4M9 12h7M9 16h5"/></svg>';
const SEARCH_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>';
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
export function search(q) {
  const terms = fold(q).split(/\s+/).filter(Boolean);
  return S.list('note', n => { const hay = fold(n.title + '\n' + n.body); return terms.every(t => hay.includes(t)); }).sort(byRecent);
}

export function noteTitle(n) { return n.title.trim() || n.body.trim().split('\n')[0].replace(/^[#>\-*\s[\]x]+/i, '').slice(0, 80) || 'New Note'; }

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
  const lines = n.body.split('\n').map(l => l.replace(/^[#>\s]+|^\s*[-*]\s+(\[.\]\s*)?/g, '').replace(/[*_`~]/g, '').trim()).filter(Boolean);
  if (!n.title.trim()) lines.shift();
  return lines.join(' ').slice(0, 140);
}

export function noteRow(n, { esc, sel, showFolder }) {
  const fo = n.folderId && S.get(n.folderId);
  return `<a class="note-row${sel ? ' sel' : ''}" href="#/note/${n.id}" data-nid="${n.id}">
    <span class="n-row-title">${n.pinned ? `<span class="n-pin">${PIN_ICON}</span>` : ''}${esc(noteTitle(n))}</span>
    <span class="n-row-sub"><span class="n-date">${fmtWhen(n.updatedAt)}</span>${showFolder && fo ? `<span class="n-folder">${esc(fo.title || 'New Folder')}</span>` : ''}<span class="n-snip">${esc(snippet(n))}</span></span>
  </a>`;
}

export function listView({ key, query, sel, esc, I }) {
  const q = query.trim();
  const notes = q ? search(q) : notesIn(key);
  const fo = key.startsWith('folder:') && S.get(key.slice(7));
  return `<div class="view notes">
    <a class="back" href="#/">${I.back}Notes</a>
    <header class="v-head"><span class="v-ic">${fo ? FOLDER_ICON : NOTE_ICON}</span>${fo
      ? `<input class="h1-input" data-folder-title="${fo.id}" value="${esc(fo.title)}" placeholder="New Folder" aria-label="Folder name"><button class="icon-btn more" data-act="folder-menu" aria-label="Folder options" title="Folder options">${I.more}</button>`
      : `<h1>${esc(folderTitle(key))}</h1>`}</header>
    <label class="n-search">${SEARCH_ICON}<input type="search" data-note-search value="${esc(query)}" placeholder="Search all notes  ( / )" aria-label="Search notes" autocomplete="off"></label>
    <div class="n-list" id="n-list">${listRows(notes, { esc, sel, showFolder: !!q || !key.startsWith('folder:'), q, key })}</div>
    <button class="fab" data-act="new-note" aria-label="New note" title="New note (N)">${I.plus}</button>
  </div>`;
}
export function listRows(notes, { esc, sel, showFolder, q, key }) {
  if (!notes.length) return `<div class="empty">${NOTE_ICON}<p>${q ? 'No notes match.' : key === 'pinned' ? 'Pin a note to keep it here.' : key.startsWith('folder:') ? 'This folder is empty. Press N to write a note here.' : 'No notes yet. Press N to write one.'}</p></div>`;
  return notes.map(n => noteRow(n, { esc, sel: sel === n.id, showFolder })).join('');
}

export function editorView({ n, editing, back, esc, linkify, I }) {
  const opt = (v, l, on) => `<option value="${v}"${on ? ' selected' : ''}>${esc(l)}</option>`;
  const fs = folders();
  const fo = fs.map(f => opt(f.id, f.title || 'New Folder', n.folderId === f.id)).join('');
  const projs = S.list('project', p => p.status === 'open' || p.id === n.projectId);
  const po = projs.map(p => opt(p.id, p.title || 'New Project', n.projectId === p.id)).join('');
  const task = n.taskId && S.get(n.taskId);
  const body = editing
    ? `<textarea class="n-body" data-note-body placeholder="Start writing…  Markdown works: # heading, - list, - [ ] checkbox, **bold**" aria-label="Note">${esc(n.body)}</textarea>`
    : n.body.trim()
      ? `<div class="md" data-act="note-edit" tabindex="0" role="textbox" aria-label="Note, click to edit">${markdown(n.body, { esc, linkify })}</div>`
      : `<button class="notes-empty n-empty" data-act="note-edit">Start writing…</button>`;
  return `<div class="view note-page">
    <a class="n-back" href="${back}">${I.back}${esc(folderTitle(back.split('/')[2] || 'all'))}</a>
    <input class="h1-input n-title" data-note-title value="${esc(n.title)}" placeholder="Title" aria-label="Note title" autocomplete="off">
    <div class="n-meta">
      <label class="n-folder-pick" title="Folder">${FOLDER_ICON}<select data-note-folder aria-label="Folder">${opt('', 'No folder', !n.folderId)}${fo}<option value="__new">New folder…</option></select></label>
      <label class="n-folder-pick${n.projectId ? '' : ' faint'}" title="Link to a project (optional)">${I.project('#6b7079')}<select data-note-project aria-label="Linked project">${opt('', 'No project link', !n.projectId)}${po}</select></label>
      ${task ? `<button class="chip n-task" data-act="open-task" data-id="${task.id}" title="Open the linked to-do">${I.list}${esc(task.title || 'To-do')}</button>` : ''}
      <button class="icon-btn${n.pinned ? ' on' : ''}" data-act="note-pin" aria-label="${n.pinned ? 'Unpin' : 'Pin'}" title="${n.pinned ? 'Unpin' : 'Pin to top'}">${PIN_ICON}</button>
      <button class="icon-btn" data-act="note-delete" aria-label="Delete note" title="Delete note">${I.trash}</button>
      <span class="n-edited">Edited ${fmtWhen(n.updatedAt)}</span>
    </div>
    ${body}
  </div>`;
}

export function sidebar({ route, esc, navItem, I, brand, switcher }) {
  const all = S.list('note');
  const count = key => all.filter(folderFilter(key)).length || '';
  let h = brand + switcher;
  h += navItem('notes', 'All Notes', NOTE_ICON, all.length || '', '#/notes');
  if (all.some(n => n.pinned)) h += navItem('notes/pinned', 'Pinned', `<span class="n-side-pin">${PIN_ICON}</span>`, count('pinned'), '#/notes/pinned');
  h += `<div class="nav-area-row"><span class="nav-area">Folders</span><button class="area-plus" data-act="new-folder" aria-label="New folder" title="New folder (Shift N)">${I.plus}</button></div>`;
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
