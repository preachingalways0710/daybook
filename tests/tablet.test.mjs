import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.matchMedia ??= () => ({ matches: false, addEventListener() {} });
const { tucksSidebar } = await import('../js/tablet.js');

test('wide screens tuck the sidebar on an iPad in portrait only', () => {
  assert.equal(tucksSidebar('calendar', true, true), true);
  assert.equal(tucksSidebar('note', true, true), true);
  assert.equal(tucksSidebar('calendar', true, false), false);   // landscape
  assert.equal(tucksSidebar('calendar', false, true), false);   // a narrow window on a Mac
  assert.equal(tucksSidebar('today', true, true), false);
});
