// Drop files from the computer onto an open note, to-do or journal entry, as if picked with its attach button.
// A drop anywhere else does nothing (the browser would otherwise leave Daybook to show the file).

// Which block a dropped file goes after: the last one whose middle is above the pointer, or the first (the title).
export function blockAbove(y, rects) {
  let i = 0;
  rects.forEach((r, n) => { if (r.top + r.height / 2 <= y) i = n; });
  return i;
}

// zones: [{ sel, label, blocks?: zone => elements, drop: (files, zone, block) => void }]. The first open match wins.
export function initFileDrop({ zones, toast }) {
  let own = false;        // a drag that began inside Daybook, e.g. a photo already in the note
  let mark = null, line = null, timer = 0;
  const hasFiles = e => !!e.dataTransfer && [...e.dataTransfer.types].includes('Files');
  const find = e => {
    for (const z of zones) { const el = e.target.closest?.(z.sel); if (el) return { ...z, el }; }
    return null;
  };
  const blockFor = (z, y) => {
    const all = z.blocks ? z.blocks(z.el) : [];
    return all.length ? all[blockAbove(y, all.map(b => b.getBoundingClientRect()))] : null;
  };
  const hide = () => { clearTimeout(timer); mark?.remove(); mark = line = null; };
  const show = (z, y) => {
    clearTimeout(timer);
    const host = z.el.closest('dialog') || document.body;   // an open dialog covers everything outside it
    if (!mark || mark.parentNode !== host) {
      hide();
      mark = document.createElement('div'); mark.className = 'file-drop'; mark.setAttribute('aria-hidden', 'true');
      line = document.createElement('i');
      const label = document.createElement('span'); label.textContent = z.label;
      mark.append(line, label); host.append(mark);
    }
    const r = z.el.getBoundingClientRect(), b = blockFor(z, y)?.getBoundingClientRect();
    Object.assign(mark.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
    line.hidden = !b || b.bottom < r.top || b.bottom > r.bottom;
    if (b) Object.assign(line.style, { left: b.left - r.left + 'px', top: b.bottom - r.top + 'px', width: b.width + 'px' });
    timer = setTimeout(hide, 1000);   // dragover repeats while a file is held here; if it stops, the drag is over
  };

  document.addEventListener('dragstart', () => { own = true; }, true);
  document.addEventListener('dragend', () => { own = false; hide(); }, true);
  document.addEventListener('pointermove', () => { own = false; }, true);   // no dragend comes when the dragged row was redrawn
  const over = e => {
    if (!hasFiles(e) || e.target.closest?.('input[type="file"]')) return;
    e.preventDefault();
    const z = own ? null : find(e);
    e.dataTransfer.dropEffect = z ? 'copy' : 'none';
    if (z) show(z, e.clientY); else hide();
  };
  document.addEventListener('dragenter', over);
  document.addEventListener('dragover', over);
  // Also fires between two elements inside the zone; the next dragover then cancels the hiding.
  document.addEventListener('dragleave', () => { clearTimeout(timer); timer = setTimeout(hide, 120); });
  document.addEventListener('drop', e => {
    hide();
    if (!hasFiles(e) || e.target.closest?.('input[type="file"]')) return;
    e.preventDefault();
    const z = own ? null : find(e); own = false;
    if (!z) return;
    const items = [...e.dataTransfer.items].filter(i => i.kind === 'file');   // same order as .files
    const dirs = items.map(i => !!i.webkitGetAsEntry?.()?.isDirectory);
    const files = [...e.dataTransfer.files].filter((f, i) => !dirs[i]);
    if (dirs.includes(true)) toast('Folders can’t be attached. Drop the files inside it instead.');
    if (files.length) z.drop(files, z.el, blockFor(z, e.clientY));
  });
}
