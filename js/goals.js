// Daybook Goals: yearly goals the Best Year Ever / Full Focus way (Settings › Features › Yearly goals).
//
// Michael Hyatt's method, as used here:
//  • Look back at last year first (an after-action review, and limiting beliefs → liberating truths).
//  • 7–12 goals a year, spread over life domains, no more than 3 in focus each quarter.
//  • Each goal written SMARTER: Specific, Measurable, Actionable, Risky, Time-keyed, Exciting, Relevant.
//  • Achievement goals have a due date (and maybe a number to reach); habit goals have a start date,
//    a frequency, a trigger and a streak target.
//  • Key motivations: why it matters, ranked. Next steps: real to-dos linked to the goal.
//    A celebration for when it's done, and the few people you'll share it with.
//  • Weekly Preview (wins, after-action review, list sweep, goals, Weekly Big 3, rest),
//    Quarterly Preview (wins, recommit / revise / replace, a quick life score, next quarter's focus).
//
// Records (all `goal`, private to their owner):
//   kind 'week'   the Weekly Big 3 on Today {title, week, done, goalId}
//   kind 'year'   {title, year, gtype achieve|habit, domain, q, due, target, current, unit,
//                  start, freq daily|weekdays|weekly, trigger, streak, checks[], why[3], reward,
//                  share, ifthen, smarter{risky,exciting,relevant}, projectId, status open|done|dropped, doneAt}
//   kind 'review' {period 'W:<monday>' | 'Q:<year>-<n>' | 'Y:<year>', answers{}, scores{}, done}
// To-dos link with task.goalId.
//
// Routes: #/goals, #/goals/g:<id>, #/goals/week, #/goals/quarter, #/goals/year
import { givenTo } from './assigned.js';
import * as Team from './team.js';
import * as S from './store.js';
import { setGoalColor } from './calendar.js';

let C = null;   // esc, I, toast, go, ask, render, organize(), feat
// Year goals are standard. Hyatt's full process (guided New Goal, SMARTER coaching, motivations,
// the previews and the year look-back) is the Best Year Ever add-on (Settings › Features).
const BY = () => !C || C.feat('bestYear');
const $ = (sel, el = document) => el.querySelector(sel);

export const ICON = '<svg viewBox="0 0 24 24" fill="none" style="stroke:var(--ic-goals,#d4493f)" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/></svg>';
const G = {
  achieve: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 21V4h11l-2 4 2 4H5"/></svg>',
  habit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 2l4 4-4 4"/><path d="M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4"/><path d="M21 13v2a3 3 0 0 1-3 3H3"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  prev: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M15 5l-7 7 7 7"/></svg>',
  next: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M9 5l7 7-7 7"/></svg>',
};
// The ten life domains of Hyatt's LifeScore assessment.
export const DOMAINS = [
  ['spiritual', 'Spiritual', '#8a63d2'], ['intellectual', 'Intellectual', '#2f6fe4'], ['emotional', 'Emotional', '#d4568c'],
  ['physical', 'Physical', '#2ea44f'], ['marital', 'Marital', '#e0464e'], ['parental', 'Parental', '#f08c2e'],
  ['social', 'Social', '#14a3b8'], ['vocational', 'Vocational', '#5e6ad2'], ['avocational', 'Avocational', '#b8742a'],
  ['financial', 'Financial', '#3c8d5a'],
];
const dom = k => DOMAINS.find(d => d[0] === k);
const FREQ = { daily: 'Every day', weekdays: 'Weekdays', weekly: 'Once a week' };
const SMARTER = [
  ['S', 'Specific', 'Clear enough to picture'], ['M', 'Measurable', 'Has a number you can track'], ['A', 'Actionable', 'Starts with a verb, not “be”'],
  ['R', 'Risky', 'A stretch, in the discomfort zone'], ['T', 'Time-keyed', 'Has a date or a schedule'], ['E', 'Exciting', 'You really want it'],
  ['R', 'Relevant', 'Fits this season of life'],
];

// ---------- dates ----------
const D = s => new Date(s + 'T12:00:00');
const mondayOf = d => S.addDays(d, -((D(d).getDay() + 6) % 7));
const qOf = d => Math.floor(D(d).getMonth() / 3) + 1;
const fmt = (s, o = { month: 'short', day: 'numeric' }) => s ? D(s).toLocaleDateString([], o) : '';
const isWeekend = () => [5, 6, 0].includes(new Date().getDay());
// The week a Weekly Preview plans: next week from Friday on, otherwise this week.
export const previewWeek = () => { const m = mondayOf(S.today()); return isWeekend() ? S.addDays(m, 7) : m; };
// The quarter a Quarterly Preview plans: the next one in a quarter's last three weeks.
function previewQuarter() {
  const t = S.today(), y = +t.slice(0, 4), q = qOf(t);
  const end = S.iso(new Date(y, q * 3, 0));
  if (S.addDays(t, 21) > end) return q === 4 ? [y + 1, 1] : [y, q + 1];
  return [y, q];
}
let viewYear = null;
const curYear = () => viewYear || (new Date().getMonth() === 11 ? new Date().getFullYear() + 1 : new Date().getFullYear());

// ---------- data ----------
export const yearGoals = (y = curYear()) => S.list('goal', g => g.kind === 'year' && +g.year === +y);
const review = period => S.list('goal', g => g.kind === 'review' && g.period === period)[0];
const reviewDone = period => !!review(period)?.done;
function ensureReview(period) { return review(period) || S.create('goal', { kind: 'review', period, answers: {}, scores: {}, done: false, week: '' }); }
export const weekGoals = w => S.list('goal', g => g.week === w && g.kind !== 'year' && g.kind !== 'review');
const linked = g => S.list('task', t => t.goalId === g.id || (g.projectId && t.projectId === g.projectId));
const openSteps = g => linked(g).filter(t => t.status === 'open');

function checksSet(g) { return new Set(g.checks || []); }
// Current streak: scheduled days (or weeks) in a row with a check, counting back from today
// (today itself doesn't break it if not done yet).
export function streak(g) {
  const c = checksSet(g), t0 = S.today();
  if (g.freq === 'weekly') {
    const weeks = new Set([...c].map(mondayOf));
    let w = mondayOf(t0), n = 0;
    if (!weeks.has(w)) w = S.addDays(w, -7);
    while (weeks.has(w)) { n++; w = S.addDays(w, -7); }
    return n;
  }
  const counts = d => g.freq !== 'weekdays' || ![0, 6].includes(D(d).getDay());
  let d = t0, n = 0;
  if (!c.has(d)) d = S.addDays(d, -1);
  for (let i = 0; i < 4000; i++) {
    if (!counts(d)) { d = S.addDays(d, -1); continue; }
    if (!c.has(d) || (g.start && d < g.start)) break;
    n++; d = S.addDays(d, -1);
  }
  return n;
}
const best = g => Math.max(0, ...[...checksSet(g)].map(d => streakFrom(g, d)));   // longest run, for the goal page
function streakFrom(g, t0) {
  const c = checksSet(g);
  if (g.freq === 'weekly') { const weeks = new Set([...c].map(mondayOf)); let w = mondayOf(t0), n = 0; while (weeks.has(w)) { n++; w = S.addDays(w, -7); } return n; }
  let d = t0, n = 0;
  for (let i = 0; i < 4000; i++) { if (g.freq === 'weekdays' && [0, 6].includes(D(d).getDay())) { d = S.addDays(d, -1); continue; } if (!c.has(d)) break; n++; d = S.addDays(d, -1); }
  return n;
}
const doneToday = g => g.freq === 'weekly' ? [...checksSet(g)].some(d => mondayOf(d) === mondayOf(S.today())) : checksSet(g).has(S.today());

// Where you should be by now: the share of the time between the goal's start and its due date.
// Achievement goals with a due date only. [expected 0–1, 'ahead' | 'on' | 'behind' | 'late' | '']
export function pace(g) {
  if (g.gtype === 'habit' || !g.due || g.status === 'done') return [0, ''];
  const t0 = S.today(), jan1 = `${g.year}-01-01`, made = g.createdAt ? S.iso(new Date(g.createdAt)) : jan1;
  const start = made > jan1 ? made : jan1;
  if (t0 < start) return [0, ''];
  if (t0 > g.due) return [1, 'late'];
  const span = Math.max(1, (D(g.due) - D(start)) / 864e5), exp = Math.min(1, (D(t0) - D(start)) / 864e5 / span), [p] = progress(g);
  if (exp < 0.08) return [exp, ''];
  return [exp, p >= exp + 0.1 ? 'ahead' : p >= exp - 0.12 ? 'on' : 'behind'];
}
const PACE = { ahead: 'Ahead', on: 'On track', behind: 'Behind', late: 'Past due' };
export const nextMilestone = g => (g.milestones || []).filter(m => !m.done && m.date).sort((a, b) => a.date < b.date ? -1 : 1)[0];
// Milestones every quarter end (or month end for short goals) up to the due date.
function suggestMilestones(g) {
  const t0 = S.today(), out = [], months = Math.max(0, (D(g.due).getFullYear() - D(t0).getFullYear()) * 12 + D(g.due).getMonth() - D(t0).getMonth());
  const step = months >= 6 ? 3 : 1;
  let d = new Date(D(t0).getFullYear(), D(t0).getMonth() + 1, 0, 12);
  if (step === 3) d = new Date(d.getFullYear(), Math.floor(d.getMonth() / 3) * 3 + 3, 0, 12);
  const ends = []; while (S.iso(d) < g.due) { ends.push(S.iso(d)); d = new Date(d.getFullYear(), d.getMonth() + step + 1, 0, 12); }
  const n = ends.length + 1, tg = +g.target;
  ends.forEach((x, i) => out.push({ id: Math.random().toString(36).slice(2, 10), title: tg ? `${Math.round(tg * (i + 1) / n)}${g.unit ? (/^\w/.test(g.unit) ? ' ' : '') + g.unit : ''}` : `${Math.round(100 * (i + 1) / n)}% done`, date: x, done: false }));
  return out;
}

// Progress 0–1 and a short label.
export function progress(g) {
  if (g.status === 'done') return [1, 'Achieved'];
  if (g.gtype === 'habit') { const s = streak(g), tg = +g.streak || 0; return [tg ? Math.min(1, s / tg) : 0, tg ? `Streak ${s} of ${tg}` : `Streak ${s}`]; }
  if (+g.target) { const cur = +g.current || 0; return [Math.min(1, cur / +g.target), `${cur} of ${+g.target}${g.unit ? ' ' + g.unit : ''}`]; }
  const ms = g.milestones || [];
  if (ms.length) { const d = ms.filter(m => m.done).length; return [d / ms.length, `${d} of ${ms.length} milestones`]; }
  const ts = linked(g); if (!ts.length) return [0, ''];
  const done = ts.filter(t => t.status === 'done').length;
  return [done / ts.length, `${done} of ${ts.length} steps`];
}
const ring = (p, size = 26, color = 'var(--gl)') => {
  const r = (size - 4) / 2, c = 2 * Math.PI * r;
  return `<svg class="gl-ring" style="width:${size}px;height:${size}px" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" aria-hidden="true"><circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="var(--chip)" stroke-width="3"/><circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${color}" stroke-width="3" stroke-linecap="round" stroke-dasharray="${(p * c).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 ${size / 2} ${size / 2})"/></svg>`;
};

// SMARTER: three checks Daybook can see in the words, three you tick yourself.
function smarterOf(g) {
  const t = (g.title || '').trim(), first = t.split(/\s+/)[0]?.toLowerCase() || '', sm = g.smarter || {};
  return {
    S: t.split(/\s+/).length >= 4, M: /\d/.test(t) || +g.target > 0 || g.gtype === 'habit' || !!(g.milestones || []).length,
    A: !!first && !['be', 'become', 'am', 'have', 'feel', 'get', 'more', 'less', 'better'].includes(first),
    T: g.gtype === 'habit' ? !!(g.start && g.freq) : !!g.due, Risky: !!sm.risky, E: !!sm.exciting, Rel: !!sm.relevant,
  };
}
const SMARTER_KEYS = ['S', 'M', 'A', 'Risky', 'T', 'E', 'Rel'];

// ---------- Today ----------
// Small line on Today's goals block: the yearly goal a weekly goal serves.
export function goalTag(id) { const g = id && S.get(id); return g && !g.deleted ? `<span class="gl-tag">${C.esc(g.title || 'Goal')}</span>` : ''; }
export const previewDue = () => BY() && isWeekend() && !reviewDone('W:' + previewWeek());
// Top of Today: where you are in the year and how each goal is doing (Hyatt: scan your goals daily).
export function todayStrip() {
  const t0 = S.today(), y = +t0.slice(0, 4);
  let gy = y, gs = yearGoals(y).filter(g => g.status === 'open' || !g.status);
  if (!gs.length && new Date().getMonth() === 11) { gy = y + 1; gs = yearGoals(gy).filter(g => g.status === 'open' || !g.status); }
  if (!gs.length) return '';
  const q = qOf(t0), focus = gs.filter(g => +g.q === q && gy === y), rest = gs.filter(g => !focus.includes(g));
  const list = [...focus, ...rest].slice(0, 5), more = gs.length - list.length;
  const doy = Math.round((D(t0) - D(`${y}-01-01`)) / 864e5) + 1, len = (y % 4 === 0 && (y % 100 || y % 400 === 0)) ? 366 : 365;
  const yearBar = gy === y ? `<span class="gt-year" title="Day ${doy} of ${len}"><i style="width:${(doy / len * 100).toFixed(1)}%"></i></span><span class="gt-yl">Day ${doy} of ${len} · Q${q}</span>`
    : `<span class="gt-yl">Starts in ${Math.round((D(`${gy}-01-01`) - D(t0)) / 864e5)} days</span>`;
  const row = g => {
    const d = dom(g.domain), [p, lbl] = progress(g), [exp, st] = pace(g), m = nextMilestone(g), late = m && m.date < t0, due = m && m.date === t0;
    return `<div class="gt-row" style="--dm:${d ? d[2] : 'var(--gl)'}"><a class="gt-main" href="#/goals/g:${g.id}"><span class="gt-t">${C.esc(g.title || 'Goal')}</span>
      <span class="gt-bar"><i style="width:${Math.round(p * 100)}%"></i>${exp && st ? `<b style="left:${(exp * 100).toFixed(1)}%" title="Where you’d be on an even pace"></b>` : ''}</span>
      <span class="gt-sub">${st ? `<span class="gt-pace ${st}">${PACE[st]}</span>` : ''}${C.esc(lbl)}${m ? ` · <span class="${late ? 'gt-late' : due ? 'gt-due' : ''}">Next: ${C.esc(m.title)}, ${m.date === t0 ? 'today' : fmt(m.date)}</span>` : ''}</span></a>
      ${m && (late || due) ? `<button class="gt-ms cb small" data-gact="ms-toggle" data-id="${g.id}" data-m="${m.id}" aria-label="Milestone done: ${C.esc(m.title)}" title="Milestone done">${G.check}</button>` : ''}
      ${g.gtype === 'habit' ? `<button class="gl-hcheck small${doneToday(g) ? ' on' : ''}" data-gact="check" data-id="${g.id}" aria-label="Done today">${G.check}</button>` : ''}</div>`;
  };
  return `<section class="group gt"><h2 class="g-head"><a href="#/goals">${gy} Goals</a>${yearBar}</h2>${list.map(row).join('')}${more > 0 ? `<a class="gt-more" href="#/goals">${more} more</a>` : ''}</section>`;
}

// One quiet line per open year goal, for the pinned goals at the top of Today.
// The year shown on Today: this year, or next year in December when only next year's goals exist.
export function pinYear() {
  const y = +S.today().slice(0, 4), open = g => g.status === 'open' || !g.status;
  return !yearGoals(y).some(open) && new Date().getMonth() === 11 ? y + 1 : y;
}
export function pinRows() {
  const t0 = S.today(), y = +t0.slice(0, 4), gy = pinYear();
  const gs = yearGoals(gy).filter(g => g.status === 'open' || !g.status);
  const q = qOf(t0), focus = gs.filter(g => +g.q === q && gy === y);
  return [...focus, ...gs.filter(g => !focus.includes(g))].slice(0, 5).map(g => {
    const [p] = progress(g), st = pace(g)[1], m = nextMilestone(g), late = m && m.date <= t0;
    const meta = st === 'behind' || st === 'late' ? `<span class="pin-warn">${PACE[st]}</span>` : late ? `<span class="pin-warn">${C.esc(m.title)}</span>` : p ? `${Math.round(p * 100)}%` : g.due ? `by ${fmt(g.due)}` : '';
    const hb = g.gtype === 'habit' ? `<button class="gl-hcheck small${doneToday(g) ? ' on' : ''}" data-gact="check" data-id="${g.id}" aria-label="Done today">${G.check}</button>` : '';
    return `<div class="pin pin-y"><a class="pin-main" href="#/goals/g:${g.id}"><span class="pin-mk" aria-hidden="true">${G.achieve}</span><span class="pin-t">${C.esc(g.title || 'Goal')}</span>${meta ? `<span class="pin-m">${meta}</span>` : ''}</a>${hb}</div>`;
  });
}

// ---------- views ----------
export function view(r) {
  const id = r.id || '';
  let body;
  if (id.startsWith('g:')) body = goalView(id.slice(2));
  else if (id === 'week' && BY()) body = weekView();
  else if (id === 'quarter' && BY()) body = quarterView();
  else if (id === 'year' && BY()) body = yearView();
  else if (id === 'new' && BY()) body = wizardView();
  else if (id === 'all') body = overview(true);
  else body = overview();
  return `<div class="view gl">${body}</div>`;
}
const back = (href = '#/', label = 'Lists') => `<a class="back" href="${href}">${C.I.back}${label}</a>`;

// The Goals page: this week and this quarter. `all` is "The whole year", one tap away.
function overview(all = false) {
  const y = curYear(), gs = yearGoals(y), t0 = S.today(), nowY = +t0.slice(0, 4), nowQ = qOf(t0);
  const live = gs.filter(g => g.status !== 'done' && g.status !== 'dropped');
  let h = `${all ? back('#/goals', 'Goals') : back()}<header class="v-head"><span class="v-ic">${ICON}</span><h1>${all ? 'The whole year' : 'Goals'}</h1>
    <span class="gl-year"><button class="icon-btn" data-gact="year" data-v="${y - 1}" aria-label="${y - 1}">${G.prev}</button><b>${y}</b><button class="icon-btn" data-gact="year" data-v="${y + 1}" aria-label="${y + 1}">${G.next}</button></span>
    <button class="btn-small" data-gact="new">+ New Goal</button></header>` + (all ? '' : thisWeek(y));
  if (!gs.length && !BY()) return h + `<div class="gl-intro"><p><b>Set your goals for ${y}.</b> Give each one a deadline and a few milestones. They show on Today and in Calendar, so you always know where you stand.</p>
      <button class="btn primary" data-gact="new">Add your first goal</button></div>`;
  if (!gs.length) {
    return h + `<div class="gl-intro"><p><b>Your best year starts here.</b> Look back at ${y - 1} first, then write 7 to 10 goals for ${y} across the parts of your life. Keep just a few in focus each quarter.</p>
      <p class="muted small">Write each one SMARTER: specific, measurable, actionable, risky, time-keyed, exciting and relevant. Then give it your reasons why and a first next step.</p>
      <a class="btn primary" href="#/goals/year">Start with step 1</a> <button class="btn" data-gact="new">Write a goal now</button></div>${journey(y, live)}`;
  }
  if (all) h += birdsEye(y, gs) + (BY() ? journey(y, live) : '') + `<h2 class="gl-h2">All goals</h2>`;
  let groups = [];
  const focusQ = y === nowY ? nowQ : y > nowY ? 1 : 4;
  for (let q = 1; q <= 4; q++) {
    const list = live.filter(g => +g.q === q); if (!list.length && q !== focusQ) continue;
    groups.push([q === focusQ && y === nowY ? `This quarter · Q${q}` : `Q${q}`, list, q === focusQ && list.length > 3 ? 'That’s a lot at once. Hyatt suggests just a few goals per quarter.' : '']);
  }
  const noQ = live.filter(g => !+g.q); if (noQ.length) groups.push(['Not in a quarter yet', noQ, '']);
  const fin = gs.filter(g => g.status === 'done'); if (fin.length) groups.push(['Achieved', fin, '']);
  const drop = gs.filter(g => g.status === 'dropped'); if (drop.length) groups.push(['Set aside', drop, '']);
  if (!all) {   // nothing picked for the quarter yet: show the goals waiting for one, so the page is never empty
    const inQ = live.some(g => +g.q === focusQ);
    groups = groups.filter(([title, list]) => (inQ || !noQ.length ? new RegExp(`Q${focusQ}$`).test(title) : list === noQ));
  }
  for (const [title, list, warn] of groups) {
    h += `<section class="gl-group"><h2 class="g-head">${title}</h2>${warn ? `<p class="gl-warn">${warn}</p>` : ''}${list.length ? list.map(goalRow).join('') : `<p class="muted small gl-none">No goals in focus this quarter yet.${BY() ? ' Pick a few in the Quarterly Preview.' : ''}</p>`}</section>`;
  }
  if (!all) {
    const [py, pq] = previewQuarter(), done = gs.filter(g => g.status === 'done').length;
    h += `<div class="gl-links">${BY() ? `<a href="#/goals/week">Weekly Preview${reviewDone('W:' + previewWeek()) ? '<span>Done</span>' : `<span>${fmt(previewWeek())}</span>`}</a><a href="#/goals/quarter">Quarterly Preview<span>Q${pq} ${py}</span></a>` : ''}
      <a href="#/goals/all">The whole year<span>${live.length} goal${live.length === 1 ? '' : 's'}${done ? ` · ${done} achieved` : ''}</span></a></div>`;
  }
  return h;
}

// This week's goals (up to 3), set here and pinned on Today.
function thisWeek(y) {
  if (!C.feat('goals') || y !== +S.today().slice(0, 4) && new Date().getMonth() !== 11) return '';
  const ws = weekGoals(mondayOf(S.today()));
  return `<section class="gl-week"><h2 class="g-head">This week<button class="btn-small" data-act="goals-edit">${ws.length ? 'Edit' : 'Set goals'}</button></h2>${ws.length ? ws.map(g => `<div class="pin pin-w${g.done ? ' done' : ''}"><button type="button" class="cb small${g.done ? ' on' : ''}" data-act="goal-toggle" data-id="${g.id}" aria-label="${g.done ? 'Reopen' : 'Complete'} ${C.esc(g.title)}">${C.I.check}</button><button type="button" class="pin-t pin-edit" data-act="goals-edit" aria-label="Edit weekly goals">${C.esc(g.title)}</button></div>`).join('') : '<p class="muted small">Up to three things that would make this week a good one. They show at the top of Today.</p>'}</section>`;
}

function goalRow(g) {
  const d = dom(g.domain), [p, lbl] = progress(g), steps = openSteps(g);
  const st = pace(g)[1];
  const sub = [d ? d[1] : '', g.gtype === 'habit' ? `${FREQ[g.freq] || ''}` : g.due ? `Due ${fmt(g.due)}` : '', lbl, st ? PACE[st] : ''].filter(Boolean);
  const warn = BY() && g.status === 'open' && g.gtype !== 'habit' && !steps.length ? '<span class="gl-nostep">No next step</span>' : '';
  const hb = g.gtype === 'habit' && g.status === 'open' ? `<button class="gl-hcheck${doneToday(g) ? ' on' : ''}" data-gact="check" data-id="${g.id}" aria-label="${g.freq === 'weekly' ? 'Done this week' : 'Done today'}" title="${g.freq === 'weekly' ? 'Done this week' : 'Done today'}">${G.check}</button>` : '';
  return `<div class="gl-row${g.status !== 'open' && g.status ? ' ' + g.status : ''}" style="--dm:${d ? d[2] : 'var(--ink3)'}">
    <a class="gl-row-main" href="#/goals/g:${g.id}"><span class="gl-ic">${G[g.gtype === 'habit' ? 'habit' : 'achieve']}</span>
      <span class="gl-row-t"><span class="gl-title">${C.esc(g.title || 'New Goal')}</span><span class="gl-sub">${sub.map(C.esc).join(' · ')}${warn}</span></span>
      ${ring(p, 26, d ? d[2] : 'var(--gl)')}</a>${hb}</div>`;
}

function goalView(id) {
  const g = S.get(id);
  if (!g || g.kind !== 'year') return `${back('#/goals', 'Goals')}<p class="muted">This goal no longer exists.</p>`;
  const e = C.esc, habit = g.gtype === 'habit', sm = smarterOf(g), d = dom(g.domain), [p, lbl] = progress(g);
  const why = [0, 1, 2].map(i => (g.why || [])[i] || '');
  const projects = S.list('project', pr => pr.status === 'open');
  const steps = linked(g), openS = steps.filter(t => t.status === 'open'), doneS = steps.filter(t => t.status === 'done');
  const opt = (v, l, cur) => `<option value="${e(v)}"${String(cur ?? '') === String(v) ? ' selected' : ''}>${e(l)}</option>`;
  let h = `${back('#/goals', 'Goals')}
  <div class="gl-detail" style="--dm:${d ? d[2] : 'var(--gl)'}">
    <div class="gl-kicker">${d ? e(d[1]) : 'Goal'} · ${g.year}${g.status === 'done' ? ' · Achieved' : g.status === 'dropped' ? ' · Set aside' : ''}</div>
    <textarea class="gl-h1" data-gf="title" rows="1" placeholder="Write the goal: start with a verb, add a number and a date" aria-label="Goal">${e(g.title)}</textarea>
    ${BY() ? `<div class="gl-smarter" aria-label="SMARTER check">${SMARTER.map(([l, name, tip], i) => {
      const k = SMARTER_KEYS[i], manual = ['Risky', 'E', 'Rel'].includes(k);
      return manual ? `<button class="gl-sm${sm[k] ? ' on' : ''}" data-gact="smarter" data-k="${{ Risky: 'risky', E: 'exciting', Rel: 'relevant' }[k]}" title="${name}: ${tip}. Tap to tick.">${l}<span>${name}</span></button>`
        : `<span class="gl-sm auto${sm[k] ? ' on' : ''}" title="${name}: ${tip}">${l}<span>${name}</span></span>`;
    }).join('')}</div>` : ''}
    <div class="seg gl-type"><button data-gact="type" data-v="achieve" class="${habit ? '' : 'on'}">${G.achieve}Achievement</button><button data-gact="type" data-v="habit" class="${habit ? 'on' : ''}">${G.habit}Habit</button></div>
    <div class="gl-progress">${ring(p, 44, d ? d[2] : 'var(--gl)')}<div><b>${Math.round(p * 100)}%</b><span class="muted small">${e(lbl || (habit ? 'Check in when you do it' : 'Add milestones, next steps or a number to track progress'))}</span></div>${(() => { const [ex, st] = pace(g); return st ? `<span class="gt-pace ${st}" title="${Math.round(ex * 100)}% of the time to the due date has passed">${PACE[st]}</span>` : ''; })()}</div>
    <div class="gl-fields">
      <label><span>${BY() ? 'Life domain' : 'Area of life'}</span><select data-gf="domain">${opt('', 'Choose…', g.domain)}${DOMAINS.map(([k, l]) => opt(k, l, g.domain)).join('')}</select></label>
      <label><span>Focus quarter</span><select data-gf="q">${opt(0, 'Not yet', +g.q || 0)}${[1, 2, 3, 4].map(q => opt(q, `Q${q}`, +g.q)).join('')}</select></label>
      <label><span>Year</span><select data-gf="year">${[g.year - 1, +g.year, +g.year + 1].map(y => opt(y, y, g.year)).join('')}</select></label>`;
  if (habit) h += `
      <label><span>Start</span><input type="date" data-gf="start" value="${e(g.start || '')}"></label>
      <label><span>How often</span><select data-gf="freq">${Object.entries(FREQ).map(([k, l]) => opt(k, l, g.freq || 'daily')).join('')}</select></label>
      <label><span>Streak target</span><input type="number" min="1" max="999" data-gf="streak" value="${+g.streak || ''}" placeholder="${g.freq === 'weekly' ? '12' : '70'}"></label>
      <label class="wide"><span>Trigger</span><input data-gf="trigger" value="${e(g.trigger || '')}" placeholder="When or after what? e.g. after my morning coffee"></label>`;
  else h += `
      <label><span>Due</span><input type="date" data-gf="due" value="${e(g.due || '')}"></label>
      <label><span>Target number</span><input type="number" min="0" step="any" data-gf="target" value="${+g.target || ''}" placeholder="Optional"></label>
      <label><span>So far</span><input type="number" min="0" step="any" data-gf="current" value="${+g.current || ''}" placeholder="0"></label>
      <label><span>Unit</span><input data-gf="unit" value="${e(g.unit || '')}" placeholder="books, lbs, $…"></label>`;
  h += `</div>`;
  if (habit) {
    const c = checksSet(g), t0 = S.today();
    const days = g.freq === 'weekly' ? Array.from({ length: 12 }, (_, i) => S.addDays(mondayOf(t0), -7 * (11 - i))) : Array.from({ length: 28 }, (_, i) => S.addDays(t0, i - 27));
    const on = x => g.freq === 'weekly' ? [...c].some(d => mondayOf(d) === x) : c.has(x);
    h += `<section class="gl-sec"><h3>Streak</h3><div class="gl-habit">
      <button class="btn${doneToday(g) ? '' : ' primary'}" data-gact="check" data-id="${g.id}">${G.check}${doneToday(g) ? (g.freq === 'weekly' ? 'Done this week' : 'Done today') : (g.freq === 'weekly' ? 'Mark this week' : 'Mark today')}</button>
      <span class="muted small">Now ${streak(g)} · best ${best(g)}${+g.streak ? ` · target ${+g.streak}` : ''}</span></div>
      <div class="gl-days${g.freq === 'weekly' ? ' weeks' : ''}">${days.map(x => `<button class="${on(x) ? 'on' : ''}${x === t0 || x === mondayOf(t0) && g.freq === 'weekly' ? ' cur' : ''}" data-gact="check-day" data-id="${g.id}" data-d="${x}" title="${fmt(x, { weekday: 'short', month: 'short', day: 'numeric' })}"></button>`).join('')}</div>
      <p class="muted small">It takes about 66 days to make a habit stick, so a 70-day streak is a good target.</p></section>`;
  }
  if (!habit) {
    const ms = [...(g.milestones || [])].sort((a, b) => (a.date || '9') < (b.date || '9') ? -1 : 1), t0 = S.today();
    h += `<section class="gl-sec"><h3>Milestones</h3><p class="muted small">Markers along the way. They show in Calendar and on Today, so you can measure the gain.</p>
      <div class="gl-steps">${ms.map(m => `<div class="gl-step${m.done ? ' done' : ''}"><button class="cb small${m.done ? ' on' : ''}" data-gact="ms-toggle" data-id="${g.id}" data-m="${m.id}" role="checkbox" aria-checked="${!!m.done}" aria-label="${e(m.title)}">${G.check}</button>
        <input class="gl-ms-t" data-gms="title" data-m="${m.id}" value="${e(m.title)}" aria-label="Milestone"><input type="date" class="gl-ms-d${!m.done && m.date && m.date < t0 ? ' late' : ''}" data-gms="date" data-m="${m.id}" value="${e(m.date || '')}" aria-label="Date"><button class="icon-btn" data-gact="ms-del" data-id="${g.id}" data-m="${m.id}" aria-label="Remove milestone">${C.I.x}</button></div>`).join('')}</div>
      <form class="gl-add" data-gform="ms"><input name="t" placeholder="Add a milestone…" aria-label="Milestone"><input type="date" name="d" aria-label="Date"><button class="btn-small">Add</button></form>
      ${!ms.length && g.due ? `<button class="btn-small gl-suggest" data-gact="ms-suggest" data-id="${g.id}">Suggest milestones up to ${fmt(g.due)}</button>` : ''}</section>`;
  }
  if (BY()) h += `<section class="gl-sec"><h3>Key motivations</h3><p class="muted small">Why does this matter to you? Rank your reasons, most important first. Come back to them when it gets hard.</p>
      ${why.map((w, i) => `<label class="gl-why"><span>${i + 1}</span><input data-gf="why" data-i="${i}" value="${e(w)}" placeholder="${['The biggest reason', 'Another reason', 'One more'][i]}"></label>`).join('')}</section>`;
  h += `<section class="gl-sec"><h3>Next steps</h3><p class="muted small">Always know the very next action. Linked to-dos count toward progress.</p>
      <div class="gl-steps">${openS.map(stepRow).join('')}${doneS.slice(-5).map(stepRow).join('')}</div>
      <form class="gl-add" data-gform="step"><input name="t" placeholder="Add a next step…" aria-label="Next step"><select name="w" aria-label="When"><option value="today">Today</option><option value="tomorrow">Tomorrow</option><option value="">Inbox</option></select><button class="btn-small">Add</button></form>
      <label class="gl-proj"><span class="muted small">Or link a project (its to-dos count as steps)</span><select data-gf="projectId">${opt('', 'No project', g.projectId || '')}${projects.map(pr => opt(pr.id, pr.title || 'New Project', g.projectId || '')).join('')}</select></label></section>`;
  if (BY()) h += `<section class="gl-sec"><h3>Celebration</h3><input class="gl-line" data-gf="reward" value="${e(g.reward || '')}" placeholder="How will you celebrate when it’s done?"></section>
    <section class="gl-sec"><h3>Who will you share it with?</h3><input class="gl-line" data-gf="share" value="${e(g.share || '')}" placeholder="Two or three people who will cheer you on"></section>
    <section class="gl-sec"><h3>Activation triggers: if… then…</h3><p class="muted small">Plan your workaround before an obstacle shows up.</p><textarea class="gl-line" data-gf="ifthen" rows="2" placeholder="If I miss a day, then I’ll…">${e(g.ifthen || '')}</textarea></section>`;
  else h += `<section class="gl-sec"><h3>Notes</h3><textarea class="gl-line" data-gf="notes" rows="3" placeholder="Anything about this goal">${e(g.notes || '')}</textarea></section>`;
  h += `<div class="gl-foot">${g.status === 'open' || !g.status ? `<button class="btn primary" data-gact="achieve" data-id="${g.id}">${G.check}Mark achieved</button><button class="btn" data-gact="drop" data-id="${g.id}">Set aside</button>` : `<button class="btn" data-gact="reopen" data-id="${g.id}">Back in progress</button>`}
      <button class="btn danger" data-gact="delete" data-id="${g.id}">Delete</button></div>
  </div>`;
  return h;
}
function stepRow(t) {
  const done = t.status === 'done';
  return `<div class="gl-step${done ? ' done' : ''}"><button class="cb small${done ? ' on' : ''}" data-gact="step-toggle" data-id="${t.id}" role="checkbox" aria-checked="${done}" aria-label="${C.esc(t.title || 'To-do')}">${G.check}</button>
    <button class="gl-step-t" data-act="open-task" data-id="${t.id}">${C.esc(t.title || 'New To-Do')}${t.when && t.when !== 'someday' && !done ? ` <span class="muted small">${t.when === S.today() ? 'Today' : fmt(t.when)}</span>` : ''}</button></div>`;
}

// ---------- previews ----------
const ta = (period, k, ph, rows = 2) => `<textarea class="gl-line" data-grv="${period}" data-k="${k}" rows="${rows}" placeholder="${C.esc(ph)}">${C.esc(review(period)?.answers?.[k] || '')}</textarea>`;
const step = (n, title, sub, body) => `<section class="gl-step-sec"><h3><span class="gl-n">${n}</span>${title}</h3>${sub ? `<p class="muted small">${sub}</p>` : ''}${body}</section>`;
const goalSelect = (cur, attrs) => {
  const gs = yearGoals(+S.today().slice(0, 4)).concat(new Date().getMonth() === 11 ? yearGoals(+S.today().slice(0, 4) + 1) : []).filter(g => g.status === 'open' || !g.status);
  return gs.length ? `<select ${attrs} aria-label="For which goal"><option value="">No yearly goal</option>${gs.map(g => `<option value="${g.id}"${cur === g.id ? ' selected' : ''}>${C.esc(g.title || 'Goal')}</option>`).join('')}</select>` : '';
};

function weekView() {
  const wk = previewWeek(), period = 'W:' + wk, last = S.addDays(wk, -7), rv = review(period);
  const lastBig = weekGoals(last), big = weekGoals(wk);
  const t0 = S.today(), from = new Date(last + 'T00:00:00').getTime(), to = new Date(wk + 'T00:00:00').getTime();
  const finished = S.list('task', t => t.status === 'done' && t.completedAt >= from && t.completedAt < to).length;
  const n = k => ({ inbox: S.list('task', t => t.status === 'open' && !t.projectId && !t.areaId && !t.when && !t.nextAt && !t.waitingOn).length, waiting: S.list('task', t => t.status === 'open' && givenTo(t, Team.who())).length })[k];
  const inQ = (y, q) => yearGoals(y).filter(g => (g.status === 'open' || !g.status) && +g.q === q);
  const [ny, nq] = previewQuarter();
  let focus = inQ(+wk.slice(0, 4), qOf(wk)); if (!focus.length) focus = inQ(ny, nq);
  let h = `${back('#/goals', 'Goals')}<header class="v-head"><span class="v-ic">${ICON}</span><h1>Weekly Preview</h1></header>
    <p class="gl-lead">For the week of <b>${fmt(wk, { month: 'long', day: 'numeric' })}</b>. Set aside about half an hour, Friday afternoon or Sunday evening.${rv?.done ? ` <span class="gl-donechip">${G.check}Done</span>` : ''}</p>`;
  h += step(1, 'Biggest wins', `Measure the gain, not the gap. ${finished ? `You checked off ${finished} to-do${finished === 1 ? '' : 's'} last week.` : ''}`, ta(period, 'wins', '3 to 5 things that went well', 3));
  h += step(2, 'After-action review', lastBig.length ? 'How did last week’s Big 3 go?' : 'Next time, last week’s Big 3 will show here.',
    (lastBig.length ? `<div class="gl-big-last">${lastBig.map(g => `<button class="goal${g.done ? ' done' : ''}" data-act="goal-toggle" data-id="${g.id}"><span class="cb small${g.done ? ' on' : ''}">${G.check}</span><span>${C.esc(g.title)}</span></button>`).join('')}</div>` : '') +
    ta(period, 'worked', 'What worked?') + ta(period, 'didnt', 'What didn’t?') + ta(period, 'change', 'What will you keep, improve, start or stop?'));
  h += step(3, 'List sweep', 'Empty the Inbox, follow up on what you’re waiting for, and tidy projects and Someday.',
    `<div class="gl-sweep"><a class="btn" href="#/inbox">Inbox${n('inbox') ? ` · ${n('inbox')}` : ''}</a><a class="btn" href="#/waiting">Assigned to Others${n('waiting') ? ` · ${n('waiting')}` : ''}</a><a class="btn" href="#/someday">Someday</a><button class="btn" data-gact="organize">Weekly review questions</button></div>`);
  h += step(4, 'Goals and the week ahead', 'Read your key motivations again, then look at your calendar and your goals. Does each goal have a next step for this week?',
    `<div class="gl-sweep"><a class="btn" href="#/calendar">Calendar</a><a class="btn" href="#/upcoming">Upcoming</a></div>` +
    (focus.length ? focus.map(g => { const s = openSteps(g)[0], [, lbl] = progress(g); return `<div class="gl-wk-goal"><a href="#/goals/g:${g.id}"><b>${C.esc(g.title || 'Goal')}</b>${lbl ? `<span class="muted small"> · ${C.esc(lbl)}</span>` : ''}</a>
      ${(g.why || []).filter(Boolean).length ? `<span class="gl-wk-why">Why: ${(g.why || []).filter(Boolean).map(C.esc).join(' · ')}</span>` : ''}
      ${g.gtype === 'habit' ? `<span class="muted small">${C.esc(FREQ[g.freq] || '')}${g.trigger ? ' · ' + C.esc(g.trigger) : ''}</span>` : s ? `<span class="small">Next: ${C.esc(s.title || 'To-do')}</span>` : `<form class="gl-add" data-gform="step" data-goal="${g.id}"><input name="t" placeholder="Add a next step…"><select name="w"><option value="">Inbox</option><option value="today">Today</option><option value="tomorrow">Tomorrow</option></select><button class="btn-small">Add</button></form>`}</div>`; }).join('')
      : `<p class="muted small">No goals in focus this quarter. <a href="#/goals/quarter">Choose them in the Quarterly Preview</a>.</p>`));
  h += step(5, 'Weekly Big 3', 'The three things that would most move your goals and projects forward this week. They show on Today.',
    `<div class="gl-big">${[0, 1, 2].map(i => `<div class="gl-big-row"><span class="gl-n small">${i + 1}</span><input data-gbig="${i}" data-week="${wk}" value="${C.esc(big[i]?.title || '')}" placeholder="Outcome ${i + 1}">${goalSelect(big[i]?.goalId || '', `data-gbig-goal="${i}" data-week="${wk}"`)}</div>`).join('')}</div>`);
  h += step(6, 'Rest and renewal', 'Plan for sleep, eating, moving, people and rest.', ta(period, 'rest', 'What will refuel you this week?'));
  h += `<div class="gl-foot"><button class="btn primary" data-gact="finish" data-p="${period}">${rv?.done ? 'Done' : 'Finish preview'}</button></div>`;
  return h;
}

function quarterView() {
  const [y, q] = previewQuarter(), period = `Q:${y}-${q}`, rv = review(period);
  const [ly, lq] = q === 1 ? [y - 1, 4] : [y, q - 1];
  const prevScores = review(`Q:${ly}-${lq}`)?.scores || {}, scores = rv?.scores || {};
  const lastQ = yearGoals(ly).filter(g => +g.q === lq), won = lastQ.filter(g => g.status === 'done'), unfinished = lastQ.filter(g => g.status === 'open' || !g.status);
  const pool = yearGoals(y).filter(g => g.status === 'open' || !g.status), chosen = pool.filter(g => +g.q === q);
  let h = `${back('#/goals', 'Goals')}<header class="v-head"><span class="v-ic">${ICON}</span><h1>Quarterly Preview</h1></header>
    <p class="gl-lead">Planning <b>Q${q} ${y}</b>. Give it an hour or two.${rv?.done ? ` <span class="gl-donechip">${G.check}Done</span>` : ''}</p>`;
  h += step(1, 'Celebrate your wins', won.length ? `Achieved in Q${lq}: ${won.map(g => C.esc(g.title)).join(', ')}.` : '', ta(period, 'wins', 'What went well last quarter?', 3));
  h += step(2, 'Rejoice, recommit, revise, remove, replace', unfinished.length ? `Walk each goal from Q${lq} through Hyatt’s decision tree: rejoice if you reached it or passed a milestone. If not, recommit. If you can’t recommit, revise it. If you can’t revise it, remove it, and replace it with one you want.` : '',
    unfinished.map(g => { const passed = (g.milestones || []).filter(m => m.done).length; return `<div class="gl-aar"><a href="#/goals/g:${g.id}">${C.esc(g.title || 'Goal')}</a><span class="muted small">${C.esc(progress(g)[1])}${passed ? ` · ${passed} milestone${passed === 1 ? '' : 's'} passed: rejoice!` : ''}</span>
      <span class="gl-aar-b"><button class="btn-small" data-gact="achieve" data-id="${g.id}">Rejoice: done</button><button class="btn-small" data-gact="recommit" data-id="${g.id}" data-q="${q}" data-y="${y}">Recommit</button><a class="btn-small" href="#/goals/g:${g.id}">Revise</a><button class="btn-small" data-gact="drop" data-id="${g.id}">Remove</button><button class="btn-small" data-gact="replace" data-id="${g.id}" data-q="${q}" data-y="${y}">Replace</button></span></div>`; }).join('') +
    ta(period, 'worked', 'What worked?') + ta(period, 'didnt', 'What didn’t?') + ta(period, 'lessons', 'What did you learn? What will you do differently?'));
  h += step(3, 'Life score', 'How satisfied are you in each part of life, 1 to 10? Low scores show where a goal could help.',
    `<div class="gl-scores">${DOMAINS.map(([k, l, c]) => `<label style="--dm:${c}"><span>${l}</span><select data-gscore="${k}" data-p="${period}"><option value="">–</option>${Array.from({ length: 10 }, (_, i) => `<option${+scores[k] === i + 1 ? ' selected' : ''}>${i + 1}</option>`).join('')}</select>${prevScores[k] ? `<small class="muted">was ${prevScores[k]}</small>` : ''}</label>`).join('')}</div>`);
  h += step(4, `Goals for Q${q}`, 'Choose up to three goals to focus on this quarter.',
    pool.length ? `<div class="gl-pick">${pool.map(g => `<label class="gl-pick-row${+g.q === q ? ' on' : ''}"><input type="checkbox" data-gpick="${g.id}" data-q="${q}"${+g.q === q ? ' checked' : ''}><span>${C.esc(g.title || 'Goal')}</span><span class="muted small">${C.esc(dom(g.domain)?.[1] || '')}${+g.q && +g.q !== q ? ` · Q${g.q}` : ''}</span></label>`).join('')}</div>${chosen.length > 3 ? '<p class="gl-warn">That’s more than three. Can one wait for next quarter?</p>' : ''}`
      : `<p class="muted small">No goals for ${y} yet.</p>`) + `<button class="btn-small" data-gact="new" data-y="${y}" data-q="${q}">+ New Goal</button>`;
  h += `<div class="gl-foot"><button class="btn primary" data-gact="finish" data-p="${period}">${rv?.done ? 'Done' : 'Finish preview'}</button></div>`;
  return h;
}

function yearView() {
  const y = curYear() - 1, period = 'Y:' + y, rv = review(period), A = rv?.answers || {};
  const pairs = Math.max(2, Math.min(6, Object.keys(A).filter(k => /^belief\d$/.test(k) && A[k]).length + 2));
  let h = `${back('#/goals', 'Goals')}<header class="v-head"><span class="v-ic">${ICON}</span><h1>Before you set goals</h1></header>
    <p class="gl-lead">Steps 1 and 2 of <i>Your Best Year Ever</i>: believe the possibility, then complete ${y}.${rv?.done ? ` <span class="gl-donechip">${G.check}Done</span>` : ''}</p>`;
  h += `<h2 class="gl-h2">Step 1 · Believe the possibility</h2>`;
  h += step(1, 'Upgrade your beliefs', 'Watch for black-and-white thinking, personalizing, catastrophizing and universalizing. Recognize the belief and record it on the left. Review it: is it helping you? Reject or reframe it, then revise it into a liberating truth on the right. Reorient yourself: live as if it’s true.',
    `<div class="gl-beliefs"><b>Limiting belief</b><b>Liberating truth</b>${Array.from({ length: pairs }, (_, i) => { const k = i ? i : ''; return ta(period, 'belief' + k, i ? 'Another limiting belief' : 'e.g. I never have time for…', 2) + ta(period, 'truth' + k, i ? 'Its liberating truth' : 'e.g. I make time for what matters most', 2); }).join('')}</div>`);
  h += `<h2 class="gl-h2">Step 2 · Complete the past: after-action review of ${y}</h2>`;
  const Q = [['seen', `How did you see ${y} going?`], ['wanted', 'What were your plans, your dreams, your concrete goals, if you had any?'], ['disappoint', 'What disappointments or regrets did you experience?'],
    ['unseen', 'What did you feel you should have been acknowledged for but weren’t?'], ['happened', 'What did you accomplish that you’re most proud of?'], ['themes', 'What were two or three specific themes that kept recurring?'], ['lessons', 'What were the major life lessons you learned?']];
  Q.forEach(([k, q], i) => { h += step(i + 2, q, '', ta(period, k, '', i === 4 ? 3 : 2)); });
  h += step(9, 'Find the opportunity hidden in regret', 'We feel the sharpest regret where we have the best chance to put it right. What opportunities do your regrets reveal?', ta(period, 'opportunity', 'My regrets point me toward…'));
  h += step(10, 'Adjust: what will you do differently?', 'Turn each lesson into a change in how you act.', ta(period, 'change', 'I will…'));
  h += step(11, 'Gratitude', 'Gratitude is a practice. What are you thankful for from this year? (The George Bailey test: imagine your life without it.)', ta(period, 'grateful', 'I’m grateful for…', 3));
  h += `<div class="gl-foot"><button class="btn primary" data-gact="finish" data-p="${period}" data-then="#/goals">${rv?.done ? 'Done' : `Done, design ${y + 1}`}</button></div>`;
  return h;
}

// ---------- the 50,000-foot view: the whole year on one screen ----------
// Hyatt keeps all the year's goals on one page and looks at it often. Here: the year as four
// quarters (where each goal is in focus, how far along it is), then the ten life domains, so
// gaps and overload show at a glance.
function latestScores() {
  const r = S.list('goal', g => g.kind === 'review' && /^Q:/.test(g.period || '') && g.scores && Object.values(g.scores).some(Boolean))
    .sort((a, b) => (b.period > a.period ? 1 : -1))[0];
  return r ? [r.scores, r.period.slice(2).replace('-', ' Q')] : [{}, ''];
}
function birdsEye(y, gs) {
  const t0 = S.today(), nowY = +t0.slice(0, 4), nowQ = qOf(t0);
  const shown = gs.filter(g => g.status !== 'dropped');
  const chip = g => {
    const d = dom(g.domain), [p] = progress(g), done = g.status === 'done';
    return `<a class="gl-be-goal${done ? ' done' : ''}" href="#/goals/g:${g.id}" style="--dm:${d ? d[2] : 'var(--ink3)'}"><span class="gl-be-t">${done ? G.check : ''}${C.esc(g.title || 'New Goal')}</span>
      <span class="gl-be-bar"><i style="width:${Math.round(p * 100)}%"></i></span><span class="gl-be-sub">${C.esc([g.gtype === 'habit' ? 'Habit' : g.due ? 'Due ' + fmt(g.due) : '', d ? d[1] : ''].filter(Boolean).join(' · '))}</span></a>`;
  };
  const col = q => {
    const list = shown.filter(g => +g.q === q), now = y === nowY && q === nowQ, past = y < nowY || (y === nowY && q < nowQ);
    return `<div class="gl-be-q${now ? ' now' : ''}${past ? ' past' : ''}"><div class="gl-be-qh"><b>Q${q}</b><span>${['Jan–Mar', 'Apr–Jun', 'Jul–Sep', 'Oct–Dec'][q - 1]}</span>${now ? '<em>Now</em>' : ''}${list.length > 3 ? `<em class="warn">${list.length}</em>` : ''}</div>
      ${list.map(chip).join('') || '<p class="gl-be-empty">No goals in focus</p>'}</div>`;
  };
  const noQ = shown.filter(g => !+g.q);
  const [scores, when] = latestScores();
  const tiles = DOMAINS.map(([k, l, c]) => {
    const list = shown.filter(g => g.domain === k), sc = scores[k];
    const avg = list.length ? list.reduce((a, g) => a + progress(g)[0], 0) / list.length : 0;
    return `<div class="gl-be-dom${list.length ? '' : ' none'}" style="--dm:${c}"><div class="gl-be-dh"><b>${l}</b>${sc ? `<span class="gl-be-score" title="Life score ${when}">${sc}</span>` : ''}</div>
      ${list.length ? `${list.map(g => `<a href="#/goals/g:${g.id}">${C.esc(g.title || 'Goal')}</a>`).join('')}<span class="gl-be-bar"><i style="width:${Math.round(avg * 100)}%"></i></span>` : '<span class="gl-be-none">No goal</span>'}</div>`;
  }).join('');
  const done = gs.filter(g => g.status === 'done').length, live = gs.filter(g => g.status === 'open' || !g.status).length;
  return `<section class="gl-be"><div class="gl-be-head"><h2>${y} at a glance</h2><span class="muted small">${live} active · ${done} achieved${!BY() ? '' : live + done < 7 ? ' · Hyatt suggests 7 to 10 a year' : live + done > 10 ? ' · more than 10 dilutes your focus' : ''}</span></div>
    <div class="gl-be-year">${[1, 2, 3, 4].map(col).join('')}</div>
    ${noQ.length ? `<div class="gl-be-noq"><span class="muted small">Not in a quarter yet:</span> ${noQ.map(chip).join('')}</div>` : ''}
    <div class="gl-be-head sub"><h3>Life domains</h3>${when ? `<span class="muted small">Life scores from ${when}</span>` : (BY() ? '<a class="small" href="#/goals/quarter">Score your life domains</a>' : '')}</div>
    <div class="gl-be-doms">${tiles}</div></section>`;
}

// ---------- the five steps of Best Year Ever, as a path on the Goals page ----------
function journey(y, live) {
  const yr = review('Y:' + (y - 1)), a = yr?.answers || {};
  const wk = previewWeek(), [py, pq] = previewQuarter();
  const noWhy = live.filter(g => !(g.why || []).some(w => w && w.trim()));
  const steps = [
    ['Believe the possibility', 'Trade limiting beliefs for liberating truths', '#/goals/year', !!(a.belief && a.truth)],
    ['Complete the past', `Look back at ${y - 1} and learn from it`, '#/goals/year', !!yr?.done],
    ['Design your future', live.length ? `${live.length} goal${live.length === 1 ? '' : 's'} · aim for 7 to 10` : 'Write SMARTER goals', null, live.length >= 7],
    ['Find your why', noWhy.length ? `${noWhy.length} goal${noWhy.length === 1 ? '' : 's'} without reasons` : 'Reasons for every goal', noWhy[0] ? '#/goals/g:' + noWhy[0].id : null, live.length > 0 && !noWhy.length],
    ['Make it happen', reviewDone('W:' + wk) ? 'Weekly Preview done' : `Weekly Preview for ${fmt(wk)}`, '#/goals/week', reviewDone('W:' + wk)],
  ];
  const cur = steps.findIndex(s => !s[3]);
  return `<ol class="gl-path">${steps.map(([t, sub, href, done], i) => {
    const inner = `<span class="gl-path-n">${done ? G.check : i + 1}</span><span class="gl-path-t"><b>${t}</b><span>${C.esc(sub)}</span></span>`;
    const cls = `gl-path-s${done ? ' done' : ''}${i === cur ? ' cur' : ''}`;
    return `<li>${href ? `<a class="${cls}" href="${href}">${inner}</a>` : `<button class="${cls}" data-gact="new">${inner}</button>`}</li>`;
  }).join('')}</ol>
  <div class="gl-rvlinks"><a href="#/goals/week">Weekly Preview</a><a href="#/goals/quarter">Quarterly Preview · Q${pq} ${py}</a><a href="#/goals/year">Before you set goals: look back at ${y - 1}</a></div>`;
}

// ---------- New Goal: a guided walk through Hyatt's goal-setting, one question at a time ----------
const DOMAIN_HINT = { spiritual: 'Your walk with God', intellectual: 'Learning, reading, growing', emotional: 'Inner health, peace', physical: 'Health, fitness, sleep', marital: 'Your marriage',
  parental: 'Your children', social: 'Friends, community', vocational: 'Ministry, work', avocational: 'Hobbies, rest, fun', financial: 'Giving, saving, debt' };
const WZ_STEPS = ['Life domain', 'Kind of goal', 'Write it', 'Time-key it', 'Stretch check', 'Your why', 'First step', 'Celebrate'];
let wiz = null;
function wizStart(y = curYear(), q = 0, nav = true) {
  wiz = { step: 0, year: +y, q: +q || 0, domain: '', gtype: '', title: '', due: '', target: '', unit: '', start: S.today(), freq: 'daily', trigger: '', streak: '', smarter: {}, why: ['', '', ''], stepTitle: '', stepWhen: 'today', reward: '', share: '', autoMs: true };
  if (nav) C.go('#/goals/new');
}
const coach = d => {
  const sm = smarterOf({ ...d, target: +d.target, gtype: d.gtype });
  const tips = [['S', 'Specific', 'Say exactly what. “Read 24 books”, not “read more”.'], ['M', 'Measurable', d.gtype === 'habit' ? 'A habit counts itself: how often you do it.' : 'Put a number in it, so you’ll know when it’s done.'], ['A', 'Actionable', 'Start with a doing verb: run, write, read, save. Not “be” or “have”.']];
  return tips.map(([k, n, tip]) => `<div class="wz-tip${sm[k] ? ' ok' : ''}"><span class="wz-tick">${sm[k] ? G.check : k}</span><span><b>${n}</b> ${tip}</span></div>`).join('');
};
function wizardView() {
  if (!wiz) wizStart(curYear(), 0, false);
  const d = wiz, e = C.esc, n = d.step, habit = d.gtype === 'habit';
  const dm = dom(d.domain);
  let body = '', can = true;
  switch (n) {
    case 0:
      body = `<h2 class="wz-q">Which part of your life is this goal for?</h2><p class="wz-sub">Hyatt’s life domains. Spreading goals across them keeps one area from crowding out the rest.</p>
        <div class="wz-cards dom">${DOMAINS.map(([k, l, c]) => `<button class="wz-card${d.domain === k ? ' on' : ''}" style="--dm:${c}" data-wact="set" data-f="domain" data-v="${k}" data-next="1"><b>${l}</b><span>${DOMAIN_HINT[k]}</span></button>`).join('')}</div>`;
      can = !!d.domain; break;
    case 1:
      body = `<h2 class="wz-q">What kind of goal is it?</h2><p class="wz-sub">Some goals are a finish line. Others are something you keep doing until it sticks.</p>
        <div class="wz-cards two">
          <button class="wz-card big${d.gtype === 'achieve' ? ' on' : ''}" data-wact="set" data-f="gtype" data-v="achieve" data-next="1"><span class="wz-ic">${G.achieve}</span><b>Achievement</b><span>A one-time result with a deadline.</span><i>Read 24 books by December 31 · Pay off the car by June 30</i></button>
          <button class="wz-card big${habit ? ' on' : ''}" data-wact="set" data-f="gtype" data-v="habit" data-next="1"><span class="wz-ic">${G.habit}</span><b>Habit</b><span>A repeated action, kept up until it’s part of you.</span><i>Read the Bible every morning · Date night every Friday</i></button></div>`;
      can = !!d.gtype; break;
    case 2:
      body = `<h2 class="wz-q">Write your goal.</h2><p class="wz-sub">One sentence. Make it <b>SMARTER</b>: specific, measurable, actionable, risky, time-keyed, exciting and relevant. Daybook checks the first three as you type.</p>
        <textarea class="wz-title" data-wz="title" rows="2" placeholder="${habit ? 'e.g. Run 3 mornings a week before breakfast' : 'e.g. Read 24 books by December 31'}">${e(d.title)}</textarea>
        <div class="wz-coach">${coach(d)}</div>`;
      can = !!d.title.trim(); break;
    case 3:
      if (habit) body = `<h2 class="wz-q">When will you do it?</h2><p class="wz-sub">A habit is time-keyed four ways: when it starts, how often, what triggers it, and how long a streak until it sticks.</p>
        <div class="wz-form">
          <label><span>Start</span><input type="date" data-wz="start" value="${e(d.start)}"></label>
          <label><span>How often</span><div class="seg">${Object.entries(FREQ).map(([k, l]) => `<button class="${d.freq === k ? 'on' : ''}" data-wact="set" data-f="freq" data-v="${k}">${l}</button>`).join('')}</div></label>
          <label class="wide"><span>Trigger: right after…</span><input data-wz="trigger" value="${e(d.trigger)}" placeholder="my morning coffee"></label>
          <label><span>Streak target</span><input type="number" min="1" data-wz="streak" value="${e(d.streak)}" placeholder="${d.freq === 'weekly' ? '12' : '70'}"><small>${d.freq === 'weekly' ? 'weeks in a row' : 'times in a row. About 66 days makes a habit, so 70 is a good target.'}</small></label></div>`;
      else {
        const qe = [1, 2, 3, 4].map(q => S.iso(new Date(d.year, q * 3, 0)));
        body = `<h2 class="wz-q">By when?</h2><p class="wz-sub">A goal without a date is a wish. Pick a deadline, and a number to track if there is one.</p>
          <div class="wz-form"><label class="wide"><span>Due</span><div class="seg">${qe.map((x, i) => `<button class="${d.due === x ? 'on' : ''}" data-wact="set" data-f="due" data-v="${x}">${i === 3 ? 'End of year' : 'End of Q' + (i + 1)}</button>`).join('')}<input type="date" data-wz="due" value="${e(d.due)}"></div></label>
          <label><span>Number to reach (optional)</span><input type="number" min="0" step="any" data-wz="target" value="${e(d.target)}" placeholder="${(d.title.match(/\d+/) || [''])[0] || '24'}"></label>
          <label><span>Of what</span><input data-wz="unit" value="${e(d.unit)}" placeholder="books, sermons, $…"></label>
          <label class="wide gl-chk"><input type="checkbox" data-wz="autoMs"${d.autoMs ? ' checked' : ''}> Add milestones along the way (each quarter, or each month for a short goal). They show on Today and in Calendar.</label></div>`;
        can = !!d.due;
      }
      break;
    case 4: {
      const sm = smarterOf({ ...d, target: +d.target });
      const qs = [['risky', 'Is it risky?', 'Does it stretch you into the discomfort zone, where you’re not sure you can do it? Not so far that it’s delusional.'],
        ['exciting', 'Does it excite you?', 'Do you really want it, for yourself, not because someone expects it?'],
        ['relevant', 'Is it relevant?', 'Does it fit this season of your life, your values and your other goals?']];
      body = `<h2 class="wz-q">Is it the right goal?</h2><p class="wz-sub">The last three letters of SMARTER are questions only you can answer.</p>
        <div class="wz-asks">${qs.map(([k, q, sub]) => `<button class="wz-ask${d.smarter[k] ? ' on' : ''}" data-wact="smarter" data-k="${k}"><span class="wz-tick">${d.smarter[k] ? G.check : ''}</span><span><b>${q}</b><span>${sub}</span></span></button>`).join('')}</div>
        <div class="gl-smarter wz-sum">${SMARTER.map(([l, name], i) => `<span class="gl-sm auto${sm[SMARTER_KEYS[i]] ? ' on' : ''}">${l}<span>${name}</span></span>`).join('')}</div>
        ${SMARTER_KEYS.every(k => sm[k]) ? '<p class="wz-good">That’s a SMARTER goal.</p>' : '<p class="muted small">Not every box needs a tick. If one is missing, you can go back and sharpen the wording.</p>'}`;
      break;
    }
    case 5:
      body = `<h2 class="wz-q">Why does this matter to you?</h2><p class="wz-sub">Your key motivations. Write your reasons, most important first. On hard days you’ll read these, not the goal.</p>
        <div class="wz-why">${[0, 1, 2].map(i => `<label><span>${i + 1}</span><input data-wz="why" data-i="${i}" value="${e(d.why[i])}" placeholder="${['The biggest reason', 'Another reason', 'One more (optional)'][i]}"></label>`).join('')}</div>`;
      can = !!d.why[0].trim(); break;
    case 6: {
      const counts = [1, 2, 3, 4].map(q => yearGoals(d.year).filter(g => +g.q === q && g.status !== 'done' && g.status !== 'dropped').length);
      body = `<h2 class="wz-q">What’s the first step?</h2><p class="wz-sub">Don’t plan everything. What’s the easiest thing you can do next? Hyatt: schedule the action required today.</p>
        <div class="wz-form"><label class="wide"><span>Next step</span><input data-wz="stepTitle" value="${e(d.stepTitle)}" placeholder="${habit ? 'e.g. Lay out running clothes tonight' : 'e.g. Pick the first 6 books'}"></label>
        <label class="wide"><span>When</span><div class="seg">${[['today', 'Today'], ['tomorrow', 'Tomorrow'], ['', 'Inbox']].map(([k, l]) => `<button class="${d.stepWhen === k ? 'on' : ''}" data-wact="set" data-f="stepWhen" data-v="${k}">${l}</button>`).join('')}</div></label>
        <label class="wide"><span>Which quarter will you focus on it?</span><div class="seg">${[1, 2, 3, 4].map(q => `<button class="${d.q === q ? 'on' : ''}" data-wact="set" data-f="q" data-v="${q}" data-num="1">Q${q}${counts[q - 1] ? ` <small>· ${counts[q - 1]}</small>` : ''}</button>`).join('')}</div>
        <small>${d.q && counts[d.q - 1] >= 3 ? 'Q' + d.q + ' already has three goals. Hyatt suggests no more than three at a time.' : 'No more than three goals in focus each quarter.'}</small></label></div>`;
      break;
    }
    case 7:
      body = `<h2 class="wz-q">How will you celebrate?</h2><p class="wz-sub">Decide the reward now. And pick two or three people who will cheer you on, not a crowd.</p>
        <div class="wz-form"><label class="wide"><span>When it’s done, I’ll…</span><input data-wz="reward" value="${e(d.reward)}" placeholder="go out for a special dinner"></label>
        <label class="wide"><span>I’ll share it with…</span><input data-wz="share" value="${e(d.share)}" placeholder="two or three names"></label></div>
        <div class="wz-review" style="--dm:${dm ? dm[2] : 'var(--gl)'}"><span class="gl-kicker">${e(dm ? dm[1] : '')} · ${habit ? 'Habit' : 'Achievement'}</span><b>${e(d.title)}</b>
          <span class="muted small">${habit ? `${e(FREQ[d.freq])}${d.trigger ? ', after ' + e(d.trigger) : ''}` : `Due ${fmt(d.due, { month: 'long', day: 'numeric', year: 'numeric' })}`}${d.q ? ` · focus in Q${d.q}` : ''}</span>
          ${d.why[0] ? `<span class="small">Because ${e(d.why[0])}</span>` : ''}</div>`;
      break;
  }
  return `${back('#/goals', 'Goals')}<div class="wz" style="--dm:${dm ? dm[2] : 'var(--gl)'}">
    <div class="wz-top"><span class="wz-count">Step ${n + 1} of ${WZ_STEPS.length} · ${WZ_STEPS[n]}</span><div class="wz-bar">${WZ_STEPS.map((_, i) => `<i class="${i < n ? 'done' : i === n ? 'cur' : ''}"></i>`).join('')}</div></div>
    ${body}
    <div class="wz-nav">${n ? `<button class="btn" data-wact="back">Back</button>` : `<a class="btn" href="#/goals">Cancel</a>`}<span class="flex"></span>
      ${n === WZ_STEPS.length - 1 ? `<button class="btn primary" data-wact="finish">Save goal</button>` : `<button class="btn primary wz-next" data-wact="next"${can ? '' : ' disabled'}>Next</button>`}</div></div>`;
}
function wizCan() {
  const d = wiz;
  return [!!d.domain, !!d.gtype, !!d.title.trim(), d.gtype === 'habit' || !!d.due, true, !!d.why[0].trim(), true, true][d.step];
}
function wizFinish() {
  const d = wiz, habit = d.gtype === 'habit';
  const g = S.create('goal', { kind: 'year', week: '', title: d.title.trim(), year: d.year, gtype: d.gtype, domain: d.domain, q: d.q, due: habit ? '' : d.due,
    target: +d.target || 0, current: 0, unit: d.unit.trim(), start: habit ? d.start : '', freq: d.freq, trigger: d.trigger.trim(), streak: habit ? (+d.streak || (d.freq === 'weekly' ? 12 : 70)) : 0,
    checks: [], milestones: [], notes: '', why: d.why.map(w => w.trim()), reward: d.reward.trim(), share: d.share.trim(), ifthen: '', smarter: d.smarter, projectId: null, status: 'open', doneAt: null, done: false });
  if (!habit && d.autoMs && d.due) S.update(g.id, { milestones: suggestMilestones(S.get(g.id)) });
  if (d.stepTitle.trim()) addStep(g.id, d.stepTitle.trim(), d.stepWhen);
  wiz = null;
  C.go('#/goals/g:' + g.id);
  C.toast('Goal set. Read your reasons often.');
}

// ---------- actions ----------
function quickGoal(y = curYear(), q = 0, extra = {}, open = true) {
  const g = S.create('goal', { kind: 'year', week: '', title: '', year: +y, gtype: 'achieve', domain: '', q: +q || 0, due: '', target: 0, current: 0, unit: '', milestones: [],
    start: S.today(), freq: 'daily', trigger: '', streak: 0, checks: [], why: ['', '', ''], reward: '', share: '', ifthen: '', notes: '', smarter: {}, projectId: null, status: 'open', doneAt: null, done: false, ...extra });
  if (!open) return C.render();
  C.go('#/goals/g:' + g.id);
  setTimeout(() => $('.gl-h1')?.focus(), 60);
}
// Just write a goal (and a deadline if you like). The guided steps stay one tap away when Best Year Ever is on.
async function simpleGoal(y = curYear(), q = 0) {
  const fields = [{ name: 'title', placeholder: 'Your goal' }, { name: 'due', type: 'date', value: '' }];
  if (BY()) fields.push({ name: 'how', type: 'choice', options: [{ value: 'add', label: 'Add goal', primary: true }, { value: 'guided', label: 'Guided steps instead' }] });
  const r = await C.ask({ title: `New goal for ${y}`, ok: 'Add goal', fields, extra: '<p class="muted small">Deadline is optional.</p>' });
  if (!r) return;
  if (r.value === 'guided') return wizStart(y, q);
  const title = (r.title || '').trim(); if (!title) return;
  const due = r.due || '';
  quickGoal(y, q || (due && +due.slice(0, 4) === +y ? qOf(due) : 0), { title, due }, false);
  C.toast('Goal added. It’s pinned at the top of Today.');
}
function toggleCheck(id, day = null) {
  const g = S.get(id); if (!g) return;
  const t0 = S.today(); let c = [...(g.checks || [])];
  if (g.freq === 'weekly' && !day) { const w = mondayOf(t0); c = c.some(d => mondayOf(d) === w) ? c.filter(d => mondayOf(d) !== w) : [...c, t0]; }
  else if (g.freq === 'weekly') { const w = mondayOf(day); c = c.some(d => mondayOf(d) === w) ? c.filter(d => mondayOf(d) !== w) : [...c, day]; }
  else { const d = day || t0; c = c.includes(d) ? c.filter(x => x !== d) : [...c, d]; }
  S.update(id, { checks: c.sort() });
  const s = streak(S.get(id)); if (+g.streak && s === +g.streak) C.toast(`Streak target reached: ${s}! 🎉`);
}
function addStep(goalId, title, w) {
  const when = w === 'today' ? S.today() : w === 'tomorrow' ? S.addDays(S.today(), 1) : null;
  S.create('task', { title, goalId, when, order: S.topOrder() });
  C.toast(when ? `Added to ${w === 'today' ? 'Today' : 'Tomorrow'}` : 'Added to Inbox');
}
function setBig(week, i, patch) {
  const big = weekGoals(week), g = big[i];
  if ('title' in patch && !patch.title) { if (g) S.remove(g.id); return; }
  if (g) S.update(g.id, patch);
  else if (patch.title) S.create('goal', { kind: 'week', title: patch.title, week, done: false, goalId: patch.goalId || null, order: i + 1 });
}

export function initGoals(ctx) {
  C = ctx;
  setGoalColor(g => dom(g.domain)?.[2] || '#d4493f');
  document.addEventListener('click', ev => {
    const b = ev.target.closest('[data-wact]'); if (!b || !wiz) return;
    ev.preventDefault();
    const a = b.dataset.wact;
    if (a === 'set') { wiz[b.dataset.f] = b.dataset.num ? +b.dataset.v : b.dataset.v; if (b.dataset.next && wizCan()) wiz.step++; }
    else if (a === 'smarter') wiz.smarter = { ...wiz.smarter, [b.dataset.k]: !wiz.smarter[b.dataset.k] };
    else if (a === 'back') wiz.step = Math.max(0, wiz.step - 1);
    else if (a === 'next') { if (wizCan()) wiz.step++; }
    else if (a === 'finish') { wizFinish(); return; }
    C.render();
    setTimeout(() => { const f = document.querySelector('.wz input:not([type=date]), .wz textarea'); if (f && !f.value && !matchMedia('(pointer: coarse)').matches) f.focus(); }, 30);
  });
  document.addEventListener('input', ev => {
    const el = ev.target, f = el.dataset?.wz; if (!f || !wiz) return;
    if (f === 'autoMs') { wiz.autoMs = el.checked; return; }
    if (f === 'why') wiz.why[+el.dataset.i] = el.value; else wiz[f] = el.value;
    const c = document.querySelector('.wz-coach'); if (c) c.innerHTML = coach(wiz);
    const nx = document.querySelector('.wz-next'); if (nx) nx.disabled = !wizCan();
  });
  document.addEventListener('keydown', ev => {
    if (!wiz || ev.key !== 'Enter' || !ev.target.dataset?.wz || ev.isComposing) return;
    if (ev.target.tagName === 'TEXTAREA' && ev.shiftKey) return;
    ev.preventDefault(); if (wizCan()) { if (wiz.step === WZ_STEPS.length - 1) wizFinish(); else { wiz.step++; C.render(); } }
  });
  document.addEventListener('click', async ev => {
    const b = ev.target.closest('[data-gact]'); if (!b) return;
    const id = b.dataset.id, g = id && S.get(id), cur = () => S.get(location.hash.match(/g:([^/?]+)/)?.[1] || '');
    switch (b.dataset.gact) {
      case 'year': viewYear = +b.dataset.v; C.render(); break;
      case 'new': simpleGoal(b.dataset.y || curYear(), b.dataset.q || 0); break;
      case 'guided': wizStart(b.dataset.y || curYear(), b.dataset.q || 0); break;
      case 'replace': if (g) { S.update(id, { status: 'dropped' }); wizStart(b.dataset.y, b.dataset.q); } break;
      case 'ms-toggle': { const ms = (g?.milestones || []).map(m => m.id === b.dataset.m ? { ...m, done: !m.done } : m); if (g) { S.update(id, { milestones: ms }); const m = ms.find(x => x.id === b.dataset.m); if (m?.done) C.toast(`Milestone reached: ${m.title}. Celebrate it!`); } break; }
      case 'ms-del': if (g) S.update(id, { milestones: (g.milestones || []).filter(m => m.id !== b.dataset.m) }); break;
      case 'ms-suggest': if (g) { S.update(id, { milestones: suggestMilestones(g) }); C.toast('Milestones added. Change any of them.'); } break;
      case 'type': { const x = cur(); if (x) S.update(x.id, { gtype: b.dataset.v, ...(b.dataset.v === 'habit' && !x.start ? { start: S.today() } : {}) }); break; }
      case 'smarter': { const x = cur(); if (x) S.update(x.id, { smarter: { ...(x.smarter || {}), [b.dataset.k]: !(x.smarter || {})[b.dataset.k] } }); break; }
      case 'check': ev.preventDefault(); toggleCheck(id); break;
      case 'check-day': toggleCheck(id, b.dataset.d); break;
      case 'step-toggle': { const t = S.get(id); if (t) S.update(id, t.status === 'done' ? { status: 'open', completedAt: null } : { status: 'done', completedAt: Date.now() }); break; }
      case 'achieve': {
        if (!g) break;
        S.update(id, { status: 'done', doneAt: S.today() });
        C.toast(g.reward ? `Goal achieved! Time to celebrate: ${g.reward}` : 'Goal achieved! Celebrate it. 🎉', () => S.update(id, { status: 'open', doneAt: null }));
        break;
      }
      case 'drop': if (g) { S.update(id, { status: 'dropped' }); C.toast('Set aside', () => S.update(id, { status: 'open' })); } break;
      case 'reopen': if (g) S.update(id, { status: 'open', doneAt: null }); break;
      case 'recommit': if (g) { S.update(id, { q: +b.dataset.q, year: +b.dataset.y }); C.toast(`Recommitted for Q${b.dataset.q}`); } break;
      case 'delete': {
        if (!g) break;
        const ok = await C.ask({ title: `Delete “${g.title || 'this goal'}”?`, ok: 'Delete', danger: true, extra: '<p class="muted small">Its linked to-dos stay where they are.</p>' });
        if (!ok) break;
        S.remove(id); C.go('#/goals'); C.toast('Goal deleted', () => S.undo());
        break;
      }
      case 'organize': C.organize(); break;
      case 'finish': {
        const r = ensureReview(b.dataset.p);
        if (!r.done) { S.update(r.id, { done: true }); C.toast('Preview done. Have a great week!'.replace('week', b.dataset.p.startsWith('Q') ? 'quarter' : b.dataset.p.startsWith('Y') ? 'year' : 'week')); }
        if (b.dataset.then === '#/goals' && b.dataset.p.startsWith('Y:')) viewYear = +b.dataset.p.slice(2) + 1;
        C.go('#/goals'); break;
      }
    }
  });
  document.addEventListener('submit', ev => {
    const fm = ev.target.closest('[data-gform="ms"]');
    if (fm) {
      ev.preventDefault();
      const t = fm.t.value.trim(), g = S.get(location.hash.match(/g:([^/?]+)/)?.[1] || ''); if (!t || !g) return;
      S.update(g.id, { milestones: [...(g.milestones || []), { id: Math.random().toString(36).slice(2, 10), title: t, date: fm.d.value || '', done: false }] });
      setTimeout(() => document.querySelector('[data-gform="ms"] input')?.focus(), 30);
      return;
    }
    const f = ev.target.closest('[data-gform="step"]'); if (!f) return;
    ev.preventDefault();
    const t = f.t.value.trim(); if (!t) return;
    const gid = f.dataset.goal || location.hash.match(/g:([^/?]+)/)?.[1]; if (!gid) return;
    addStep(gid, t, f.w.value);
  });
  document.addEventListener('change', ev => {
    const el = ev.target;
    if (el.dataset.grv) { const r = ensureReview(el.dataset.grv); S.update(r.id, { answers: { ...(r.answers || {}), [el.dataset.k]: el.value } }); return; }
    if (el.dataset.gscore) { const r = ensureReview(el.dataset.p); S.update(r.id, { scores: { ...(r.scores || {}), [el.dataset.gscore]: +el.value || null } }); return; }
    if (el.dataset.gpick) { S.update(el.dataset.gpick, { q: el.checked ? +el.dataset.q : 0 }); return; }
    if (el.dataset.gbig != null) { setBig(el.dataset.week, +el.dataset.gbig, { title: el.value.trim() }); return; }
    if (el.dataset.gbigGoal != null) {
      const g = weekGoals(el.dataset.week)[+el.dataset.gbigGoal];
      if (g) S.update(g.id, { goalId: el.value || null }); else C.toast('Write the outcome first');
      return;
    }
    if (el.dataset.gms) {
      const g = S.get(location.hash.match(/g:([^/?]+)/)?.[1] || ''); if (!g) return;
      S.update(g.id, { milestones: (g.milestones || []).map(m => m.id === el.dataset.m ? { ...m, [el.dataset.gms]: el.value.trim() } : m) });
      return;
    }
    const f = el.dataset.gf; if (!f) return;
    const m = location.hash.match(/g:([^/?]+)/); const g = m && S.get(m[1]); if (!g) return;
    if (f === 'why') { const w = [...(g.why || ['', '', ''])]; w[+el.dataset.i] = el.value.trim(); S.update(g.id, { why: w }); return; }
    const num = ['q', 'year', 'streak', 'target', 'current'].includes(f);
    S.update(g.id, { [f]: num ? (+el.value || 0) : f === 'projectId' ? (el.value || null) : f === 'title' ? el.value.trim() : el.value });
  });
  // Goal title grows with its text, and Enter leaves it.
  document.addEventListener('input', ev => { const el = ev.target; if (el.classList?.contains('gl-h1')) { el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px'; } });
  document.addEventListener('keydown', ev => { if (ev.target.classList?.contains('gl-h1') && ev.key === 'Enter') { ev.preventDefault(); ev.target.blur(); } });
}
export function mount() { const t = $('.gl-h1'); if (t) { t.style.height = 'auto'; t.style.height = t.scrollHeight + 'px'; } }
