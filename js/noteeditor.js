// Apple Notes–style editor for Daybook notes.
//
// Notes stay stored as plain Markdown (title + body), so sync, backups and the
// Claude connector are unchanged. This module turns that Markdown into an
// editable page (one block per line) and back:
//   first line = title, "# " title style, "## " heading, "### " subheading,
//   "- " bullets, "1. " numbered, "- [ ] " / "- [x] " checklist, "> " quote,
//   "| a | b |" table, "![](att:<id>)" photo and "[name.pdf](att:<id>)" file (attachment records
//   with noteId; older notes hold photos as "![](data:image/...)"), **bold**, *italic*, ~~strike~~.

import * as R from './dayrows.js';

const TYPES = ['title', 'h1', 'h2', 'h3', 'p', 'ul', 'ol', 'task', 'q'];
const LISTY = ['ul', 'ol', 'task', 'q'];
const SAFE_IMG = /^(att:[A-Za-z0-9-]{8,64}|data:image\/(png|jpe?g|gif|webp);base64,[A-Za-z0-9+/=]+|https:\/\/[^\s)]+)$/;

// ---------- Markdown -> editor HTML ----------
function inlineFmt(esc) {
  return s => esc(s)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
    .replace(/~~([^~]+)~~/g, '<s>$1</s>')
    .replace(/(^|[^*\w])\*([^*\s][^*]*)\*(?!\w)/g, '$1<i>$2</i>');
}
const block = (type, inner, attrs = '') => `<div class="b b-${type}"${attrs}>${inner || '<br>'}</div>`;
const FILE_LINE = /^\s*\[([^\]\n]+)\]\(att:([A-Za-z0-9-]{8,64})\)\s*$/;
const imgBlock = src => `<div class="b b-img" contenteditable="false"><img ${src.startsWith('att:') ? `data-att-img="${src.slice(4)}"` : `src="${src}"`} alt=""><button type="button" class="img-x" data-ned="img-del" aria-label="Remove photo" title="Remove photo">×</button></div>`;
const fileBlock = (name, id, esc) => `<div class="b b-img is-file" contenteditable="false" data-md="${esc(`[${name}](att:${id})`)}"><button type="button" class="n-file" data-ned="file-open" data-id="${id}" title="Open">${esc(name)}</button><button type="button" class="img-x" data-ned="img-del" aria-label="Remove file" title="Remove file">×</button></div>`;
const splitRow = line => line.trim().replace(/^\|/, '').replace(/\|$/, '').split(/(?<!\\)\|/).map(c => c.trim().replace(/\\\|/g, '|'));

export function bodyHTML(body, { esc, linkify }) {
  const inl = s => linkify(s, inlineFmt(esc));
  const lines = body.split('\n');
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    let m;
    if (/^\s*\|.*\|\s*$/.test(line)) {
      const rows = [];
      while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) {
        if (!/^\s*\|?\s*:?-{2,}/.test(lines[i])) rows.push(splitRow(lines[i]));
        i++;
      }
      i--;
      const cols = Math.max(...rows.map(r => r.length));
      out.push(`<table class="b b-table"><tbody>${rows.map(r => `<tr>${Array.from({ length: cols }, (_, c) => `<td>${r[c] ? inl(r[c]) : '<br>'}</td>`).join('')}</tr>`).join('')}</tbody></table>`);
    }
    else if ((m = line.match(/^\s*!\[[^\]]*\]\(([^)\s]+)\)\s*$/)) && SAFE_IMG.test(m[1])) out.push(imgBlock(m[1]));
    else if ((m = line.match(FILE_LINE))) out.push(fileBlock(m[1], m[2], esc));
    else if ((m = line.match(/^(#{1,3})\s+(.*)/))) out.push(block('h' + m[1].length, inl(m[2])));
    else if ((m = line.match(/^(\s*)[-*]\s+\[( |x|X)\]\s?(.*)/))) out.push(block('task', inl(m[3]), ` data-ind="${ind(m[1])}"${m[2] !== ' ' ? ' data-done="1"' : ''}`));
    else if ((m = line.match(/^(\s*)[-*•]\s+(.*)/))) out.push(block('ul', inl(m[2]), ` data-ind="${ind(m[1])}"`));
    else if ((m = line.match(/^(\s*)\d+[.)]\s+(.*)/))) out.push(block('ol', inl(m[2]), ` data-ind="${ind(m[1])}"`));
    else if ((m = line.match(/^>\s?(.*)/))) out.push(block('q', inl(m[1])));
    else out.push(block('p', inl(line)));
  }
  return out.join('');
}
const ind = sp => Math.min(5, Math.floor(sp.replace(/\t/g, '  ').length / 2));

export function editorHTML(n, ctx) {
  const body = n.body ? bodyHTML(n.body, ctx) : '';
  return block('title', ctx.esc(n.title)) + (body || block('p', ''));
}

// ---------- editor DOM -> Markdown ----------
function wrap(mark, x) {
  const core = x.trim(); if (!core) return x;
  return x.match(/^\s*/)[0] + mark + core + mark + x.match(/\s*$/)[0];
}
function inl(node) {
  let s = '';
  for (const c of node.childNodes) {
    if (c.nodeType === 3) { s += c.nodeValue.replace(/ /g, ' ').replace(/\n/g, ' '); continue; }
    if (c.nodeType !== 1) continue;
    const t = c.tagName.toUpperCase();
    if (t === 'BR' || t === 'SVG' || t === 'BUTTON') continue;
    const x = inl(c);
    const fw = c.style && c.style.fontWeight;
    if (t === 'B' || t === 'STRONG' || fw === 'bold' || +fw >= 600) s += wrap('**', x);
    else if (t === 'I' || t === 'EM' || (c.style && c.style.fontStyle === 'italic')) s += wrap('*', x);
    else if (t === 'S' || t === 'STRIKE' || t === 'DEL') s += wrap('~~', x);
    else if (t === 'CODE') s += x ? '`' + x + '`' : '';
    else s += x;
  }
  return s;
}
const typeOf = el => (el.className.match(/\bb-(\w+)/) || [])[1] || 'p';
const indOf = el => +(el.dataset.ind || 0);

export function serialize(root) {
  const kids = [...root.children];
  const first = kids[0];
  const hasTitle = !root.hasAttribute('data-body-only') && first && !first.matches('.b-img, .b-table');
  const title = hasTitle ? first.textContent.replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim() : '';
  const lines = [], after = new Set(goalSections(root).map(s => s.next));   // a blank line closes the day's rows
  for (const el of kids.slice(hasTitle ? 1 : 0)) {
    if (after.has(el)) lines.push('');
    const ty = typeOf(el), pad = '  '.repeat(indOf(el)), t = inl(el);
    if (el.dataset.md) lines.push(el.dataset.md);
    else if (ty === 'img') { const im = el.querySelector('img'), src = im?.dataset.attImg ? 'att:' + im.dataset.attImg : im?.getAttribute('src'); if (src) lines.push(`![](${src})`); }
    else if (ty === 'table') {
      const rows = [...el.querySelectorAll('tr')].map(tr => '| ' + [...tr.children].map(td => inl(td).trim().replace(/\|/g, '\\|')).join(' | ') + ' |');
      if (rows.length) { const n = el.querySelector('tr').children.length; rows.splice(1, 0, '| ' + Array(n).fill('---').join(' | ') + ' |'); }
      lines.push(...rows);
    }
    else if (ty === 'h1' || ty === 'title') lines.push('# ' + t);
    else if (ty === 'h2') lines.push('## ' + t);
    else if (ty === 'h3') lines.push('### ' + t);
    else if (ty === 'ul') lines.push(pad + '- ' + t);
    else if (ty === 'ol') { let k = 1, p = el.previousElementSibling; while (p && typeOf(p) === 'ol' && indOf(p) >= indOf(el)) { if (indOf(p) === indOf(el)) k++; p = p.previousElementSibling; } lines.push(pad + k + '. ' + t); }
    else if (ty === 'task') lines.push(pad + `- [${el.dataset.done ? 'x' : ' '}] ` + t);
    else if (ty === 'q') lines.push('> ' + t);
    else lines.push(t);
  }
  while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
  return { title, body: lines.join('\n') };
}

// ---------- helpers ----------
function curBlock(root) {
  const s = getSelection(); if (!s.rangeCount) return null;
  let n = s.anchorNode; if (!n || !root.contains(n) || n === root) return n === root ? root.children[Math.min(s.anchorOffset, root.children.length - 1)] : null;
  while (n && n.parentNode !== root) n = n.parentNode;
  return n;
}
function selectedBlocks(root) {
  const s = getSelection(); if (!s.rangeCount) return [];
  const a = curBlock(root); if (!a) return [];
  let b = s.focusNode; while (b && b.parentNode !== root) b = b.parentNode;
  if (!b || a === b) return [a];
  const all = [...root.children], i = all.indexOf(a), j = all.indexOf(b);
  return all.slice(Math.min(i, j), Math.max(i, j) + 1);
}
function caretAtStart(blk) {
  const s = getSelection(); if (!s.rangeCount || !s.isCollapsed) return false;
  const r = document.createRange(); r.selectNodeContents(blk);
  r.setEnd(s.anchorNode, s.anchorOffset);
  return r.toString() === '';
}
function placeCaret(node, atEnd = false) {
  const r = document.createRange(); r.selectNodeContents(node); r.collapse(!atEnd);
  const s = getSelection(); s.removeAllRanges(); s.addRange(r);
}
function setType(el, type) {
  el.className = 'b b-' + type;
  if (!LISTY.includes(type) || type === 'q') delete el.dataset.ind;
  if (type !== 'task') delete el.dataset.done;
}
function fillEmpty(el) { if (!el.textContent && !el.querySelector('img, br')) el.innerHTML = '<br>'; }
function newBlock(type, ind) {
  const d = document.createElement('div'); setType(d, type);
  if (ind && LISTY.includes(type)) d.dataset.ind = ind;
  d.innerHTML = '<br>'; return d;
}

// ---------- the day's ruled rows (js/dayrows.js), only in editors with data-goals ----------
const isRow = el => !!el && el.nodeType === 1 && el.dataset.row !== undefined;
const isEmpty = el => !el.textContent.replace(/\u200b/g, '').trim();
function goalSections(root) {
  const mode = root.dataset?.goals; if (!mode) return [];
  const out = []; let cur = null;
  for (const el of root.children) {
    const ty = typeOf(el), t = el.textContent.replace(/\u00a0/g, ' ').trim();
    const h = /^h[1-3]$/.test(ty) ? t : ty === 'p' && t ? R.headingOf(inl(el)) : null;
    if (h === null) { if (cur) cur.els.push(el); continue; }
    if (cur) cur.next = el;
    cur = null;
    if (R.GOAL_H.test(h)) out.push(cur = { head: el, title: h, els: [], next: null });
  }
  // Older entries: a section of ordinary text stays text.
  return mode === 'lists' ? out.filter(s => s.els.every(isEmpty) || s.els.some(e => typeOf(e) === 'task')) : out;
}
function goalRows(root) {
  if (!root.dataset?.goals) return;
  const here = curBlock(root), rows = new Set();
  for (const s of goalSections(root)) {
    let n = 0, last = s.head;
    for (const el of s.els) {
      const ty = typeOf(el);
      if (el.matches('.b-img, .b-table') || ty === 'q') { last = el; continue; }
      if (ty === 'p' && isEmpty(el) && el !== here) { el.remove(); continue; }
      if (ty !== 'task') setType(el, 'task');
      delete el.dataset.ind;
      rows.add(el); el.dataset.row = ++n; last = el;
    }
    for (const want = R.rowsFor(s.title); n < want;) { const el = newBlock('task'); last.after(el); rows.add(el); el.dataset.row = ++n; last = el; }
  }
  for (const el of root.querySelectorAll(':scope > [data-row]')) if (!rows.has(el)) delete el.dataset.row;
}
// Spare empty rows at the end go once the list is longer than it needs to be.
function trimRows(root, row) {
  const s = goalSections(root).find(x => x.els.includes(row)); if (!s) return;
  const rows = s.els.filter(e => typeOf(e) === 'task');
  while (rows.length > R.rowsFor(s.title) && isEmpty(rows[rows.length - 1]) && rows[rows.length - 1] !== row) rows.pop().remove();
}
// Items land one per row, from the row with the caret: empty rows are filled first, then new ones are added.
function fillRows(root, row, items, ctx) {
  let at = row, first = true;
  for (const t of items) {
    if (!first || !isEmpty(at)) {
      const next = at.nextElementSibling;
      if (isRow(next) && isEmpty(next)) at = next;
      else { const el = newBlock('task'); el.dataset.row = ''; at.after(el); at = el; }
    }
    first = false;
    const tmp = document.createElement('div'); tmp.innerHTML = bodyHTML('- [ ] ' + t, ctx);
    at.innerHTML = tmp.firstElementChild.innerHTML; delete at.dataset.done;
  }
  trimRows(root, at); placeCaret(at, true);
}

// Keep every child a block, with a title first in editors that have one.
export function normalize(root) {
  for (const c of [...root.childNodes]) {
    if (c.nodeType === 3) { if (!c.nodeValue.trim()) { c.remove(); continue; } const d = newBlock('p'); d.textContent = c.nodeValue; c.replaceWith(d); }
    else if (c.nodeType === 1 && !c.classList.contains('b')) {
      if (c.tagName === 'BR') { c.remove(); continue; }
      c.classList.add('b'); if (!/\bb-\w/.test(c.className)) c.classList.add('b-p');
    }
  }
  goalRows(root);
  if (root.hasAttribute('data-body-only')) {
    for (const el of root.querySelectorAll(':scope > .b-title')) setType(el, 'h1');
    if (!root.firstElementChild || root.lastElementChild.matches('.b-img, .b-table')) root.append(newBlock('p'));
    return;
  }
  if (!root.firstElementChild) root.append(newBlock('title'));
  const first = root.firstElementChild;
  if (!first.matches('.b-title, .b-img, .b-table')) setType(first, 'title');
  for (const el of root.querySelectorAll(':scope > .b-title')) if (el !== first) setType(el, 'p');
  first.classList.toggle('is-empty', !first.textContent.trim());
  const second = first.nextElementSibling;
  if (!second) root.append(newBlock('p'));
}

// ---------- formatting (toolbar + shortcuts) ----------
export function format(root, cmd) {
  root.focus();
  if (['bold', 'italic', 'strikeThrough'].includes(cmd)) { document.execCommand(cmd); return; }
  if (cmd === 'table') return insertTable(root);
  const blocks = selectedBlocks(root).filter(el => !el.matches('.b-title, .b-img, .b-table'));
  if (!blocks.length && !root.hasAttribute('data-body-only')) {
    // On the title line: start the body with this style instead.
    const t = root.firstElementChild, nb = newBlock(cmd === 'title' ? 'h1' : cmd);
    t.after(nb); placeCaret(nb); return;
  }
  const type = cmd === 'title' ? 'h1' : cmd;
  const all = blocks.every(el => typeOf(el) === type);
  for (const el of blocks) setType(el, all && LISTY.includes(type) ? 'p' : type);
}
function insertTable(root) {
  const cur = curBlock(root) || root.lastElementChild;
  const t = document.createElement('table'); t.className = 'b b-table';
  t.innerHTML = '<tbody>' + '<tr><td><br></td><td><br></td><td><br></td></tr>'.repeat(2) + '</tbody>';
  cur.after(t);
  if (!t.nextElementSibling) t.after(newBlock('p'));
  placeCaret(t.querySelector('td'));
}
function addRow(table) {
  const last = table.querySelector('tr:last-child');
  const tr = document.createElement('tr');
  tr.innerHTML = [...last.children].map(() => '<td><br></td>').join('');
  last.after(tr); return tr;
}

// Photos are shrunk (max 1280px, JPEG) and kept inside the note so they sync with it.
export async function imageData(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const k = Math.min(1, 1280 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.72);
  } finally { URL.revokeObjectURL(url); }
}
// srcs: image addresses (data: or att:<id>), or {name, id} for a file.
export function insertImages(root, srcs, esc) {
  let cur = curBlock(root) || root.lastElementChild;
  for (const src of srcs) {
    const tmp = document.createElement('div'); tmp.innerHTML = typeof src === 'string' ? imgBlock(src) : fileBlock(src.name, src.id, esc);
    const el = tmp.firstElementChild; cur.after(el); cur = el;
  }
  if (!cur.nextElementSibling || cur.nextElementSibling.matches('.b-img, .b-table')) cur.after(newBlock('p'));
  placeCaret(cur.nextElementSibling);
}

// Put the caret at the end of `block`, so photos and files dropped there are added right after it.
export function caretTo(root, block) { root.focus({ preventScroll: true }); placeCaret(block, true); }

// ---------- typing behaviour ----------
const SHORTCUTS = [[/^[-*•]\s$/, 'ul'], [/^1[.)]\s$/, 'ol'], [/^(\[\s?\]|-\s\[\s?\])\s$/, 'task'], [/^#\s$/, 'h1'], [/^##\s$/, 'h2'], [/^###\s$/, 'h3'], [/^>\s$/, 'q']];

// "/" at the start of an empty line opens a small block menu (like Craft and Notion).
const SLASH = [['h2', 'Heading', 'H'], ['h3', 'Subheading', 'h'], ['task', 'Checklist', '○'], ['ul', 'Bulleted list', '•'], ['ol', 'Numbered list', '1.'],
  ['q', 'Quote', '❝'], ['table', 'Table', '▦'], ['photo', 'Photo', '◫'], ['title', 'Title', 'T'], ['p', 'Body text', '¶']];
function slashMenu(root, onPick) {
  let el = null, items = [], i = 0, blk = null;
  const close = () => { el?.remove(); el = null; blk = null; };
  const draw = () => {
    el.innerHTML = items.length ? items.map(([k, l, ic], j) => `<button type="button" class="sl-item${j === i ? ' on' : ''}" data-k="${k}"><span class="sl-ic">${ic}</span>${l}</button>`).join('') : '<div class="sl-none">No matches</div>';
  };
  return {
    get open() { return !!el; },
    show(b) {
      blk = b;
      const q = b.textContent.replace(/\u00a0/g, ' ').slice(1).trim().toLowerCase();
      items = SLASH.filter(([, l]) => !q || l.toLowerCase().split(' ').some(w => w.startsWith(q)) || l.toLowerCase().startsWith(q));
      i = Math.min(i, Math.max(0, items.length - 1));
      if (!el) {
        el = document.createElement('div'); el.className = 'sl-menu'; el.setAttribute('role', 'listbox');
        el.addEventListener('mousedown', e => { e.preventDefault(); const b2 = e.target.closest('.sl-item'); if (b2) pick(SLASH.find(x => x[0] === b2.dataset.k)); });
        document.body.append(el);
      }
      const r = b.getBoundingClientRect();
      el.style.left = Math.round(r.left) + 'px';
      el.style.top = Math.round(Math.min(r.bottom + 4, innerHeight - 330)) + 'px';
      draw();
    },
    key(e) {
      if (!el) return false;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); i = (i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % Math.max(1, items.length); draw(); return true; }
      if (e.key === 'Enter' || e.key === 'Tab') { if (!items.length) { close(); return false; } e.preventDefault(); pick(items[i]); return true; }
      if (e.key === 'Escape') { e.preventDefault(); close(); return true; }
      return false;
    },
    close,
  };
  function pick(item) {
    const b = blk; close(); if (!b || !item) return;
    b.innerHTML = '<br>'; placeCaret(b);
    onPick(item[0], b);
  }
}

export function attach(root, { onChange, onImages, onFile, ctx }) {
  const takes = f => onFile || f.type.startsWith('image/');   // notes take any file, the journal only photos
  let timer;
  const slash = slashMenu(root, (k, b) => {
    if (k === 'photo') { document.querySelector('[data-note-photo]')?.click(); }
    else if (k === 'table') insertTable(root);
    else if (k === 'title') { if (b.matches('.b-title')) placeCaret(b); else setType(b, 'h1'); }
    else setType(b, k);
    changed();
  });
  // Undo and redo for this editor. Lists, pasting and Enter change the page directly, which the
  // browser's own undo knows nothing about, so ⌘Z / Ctrl+Z steps through snapshots instead.
  const past = [], future = [];
  let last = null, typedAt = 0;
  const snap = () => ({ html: root.innerHTML, at: caretPos(root) });
  const reset = () => { past.length = future.length = 0; typedAt = 0; last = snap(); };
  const record = kind => {   // kind: 'type' joins with the typing just before it
    const now = snap();
    if (now.html === last.html) { last.at = now.at; return; }
    const t = Date.now();
    if (!(kind === 'type' && t - typedAt < 1200 && past.length)) {
      past.push(last);
      for (let size = past.reduce((n, s) => n + s.html.length, 0); past.length > 1 && (past.length > 200 || size > 8e6);) size -= past.shift().html.length;
    }
    typedAt = kind === 'type' ? t : 0;
    future.length = 0; last = now;
  };
  const travel = (from, to) => {
    record();   // anything not noted yet is a step of its own
    if (!from.length) return;
    to.push(last); last = from.pop(); typedAt = 0;
    slash.close(); root.innerHTML = last.html; setCaret(root, last.at);
    clearTimeout(timer); onChange(serialize(root));
  };
  const changed = (now, kind) => {
    normalize(root); clearTimeout(timer); record(kind);
    if (now) onChange(serialize(root)); else timer = setTimeout(() => onChange(serialize(root)), 350);
  };

  reset();
  root.addEventListener('beforeinput', e => {   // Edit menu, shake to undo
    if (e.inputType === 'historyUndo') { e.preventDefault(); travel(past, future); }
    else if (e.inputType === 'historyRedo') { e.preventDefault(); travel(future, past); }
    else if (e.inputType !== 'insertCompositionText') last.at = caretPos(root) || last.at;   // undo puts the caret back here
  });

  root.addEventListener('input', e => {
    const blk = curBlock(root);
    // A row already is a list line: a "- " or "1. " typed out of habit is not part of the text.
    if (isRow(blk) && e.inputType === 'insertText' && e.data === ' ') {
      const m = blk.textContent.replace(/\u00a0/g, ' ').match(/^(?:[-*•]|\d{1,2}[.)]|\[\s?\])\s/);
      if (m && caretAfter(blk, m[0].length)) { removePrefix(blk, m[0].length); fillEmpty(blk); placeCaret(blk); }
    }
    // "- " makes a bullet, "1. " a numbered list, "[] " a checkbox, "# " a heading…
    if (blk && e.inputType === 'insertText' && e.data === ' ' && blk.matches('.b-p')) {
      const txt = blk.textContent.replace(/ /g, ' ');
      for (const [re, type] of SHORTCUTS) {
        const m = txt.match(/^(\S{1,5}\s(?:\[\s?\]\s)?)/);
        if (m && re.test(m[1]) && caretAfter(blk, m[1].length)) {
          removePrefix(blk, m[1].length); setType(blk, type); fillEmpty(blk); placeCaret(blk); break;
        }
      }
    }
    if (blk && blk.matches('.b-p') && /^\/[^\s/]{0,12}$/.test(blk.textContent.replace(/\u00a0/g, ' '))) slash.show(blk);
    else slash.close();
    changed(false, /^(insertText|insertCompositionText|deleteContentBackward)$/.test(e.inputType) ? 'type' : undefined);
  });

  root.addEventListener('keydown', e => {
    if (slash.key(e)) return;
    const mod = e.metaKey || e.ctrlKey;
    const k = e.key;
    if (mod && !e.altKey && (k.toLowerCase() === 'z' || (k.toLowerCase() === 'y' && !e.shiftKey))) {
      e.preventDefault();
      if (k.toLowerCase() === 'y' || e.shiftKey) travel(future, past); else travel(past, future);
      return;
    }
    if (mod && e.shiftKey) {
      const cmd = { t: 'title', h: 'h2', j: 'h3', b: 'p', l: 'task', '7': 'ul', '&': 'ul', '9': 'ol', '(': 'ol' }[k.toLowerCase()];
      if (cmd) { e.preventDefault(); format(root, cmd); changed(); return; }
      if (k.toLowerCase() === 'u') { const b = curBlock(root); if (b && b.matches('.b-task')) { e.preventDefault(); toggleTask(b); changed(); } return; }
    }
    if (mod && e.altKey && e.code === 'KeyT') { e.preventDefault(); insertTable(root); changed(); return; }
    if (k === 'Escape') { e.preventDefault(); changed(true); root.blur(); return; }
    const an = getSelection().anchorNode, cell = an && (an.nodeType === 1 ? an : an.parentElement).closest('td');
    if (cell && root.contains(cell)) {
      if (k === 'Tab') {
        e.preventDefault();
        const cells = [...cell.closest('table').querySelectorAll('td')]; const i = cells.indexOf(cell);
        let next = cells[i + (e.shiftKey ? -1 : 1)];
        if (!next && !e.shiftKey) next = addRow(cell.closest('table')).firstElementChild;
        if (next) placeCaret(next, true);
        changed(); return;
      }
      if (k === 'Enter') {
        e.preventDefault();
        const tr = cell.parentElement, col = [...tr.children].indexOf(cell);
        const below = (tr.nextElementSibling || addRow(cell.closest('table'))).children[col];
        placeCaret(below, true); changed(); return;
      }
      if (k === 'Backspace') {
        const t = cell.closest('table');
        if (!t.textContent.trim()) { e.preventDefault(); const p = t.previousElementSibling; t.remove(); if (p) placeCaret(p, true); changed(); }
      }
      return;
    }
    let blk = curBlock(root); if (!blk) return;
    if (isRow(blk) && !mod && !e.isComposing && rowKey(e, blk)) return;
    if (k === 'Enter' && !mod && !e.isComposing) {
      e.preventDefault();
      blk = clearSelection(root) || blk;
      const ty = typeOf(blk);
      if (LISTY.includes(ty) && !blk.textContent.trim()) {
        if (indOf(blk) > 0) blk.dataset.ind = indOf(blk) - 1; else setType(blk, 'p');
        changed(); return;
      }
      splitBlock(blk, LISTY.includes(ty) ? ty : 'p');
      changed(); return;
    }
    if (k === 'Backspace' && caretAtStart(blk)) {
      const ty = typeOf(blk);
      if (ty !== 'p' && ty !== 'title') { e.preventDefault(); setType(blk, 'p'); changed(); return; }
      const prev = blk.previousElementSibling;
      if (prev && prev.matches('.b-img, .b-table')) {
        e.preventDefault();
        if (!blk.textContent.trim()) { blk.remove(); const up = prev.previousElementSibling; if (up) placeCaret(up, true); }
        changed(); return;
      }
    }
    if (k === 'Tab') {
      e.preventDefault();
      if (blk.matches('.b-ul, .b-ol, .b-task')) { blk.dataset.ind = Math.max(0, Math.min(5, indOf(blk) + (e.shiftKey ? -1 : 1))); changed(); }
      else if (!e.shiftKey) document.execCommand('insertText', false, '\t');
    }
  });

  // Keys in the day's rows: Enter and Tab go down the page, Backspace closes the gap. True when handled.
  function rowKey(e, row) {
    const k = e.key, next = row.nextElementSibling, prev = row.previousElementSibling;
    if (k === 'Tab') {
      const to = e.shiftKey ? prev : next;
      e.preventDefault(); if (to && !to.matches('.b-img, .b-table')) placeCaret(to, true);
      return true;
    }
    if (!getSelection().isCollapsed) return false;
    if (k === 'Enter') {
      const r = document.createRange(); r.selectNodeContents(row); r.setStart(getSelection().anchorNode, getSelection().anchorOffset);
      if (r.toString().trim()) return false;   // in the middle of a line: split it
      if (isRow(next) && isEmpty(next)) { e.preventDefault(); placeCaret(next); return true; }
      if (!isEmpty(row)) return false;         // last line written: one more row
      e.preventDefault();
      if (isRow(next)) placeCaret(next);
      else if (next) {                         // done with the list: on to the section below
        const under = next.nextElementSibling;
        placeCaret(/b-h[1-3]/.test(next.className) && under && !under.matches('.b-img, .b-table') ? under : next, true);
      } else { const h = newBlock('h2'), p = newBlock('p'); h.textContent = 'Notes'; row.after(h, p); placeCaret(p); changed(); }
      return true;
    }
    if (k === 'Backspace' && caretAtStart(row)) {
      e.preventDefault();
      if (!isRow(prev)) return true;
      if (isEmpty(row)) { row.remove(); placeCaret(prev, true); }
      else if (isEmpty(prev)) prev.remove();
      else {
        const seam = document.createTextNode(' '); prev.append(seam, ...row.childNodes); row.remove();
        const r = document.createRange(), s = getSelection(); r.setStartAfter(seam); r.collapse(true); s.removeAllRanges(); s.addRange(r);
      }
      changed(); return true;
    }
    return false;
  }

  // Tap the circle to tick a checklist item; tap a link to open it.
  root.addEventListener('mousedown', e => {
    const b = e.target.closest('.b-task');
    if (b && b.parentNode === root) {
      const x = e.clientX - b.getBoundingClientRect().left - indOf(b) * 24;
      if (x >= 0 && x < 28) { e.preventDefault(); toggleTask(b); changed(true); }
    }
  });
  root.addEventListener('click', e => {
    const del = e.target.closest('[data-ned="img-del"]');
    if (del) { e.preventDefault(); const b = del.closest('.b-img'); const n = b.nextElementSibling; b.remove(); if (n) placeCaret(n); changed(true); return; }
    const file = e.target.closest('[data-ned="file-open"]');
    if (file) { e.preventDefault(); onFile?.(file.dataset.id); return; }
    const a = e.target.closest('a[href^="http"]');
    if (a) { e.preventDefault(); window.open(a.href, '_blank', 'noopener'); }
  });

  root.addEventListener('paste', async e => {
    const files = [...(e.clipboardData?.files || [])].filter(takes);
    if (files.length) { e.preventDefault(); onImages(files); return; }
    const text = e.clipboardData?.getData('text/plain')?.replace(/\r/g, '');
    if (text == null) return;
    e.preventDefault();
    // Copied from a Daybook page: its lists, checks and headings come along (plain text loses them).
    const md = ownMarkdown(e.clipboardData.getData('text/html')) || text;
    const row = curBlock(root);
    if (isRow(row) && (md.includes('\n') || /^\s*(?:[-*•☐]|\d{1,2}[.)])\s/.test(md))) {
      const items = R.itemsOf(md, goalSections(root).find(s => s.els.includes(row))?.title);
      if (items) {
        if (items.length) { fillRows(root, clearSelection(root) || row, items, ctx); changed(); }
        return;
      }
    }
    if (!md.includes('\n') && (md === text || !row || row.textContent)) { document.execCommand('insertText', false, text); return; }
    const blk = clearSelection(root);
    const tail = blk ? splitBlock(blk, 'p') : null;
    const tmp = document.createElement('div'); tmp.innerHTML = bodyHTML(md, ctx);
    const kids = [...tmp.children];
    if (tail) { tail.before(...kids); if (!tail.textContent.trim()) tail.remove(); } else root.append(...kids);
    if (blk && !blk.textContent.trim() && !blk.matches('.b-title')) blk.remove();
    placeCaret(kids[kids.length - 1], true);
    changed();
  });
  root.addEventListener('blur', () => { slash.close(); changed(true); });
  return { flush: () => changed(true), reset };
}

// The highlighted lines as plain text with the heading above them: [{text, section}].
export function selectedLines(root) {
  const s = getSelection();
  if (!s.rangeCount || s.isCollapsed || !root.contains(s.anchorNode) || !root.contains(s.focusNode)) return [];
  const range = s.getRangeAt(0), out = [];
  let section = '';
  for (const el of root.children) {
    const ty = typeOf(el), text = el.textContent.replace(/\u00a0/g, ' ').trim();
    if (/^h[1-3]$/.test(ty)) { section = text; continue; }
    if (!text || el.matches('.b-img, .b-table') || !range.intersectsNode(el)) continue;
    // A selection that only touches the end of one line or the start of the next does not take that line.
    const part = document.createRange(); part.selectNodeContents(el);
    if (el.contains(range.startContainer)) part.setStart(range.startContainer, range.startOffset);
    if (el.contains(range.endContainer)) part.setEnd(range.endContainer, range.endOffset);
    if (part.toString().trim()) out.push({ text: R.bare(text), section });
  }
  return out;
}

// Markdown of blocks copied from a Daybook editor, or '' when the copied HTML is from somewhere else.
function ownMarkdown(html) {
  if (!html || !/class="b b-/.test(html)) return '';
  const doc = new DOMParser().parseFromString(html, 'text/html'), box = doc.createElement('div');
  box.setAttribute('data-body-only', '');
  box.append(...[...doc.querySelectorAll('.b')].filter(el => !el.parentElement.closest('.b')));
  return serialize(box).body;
}
// Delete the highlighted text and join its first and last lines. Returns the line with the caret.
function clearSelection(root) {
  const s = getSelection(); if (!s.rangeCount) return null;
  const top = n => { if (n === root) return null; while (n && n.parentNode !== root) n = n.parentNode; return n; };
  const r = s.getRangeAt(0); if (r.collapsed) return curBlock(root);
  const a = top(r.startContainer), b = top(r.endContainer);
  r.deleteContents();
  if (!a || !b || a === b) { if (a) fillEmpty(a); return a || curBlock(root); }
  const mark = document.createTextNode(''); a.append(mark, ...b.childNodes); b.remove();
  const c = document.createRange(); c.setStartBefore(mark); c.collapse(true); s.removeAllRanges(); s.addRange(c);
  if (!a.textContent && !a.querySelector('img, br')) { a.innerHTML = '<br>'; placeCaret(a); }
  return a;
}
// Where the caret is, as [line, characters into it], so undo can put it back.
function caretPos(root) {
  const blk = curBlock(root), s = getSelection(); if (!blk || !blk.contains(s.focusNode)) return null;
  const r = document.createRange(); r.selectNodeContents(blk); r.setEnd(s.focusNode, s.focusOffset);
  return [[...root.children].indexOf(blk), r.toString().length];
}
function setCaret(root, at) {
  const el = at && root.children[Math.min(at[0], root.children.length - 1)]; if (!el) return;
  const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  let n = at[1], t;
  while ((t = w.nextNode())) {
    if (n <= t.nodeValue.length) { const r = document.createRange(), s = getSelection(); r.setStart(t, n); r.collapse(true); s.removeAllRanges(); s.addRange(r); return; }
    n -= t.nodeValue.length;
  }
  placeCaret(el, true);
}

function toggleTask(b) { if (b.dataset.done) delete b.dataset.done; else b.dataset.done = '1'; }
function caretAfter(blk, n) {
  const s = getSelection(); if (!s.rangeCount) return false;
  const r = document.createRange(); r.selectNodeContents(blk); r.setEnd(s.anchorNode, s.anchorOffset);
  return r.toString().length === n;
}
function removePrefix(blk, n) {
  const w = document.createTreeWalker(blk, NodeFilter.SHOW_TEXT);
  let t; while (n > 0 && (t = w.nextNode())) { const cut = Math.min(n, t.nodeValue.length); t.nodeValue = t.nodeValue.slice(cut); n -= cut; }
}
// Split the block at the caret; the text after it moves to a new block of `type`.
function splitBlock(blk, type) {
  const s = getSelection(), r = s.getRangeAt(0);
  r.deleteContents();
  const tail = document.createRange(); tail.setStart(r.startContainer, r.startOffset); tail.setEnd(blk, blk.childNodes.length);
  const frag = tail.extractContents();
  const nb = newBlock(type, indOf(blk)); nb.innerHTML = '';
  nb.append(frag);
  if (!nb.textContent && !nb.querySelector('img')) nb.innerHTML = '<br>';
  nb.querySelectorAll('br').forEach(br => { if (nb.textContent) br.remove(); });
  fillEmpty(blk);
  blk.after(nb); placeCaret(nb);
  return nb;
}
export { TYPES };
