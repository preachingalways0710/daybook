// Run: node --test tests/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerActions, runAction, hasAction } from '../js/actions.js';

test('a registered action runs with its element and event', () => {
  let got = null;
  registerActions('click', { 't-one': (el, e) => { got = [el, e]; } });
  assert.equal(runAction('click', 't-one', 'EL', 'EV'), true);
  assert.deepEqual(got, ['EL', 'EV']);
});
test('unknown or empty actions are left to the caller', () => {
  assert.equal(runAction('click', 't-none', null, null), false);
  assert.equal(runAction('click', undefined, null, null), false);
});
test('kinds are separate', () => {
  registerActions('submit', { 't-two': () => {} });
  assert.equal(hasAction('submit', 't-two'), true);
  assert.equal(hasAction('click', 't-two'), false);
});
