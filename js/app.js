import * as S from './store.js';

const $ = (sel, el = document) => el.querySelector(sel);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------- icons ----------
const I = {
  inbox: '<svg viewBox="0 0 24 24" fill="none" stroke="#2f6fe4" stroke-width="2"><path d="M3 13h5l2 3h4l2-3h5M5 5h14l2 8v6H3v-6z"/></svg>',
  today: '<svg viewBox="0 0 24 24" fill="#f2b100"><path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5L2.5 9.4l6.6-.9z"/></svg>',
  upcoming: '<svg viewBox="0 0 24 24" fill="none" stroke="#e0464e" stroke-width="2"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',
  week: '<svg viewBox="0 0 24 24" fill="none" stroke="#7a5bd6" stroke-width="2"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M7 14h2M11 14h2M15 14h2M7 17h2M11 17h2"/></svg>',
  anytime: '<svg viewBox="0 0 24 24" fill="none" stroke="#1f9e95" stroke-width="2"><path d="M12 3l9 5-9 5-9-5z M3 13l9 5 9-5"/></svg>',
  someday: '<svg viewBox="0 0 24 24" fill="none" stroke="#b8945a" stroke-width="2"><rect x="3" y="4" width="18" height="5" rx="1"/><path d="M5 9v11h14V9M10 13h4"/></svg>',
  waiting: '<svg viewBox="0 0 24 24" fill="none" stroke="#c07a12" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  logbook: '<svg viewBox="0 0 24 24" fill="none" stroke="#3a9a4a" stroke-width="2"><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8.5 12l2.5 2.5 4.5-5"/></svg>',
  project: c => `<svg viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="2.4"><circle cx="12" cy="12" r="9"/></svg>`,
  area: '<svg viewBox="0 0 24 24" fill="none" stroke="#6b7079" stroke-width="2"><rect x="3" y="4" width="18" height="16" rx="3"/><path d="M3 9h18"/></svg>',
  settings: '<svg viewBox="0 0 24 24" fill="none" stroke="#6b7079" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M12 5v14M5 12h14"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3.5"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M15 5l-7 7 7 7"/></svg>',
  flag: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 21V4h11l-2 4 2 4H5"/></svg>',
  note: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 4h14v16H5zM8 9h8M8 13h8M8 17h5"/></svg>',
  list: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/></svg>',
  x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M6 6l12 12M18 6L6 18"/></svg>',
};

const LISTS = {
  inbox: { title: 'Inbox', color: '#2f6fe4' },
  today: { title: 'Today', color: '#f2b100' },
  upcoming: { title: 'Upcoming', color: '#e0464e' },
  week: { title: 'Next 7 Days', color: '#7a5bd6' },
  anytime: { title: 'Anytime', color: '#1f9e95' },
  someday: { title: 'Someday', color: '#b8945a' },
  waiting: { title: 'Waiting On', color: '#c07a12' },
  logbook: { title: 'Logbook', color: '#3a9a4a' },
};

const PROJECT_COLORS = ['#2f6fe4', '#e0464e', '#1f9e95', '#7a5bd6', '#c07a12', '#3a9a4a', '#c2477a', '#6b7079'];

// ---------- state ----------
const state = {
  route: { name: 'today', id: null },
  tag: null,              // tag id used to filter the current list
  keep: new Set(),        // tasks just checked off: stay visible until you leave the list
  openTask: null,
  showDone: false,
};

function parseRoute() {
  const h = location.hash.replace(/^#\/?/, '');
  const [name, id] = h.split('/');
  if (!name) return { name: 'home', id: null };
  return { name, id: id || null };
}

function go(hash) { location.hash = hash; }

// ---------- dates ----------
const T = () => S.today();
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DOW_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const D = s => new Date(s + 'T12:00:00');
function daysBetween(a, b) { return Math.round((D(b) - D(a)) / 86400000); }
function fmtDate(s) {
  if (!s) return '';
  if (s === 'someday') return 'Someday';
  const n = daysBetween(T(), s);
  if (n === 0) return 'Today';
  if (n === 1) return 'Tomorrow';
  if (n === -1) return 'Yesterday';
  if (n > 1 && n < 7) return DOW_LONG[D(s).getDay()];
  const d = D(s);
  return `${DOW[d.getDay()]}, ${MON[d.getMonth()]} ${d.getDate()}` + (d.getFullYear() !== new Date().getFullYear() ? `, ${d.getFullYear()}` : '');
}
function sinceText(s) {
  const n = daysBetween(s, T());
  if (n <= 0) return 'since today';
  if (n === 1) return 'since yesterday';
  if (n < 14) return `${n} days`;
  return `since ${MON[D(s).getMonth()]} ${D(s).getDate()}`;
}

// ---------- queries ----------
const isOpen = t => t.status === 'open' || state.keep.has(t.id);
const openTasks = f => S.list('task', t => isOpen(t) && (!f || f(t)));
const isDated = t => t.when && t.when !== 'someday';
const inToday = t => (isDated(t) && t.when <= T()) || (t.deadline && t.deadline <= T());
const inInbox = t => !t.projectId && !t.areaId && !t.when && !t.waitingOn;
function projectOf(t) { return t.projectId ? S.get(t.projectId) : null; }
function projectActive(t) { const p = projectOf(t); return !p || p.status === 'open'; }

function counts() {
  const all = S.list('task', t => t.status === 'open');
  return {
    inbox: all.filter(inInbox).length,
    today: all.filter(t => inToday(t) && projectActive(t)).length,
    waiting: all.filter(t => t.waitingOn).length,
  };
}

function groupByContainer(tasks) {
  const groups = new Map();
  for (const t of tasks) {
    const p = projectOf(t);
    const a = !p && t.areaId ? S.get(t.areaId) : null;
    const key = p ? p.id : a ? a.id : '';
    if (!groups.has(key)) groups.set(key, { title: p ? p.title : a ? a.title : '', link: p ? `#/project/${p.id}` : a ? `#/area/${a.id}` : null, tasks: [], order: p ? p.order : a ? a.order : -1 });
    groups.get(key).tasks.push(t);
  }
  return [...groups.values()].sort((x, y) => x.order - y.order);
}

function viewData(r) {
  const t0 = T();
  switch (r.name) {
    case 'inbox': return { ...LISTS.inbox, groups: [{ tasks: openTasks(inInbox) }] };
    case 'today': {
      const tasks = openTasks(t => inToday(t) && projectActive(t));
      return { ...LISTS.today, groups: [{ tasks }], defaults: { when: t0 } };
    }
    case 'upcoming': {
      const tasks = openTasks(t => (isDated(t) && t.when > t0) || (!t.when && t.deadline && t.deadline > t0));
      const by = new Map();
      for (const t of tasks) { const k = isDated(t) ? t.when : t.deadline; if (!by.has(k)) by.set(k, []); by.get(k).push(t); }
      const groups = [...by.keys()].sort().map(k => ({ title: fmtDate(k), sub: k, tasks: by.get(k) }));
      return { ...LISTS.upcoming, groups, defaults: { when: S.addDays(t0, 1) }, empty: 'Nothing scheduled yet. Give a task a date and it shows up here.' };
    }
    case 'week': {
      const groups = [];
      for (let i = 0; i < 7; i++) {
        const day = S.addDays(t0, i);
        const tasks = openTasks(t => i === 0 ? inToday(t) : ((isDated(t) && t.when === day) || (!t.when && t.deadline === day)));
        groups.push({ title: i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : DOW_LONG[D(day).getDay()], sub: `${MON[D(day).getMonth()]} ${D(day).getDate()}`, tasks, day, always: true });
      }
      return { ...LISTS.week, groups, defaults: { when: t0 } };
    }
    case 'anytime': {
      const tasks = openTasks(t => !inInbox(t) && t.when !== 'someday' && !(isDated(t) && t.when > t0) && !t.waitingOn && projectActive(t));
      return { ...LISTS.anytime, groups: groupByContainer(tasks) };
    }
    case 'someday': {
      const tasks = openTasks(t => t.when === 'someday');
      return { ...LISTS.someday, groups: groupByContainer(tasks), defaults: { when: 'someday' }, note: 'Ideas park here so they stop nagging you.' };
    }
    case 'waiting': {
      const tasks = openTasks(t => !!t.waitingOn).sort((a, b) => (a.waitingOn.since || '').localeCompare(b.waitingOn.since || ''));
      return { ...LISTS.waiting, groups: [{ tasks }], defaults: { waitingOn: { who: '', since: t0 } }, note: 'Things you handed off or are waiting to hear back on. Open a task to set who and since when.' };
    }
    case 'logbook': {
      const tasks = S.list('task', t => t.status !== 'open').sort((a, b) => (b.completedAt || 0) - (a.completedAt || 0));
      const by = new Map();
      for (const t of tasks) { const k = S.iso(new Date(t.completedAt || t.updatedAt)); if (!by.has(k)) by.set(k, []); by.get(k).push(t); }
      return { ...LISTS.logbook, groups: [...by.keys()].map(k => ({ title: fmtDate(k), tasks: by.get(k) })), noAdd: true, empty: 'Completed tasks land here.' };
    }
    case 'project': {
      const p = S.get(r.id);
      if (!p) return null;
      const tasks = S.list('task', t => t.projectId === p.id && (isOpen(t) || state.showDone));
      const loose = tasks.filter(t => !t.headingId || !S.get(t.headingId));
      const groups = [{ tasks: loose }];
      for (const h of S.list('heading', h => h.projectId === p.id)) groups.push({ heading: h, title: h.title, tasks: tasks.filter(t => t.headingId === h.id), always: true });
      const doneCount = S.list('task', t => t.projectId === p.id && t.status !== 'open').length;
      return { title: p.title, color: p.color, project: p, groups, defaults: { projectId: p.id, areaId: null }, doneCount };
    }
    case 'area': {
      const a = S.get(r.id);
      if (!a) return null;
      const tasks = openTasks(t => t.areaId === a.id && !t.projectId);
      return { title: a.title, color: '#6b7079', area: a, groups: [{ tasks }], defaults: { areaId: a.id } };
    }
    default: return null;
  }
}

// ---------- rendering ----------
function render() {
  state.route = parseRoute();
  const narrow = matchMedia('(max-width: 760px)').matches;
  if (state.route.name === 'home' && !narrow) state.route = { name: 'today', id: null };
  $('#app').classList.toggle('on-home', state.route.name === 'home');
  renderSidebar();
  renderMain();
}

function navItem(key, label, icon, count, href) {
  const active = (state.route.name + (state.route.id ? '/' + state.route.id : '')) === key;
  return `<a class="nav-item${active ? ' active' : ''}" href="${href || '#/' + key}"><span class="ic">${icon}</span><span class="lbl">${esc(label)}</span>${count ? `<span class="cnt">${count}</span>` : ''}</a>`;
}

function renderSidebar() {
  const c = counts();
  const projects = S.list('project', p => p.status === 'open');
  const areas = S.list('area');
  let h = `<div class="brand">Daybook</div>`;
  h += navItem('inbox', 'Inbox', I.inbox, c.inbox);
  h += '<div class="gap"></div>';
  h += navItem('today', 'Today', I.today, c.today);
  h += navItem('upcoming', 'Upcoming', I.upcoming);
  h += navItem('week', 'Next 7 Days', I.week);
  h += navItem('anytime', 'Anytime', I.anytime);
  h += navItem('someday', 'Someday', I.someday);
  h += navItem('waiting', 'Waiting On', I.waiting, c.waiting);
  h += '<div class="gap"></div>';
  h += navItem('logbook', 'Logbook', I.logbook);
  const loose = projects.filter(p => !p.areaId || !S.get(p.areaId));
  if (loose.length) h += '<div class="gap"></div>';
  for (const p of loose) h += navItem('project/' + p.id, p.title || 'New Project', I.project(p.color), projCount(p));
  for (const a of areas) {
    h += `<a class="nav-area${state.route.name === 'area' && state.route.id === a.id ? ' active' : ''}" href="#/area/${a.id}">${esc(a.title || 'New Area')}</a>`;
    for (const p of projects.filter(p => p.areaId === a.id)) h += navItem('project/' + p.id, p.title || 'New Project', I.project(p.color), projCount(p));
  }
  h += `<div class="flex"></div><div class="nav-foot">
    <button class="btn-ghost" data-act="new-list">${I.plus}<span>New List</span></button>
    <a class="btn-ghost icon-only" href="#/settings" aria-label="Settings">${I.settings}</a>
  </div>`;
  $('#sidebar').innerHTML = h;
}

function projCount(p) { return S.list('task', t => t.projectId === p.id && t.status === 'open').length || ''; }

function taskRow(t, ctx) {
  const done = t.status !== 'open';
  const p = projectOf(t);
  const meta = [];
  if (ctx !== 'project' && p) meta.push(`<span class="m-proj">${esc(p.title)}</span>`);
  if (t.waitingOn) meta.push(`<span class="chip chip-wait">${I.waiting}${esc(t.waitingOn.who || 'Someone')} · ${sinceText(t.waitingOn.since || T())}</span>`);
  if (ctx !== 'today' && ctx !== 'week' && ctx !== 'upcoming' && isDated(t)) meta.push(`<span class="chip chip-date${t.when < T() ? ' late' : ''}">${t.when <= T() ? I.today : ''}${esc(fmtDate(t.when))}</span>`);
  if (t.deadline) meta.push(`<span class="chip chip-dl${t.deadline <= T() ? ' late' : ''}">${I.flag}${esc(fmtDate(t.deadline))}</span>`);
  for (const id of t.tagIds) { const tg = S.get(id); if (tg) meta.push(`<span class="chip chip-tag">${esc(tg.title)}</span>`); }
  if (t.checklist.length) meta.push(`<span class="m-icon">${I.list}${t.checklist.filter(c => c.done).length}/${t.checklist.length}</span>`);
  if (t.notes) meta.push(`<span class="m-icon" aria-label="Has notes">${I.note}</span>`);
  return `<div class="task${done ? ' done' : ''}${t.status === 'canceled' ? ' canceled' : ''}" data-id="${t.id}">
    <button class="cb" data-act="toggle" aria-label="${done ? 'Mark open' : 'Complete'}: ${esc(t.title)}">${I.check}</button>
    <button class="t-body" data-act="open">
      <span class="t-title">${esc(t.title) || '<span class="muted">New To-Do</span>'}</span>
      ${meta.length ? `<span class="t-meta">${meta.join('')}</span>` : ''}
    </button>
  </div>`;
}

function renderMain() {
  const r = state.route;
  const main = $('#main');
  if (r.name === 'home') { main.innerHTML = ''; return; }
  if (r.name === 'settings') { main.innerHTML = settingsView(); return; }
  const v = viewData(r);
  if (!v) { main.innerHTML = `<div class="view"><p class="muted">This list no longer exists.</p><a href="#/today">Go to Today</a></div>`; return; }

  // tag filter
  const allTasks = v.groups.flatMap(g => g.tasks);
  const tagIds = [...new Set(allTasks.flatMap(t => t.tagIds))].filter(id => S.get(id));
  if (state.tag && !tagIds.includes(state.tag)) state.tag = null;
  const pass = t => !state.tag || t.tagIds.includes(state.tag);

  let h = `<div class="view">
    <a class="back" href="#/">${I.back}Lists</a>
    <header class="v-head">`;
  if (v.project) {
    h += `<button class="p-dot" data-act="color" style="--c:${v.color}" aria-label="Change color"></button>
      <input class="h1-input" data-field="ptitle" value="${esc(v.project.title)}" placeholder="New Project" aria-label="Project name">`;
  } else if (v.area) {
    h += `<span class="v-ic">${I.area}</span><input class="h1-input" data-field="atitle" value="${esc(v.area.title)}" placeholder="New Area" aria-label="Area name">`;
  } else {
    h += `<span class="v-ic">${I[r.name] || ''}</span><h1>${esc(v.title)}</h1>`;
  }
  h += `</header>`;

  if (v.project) {
    const areaOpts = S.list('area').map(a => `<option value="${a.id}"${a.id === v.project.areaId ? ' selected' : ''}>${esc(a.title)}</option>`).join('');
    h += `<textarea class="p-notes" data-field="pnotes" rows="1" placeholder="Notes">${esc(v.project.notes)}</textarea>
      <div class="p-bar">
        <label class="p-area">Area <select data-field="parea"><option value="">None</option>${areaOpts}</select></label>
        ${v.project.deadline ? `<span class="chip chip-dl${v.project.deadline <= T() ? ' late' : ''}">${I.flag}Due ${esc(fmtDate(v.project.deadline))}</span>` : ''}
        <label class="p-area">Deadline <input type="date" data-field="pdeadline" value="${v.project.deadline || ''}"></label>
        <span class="flex"></span>
        <button class="btn-small" data-act="add-heading">${I.plus}Heading</button>
        <button class="btn-small" data-act="complete-project">Complete project</button>
        <button class="btn-small danger" data-act="delete-project">Delete</button>
      </div>`;
  }
  if (v.area) {
    const projects = S.list('project', p => p.areaId === v.area.id && p.status === 'open');
    h += `<div class="p-bar"><span class="flex"></span><button class="btn-small" data-act="new-project-in-area">${I.plus}Project</button><button class="btn-small danger" data-act="delete-area">Delete area</button></div>`;
    if (projects.length) h += `<div class="area-projects">${projects.map(p => `<a class="area-proj" href="#/project/${p.id}"><span class="ic">${I.project(p.color)}</span>${esc(p.title || 'New Project')}<span class="cnt">${projCount(p)}</span></a>`).join('')}</div>`;
  }
  if (v.note) h += `<p class="v-note">${esc(v.note)}</p>`;

  if (tagIds.length) {
    h += `<div class="tagbar" role="group" aria-label="Filter by tag">
      <button class="tagf${!state.tag ? ' on' : ''}" data-act="tag" data-tag="">All</button>
      ${tagIds.map(id => `<button class="tagf${state.tag === id ? ' on' : ''}" data-act="tag" data-tag="${id}">${esc(S.get(id).title)}</button>`).join('')}
    </div>`;
  }

  if (!v.noAdd) {
    h += `<form class="quick" data-act="quick"><span class="q-plus">${I.plus}</span><input name="q" placeholder="New To-Do${state.tag ? ' tagged ' + esc(S.get(state.tag).title) : ''}  (#tag to tag it)" aria-label="New to-do" autocomplete="off" enterkeyhint="done"></form>`;
  }

  let shown = 0;
  for (const g of v.groups) {
    const tasks = g.tasks.filter(pass);
    if (!tasks.length && !g.always) continue;
    if (!tasks.length && state.tag && !g.heading) continue;
    shown += tasks.length;
    h += `<section class="group">`;
    if (g.heading) {
      h += `<div class="g-head heading"><input class="h2-input" data-heading="${g.heading.id}" value="${esc(g.heading.title)}" placeholder="Heading" aria-label="Heading name">
        <button class="icon-btn" data-act="add-in-heading" data-heading="${g.heading.id}" aria-label="Add to-do under ${esc(g.heading.title)}">${I.plus}</button>
        <button class="icon-btn" data-act="del-heading" data-heading="${g.heading.id}" aria-label="Delete heading ${esc(g.heading.title)}">${I.x}</button></div>`;
    } else if (g.title) {
      h += `<h2 class="g-head">${g.link ? `<a href="${g.link}">${esc(g.title)}</a>` : esc(g.title)}${g.sub ? `<span class="g-sub">${esc(g.sub)}</span>` : ''}</h2>`;
    }
    h += tasks.map(t => taskRow(t, r.name)).join('');
    h += `</section>`;
  }
  if (!shown && !v.groups.some(g => g.always)) {
    h += `<div class="empty">${I[r.name] || I.list}<p>${esc(v.empty || (r.name === 'today' ? 'Nothing for today. Enjoy the quiet.' : 'No to-dos here.'))}</p></div>`;
  }
  if (v.project && v.doneCount) {
    h += `<button class="show-done" data-act="show-done">${state.showDone ? 'Hide' : 'Show'} ${v.doneCount} completed</button>`;
  }
  h += `</div>`;
  main.innerHTML = h;
  const pn = $('.p-notes', main); if (pn) autoGrow(pn);
}

function settingsView() {
  const tags = S.list('tag');
  return `<div class="view settings">
    <a class="back" href="#/">${I.back}Lists</a>
    <header class="v-head"><span class="v-ic">${I.settings}</span><h1>Settings</h1></header>
    <section class="card">
      <h2>Backup</h2>
      <p>Your tasks are stored only on this device for now. Sync between your phone and Mac comes in the next step. Until then, export a backup now and then.</p>
      <div class="row"><button class="btn" data-act="export">Export backup</button>
      <label class="btn">Import backup<input type="file" accept="application/json,.json" data-act="import" hidden></label></div>
    </section>
    <section class="card">
      <h2>Tags</h2>
      ${tags.length ? tags.map(t => `<div class="tag-row"><input data-tagname="${t.id}" value="${esc(t.title)}" aria-label="Tag name"><button class="icon-btn" data-act="del-tag" data-tag="${t.id}" aria-label="Delete tag ${esc(t.title)}">${I.x}</button></div>`).join('') : '<p class="muted">No tags yet. Type #name when adding a to-do.</p>'}
      <form class="row" data-act="add-tag"><input name="t" placeholder="New tag" aria-label="New tag"><button class="btn">Add</button></form>
    </section>
    <section class="card">
      <h2>Install on your devices</h2>
      <p><b>iPhone or iPad:</b> open this page in Safari, tap Share, then <i>Add to Home Screen</i>.</p>
      <p><b>Mac:</b> in Safari choose File › Add to Dock. In Chrome, click the install icon at the right of the address bar.</p>
      <p class="muted">Once installed it opens like an app and works without internet.</p>
    </section>
    <p class="muted small">Daybook v0.1</p>
  </div>`;
}

function autoGrow(el) { el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px'; }

// ---------- task sheet ----------
function openSheet(id) {
  state.openTask = id;
  renderSheet();
  const d = $('#sheet');
  if (!d.open) d.showModal();
  if (!S.get(id).title) $('#sheet [data-f="title"]').focus();
}

function renderSheet() {
  const t = S.get(state.openTask);
  const d = $('#sheet');
  if (!t) { if (d.open) d.close(); return; }
  const projects = S.list('project', p => p.status === 'open' || p.id === t.projectId);
  const areas = S.list('area');
  const opt = (v, l, sel) => `<option value="${v}"${sel ? ' selected' : ''}>${esc(l)}</option>`;
  let projOpts = opt('', 'No project (Inbox)', !t.projectId && !t.areaId);
  for (const a of areas) projOpts += opt('area:' + a.id, `${a.title} (area)`, !t.projectId && t.areaId === a.id);
  for (const p of projects) projOpts += opt('project:' + p.id, p.title || 'New Project', t.projectId === p.id);
  const headings = t.projectId ? S.list('heading', h => h.projectId === t.projectId) : [];
  const tags = S.list('tag');
  const whenDate = isDated(t) ? t.when : '';
  d.innerHTML = `<form method="dialog" class="sh">
    <div class="sh-top">
      <button class="cb big${t.status !== 'open' ? ' on' : ''}" type="button" data-act="s-toggle" aria-label="Complete">${I.check}</button>
      <input class="sh-title" data-f="title" value="${esc(t.title)}" placeholder="New To-Do" aria-label="Title">
    </div>
    <textarea class="sh-notes" data-f="notes" placeholder="Notes" aria-label="Notes">${esc(t.notes)}</textarea>

    <div class="sh-sec">
      <div class="sh-label">Checklist</div>
      ${t.checklist.map(c => `<div class="cl-row"><button type="button" class="cb small${c.done ? ' on' : ''}" data-act="cl-toggle" data-cl="${c.id}" aria-label="Check ${esc(c.title)}">${I.check}</button><input data-cl-title="${c.id}" value="${esc(c.title)}" aria-label="Checklist item"><button type="button" class="icon-btn" data-act="cl-del" data-cl="${c.id}" aria-label="Remove ${esc(c.title)}">${I.x}</button></div>`).join('')}
      <div class="cl-row"><span class="cl-plus">${I.plus}</span><input data-act="cl-new" placeholder="Add item" aria-label="Add checklist item" enterkeyhint="done"></div>
    </div>

    <div class="sh-sec">
      <div class="sh-label">When</div>
      <div class="seg">
        <button type="button" class="${t.when === T() ? 'on' : ''}" data-act="when" data-v="today">${I.today}Today</button>
        <button type="button" class="${t.when === S.addDays(T(), 1) ? 'on' : ''}" data-act="when" data-v="tomorrow">Tomorrow</button>
        <button type="button" class="${t.when === 'someday' ? 'on' : ''}" data-act="when" data-v="someday">${I.someday}Someday</button>
        <input type="date" data-f="when" value="${whenDate}" aria-label="Pick a date">
        ${t.when ? `<button type="button" data-act="when" data-v="" aria-label="Clear date">${I.x}</button>` : ''}
      </div>
    </div>

    <div class="sh-grid">
      <label><span class="sh-label">Deadline</span><input type="date" data-f="deadline" value="${t.deadline || ''}"></label>
      <label><span class="sh-label">List</span><select data-f="list">${projOpts}</select></label>
      ${headings.length ? `<label><span class="sh-label">Heading</span><select data-f="headingId">${opt('', 'None', !t.headingId)}${headings.map(h => opt(h.id, h.title || 'Heading', h.id === t.headingId)).join('')}</select></label>` : ''}
    </div>

    <div class="sh-sec">
      <div class="sh-label">Tags</div>
      <div class="tag-pick">
        ${tags.map(tg => `<button type="button" class="tagf${t.tagIds.includes(tg.id) ? ' on' : ''}" data-act="s-tag" data-tag="${tg.id}">${esc(tg.title)}</button>`).join('')}
        <input class="tag-new" data-act="tag-new" placeholder="+ tag" aria-label="New tag" enterkeyhint="done">
      </div>
    </div>

    <div class="sh-sec">
      <div class="sh-label">Waiting on</div>
      ${t.waitingOn ? `<div class="wait-row">
        <input data-f="who" value="${esc(t.waitingOn.who)}" placeholder="Who?" aria-label="Waiting on who">
        <label class="muted">since <input type="date" data-f="since" value="${t.waitingOn.since || ''}"></label>
        <button type="button" class="btn-small" data-act="wait-clear">Not waiting</button>
      </div>` : `<button type="button" class="btn-small" data-act="wait-set">${I.waiting}Mark as waiting on someone</button>`}
    </div>

    <div class="sh-foot">
      <button type="button" class="btn-small danger" data-act="s-delete">Delete</button>
      ${t.status === 'open' ? `<button type="button" class="btn-small" data-act="s-cancel">Cancel to-do</button>` : ''}
      <span class="flex"></span>
      <button class="btn primary" value="close">Done</button>
    </div>
  </form>`;
  autoGrow($('.sh-notes', d));
}

// ---------- actions ----------
function toggleTask(id) {
  const t = S.get(id);
  if (!t) return;
  if (t.status === 'open') {
    state.keep.add(id);
    S.update(id, { status: 'done', completedAt: Date.now() });
  } else {
    S.update(id, { status: 'open', completedAt: null });
  }
}

function quickAdd(text, extra = {}) {
  const v = viewData(state.route) || {};
  const tagIds = [];
  const title = text.replace(/(^|\s)#([\p{L}\p{N}_-]+)/gu, (_, sp, name) => { tagIds.push(S.tagByName(name).id); return sp; }).replace(/\s+/g, ' ').trim();
  if (state.tag && !tagIds.includes(state.tag)) tagIds.push(state.tag);
  const t = S.create('task', { title, tagIds, ...structuredClone(v.defaults || {}), ...extra });
  if (state.route.name === 'anytime' || (state.route.name === 'logbook')) toast('Added to Inbox');
  return t;
}

let toastTimer;
function toast(msg) {
  const el = $('#toast'); el.textContent = msg; el.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
}

function ask({ title, fields = [], ok = 'OK', danger = false, extra = '' }) {
  return new Promise(resolve => {
    const d = $('#prompt');
    d.innerHTML = `<form method="dialog" class="pr">
      <h2>${esc(title)}</h2>${extra}
      ${fields.map(f => f.type === 'choice'
        ? `<div class="pr-choice">${f.options.map(o => `<button value="${o.value}" class="btn${o.primary ? ' primary' : ''}">${esc(o.label)}</button>`).join('')}</div>`
        : `<input name="${f.name}" value="${esc(f.value || '')}" placeholder="${esc(f.placeholder || '')}" aria-label="${esc(f.placeholder || f.name)}">`).join('')}
      <div class="pr-foot"><button value="" class="btn" formnovalidate>Cancel</button>${fields.some(f => f.type === 'choice') ? '' : `<button value="ok" class="btn ${danger ? 'danger-fill' : 'primary'}">${esc(ok)}</button>`}</div>
    </form>`;
    d.onclose = () => {
      const val = d.returnValue;
      if (!val) return resolve(null);
      const out = { value: val };
      d.querySelectorAll('input[name]').forEach(i => out[i.name] = i.value);
      resolve(out);
    };
    d.returnValue = '';
    d.showModal();
    const first = d.querySelector('input'); if (first) first.focus();
  });
}

async function newList() {
  const r = await ask({ title: 'New list', fields: [{ type: 'choice', options: [{ value: 'project', label: 'Project', primary: true }, { value: 'area', label: 'Area' }] }],
    extra: '<p class="muted">A project is something with an end, like "Prayer letter". An area is a part of life you keep up, like "Ministry" or "Home", and can hold projects.</p>' });
  if (!r) return;
  if (r.value === 'project') {
    const areaId = state.route.name === 'area' ? state.route.id : null;
    const p = S.create('project', { title: '', areaId, color: PROJECT_COLORS[S.list('project').length % PROJECT_COLORS.length] });
    go('#/project/' + p.id); setTimeout(() => $('[data-field="ptitle"]')?.focus(), 30);
  } else {
    const a = S.create('area', { title: '' });
    go('#/area/' + a.id); setTimeout(() => $('[data-field="atitle"]')?.focus(), 30);
  }
}

function download(name, text) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// ---------- events ----------
document.addEventListener('click', async e => {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  const act = el.dataset.act;
  const row = el.closest('.task');
  const tid = state.openTask;
  switch (act) {
    case 'toggle': toggleTask(row.dataset.id); break;
    case 'open': openSheet(row.dataset.id); break;
    case 'tag': state.tag = el.dataset.tag || null; renderMain(); break;
    case 'new-list': newList(); break;
    case 'show-done': state.showDone = !state.showDone; renderMain(); break;
    case 'add-heading': { const hd = S.create('heading', { title: '', projectId: state.route.id }); setTimeout(() => $(`[data-heading="${hd.id}"]`)?.focus(), 30); break; }
    case 'add-in-heading': { const t = quickAdd('', { headingId: el.dataset.heading }); openSheet(t.id); break; }
    case 'del-heading': {
      const hd = S.get(el.dataset.heading);
      const n = S.list('task', t => t.headingId === hd.id && t.status === 'open').length;
      if (n && !(await ask({ title: `Delete heading "${hd.title || 'Heading'}"?`, extra: `<p class="muted">Its ${n} to-do${n > 1 ? 's' : ''} stay in the project.</p>`, ok: 'Delete', danger: true }))) break;
      S.remove(hd.id); break;
    }
    case 'color': {
      const p = S.get(state.route.id); const i = PROJECT_COLORS.indexOf(p.color);
      S.update(p.id, { color: PROJECT_COLORS[(i + 1) % PROJECT_COLORS.length] }); break;
    }
    case 'complete-project': {
      const p = S.get(state.route.id);
      const open = S.list('task', t => t.projectId === p.id && t.status === 'open');
      if (open.length && !(await ask({ title: `Complete "${p.title}"?`, extra: `<p class="muted">Its ${open.length} open to-do${open.length > 1 ? 's' : ''} will be marked done too.</p>`, ok: 'Complete' }))) break;
      const now = Date.now();
      open.forEach(t => S.update(t.id, { status: 'done', completedAt: now }));
      S.update(p.id, { status: 'done', completedAt: now });
      toast('Project completed'); go('#/logbook'); break;
    }
    case 'delete-project': {
      const p = S.get(state.route.id);
      if (!(await ask({ title: `Delete "${p.title || 'this project'}"?`, extra: '<p class="muted">Its to-dos are deleted too.</p>', ok: 'Delete', danger: true }))) break;
      S.remove(p.id); go(matchMedia('(max-width: 760px)').matches ? '#/' : '#/today'); break;
    }
    case 'new-project-in-area': {
      const p = S.create('project', { title: '', areaId: state.route.id, color: PROJECT_COLORS[S.list('project').length % PROJECT_COLORS.length] });
      go('#/project/' + p.id); setTimeout(() => $('[data-field="ptitle"]')?.focus(), 30); break;
    }
    case 'delete-area': {
      const a = S.get(state.route.id);
      if (!(await ask({ title: `Delete area "${a.title || 'New Area'}"?`, extra: '<p class="muted">Its projects and to-dos are kept and move out of the area.</p>', ok: 'Delete', danger: true }))) break;
      S.remove(a.id); go(matchMedia('(max-width: 760px)').matches ? '#/' : '#/today'); break;
    }
    case 'export': download(`daybook-backup-${T()}.json`, JSON.stringify(S.exportAll(), null, 1)); break;
    case 'del-tag': {
      const tg = S.get(el.dataset.tag);
      if (await ask({ title: `Delete tag "${tg.title}"?`, extra: '<p class="muted">It is removed from every to-do. The to-dos stay.</p>', ok: 'Delete', danger: true })) S.remove(tg.id);
      break;
    }
    // sheet
    case 's-toggle': toggleTask(tid); renderSheet(); break;
    case 'when': {
      const v = el.dataset.v;
      S.update(tid, { when: v === 'today' ? T() : v === 'tomorrow' ? S.addDays(T(), 1) : v || null });
      renderSheet(); break;
    }
    case 's-tag': {
      const t = S.get(tid); const id = el.dataset.tag;
      S.update(tid, { tagIds: t.tagIds.includes(id) ? t.tagIds.filter(x => x !== id) : [...t.tagIds, id] });
      renderSheet(); break;
    }
    case 'cl-toggle': {
      const t = S.get(tid);
      S.update(tid, { checklist: t.checklist.map(c => c.id === el.dataset.cl ? { ...c, done: !c.done } : c) }); renderSheet(); break;
    }
    case 'cl-del': {
      const t = S.get(tid);
      S.update(tid, { checklist: t.checklist.filter(c => c.id !== el.dataset.cl) }); renderSheet(); break;
    }
    case 'wait-set': S.update(tid, { waitingOn: { who: '', since: T() } }); renderSheet(); $('#sheet [data-f="who"]')?.focus(); break;
    case 'wait-clear': S.update(tid, { waitingOn: null }); renderSheet(); break;
    case 's-cancel': S.update(tid, { status: 'canceled', completedAt: Date.now() }); state.keep.add(tid); $('#sheet').close(); break;
    case 's-delete': S.remove(tid); $('#sheet').close(); toast('To-do deleted'); break;
  }
});

document.addEventListener('submit', e => {
  const f = e.target.closest('[data-act]');
  if (!f) return;
  if (f.dataset.act === 'quick') {
    e.preventDefault();
    const input = f.q; const text = input.value.trim();
    if (!text) return;
    quickAdd(text); input.value = ''; requestAnimationFrame(() => $('.quick input')?.focus());
  }
  if (f.dataset.act === 'add-tag') {
    e.preventDefault();
    const name = f.t.value.trim(); if (name) S.tagByName(name);
  }
});

document.addEventListener('keydown', e => {
  const el = e.target;
  if (e.key === 'Enter' && el.matches('[data-act="cl-new"]')) {
    e.preventDefault();
    const title = el.value.trim(); if (!title) return;
    const t = S.get(state.openTask);
    S.update(t.id, { checklist: [...t.checklist, { id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()), title, done: false }] });
    renderSheet(); $('#sheet [data-act="cl-new"]').focus();
    return;
  }
  if (e.key === 'Enter' && el.matches('[data-act="tag-new"]')) {
    e.preventDefault();
    const name = el.value.trim().replace(/^#/, ''); if (!name) return;
    const tg = S.tagByName(name); const t = S.get(state.openTask);
    if (!t.tagIds.includes(tg.id)) S.update(t.id, { tagIds: [...t.tagIds, tg.id] });
    renderSheet(); $('#sheet [data-act="tag-new"]').focus();
    return;
  }
  if (e.key === 'Enter' && el.matches('.sh-title, .h1-input, .h2-input, [data-cl-title], [data-tagname], [data-f="who"]')) { e.preventDefault(); el.blur(); return; }
  // "n" anywhere (not typing) starts a new to-do
  if (e.key === 'n' && !e.metaKey && !e.ctrlKey && !el.closest('input, textarea, select, dialog')) {
    const q = $('.quick input'); if (q) { e.preventDefault(); q.focus(); }
  }
});

document.addEventListener('change', async e => {
  const el = e.target;
  const tid = state.openTask;
  if (el.dataset.f) {
    const f = el.dataset.f;
    if (f === 'title' || f === 'notes' || f === 'deadline') S.update(tid, { [f]: el.value || (f === 'deadline' ? null : '') });
    else if (f === 'when') { S.update(tid, { when: el.value || null }); renderSheet(); }
    else if (f === 'headingId') S.update(tid, { headingId: el.value || null });
    else if (f === 'list') {
      const [kind, id] = el.value.split(':');
      S.update(tid, { projectId: kind === 'project' ? id : null, areaId: kind === 'area' ? id : null, headingId: null });
      renderSheet();
    } else if (f === 'who' || f === 'since') {
      const t = S.get(tid);
      S.update(tid, { waitingOn: { ...t.waitingOn, [f]: el.value } });
    }
    return;
  }
  if (el.dataset.field) {
    const id = state.route.id; const f = el.dataset.field;
    if (f === 'ptitle' || f === 'atitle') S.update(id, { title: el.value.trim() });
    if (f === 'pnotes') S.update(id, { notes: el.value });
    if (f === 'parea') S.update(id, { areaId: el.value || null });
    if (f === 'pdeadline') S.update(id, { deadline: el.value || null });
    return;
  }
  if (el.dataset.heading && el.matches('.h2-input')) { S.update(el.dataset.heading, { title: el.value.trim() }); return; }
  if (el.dataset.clTitle) {
    const t = S.get(tid);
    S.update(tid, { checklist: t.checklist.map(c => c.id === el.dataset.clTitle ? { ...c, title: el.value } : c) }); return;
  }
  if (el.dataset.tagname) { S.update(el.dataset.tagname, { title: el.value.trim() }); return; }
  if (el.dataset.act === 'import' && el.files[0]) {
    try { await S.importAll(JSON.parse(await el.files[0].text())); toast('Backup imported'); }
    catch (err) { toast('Could not import: ' + err.message); }
    el.value = '';
  }
});

document.addEventListener('input', e => { if (e.target.matches('textarea')) autoGrow(e.target); });

$('#sheet').addEventListener('close', () => {
  // save whatever field still has focus
  const a = document.activeElement;
  if (a && a.closest('#sheet') && a.dataset.f) a.dispatchEvent(new Event('change', { bubbles: true }));
  const t = S.get(state.openTask);
  if (t && !t.title.trim() && !t.notes.trim() && !t.checklist.length) S.remove(t.id); // drop empty to-dos
  state.openTask = null;
});
// click on the dimmed backdrop closes the sheet
$('#sheet').addEventListener('click', e => { if (e.target === e.currentTarget) e.currentTarget.close(); });

window.addEventListener('hashchange', () => { state.keep.clear(); state.tag = null; state.showDone = false; render(); window.scrollTo(0, 0); $('#main').scrollTop = 0; });
matchMedia('(max-width: 760px)').addEventListener('change', render);

// Re-render on data change, but never while typing in the main pane (it would steal focus).
let pending = false, dirty = false, pointerDown = false;
S.subscribe(() => {
  if (pending) return; pending = true;
  requestAnimationFrame(() => {
    pending = false;
    renderSidebar();
    if (typingInMain()) { dirty = true; return; }
    renderMain();
  });
});
function typingInMain() {
  const a = document.activeElement;
  return a && a.closest('#main') && a.matches('input:not([type=date]):not(.quick input), textarea');
}
function flush() { if (dirty && !typingInMain()) { dirty = false; renderMain(); } }
// After typing in the main pane, refresh once focus leaves (after any click finishes).
document.addEventListener('pointerdown', () => { pointerDown = true; }, true);
document.addEventListener('pointerup', () => { pointerDown = false; setTimeout(flush, 0); }, true);
document.addEventListener('focusout', () => { if (!pointerDown) setTimeout(flush, 0); });

// A new day starts while the app is open: refresh Today.
let lastDay = T();
setInterval(() => { if (T() !== lastDay) { lastDay = T(); render(); } }, 60000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && T() !== lastDay) { lastDay = T(); render(); } });

// ---------- boot ----------
await S.init();
render();
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});

// Exposed for debugging and, later, for automation.
window.daybook = S;
