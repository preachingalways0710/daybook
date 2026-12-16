// Organize: a light morning panel with suggestions (top 3 for today and some
// tidy-up ideas). Built-in rules, no AI and no network. Nothing changes until
// you tap a suggestion's button; Skip hides it for a week.
import * as S from './store.js';

const SKIP_KEY = 'daybook-org-skip';
const SEEN_KEY = 'daybook-org-morning';
const DAY = 86400000;

const skips = () => { try { return JSON.parse(localStorage.getItem(SKIP_KEY)) || {}; } catch { return {}; } };
export function skip(key) {
  const s = skips(), now = Date.now();
  for (const k in s) if (s[k] < now) delete s[k];
  s[key] = now + 7 * DAY;
  localStorage.setItem(SKIP_KEY, JSON.stringify(s));
}
// The morning panel opens by itself once a day on Today, until "Done for today".
export const morningDue = () => localStorage.getItem(SEEN_KEY) !== S.today();
export const doneForToday = () => localStorage.setItem(SEEN_KEY, S.today());

const days = (from, to) => Math.round((new Date(to + 'T12:00:00') - new Date(from + 'T12:00:00')) / DAY);
const ageDays = t => Math.floor((Date.now() - (t.createdAt || Date.now())) / DAY);
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

function activeProject(t) { const p = t.projectId && S.get(t.projectId); return !p || p.status === 'open'; }

// Every suggestion: { key, group, task, why, yes: [label, patch], alt?: [label, patch] }
export function suggestions() {
  const today = S.today(), sk = skips(), now = Date.now();
  const open = S.list('task', t => t.status === 'open' && activeProject(t));
  const out = [];
  const add = s => { if (!(sk[s.key] > now)) out.push(s); };
  const inToday = t => (t.when && t.when !== 'someday' && t.when <= today) || (t.deadline && t.deadline <= today);

  // Top 3 for today: deadlines first, then what is already planned, then what has waited longest.
  const scored = open.filter(t => t.when !== 'someday' && !t.waitingOn && !(t.when && t.when > today && !(t.deadline && t.deadline <= S.addDays(today, 3))))
    .map(t => {
      let score = Math.min(ageDays(t), 30) / 3, why = '';
      if (t.deadline) {
        const d = days(today, t.deadline);
        if (d < 0) { score += 100 - d; why = `overdue ${plural(-d, 'day')}`; }
        else if (d === 0) { score += 80; why = 'due today'; }
        else if (d <= 3) { score += 60 - d * 5; why = d === 1 ? 'due tomorrow' : `due in ${d} days`; }
      }
      if (t.when && t.when !== 'someday' && t.when <= today) { score += 25; why ||= t.when < today ? `planned ${plural(days(t.when, today), 'day')} ago` : 'planned for today'; }
      why ||= `waiting ${plural(ageDays(t), 'day')}`;
      return { t, score, why };
    })
    .sort((a, b) => b.score - a.score).slice(0, 3);
  const firstOrder = Math.min(0, ...open.filter(inToday).map(t => t.order)) - 3;
  scored.forEach(({ t, why }, i) => add({
    key: `top:${t.id}:${today}`, group: 'top', task: t, why,
    yes: inToday(t) ? ['Put first', { order: firstOrder + i }] : ['Do today', { when: today, order: firstOrder + i }],
  }));

  // Tidy up
  const projects = S.list('project', p => p.status === 'open' && p.title.trim().length >= 4);
  const picked = new Set(scored.map(x => x.t.id));
  for (const t of open) {
    if (out.length > 12) break;
    if (picked.has(t.id)) continue;
    const inbox = !t.projectId && !t.areaId && !t.when && !t.waitingOn;
    if (inbox) {
      const title = t.title.toLowerCase();
      const p = projects.find(p => title.includes(p.title.trim().toLowerCase()));
      if (p) add({ key: `move:${t.id}:${p.id}`, group: 'tidy', task: t, why: `looks like it belongs in ${p.title}`, yes: ['Move', { projectId: p.id, areaId: null }] });
      else if (ageDays(t) >= 14) add({ key: `old:${t.id}`, group: 'tidy', task: t, why: `in the Inbox for ${plural(ageDays(t), 'day')}`, yes: ['Someday', { when: 'someday' }], alt: ['Today', { when: today }] });
    } else if (t.when && t.when !== 'someday' && t.when < today && days(t.when, today) >= 3) {
      add({ key: `late:${t.id}:${t.when}`, group: 'tidy', task: t, why: `planned ${plural(days(t.when, today), 'day')} ago`, yes: ['Today', { when: today }], alt: ['Someday', { when: 'someday' }] });
    } else if (t.waitingOn && t.waitingOn.since && days(t.waitingOn.since, today) >= 7 && !(t.when && t.when <= today)) {
      add({ key: `wait:${t.id}:${t.waitingOn.since}`, group: 'tidy', task: t, why: `waiting on ${t.waitingOn.who || 'someone'} for ${plural(days(t.waitingOn.since, today), 'day')}`, yes: ['Follow up today', { when: today }] });
    }
  }
  return out;
}
