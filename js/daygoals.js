// Goals for the day as to-dos: each line under a "goals" heading in today's journal entry is an
// ordinary to-do on Today. The entry keeps `goalTasks`, one link per line: { id, text, done } with the
// line as it was when line and to-do last agreed. Comparing both with the link shows which one changed,
// so a rename or a check goes across either way. Pure module: no DOM, no store (js/journal.js applies the plan).
import { GOAL_H, bare, headingOf } from './dayrows.js';

const TASK = /^\s*[-*]\s+\[( |x|X)\]\s*(.*)$/;
export const plain = s => String(s || '').replace(/[*_~`]/g, '').replace(/\s+/g, ' ').trim();

// Written lines of the goals sections: [{ i (line number), text, done }].
export function goalLines(body) {
  const out = []; let on = false;
  body.split('\n').forEach((l, i) => {
    const h = headingOf(l);
    if (h !== null) { on = GOAL_H.test(h); return; }
    const m = on && l.match(TASK);
    if (m && plain(m[2])) out.push({ i, text: m[2].trim(), done: m[1] !== ' ' });
  });
  return out;
}

// The same line always gets the same id, so two devices that both make its to-do make one, not two.
export function goalId(entryId, n) {
  const hash = seed => { let h = seed; for (const c of `${entryId}#${n}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822507); return ((h ^ (h >>> 13)) >>> 0).toString(16).padStart(8, '0'); };
  const x = hash(2166136261) + hash(3335557771) + hash(1540483477) + hash(2654435761);
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-4${x.slice(13, 16)}-a${x.slice(17, 20)}-${x.slice(20)}`;
}

// Which link belongs to which line: same text first, then the same place or a line still being written.
function match(lines, links) {
  const pair = new Map(), free = new Set(links.keys());
  const take = (l, j) => { pair.set(l, links[j]); free.delete(j); };
  for (const l of lines) for (const j of free) if (links[j].text === l.text) { take(l, j); break; }
  lines.forEach((l, k) => {
    if (pair.has(l)) return;
    for (const j of free) if (links[j].text.startsWith(l.text) || l.text.startsWith(links[j].text)) { take(l, j); return; }
    if (lines.length >= links.length && free.has(k)) take(l, k);   // with a line taken out, places have shifted
  });
  return { pair, gone: [...free].map(j => links[j]) };
}

// What to do so that lines and to-dos agree.
//   get(id): the to-do, deleted ones too, or undefined. find(title): an open to-do for today or earlier to use instead of a new one.
//   create: false in entries of other days: their lines no longer turn into to-dos.
// Returns { body, links, make: [{ id, title, after }], set: [[id, patch]], drop: [id], took: [id] }.
export function planGoals({ entryId, body, links = [], get, find = () => null, create = true }) {
  const rows = body.split('\n'), lines = goalLines(body), { pair, gone } = match(lines, links);
  const out = { body, links: [], make: [], set: [], drop: [], took: [] };
  const live = id => { const t = get(id); return t && !t.deleted ? t : null; };
  const used = new Set(links.map(l => l.id));
  const own = new Set(Array.from({ length: 60 }, (_, n) => goalId(entryId, n)));
  let after = null;
  for (const line of lines) {
    let link = pair.get(line), { text, done } = line;
    if (!link) {
      if (!create) continue;
      const same = [...own].find(id => !used.has(id) && live(id) && plain(live(id).title) === plain(text));
      const other = same || done ? null : find(plain(text), used);
      if (same || other) {
        const id = same || other; if (other) out.took.push(id);
        link = { id, text, done: live(id).status === 'done' };
      } else {
        if (done) continue;   // written down as already done: nothing left to do
        const id = [...own].find(x => !used.has(x) && !get(x)); if (!id) continue;
        used.add(id); out.make.push({ id, title: plain(text), after });
        out.links.push({ id, text, done }); after = id; continue;
      }
      used.add(link.id);
    }
    const t = live(link.id);
    if (t) {
      const patch = {};
      if (plain(text) !== plain(link.text)) patch.title = plain(text);
      else if (plain(t.title) && plain(t.title) !== plain(link.text)) text = bare(t.title.replace(/\s+/g, ' ')) || text;
      const isDone = t.status === 'done';
      if (done !== link.done) { if (done !== isDone) patch.status = done ? 'done' : 'open'; }
      else done = isDone;
      if (patch.title === t.title) delete patch.title;
      if (Object.keys(patch).length) out.set.push([t.id, patch]);
      after = t.id;
    }
    if (text !== line.text || done !== line.done) rows[line.i] = `- [${done ? 'x' : ' '}] ${text}`;
    out.links.push({ id: link.id, text, done });
  }
  // A line taken out of the entry takes its to-do along, unless something was added to it or it is done.
  for (const l of gone) {
    const t = live(l.id);
    if (t && own.has(t.id) && t.status === 'open' && !t.notes && !t.checklist?.length && !t.projectId && !t.areaId && !t.deadline && !t.tagIds?.length && !t.waitingOn && !t.repeat) out.drop.push(t.id);
  }
  out.body = rows.join('\n');
  return out;
}
