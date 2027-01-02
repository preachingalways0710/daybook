// Run: node --test tests/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { taskHome } from '../js/store.js';

test('a to-do moved to a project leaves its area and heading', () =>
  assert.deepEqual(taskHome('project', 'p1'), { projectId: 'p1', areaId: null, headingId: null }));
test('a to-do moved to an area leaves its project and heading', () =>
  assert.deepEqual(taskHome('area', 'a1'), { projectId: null, areaId: 'a1', headingId: null }));
test('no home means Inbox / loose', () =>
  assert.deepEqual(taskHome(null), { projectId: null, areaId: null, headingId: null }));

import { stepDue, dueOf } from '../js/store.js';
const task = (deadline, steps) => ({ deadline, checklist: steps.map(([due, done], i) => ({ id: 'c' + i, title: 's' + i, done: !!done, due })) });
test('stepDue is the earliest open step date', () => {
  assert.equal(stepDue(task(null, [['2026-12-20'], ['2026-12-18', true], ['2026-12-19'], [null]])), '2026-12-19');
  assert.equal(stepDue(task(null, [])), null);
  assert.equal(stepDue({}), null);
});
test('dueOf takes the earlier of deadline and step due', () => {
  assert.equal(dueOf(task('2026-12-25', [['2026-12-20']])), '2026-12-20');
  assert.equal(dueOf(task('2026-12-15', [['2026-12-20']])), '2026-12-15');
  assert.equal(dueOf(task(null, [['2026-12-20']])), '2026-12-20');
  assert.equal(dueOf(task('2026-12-25', [])), '2026-12-25');
  assert.equal(dueOf(task(null, [])), null);
});

import { bodyHTML } from '../js/noteeditor.js';
const ctx = { esc: s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;'), linkify: (s, f) => f(s) };
test('a note file line becomes a file block that keeps its Markdown', () => {
  const h = bodyHTML('[A "b".pdf](att:12345678-abcd)', ctx);
  assert.match(h, /data-md="\[A &quot;b&quot;\.pdf\]\(att:12345678-abcd\)"/);
  assert.match(h, /data-id="12345678-abcd"/);
});
test('a note photo line points to its attachment', () => assert.match(bodyHTML('![](att:12345678-abcd)', ctx), /<img data-att-img="12345678-abcd"/));

import { subscribe, mergeMany, mergeRemote } from '../js/store.js';
test('listeners hear which records changed', () => {
  const rec = (id, at) => ({ id, type: 'entry', body: 'b' + at, updatedAt: at, deviceId: 'd', deleted: false, clock: { body: at, deleted: at } });
  const heard = [], stop = subscribe(ids => heard.push(ids));
  globalThis.indexedDB ??= { open: () => ({}) };
  mergeMany([rec('e1', 1), rec('e2', 1)]);
  mergeMany([rec('e1', 1), rec('e2', 2)]);   // e1 is the same as before
  mergeRemote(rec('e1', 3));
  stop();
  assert.deepEqual(heard, [['e1', 'e2'], ['e2'], ['e1']]);
});
