// Where a record sits in its list. Every record has a numeric `order` and lists sort by it (S.list).
// To place a record between two neighbours it gets the midpoint of theirs, so only the moved
// record changes (and only it syncs). Pure functions: no DOM, no store. Tested in tests/order.test.mjs.
export const GAP = 1000;

// Order for a record placed after `prev` and before `next` (either may be missing).
export function between(prev, next) {
  if (prev && next) return (prev.order + next.order) / 2;
  if (prev) return prev.order + GAP;
  if (next) return next.order - GAP;
  return Date.now();
}
// Order for a record placed just before (or after) `targetId` among `siblings`
// (sorted by order, without the record being moved). null if the target is not there.
export function beside(siblings, targetId, after) {
  const i = siblings.findIndex(r => r.id === targetId);
  if (i < 0) return null;
  return after ? between(siblings[i], siblings[i + 1]) : between(siblings[i - 1], siblings[i]);
}
export const first = siblings => between(null, siblings[0]);
export const last = siblings => between(siblings[siblings.length - 1], null);
