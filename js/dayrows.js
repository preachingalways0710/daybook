// The day's ruled rows: the list under a "goals for the day" heading in a journal entry.
//
// On the page they are numbered, ruled lines like a paper planner, five to start (or the number
// the heading begins with). They are stored as plain Markdown checklist lines ("- [ ] text"), so
// Today, sync, backups and older versions read them as before. Pure module: text in, text out.
// The editor keeps the same shape while you type (noteeditor.js, `data-goals`).

export const GOAL_H = /goal|meta|to do today|things to do today/i;
const HEAD = /^#{1,6}\s+(.*)$/, BOLD = /^\*\*(.+)\*\*\s*:?\s*$/;
const TASK = /^\s*[-*•]\s+\[( |x|X)\]\s*(.*)$/;
const KEEP = /^\s*(>|\||!\[|\[[^\]\n]+\]\(att:)/;   // quotes, tables, photos and files stay as they are
const ROW0 = '- [ ] ';

export const headingOf = line => { const m = line.match(HEAD) || line.match(BOLD); return m ? m[1] : null; };
export const rowsFor = heading => { const n = +(/^\W*(\d{1,2})\s/.exec(heading) || [])[1]; return n ? Math.min(12, n) : 5; };
// "- Call Pedro", "2. Call Pedro", "[ ] Call Pedro", "☐ Call Pedro" -> "Call Pedro"
export const bare = line => line.replace(/\u00a0/g, ' ').replace(/^\s*(?:(?:[-*•◦‣☐☑✓]|\d{1,2}[.)])\s+)?(?:\[[ xX]?\]\s*)?/, '').trim();

// The items in a piece of copied text, one per line, without markers, blank lines or the list's own heading.
// null when the text has other headings: then it is more than a list.
export function itemsOf(text, heading = '') {
  const same = s => s.replace(/[#*:]/g, '').trim().toLowerCase(), out = [];
  for (const line of text.replace(/\r/g, '').split('\n')) {
    if (!line.trim() || (heading && same(line) === same(heading))) continue;
    const h = headingOf(line);
    if (h !== null) { if (GOAL_H.test(h)) continue; return null; }
    const t = bare(line); if (t) out.push(t);
  }
  return out;
}

// Markdown with every goals section made of rows. `prose` false leaves sections alone that hold
// only ordinary text (old or imported entries).
export function tidyRows(body, prose = true) {
  const lines = body.split('\n'), out = [];
  for (let i = 0; i < lines.length;) {
    const h = headingOf(lines[i]);
    out.push(lines[i++]);
    if (h === null || !GOAL_H.test(h)) continue;
    const from = i; while (i < lines.length && headingOf(lines[i]) === null) i++;
    const sec = lines.slice(from, i).filter(l => l.trim());
    if (!prose && sec.length && !sec.some(l => TASK.test(l))) { out.push(...lines.slice(from, i)); continue; }
    const want = rowsFor(h), rows = [];
    let n = 0;
    for (const l of sec) {
      if (KEEP.test(l)) { rows.push(l); continue; }
      const m = l.match(TASK);
      rows.push(m ? `- [${m[1] === ' ' ? ' ' : 'x'}] ${m[2]}` : ROW0 + bare(l)); n++;
    }
    while (n > want && rows[rows.length - 1] === ROW0) { rows.pop(); n--; }
    for (; n < want; n++) rows.push(ROW0);
    out.push(...rows);
    if (i < lines.length) out.push('');
  }
  return out.join('\n');
}
