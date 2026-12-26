// Apple Notes–style editor for Daybook notes.
//
// Notes stay stored as plain Markdown (title + body), so sync, backups and the
// Claude connector are unchanged. This module turns that Markdown into an
// editable page (one block per line) and back:
//   first line = title, "# " title style, "## " heading, "### " subheading,
//   "- " bullets, "1. " numbered, "- [ ] " / "- [x] " checklist, "> " quote,
//   "| a | b |" table, "![](att:<id>)" photo and "[name.pdf](att:<id>)" file (attachment records
//   with noteId; older notes hold photos as "![](data:image/...)"), **bold**, *italic*, ~~strike~~.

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
  const lines = [];
  for (const el of kids.slice(hasTitle ? 1 : 0)) {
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

// Keep every child a block, with a title first in editors that have one.
export function normalize(root) {
  for (const c of [...root.childNodes]) {
    if (c.nodeType === 3) { if (!c.nodeValue.trim()) { c.remove(); continue; } const d = newBlock('p'); d.textContent = c.nodeValue; c.replaceWith(d); }
    else if (c.nodeType === 1 && !c.classList.contains('b')) {
      if (c.tagName === 'BR') { c.remove(); continue; }
      c.classList.add('b'); if (!/\bb-\w/.test(c.className)) c.classList.add('b-p');
    }
  }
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
  const changed = (now) => {
    normalize(root); clearTimeout(timer);
    if (now) onChange(serialize(root)); else timer = setTimeout(() => onChange(serialize(root)), 350);
  };

  root.addEventListener('input', e => {
    const blk = curBlock(root);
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
    changed();
  });

  root.addEventListener('keydown', e => {
    if (slash.key(e)) return;
    const mod = e.metaKey || e.ctrlKey;
    const k = e.key;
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
    const blk = curBlock(root); if (!blk) return;
    if (k === 'Enter' && !mod && !e.isComposing) {
      e.preventDefault();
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
    const text = e.clipboardData?.getData('text/plain');
    if (text == null) return;
    e.preventDefault();
    if (!text.includes('\n')) { document.execCommand('insertText', false, text); return; }
    const blk = curBlock(root);
    const tail = blk ? splitBlock(blk, 'p') : null;
    const tmp = document.createElement('div'); tmp.innerHTML = bodyHTML(text.replace(/\r/g, ''), ctx);
    const kids = [...tmp.children];
    if (tail) { tail.before(...kids); if (!tail.textContent.trim()) tail.remove(); } else root.append(...kids);
    if (blk && !blk.textContent.trim() && !blk.matches('.b-title')) blk.remove();
    placeCaret(kids[kids.length - 1], true);
    changed();
  });
  root.addEventListener('blur', () => { slash.close(); changed(true); });
  return { flush: () => changed(true) };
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
