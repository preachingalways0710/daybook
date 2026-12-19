// Run: node --test tests/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { between, beside, first, last, GAP } from '../js/order.js';

const list = [{ id: 'a', order: 1000 }, { id: 'b', order: 2000 }, { id: 'c', order: 3000 }];
const sortIn = (rows, moved) => [...rows, moved].sort((x, y) => x.order - y.order).map(r => r.id);

test('between neighbours is the midpoint', () => assert.equal(between(list[0], list[1]), 1500));
test('between with one side open steps by GAP', () => {
  assert.equal(between(list[2], null), 3000 + GAP);
  assert.equal(between(null, list[0]), 1000 - GAP);
});
test('between with nothing falls back to now', () => assert.ok(between(null, null) > 1e12));
test('beside places before or after the target', () => {
  assert.deepEqual(sortIn(list, { id: 'x', order: beside(list, 'a', false) }), ['x', 'a', 'b', 'c']);
  assert.deepEqual(sortIn(list, { id: 'x', order: beside(list, 'a', true) }), ['a', 'x', 'b', 'c']);
  assert.deepEqual(sortIn(list, { id: 'x', order: beside(list, 'c', true) }), ['a', 'b', 'c', 'x']);
});
test('beside returns null for a missing target', () => assert.equal(beside(list, 'zz', true), null));
test('first and last', () => {
  assert.equal(first(list), 1000 - GAP);
  assert.equal(last(list), 3000 + GAP);
});
test('repeated inserts at the same spot keep a strict order', () => {
  let rows = [...list];
  for (let n = 0; n < 40; n++) { rows.push({ id: 'n' + n, order: beside(rows.sort((x, y) => x.order - y.order), 'b', false) }); }
  rows.sort((x, y) => x.order - y.order);
  const orders = rows.map(r => r.order);
  assert.equal(new Set(orders).size, orders.length);
  assert.equal(rows.at(-2).id, 'b');
});
