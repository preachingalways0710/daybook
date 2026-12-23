// Run: node --test tests/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isMine, givenTo, groupByPerson } from '../js/assigned.js';

const ctx = { me: 'me@x.com', myName: 'Max', kids: [{ name: 'Tom', also: ['Tommy'] }, { name: 'Bea' }] };
const W = (who, email) => ({ waitingOn: { who, email: email || null } });
test('grouped by person: children in order, together, people with accounts, then other names', () => {
  const list = [W('Plumber'), W('Bea'), { assignee: 'ann@x.com' }, W('tommy'), W('Ann', 'ann@x.com'), W('Tom and Bea'), W('plumber '), W('')];
  assert.deepEqual(groupByPerson(list, ctx, () => 'Ann').map(g => [g.title, g.tasks.length]), [['Tom', 1], ['Bea', 1], ['Tom and Bea', 1], ['Ann', 2], ['Plumber', 2], ['Someone', 1]]);
});
test('what waits on me is mine, not given to others', () => {
  for (const t of [W('Max', 'me@x.com'), W('max'), { assignee: 'me@x.com' }]) { assert.equal(isMine(t, ctx), true); assert.equal(givenTo(t, ctx), null); }
});
test('both: theirs to do, waiting on me', () => {
  const t = { assignee: 'ann@x.com', ...W('Max', 'me@x.com') };
  assert.equal(isMine(t, ctx), true); assert.equal(givenTo(t, ctx).email, 'ann@x.com');
});
test('no name typed yet falls back to who it is assigned to', () => { assert.equal(givenTo({ assignee: 'ann@x.com', ...W('') }, ctx).email, 'ann@x.com'); });
test('plain and signed out', () => {
  assert.equal(givenTo({}, ctx), null); assert.equal(isMine({}, ctx), false);
  assert.equal(isMine({ assignee: null }, { me: '', myName: '', kids: [] }), false);
});
test('what the other parent gave a child joins that group, apart from mine', () => {
  const g = groupByPerson([W('Tom')], ctx, () => '', [{ id: 'o1', title: 'x', kids: ['Tom'], by: 'Ann' }, { id: 'o2', title: 'y', kids: ['Bea'], by: 'Ann' }]);
  assert.deepEqual(g.map(x => [x.title, x.tasks.length, x.others.length]), [['Tom', 1, 1], ['Bea', 0, 1]]);
});
