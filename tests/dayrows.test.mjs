import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bare, itemsOf, tidyRows } from '../js/dayrows.js';

const E = '- [ ] ';
test('plain pasted lines under the goals heading become rows, padded to five', () => {
  assert.equal(tidyRows('## 5 goals for the day\nCall Pedro\n\nBuy diesel\n\n## General thoughts\nHi'),
    `## 5 goals for the day\n- [ ] Call Pedro\n- [ ] Buy diesel\n${E}\n${E}\n${E}\n\n## General thoughts\nHi`);
});
test('tidying twice changes nothing, and checked rows stay checked', () => {
  const once = tidyRows('**Goals**\n- [x] One\n2. Two\n> a quote\n\n## Next\n- a bullet');
  assert.equal(tidyRows(once), once);
  assert.match(once, /- \[x\] One\n- \[ \] Two\n> a quote/);
  assert.match(once, /## Next\n- a bullet$/);
});
test('more than five are kept, spare empty rows go', () => {
  const six = Array.from({ length: 6 }, (_, i) => `- [ ] ${i}`).join('\n');
  assert.equal(tidyRows(`## Goals\n${six}\n${E}\n${E}`), `## Goals\n${six}`);
});
test('the heading can ask for another number; a year is not a number of rows', () => {
  assert.equal(tidyRows('## 3 goals').split('\n').length, 4);
  assert.equal(tidyRows('## Goals 2027').split('\n').length, 6);
});
test('older entries with only ordinary text are left alone', () => {
  const old = '## Goals\nWe talked about goals.\n\nIt was good.';
  assert.equal(tidyRows(old, false), old);
});
test('copied text becomes items', () => {
  assert.equal(bare('- [x] Call'), 'Call');
  assert.equal(bare('3 John 1:4 study'), '3 John 1:4 study');
  assert.deepEqual(itemsOf('5 goals for the day\n- One\n\n2) Two\n☐ Three', '5 goals for the day'), ['One', 'Two', 'Three']);
  assert.equal(itemsOf('## Goals\n- One\n## Notes\nText'), null);
});
