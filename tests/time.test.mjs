import { test } from 'node:test';
import assert from 'node:assert/strict';
import { entries, sum, readLength, fmtMin, clock } from '../js/time.js';

test('sessions and older focus minutes add up, over days', () => {
  const times = [{ id: 'a', date: '2026-12-24', min: 30, projectId: 'p' }, { id: 'b', date: '2026-12-23', min: 60, projectId: 'p' }];
  const list = entries(times, [{ id: 't', projectId: 'p', focusMin: 50, focusDays: { '2026-12-22': 25 } }, { id: 'u', projectId: 'p', focusMin: 0 }]);
  assert.equal(sum(list), 140);
  assert.equal(sum(list, '2026-12-23'), 90);
  assert.equal(list.filter(e => !e.day)[0].min, 25);   // the part whose day is not known
});
test('typed lengths', () => {
  assert.equal(readLength('1', '30'), 90);
  assert.equal(readLength('1.5', ''), 90);
  assert.equal(readLength('1,5', ''), 90);
  assert.equal(readLength('', '45'), 45);
  assert.equal(readLength('', ''), null);
  assert.equal(readLength('25', ''), null);
});
test('how times read', () => {
  assert.equal(fmtMin(45), '45m'); assert.equal(fmtMin(60), '1h'); assert.equal(fmtMin(725), '12h 5m');
  assert.equal(clock(3723000), '1:02:03');
});
