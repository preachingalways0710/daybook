import test from 'node:test';
import assert from 'node:assert/strict';
import { moveItem, orderedItems } from '../js/sidebar-order.js';

test('sidebar order keeps saved visible keys and appends newly available views', () => {
  assert.deepEqual(orderedItems(['today', 'next', 'planner', 'goals'], ['goals', 'planner', 'missing']), ['goals', 'planner', 'today', 'next']);
});

test('sidebar order ignores duplicate saved keys', () => {
  assert.deepEqual(orderedItems(['today', 'planner'], ['planner', 'planner']), ['planner', 'today']);
});

test('moving a sidebar item above or below another item', () => {
  const start = ['today', 'next', 'goals', 'planner'];
  assert.deepEqual(moveItem(start, 'planner', 'next'), ['today', 'planner', 'next', 'goals']);
  assert.deepEqual(moveItem(start, 'planner', 'next', true), ['today', 'next', 'planner', 'goals']);
});

test('moving a missing or same sidebar item leaves the order unchanged', () => {
  const start = ['today', 'planner'];
  assert.deepEqual(moveItem(start, 'today', 'missing'), start);
  assert.deepEqual(moveItem(start, 'planner', 'planner'), start);
});
