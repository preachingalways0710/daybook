import assert from 'node:assert/strict';
import { test } from 'node:test';
import { goalId, goalLines, planGoals } from '../js/daygoals.js';

const body = (...l) => ['## 5 goals for the day', ...l.map(x => '- ' + x), '', '## Notes', '- [ ] not a goal'].join('\n');
const E = 'entry-1', ids = [0, 1, 2, 3].map(n => goalId(E, n));
// A tiny store: applies a plan the way journal.js does.
function world(tasks = {}) {
  const w = { tasks, links: [], run(b, opt = {}) {
    const p = planGoals({ entryId: E, body: b, links: w.links, get: id => w.tasks[id], ...opt });
    for (const m of p.make) w.tasks[m.id] = { id: m.id, title: m.title, status: 'open' };
    for (const [id, x] of p.set) Object.assign(w.tasks[id], x);
    for (const id of p.drop) w.tasks[id].deleted = true;
    w.links = p.links; return p;
  }, titles: () => Object.values(w.tasks).filter(t => !t.deleted).map(t => (t.status === 'done' ? 'x ' : '') + t.title) };
  return w;
}
const AB = body('[ ] Call Pedro', '[ ] Buy **diesel**', '[ ] ');

test('each written goal becomes one to-do; running again changes nothing', () => {
  const w = world(); w.run(AB);
  assert.deepEqual(w.titles(), ['Call Pedro', 'Buy diesel']);
  const p = w.run(AB);
  assert.equal(p.body, AB); assert.deepEqual([p.make, p.set, p.drop], [[], [], []]);
  assert.match(goalId(E, 0), /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-a[0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.equal(new Set(ids).size, 4);
});
test('checks and renames go both ways', () => {
  const w = world(); w.run(AB);
  w.tasks[ids[0]].status = 'done'; w.tasks[ids[1]].title = 'Buy gas';
  const p = w.run(AB);
  assert.deepEqual(goalLines(p.body).map(l => [l.text, l.done]), [['Call Pedro', true], ['Buy gas', false]]);
  w.run(p.body.replace('[x] Call Pedro', '[ ] Call Pedro').replace('[ ] Buy gas', '[x] Buy gas now'));
  assert.deepEqual(w.titles(), ['Call Pedro', 'x Buy gas now']);
});
test('removing a line takes only its own untouched to-do along', () => {
  const w = world(); w.run(body('[ ] A', '[ ] B', '[ ] C'));
  w.tasks[ids[1]].notes = 'keep me';
  w.run(body('[ ] C', '[ ] D'));
  assert.deepEqual(w.titles().sort(), ['B', 'C', 'D']);
});
test('a to-do deleted on Today does not come back while its line stays', () => {
  const w = world(); w.run(AB); w.tasks[ids[0]].deleted = true;
  const p = w.run(AB); assert.equal(p.make.length, 0); assert.equal(p.body, AB);
});
test('links lost in a sync conflict find their to-dos again', () => {
  const w = world(); w.run(AB); w.links = w.links.slice(0, 1);
  assert.equal(w.run(AB).make.length, 0); assert.equal(w.links.length, 2);
});
test('an open to-do with the same name is used instead of a second one', () => {
  const w = world({ t9: { id: 't9', title: 'Call Pedro', status: 'open' } });
  const p = w.run(AB, { find: (t, used) => t === 'Call Pedro' && !used.has('t9') ? 't9' : null });
  assert.deepEqual(p.took, ['t9']); assert.deepEqual(w.titles(), ['Call Pedro', 'Buy diesel']);
  w.run(body('[ ] Buy **diesel**')); assert.ok(!w.tasks.t9.deleted);
});
test('other days, and goals written down as done, make no to-dos', () => {
  assert.equal(world().run(AB, { create: false }).make.length, 0);
  assert.equal(world().run(body('[x] Walked')).make.length, 0);
});
