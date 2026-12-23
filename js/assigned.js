// Who has a to-do: the "Assigned to Others" list (route #/waiting) and "Assigned to Me".
// Waiting on a person and assigning them (shared projects) are both "they have it";
// waiting on wins when a to-do has both. Pure, see tests/assigned.test.mjs.
import { kidNorm, kidsNamed } from './kidnames.js';

const isMe = (w, ctx) => w.email ? w.email === ctx.me : !!ctx.myName && kidNorm(w.who) === kidNorm(ctx.myName);
// ctx: { me: my email, myName, kids: [{name, also}] }
export const isMine = (t, ctx) => !!ctx.me && (t.assignee === ctx.me || (!!t.waitingOn && isMe(t.waitingOn, ctx)));
// null (nobody else), or { key, rank, kids?, email?, name? } for the person's group.
export function givenTo(t, ctx) {
  const w = t.waitingOn;
  if (w && !isMe(w, ctx)) {
    if (w.email) return { key: w.email, rank: 100, email: w.email };
    const kids = kidsNamed(w.who, ctx.kids);
    // One child, or several together ("Tom and Bea" is its own group after the single ones).
    if (kids.length) return { key: 'kids:' + kids.join('+'), rank: kids.length > 1 ? 50 : ctx.kids.findIndex(k => k.name === kids[0]), kids };
    if (kidNorm(w.who)) return { key: 'name:' + kidNorm(w.who), rank: 200, name: w.who.trim() };
  }
  if (t.assignee && t.assignee !== ctx.me) return { key: t.assignee, rank: 100, email: t.assignee };
  return w && !isMe(w, ctx) ? { key: '', rank: 999, name: '' } : null;
}
// others: what the other parent gave the kids (Y.otherParent().tasks), listed apart in the child's group.
export function groupByPerson(tasks, ctx, label, others = []) {
  const by = new Map();
  for (const t of [...tasks, ...others]) {
    const theirs = !!t.by, p = givenTo(theirs ? { waitingOn: { who: t.kids.join(', ') } } : t, ctx); if (!p) continue;
    if (!by.has(p.key)) by.set(p.key, { rank: p.rank, title: p.kids ? p.kids.join(' and ') : p.email ? label(p.email) : p.name || 'Someone', tasks: [], others: [] });
    by.get(p.key)[theirs ? 'others' : 'tasks'].push(t);
  }
  return [...by.values()].sort((a, b) => a.rank - b.rank || a.title.localeCompare(b.title));
}
