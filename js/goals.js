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
import * as S from './store.js';

let C = null;   // esc, I, toast, go, ask, render, organize(), projectActive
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

// Progress 0–1 and a short label.
export function progress(g) {
  if (g.status === 'done') return [1, 'Achieved'];
  if (g.gtype === 'habit') { const s = streak(g), tg = +g.streak || 0; return [tg ? Math.min(1, s / tg) : 0, tg ? `Streak ${s} of ${tg}` : `Streak ${s}`]; }
  if (+g.target) { const cur = +g.current || 0; return [Math.min(1, cur / +g.target), `${cur} of ${+g.target}${g.unit ? ' ' + g.unit : ''}`]; }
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
    S: t.split(/\s+/).length >= 4, M: /\d/.test(t) || +g.target > 0 || g.gtype === 'habit',
    A: !!first && !['be', 'become', 'am', 'have', 'feel', 'get', 'more', 'less', 'better'].includes(first),
    T: g.gtype === 'habit' ? !!(g.start && g.freq) : !!g.due, Risky: !!sm.risky, E: !!sm.exciting, Rel: !!sm.relevant,
  };
}
const SMARTER_KEYS = ['S', 'M', 'A', 'Risky', 'T', 'E', 'Rel'];

// ---------- Today ----------
// Small line on Today's goals block: the yearly goal a weekly goal serves.
export function goalTag(id) { const g = id && S.get(id); return g && !g.deleted ? `<span class="gl-tag">${C.esc(g.title || 'Goal')}</span>` : ''; }
export const previewDue = () => isWeekend() && !reviewDone('W:' + previewWeek());

// ---------- views ----------
export function view(r) {
  const id = r.id || '';
  let body;
  if (id.startsWith('g:')) body = goalView(id.slice(2));
  else if (id === 'week') body = weekView();
  else if (id === 'quarter') body = quarterView();
  else if (id === 'year') body = yearView();
  else body = overview();
  return `<div class="view gl">${body}</div>`;
}
const back = (href = '#/', label = 'Lists') => `<a class="back" href="${href}">${C.I.back}${label}</a>`;

function overview() {
  const y = curYear(), gs = yearGoals(y), t0 = S.today(), nowY = +t0.slice(0, 4), nowQ = qOf(t0);
  const live = gs.filter(g => g.status !== 'done' && g.status !== 'dropped');
  let h = `${back()}<header class="v-head"><span class="v-ic">${ICON}</span><h1>Goals</h1>
    <span class="gl-year"><button class="icon-btn" data-gact="year" data-v="${y - 1}" aria-label="${y - 1}">${G.prev}</button><b>${y}</b><button class="icon-btn" data-gact="year" data-v="${y + 1}" aria-label="${y + 1}">${G.next}</button></span>
    <button class="btn-small" data-gact="new">+ New Goal</button></header>`;
  // the three previews
  const wk = previewWeek(), [py, pq] = previewQuarter();
  const card = (href, title, sub, done) => `<a class="gl-rv${done ? ' done' : ''}" href="${href}"><b>${title}</b><span>${done ? `${G.check}Done` : sub}</span></a>`;
  h += `<div class="gl-rvs">
    ${card('#/goals/week', 'Weekly Preview', `For the week of ${fmt(wk)}`, reviewDone('W:' + wk))}
    ${card('#/goals/quarter', 'Quarterly Preview', `Q${pq} ${py}`, reviewDone(`Q:${py}-${pq}`))}
    ${card('#/goals/year', `Look back at ${y - 1}`, 'Before you set goals', reviewDone('Y:' + (y - 1)))}</div>`;
  if (!gs.length) {
    return h + `<div class="gl-intro"><p><b>Your best year starts here.</b> Look back at ${y - 1} first, then write 7 to 12 goals for ${y} across the parts of your life. Keep no more than three in focus each quarter.</p>
      <p class="muted small">Write each one SMARTER: specific, measurable, actionable, risky, time-keyed, exciting and relevant. Then give it your reasons why and a first next step.</p>
      <button class="btn primary" data-gact="new">Write your first goal</button> <a class="btn" href="#/goals/year">Look back at ${y - 1}</a></div>`;
  }
  // life domain balance
  const used = new Set(live.map(g => g.domain));
  h += `<div class="gl-domains" title="Life domains with a goal">${DOMAINS.map(([k, l, c]) => `<span class="gl-dm${used.has(k) ? ' on' : ''}" style="--dm:${c}">${l}</span>`).join('')}</div>`;
  const groups = [];
  const focusQ = y === nowY ? nowQ : y > nowY ? 1 : 4;
  for (let q = 1; q <= 4; q++) {
    const list = live.filter(g => +g.q === q); if (!list.length && q !== focusQ) continue;
    groups.push([q === focusQ && y === nowY ? `This quarter · Q${q}` : `Q${q}`, list, q === focusQ && list.length > 3 ? 'More than three at once is a lot. Hyatt suggests no more than three per quarter.' : '']);
  }
  const noQ = live.filter(g => !+g.q); if (noQ.length) groups.push(['Not in a quarter yet', noQ, '']);
  const fin = gs.filter(g => g.status === 'done'); if (fin.length) groups.push(['Achieved', fin, '']);
  const drop = gs.filter(g => g.status === 'dropped'); if (drop.length) groups.push(['Set aside', drop, '']);
  for (const [title, list, warn] of groups) {
    h += `<section class="gl-group"><h2 class="g-head">${title}</h2>${warn ? `<p class="gl-warn">${warn}</p>` : ''}${list.length ? list.map(goalRow).join('') : '<p class="muted small gl-none">No goals in focus this quarter yet. Pick up to three in the Quarterly Preview.</p>'}</section>`;
  }
  return h;
}

function goalRow(g) {
  const d = dom(g.domain), [p, lbl] = progress(g), steps = openSteps(g);
  const sub = [d ? d[1] : '', g.gtype === 'habit' ? `${FREQ[g.freq] || ''}` : g.due ? `Due ${fmt(g.due)}` : '', lbl].filter(Boolean);
  const warn = g.status === 'open' && g.gtype !== 'habit' && !steps.length ? '<span class="gl-nostep">No next step</span>' : '';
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
    <div class="gl-smarter" aria-label="SMARTER check">${SMARTER.map(([l, name, tip], i) => {
      const k = SMARTER_KEYS[i], manual = ['Risky', 'E', 'Rel'].includes(k);
      return manual ? `<button class="gl-sm${sm[k] ? ' on' : ''}" data-gact="smarter" data-k="${{ Risky: 'risky', E: 'exciting', Rel: 'relevant' }[k]}" title="${name}: ${tip}. Tap to tick.">${l}<span>${name}</span></button>`
        : `<span class="gl-sm auto${sm[k] ? ' on' : ''}" title="${name}: ${tip}">${l}<span>${name}</span></span>`;
    }).join('')}</div>
    <div class="seg gl-type"><button data-gact="type" data-v="achieve" class="${habit ? '' : 'on'}">${G.achieve}Achievement</button><button data-gact="type" data-v="habit" class="${habit ? 'on' : ''}">${G.habit}Habit</button></div>
    <div class="gl-progress">${ring(p, 44, d ? d[2] : 'var(--gl)')}<div><b>${Math.round(p * 100)}%</b><span class="muted small">${e(lbl || (habit ? 'Check in when you do it' : 'Add next steps or a number to track progress'))}</span></div></div>
    <div class="gl-fields">
      <label><span>Life domain</span><select data-gf="domain">${opt('', 'Choose…', g.domain)}${DOMAINS.map(([k, l]) => opt(k, l, g.domain)).join('')}</select></label>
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
  h += `<section class="gl-sec"><h3>Key motivations</h3><p class="muted small">Why does this matter to you? Rank your reasons, most important first. Come back to them when it gets hard.</p>
      ${why.map((w, i) => `<label class="gl-why"><span>${i + 1}</span><input data-gf="why" data-i="${i}" value="${e(w)}" placeholder="${['The biggest reason', 'Another reason', 'One more'][i]}"></label>`).join('')}</section>
    <section class="gl-sec"><h3>Next steps</h3><p class="muted small">Always know the very next action. Linked to-dos count toward progress.</p>
      <div class="gl-steps">${openS.map(stepRow).join('')}${doneS.slice(-5).map(stepRow).join('')}</div>
      <form class="gl-add" data-gform="step"><input name="t" placeholder="Add a next step…" aria-label="Next step"><select name="w" aria-label="When"><option value="today">Today</option><option value="tomorrow">Tomorrow</option><option value="">Inbox</option></select><button class="btn-small">Add</button></form>
      <label class="gl-proj"><span class="muted small">Or link a project (its to-dos count as steps)</span><select data-gf="projectId">${opt('', 'No project', g.projectId || '')}${projects.map(pr => opt(pr.id, pr.title || 'New Project', g.projectId || '')).join('')}</select></label></section>
    <section class="gl-sec"><h3>Celebration</h3><input class="gl-line" data-gf="reward" value="${e(g.reward || '')}" placeholder="How will you celebrate when it’s done?"></section>
    <section class="gl-sec"><h3>Who will you share it with?</h3><input class="gl-line" data-gf="share" value="${e(g.share || '')}" placeholder="Two or three people who will cheer you on"></section>
    <section class="gl-sec"><h3>If… then…</h3><textarea class="gl-line" data-gf="ifthen" rows="2" placeholder="If I miss a day, then I’ll…">${e(g.ifthen || '')}</textarea></section>
    <div class="gl-foot">${g.status === 'open' || !g.status ? `<button class="btn primary" data-gact="achieve" data-id="${g.id}">${G.check}Mark achieved</button><button class="btn" data-gact="drop" data-id="${g.id}">Set aside</button>` : `<button class="btn" data-gact="reopen" data-id="${g.id}">Back in progress</button>`}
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
  const n = k => ({ inbox: S.list('task', t => t.status === 'open' && !t.projectId && !t.areaId && !t.when && !t.waitingOn).length, waiting: S.list('task', t => t.status === 'open' && t.waitingOn).length })[k];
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
    `<div class="gl-sweep"><a class="btn" href="#/inbox">Inbox${n('inbox') ? ` · ${n('inbox')}` : ''}</a><a class="btn" href="#/waiting">Waiting On${n('waiting') ? ` · ${n('waiting')}` : ''}</a><a class="btn" href="#/someday">Someday</a><button class="btn" data-gact="organize">Weekly review questions</button></div>`);
  h += step(4, 'Goals and the week ahead', 'Look at your calendar and your goals. Does each goal have a next step for this week?',
    `<div class="gl-sweep"><a class="btn" href="#/calendar">Calendar</a><a class="btn" href="#/upcoming">Upcoming</a></div>` +
    (focus.length ? focus.map(g => { const s = openSteps(g)[0], [, lbl] = progress(g); return `<div class="gl-wk-goal"><a href="#/goals/g:${g.id}"><b>${C.esc(g.title || 'Goal')}</b>${lbl ? `<span class="muted small"> · ${C.esc(lbl)}</span>` : ''}</a>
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
  h += step(2, 'After-action review', unfinished.length ? `For each goal from Q${lq} still open: recommit, revise it, or replace it.` : '',
    unfinished.map(g => `<div class="gl-aar"><a href="#/goals/g:${g.id}">${C.esc(g.title || 'Goal')}</a><span class="muted small">${C.esc(progress(g)[1])}</span>
      <span class="gl-aar-b"><button class="btn-small" data-gact="recommit" data-id="${g.id}" data-q="${q}" data-y="${y}">Recommit</button><a class="btn-small" href="#/goals/g:${g.id}">Revise</a><button class="btn-small" data-gact="drop" data-id="${g.id}">Replace</button></span></div>`).join('') +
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
  const y = curYear() - 1, period = 'Y:' + y, rv = review(period);
  let h = `${back('#/goals', 'Goals')}<header class="v-head"><span class="v-ic">${ICON}</span><h1>Look back at ${y}</h1></header>
    <p class="gl-lead">Before setting goals, complete the past. Learn from it so it doesn’t repeat.${rv?.done ? ` <span class="gl-donechip">${G.check}Done</span>` : ''}</p>`;
  h += step(1, 'Believe the possibility', 'What belief could hold you back next year? Write it, then the truth that sets you free.',
    ta(period, 'belief', 'A limiting belief, e.g. “I never have time to…”') + ta(period, 'truth', 'The liberating truth'));
  h += step(2, 'What did you want to happen?', '', ta(period, 'wanted', 'Your hopes and plans for the year'));
  h += step(3, 'What actually happened?', 'List what you accomplished, then what disappointed you.', ta(period, 'happened', 'Accomplishments', 3) + ta(period, 'disappoint', 'Disappointments'));
  h += step(4, 'What did you learn?', 'Look for two or three themes, then a lesson from each.', ta(period, 'themes', 'Themes you notice') + ta(period, 'lessons', 'Lessons learned'));
  h += step(5, 'What will you do differently?', 'Turn each lesson into a change in how you act.', ta(period, 'change', 'I will…'));
  h += `<div class="gl-foot"><button class="btn primary" data-gact="finish" data-p="${period}" data-then="#/goals">${rv?.done ? 'Done' : `Done, set goals for ${y + 1}`}</button></div>`;
  return h;
}

// ---------- actions ----------
function newGoal(y = curYear(), q = 0) {
  const g = S.create('goal', { kind: 'year', week: '', title: '', year: +y, gtype: 'achieve', domain: '', q: +q || 0, due: '', target: 0, current: 0, unit: '',
    start: S.today(), freq: 'daily', trigger: '', streak: 0, checks: [], why: ['', '', ''], reward: '', share: '', ifthen: '', smarter: {}, projectId: null, status: 'open', doneAt: null, done: false });
  C.go('#/goals/g:' + g.id);
  setTimeout(() => $('.gl-h1')?.focus(), 60);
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
  S.create('task', { title, goalId, when });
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
  document.addEventListener('click', async ev => {
    const b = ev.target.closest('[data-gact]'); if (!b) return;
    const id = b.dataset.id, g = id && S.get(id), cur = () => S.get(location.hash.match(/g:([^/?]+)/)?.[1] || '');
    switch (b.dataset.gact) {
      case 'year': viewYear = +b.dataset.v; C.render(); break;
      case 'new': newGoal(b.dataset.y || curYear(), b.dataset.q || 0); break;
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
