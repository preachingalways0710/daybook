import test from 'node:test';
import assert from 'node:assert/strict';
import { blockAbove } from '../js/filedrop.js';

const rects = [{ top: 0, height: 40 }, { top: 40, height: 20 }, { top: 60, height: 20 }];

test('a file goes after the block whose middle is above the pointer', () => {
  assert.equal(blockAbove(52, rects), 1);
  assert.equal(blockAbove(69, rects), 1);
  assert.equal(blockAbove(71, rects), 2);
});
test('above everything it goes after the title, below everything at the end', () => {
  assert.equal(blockAbove(-50, rects), 0);
  assert.equal(blockAbove(900, rects), 2);
});
