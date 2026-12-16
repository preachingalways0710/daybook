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
      options: [['Yes, today', { when: today }], ['Tomorrow', { when: tomorrow }], ['Someday', { when: 'someday' }]] });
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
  for (const t of open.filter(t => !t.projectId && !t.areaId && !t.when && !t.waitingOn && ageDays(t) >= 14).slice(0, 3)) {
    add({ key: `old:${t.id}`, task: t, q: `In the Inbox for ${plural(ageDays(t), 'day')}. What now?`,
      options: [['Today', { when: today }], ['Someday', { when: 'someday' }], ['Keep in Inbox', null]] });
  }
  return out;
}
