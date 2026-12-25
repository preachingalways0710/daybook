import { test } from 'node:test';
import assert from 'node:assert/strict';
import { leftover, isStale } from '../js/next.js';
import { isNext, toNext } from '../js/store.js';

const T = '2026-12-24';
test('planned for an earlier day is a leftover; today, later and undated are not', () => {
  assert.equal(leftover({ when: '2026-12-23' }, T), 'day');
  assert.equal(leftover({ when: T }, T), null);
  assert.equal(leftover({ when: '2026-12-25' }, T), null);
  assert.equal(leftover({ when: null }, T), null);
  assert.equal(leftover({ when: 'someday' }, T), null);
});
test('deadlines: due today never asks, passed asks about the deadline until kept for today', () => {
  assert.equal(leftover({ when: '2026-12-20', deadline: T }, T), null);
  assert.equal(leftover({ when: 'someday', deadline: '2026-12-17' }, T), 'deadline');
  assert.equal(leftover({ when: T, deadline: '2026-12-17' }, T), null);
  assert.equal(leftover({ when: '2026-12-20', deadline: '2026-12-30' }, T), 'day');
});
test('Next has no date, and asks after 30 days', () => {
  const now = Date.now(), t = toNext();
  assert.ok(isNext(t));
  assert.ok(!isNext({ ...t, when: T }));
  assert.ok(!isStale({ when: null, nextAt: now - 29 * 86400000 }, now));
  assert.ok(isStale({ when: null, nextAt: now - 30 * 86400000 }, now));
});
