import assert from 'node:assert/strict';
import { test } from 'node:test';
import { serialize } from '../js/noteeditor.js';

function block(type, text, done = false) {
  return {
    className: `b b-${type}`,
    textContent: text,
    dataset: done ? { done: '1' } : {},
    childNodes: [{ nodeType: 3, nodeValue: text }],
    matches: () => false,
  };
}

test('a date-titled journal keeps the first heading and checklist in its body', () => {
  const root = {
    hasAttribute: name => name === 'data-body-only',
    children: [block('h2', 'Goals for the day'), block('task', 'Finish the draft', true)],
  };
  assert.deepEqual(serialize(root), { title: '', body: '## Goals for the day\n- [x] Finish the draft' });
});

test('the Notes editor still stores its editable title separately', () => {
  const root = { hasAttribute: () => false, children: [block('title', 'A note'), block('p', 'Body text')] };
  assert.deepEqual(serialize(root), { title: 'A note', body: 'Body text' });
});
