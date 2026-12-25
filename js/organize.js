// Organize: a short question flow that helps set today's priorities.
// Closed by default; tap Organize on Today or Inbox to start it.
// One question at a time; nothing changes until you answer. Skip hides a
// question for a week. Built-in rules, no AI and no network.
import * as S from './store.js';

const SKIP_KEY = 'daybook-org-skip';
const DAY = 86400000;

const skips = () => { try { return JSON.parse(localStorage.getItem(SKIP_KEY)) || {}; } catch { return {}; } };
export function skip(key) {
  const s = skips(), now = Date.now();
  for (const k in s) if (s[k] < now) delete s[k];
  s[key] = now + 7 * DAY;
  localStorage.setItem(SKIP_KEY, JSON.stringify(s));
}

const days = (from, to) => Math.round((new Date(to + 'T12:00:00') - new Date(from + 'T12:00:00')) / DAY);
const ageDays = t => Math.floor((Date.now() - (t.createdAt || Date.now())) / DAY);
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
function activeProject(t) { const p = t.projectId && S.get(t.projectId); return !p || p.status === 'open'; }
export const inToday = t => (t.when && t.when !== 'someday' && t.when <= S.today()) || (t.deadline && t.deadline <= S.today());

// Each question: { key, task?, q, options: [[label, patch]] } or { key, kind: 'pick', q, tasks }
export function questions() {
  const today = S.today(), tomorrow = S.addDays(today, 1), sk = skips(), now = Date.now();
  const open = S.list('task', t => t.status === 'open' && activeProject(t));
  const out = [];
  const add = q => { if (!(sk[q.key] > now)) out.push(q); };
  const todays = open.filter(inToday);

  // 1. Carried over: planned for an earlier day and still open.
  for (const t of todays.filter(t => t.when && t.when !== 'someday' && t.when < today).slice(0, 5)) {
    const n = days(t.when, today);
    add({ key: `late:${t.id}:${t.when}`, task: t, q: `Planned ${n === 1 ? 'yesterday' : plural(n, 'day') + ' ago'}. Still doing it today?`,
      options: [['Yes, today', { when: today }], ['Tomorrow', { when: tomorrow }], ['Next', S.toNext()], ['Someday', { when: 'someday' }]] });
  }
  // 2. Deadlines coming up that are not on Today yet.
  for (const t of open.filter(t => !inToday(t) && t.deadline && days(today, t.deadline) <= 3).slice(0, 3)) {
    const d = days(today, t.deadline);
    add({ key: `due:${t.id}:${t.deadline}`, task: t, q: `Due ${d === 1 ? 'tomorrow' : `in ${d} days`}. Work on it today?`,
      options: [['Yes, today', { when: today }], ['Not yet', null]] });
  }
  // 3. What matters most: pick from what is already on Today.
  if (todays.length >= 3) add({ key: `pick:${today}`, kind: 'pick', q: 'Which of these matter most today? They go to the top.', tasks: todays });
  // 4. Waiting too long.
  for (const t of open.filter(t => t.waitingOn && t.waitingOn.since && days(t.waitingOn.since, today) >= 7 && !inToday(t)).slice(0, 3)) {
    add({ key: `wait:${t.id}:${t.waitingOn.since}`, task: t, q: `Waiting on ${t.waitingOn.who || 'someone'} for ${plural(days(t.waitingOn.since, today), 'day')}. Follow up today?`,
      options: [['Yes, today', { when: today }], ['Not yet', null]] });
  }
  // 5. Old Inbox items.
  for (const t of open.filter(t => !t.projectId && !t.areaId && !t.when && !t.nextAt && !t.waitingOn && ageDays(t) >= 14).slice(0, 3)) {
    add({ key: `old:${t.id}`, task: t, q: `In the Inbox for ${plural(ageDays(t), 'day')}. What now?`,
      options: [['Today', { when: today }], ['Next', S.toNext()], ['Someday', { when: 'someday' }], ['Keep in Inbox', null]] });
  }
  // 6. Shared to-dos you gave someone that haven't moved in a week: nudge them (a notification).
  const me = (() => { try { return JSON.parse(localStorage.getItem('daybook-session'))?.user?.email || ''; } catch { return ''; } })();
  for (const t of open.filter(t => me && t.assignee && t.assignee !== me && (now - (t.updatedAt || now)) / DAY >= 7).slice(0, 3)) {
    const who = t.assignee.split('@')[0].split(/[._+-]/)[0].replace(/^./, c => c.toUpperCase());
    add({ key: `nudge:${t.id}:${t.updatedAt}`, task: t, q: `Assigned to ${who}, no change for ${plural(Math.floor((now - t.updatedAt) / DAY), 'day')}. Nudge ${who}?`,
      options: [[`Nudge ${who}`, { nudge: true }], ['Not yet', null]] });
  }
  // 7. Stalled projects: open to-dos, but nothing in them has changed for 3 weeks (Settings › Features).
  let pf = {}; try { pf = JSON.parse(localStorage.getItem('daybook.prefs') || '{}'); } catch {}
  if (pf.features?.stalled ?? !pf.light) {
    for (const p of S.list('project', p => p.status === 'open' && p.when !== 'someday' && p.title !== 'Welcome to Daybook')) {
      const ts = open.filter(t => t.projectId === p.id); if (!ts.length) continue;
      const last = Math.max(p.updatedAt || 0, ...ts.map(t => t.updatedAt || t.createdAt || 0));
      const idle = Math.floor((now - last) / DAY); if (idle < 21) continue;
      add({ key: `stall:${p.id}:${Math.floor(last / DAY)}`, task: p, q: `Nothing has moved in this project for ${plural(Math.floor(idle / 7), 'week')}. What next?`,
        options: [['Pick a next step', { open: true }], ['Complete it', { status: 'done', completedAt: now }], ['It’s fine', null]] });
      if (out.filter(q => q.key.startsWith('stall:')).length >= 2) break;
    }
  }
  // Weekly review, Friday to Sunday: tidy projects and Someday before the new week.
  if (isReviewDay()) {
    const wk = weekKey(), stamp = Date.now();
    for (const p of S.list('project', p => p.status === 'open' && p.title !== 'Welcome to Daybook' && !open.some(t => t.projectId === p.id) && ageDays(p) >= 3).slice(0, 5))
      add({ key: `rv-proj:${p.id}:${wk}`, task: p, q: 'Weekly review: no to-dos left in this project. Is it done?',
        options: [['Complete it', { status: 'done', completedAt: stamp }], ['Keep it', null]] });
    for (const t of open.filter(t => t.when === 'someday' && (now - (t.updatedAt || t.createdAt || now)) / DAY >= 30).slice(0, 5))
      add({ key: `rv-some:${t.id}:${wk}`, task: t, q: `Weekly review: on Someday for ${plural(Math.floor((now - (t.updatedAt || t.createdAt)) / DAY), 'day')}. Still want it?`,
        options: [['Keep it', null], ['Next week', { when: nextMonday() }], ['Cancel it', { status: 'canceled', completedAt: stamp }]] });
  }
  return out;
}
export const isReviewDay = () => [5, 6, 0].includes(new Date().getDay());
function weekKey() { const d = new Date(); d.setDate(d.getDate() - ((d.getDay() + 2) % 7)); return S.iso(d); }   // the Friday that started this review
function nextMonday() { let d = S.addDays(S.today(), 1); while (new Date(d + 'T12:00:00').getDay() !== 1) d = S.addDays(d, 1); return d; }
