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
