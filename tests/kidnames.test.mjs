// Run: node --test tests/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { kidsNamed, parseKids, kidsText } from '../js/kidnames.js';

const kids = [{ name: 'Tom', also: ['Tommy'] }, { name: 'Béa', also: [] }];
test('finds a child by name, other spelling, capitals and accents', () => {
  for (const w of ['Tom', 'tommy', ' TOM ', '@Tom']) assert.deepEqual(kidsNamed(w, kids), ['Tom']);
  assert.deepEqual(kidsNamed('bea', kids), ['Béa']);
});
test('a to-do can wait on more than one', () => {
  for (const w of ['Tom and Bea', 'Tom, Bea', 'tom & bea', 'Tom e Bea', 'Tom/Bea']) assert.deepEqual(kidsNamed(w, kids), ['Tom', 'Béa']);
});
test('other people are left out', () => {
  for (const w of ['', null, 'Tomas', "Tom's teacher", 'Tom Smith', 'Mechanic']) assert.deepEqual(kidsNamed(w, kids), []);
});
test('the names box round-trips', () => {
  assert.deepEqual(parseKids('Tom / Tommy\n\n  Béa \n'), kids);
  assert.equal(kidsText(kids), 'Tom / Tommy\nBéa');
});
