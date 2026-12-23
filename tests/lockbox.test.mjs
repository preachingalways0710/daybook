import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as B from '../js/lockbox.js';
const FAST = 1000;   // fewer rounds than the app uses, so the tests are quick

test('the right password opens a lock, a wrong one or another lock id does not', async () => {
  const { wrap } = await B.makeLock('L1', 'correct horse', FAST);
  assert.ok(await B.openLock(wrap, 'L1', 'correct horse'));
  assert.equal(await B.openLock(wrap, 'L1', 'Correct horse'), null);
  assert.equal(await B.openLock(wrap, 'L2', 'correct horse'), null);
});
test('new locks use the full number of rounds', async () => assert.equal((await B.makeLock('L1', 'correct horse')).wrap.iter, 600000));
test('a sealed note reads back, shows nothing, and is tied to its id', async () => {
  const { key } = await B.makeLock('L1', 'correct horse', FAST), v = { title: 'Cofre', body: 'ação 1234 🔑' };
  const s = await B.seal(key, 'L1', 'note:a', v);
  assert.deepEqual(await B.unseal(key, 'note:a', s), v);
  assert.doesNotMatch(JSON.stringify(s), /Cofre|1234/);
  assert.notEqual(s.ct, (await B.seal(key, 'L1', 'note:a', v)).ct);
  await assert.rejects(B.unseal(key, 'note:b', s));
});
test('a changed password opens the same notes; the old one no longer does', async () => {
  const { wrap, key } = await B.makeLock('L1', 'correct horse', FAST), s = await B.seal(key, 'L1', 'note:a', 'x');
  assert.equal(await B.changePassword(wrap, 'L1', 'nope nope', 'battery staple', FAST), null);
  const w2 = await B.changePassword(wrap, 'L1', 'correct horse', 'battery staple', FAST);
  assert.equal(await B.openLock(w2, 'L1', 'correct horse'), null);
  assert.equal(await B.unseal(await B.openLock(w2, 'L1', 'battery staple'), 'note:a', s), 'x');
});
test('files seal and open with their type', async () => {
  const { key } = await B.makeLock('L1', 'correct horse', FAST), data = new Uint8Array(100000).map((_, i) => i % 251);
  const s = await B.sealFile(key, 'attachment:f', new Blob([data], { type: 'image/png' }));
  assert.equal(s.type, 'application/octet-stream');
  const o = await B.unsealFile(key, 'attachment:f', s, 'image/png');
  assert.equal(o.type, 'image/png');
  assert.deepEqual(new Uint8Array(await o.arrayBuffer()), data);
});
test('weak passwords and giveaway hints are refused', () => {
  assert.match(B.passwordProblem('short', 'short'), /at least 8/);
  assert.match(B.passwordProblem('long enough', 'long enoug'), /not the same/);
  assert.match(B.passwordProblem('long enough', 'long enough', 'it is Long Enough'), /hint/);
  assert.equal(B.passwordProblem('long enough', 'long enough', 'tape'), '');
});
