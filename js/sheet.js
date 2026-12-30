// The to-do details card ("sheet"): opening it, drawing it, its panels (When, Tags,
// Deadline, Repeat, Waiting on…), its fields (data-f) and its buttons (data-act).
// app.js calls openSheet / renderSheet; everything the card does lives here.
import * as S from './store.js';
import * as N from './notes.js';
import * as F from './focus.js';
import * as Tm from './time.js';
import * as Team from './team.js';
import * as Mx from './matrix.js';
import * as Y from './sync.js';
import { kidsNamed } from './kidnames.js';
import { registerActions } from './actions.js';

// Helpers that live in app.js (handed over once at start-up).
let $, D, DOW, I, T, attBlock, autoGrow, blocker, contactActions, deleteTask, duplicateTasks, editNote, esc, feat, fmtDate, fmtMins, fmtTime, go, hydrateAtt, inToday, isDated, isPhone, isTablet, linkify, mentionFmt, newNote, notesBlock, projectOf, pullTags, repeatText, setReminder, sinceText, state, toast, toggleTask, turnIntoNote, waitPool, waitWho, whenText;
export function initSheet(c) { ({ $, D, DOW, I, T, attBlock, autoGrow, blocker, contactActions, deleteTask, duplicateTasks, editNote, esc, feat, fmtDate, fmtMins, fmtTime, go, hydrateAtt, inToday, isDated, isPhone, isTablet, linkify, mentionFmt, newNote, notesBlock, projectOf, pullTags, repeatText, setReminder, sinceText, state, toast, toggleTask, turnIntoNote, waitPool, waitWho, whenText } = c); }

export function openSheet(id, panel = null, compose = false) {
  state.compose = compose;
  state.openTask = id; state.sel = id; state.panel = panel;
  renderSheet();
  const d = $('#sheet');
  if (!d.open) d.showModal();
  if (panel) focusPanel();
  else if (!S.get(id).title) $('#sheet [data-f="title"]').focus();
  else $('#sheet .sh-title').blur();
}
export function setPanel(p) {
  state.panel = state.panel === p ? null : p;
  renderSheet(); focusPanel();
}
function focusPanel() {
  const sel = { when: '[data-f="when"]', deadline: '[data-f="deadline"]', wait: '[data-f="who"]', tags: '.tag-new', list: '[data-f="list"]', checklist: '[data-act="cl-new"]' }[state.panel];
  if (sel) $('#sheet ' + sel)?.focus();
}

// One checklist step: tick, title, its own due date, remove.
function clRow(c) {
  const late = c.due && !c.done && c.due <= T();
  return `<div class="cl-row${c.done ? ' done' : ''}"><button type="button" class="cb small${c.done ? ' on' : ''}" data-act="cl-toggle" data-cl="${c.id}" aria-label="Check ${esc(c.title)}">${I.check}</button><input data-cl-title="${c.id}" value="${esc(c.title)}" aria-label="Checklist item">`
    + `<label class="cl-due${c.due ? ' set' : ''}${late ? ' late' : ''}" title="${c.due ? 'Due ' + esc(fmtDate(c.due)) : 'Add a due date to this step'}">${c.due ? esc(fmtDate(c.due)) : I.upcoming}<input type="date" data-act="cl-due" data-cl="${c.id}" value="${c.due || ''}" aria-label="Due date for ${esc(c.title)}"></label>`
    + `<button type="button" class="icon-btn" data-act="cl-del" data-cl="${c.id}" aria-label="Remove ${esc(c.title)}">${I.x}</button></div>`;
}
export function renderSheet() {
  const t = S.get(state.openTask);
  const d = $('#sheet');
  if (!t) { if (d.open) d.close(); return; }
  const P = state.panel;
  const opt = (v, l, sel) => `<option value="${v}"${sel ? ' selected' : ''}>${esc(l)}</option>`;
  const p = projectOf(t), a = !p && t.areaId ? S.get(t.areaId) : null;
  const chip = (k, html, clear = true) => `<span class="sc"><button type="button" class="sc-main${P === k ? ' on' : ''}" data-act="panel" data-p="${k}">${html}</button>${clear ? `<button type="button" class="sc-x" data-act="clear" data-k="${k}" aria-label="Remove">${I.x}</button>` : ''}</span>`;
  const chips = [];
  if (S.isNext(t)) chips.push(chip('when', `${I.next}Next`));
  if (t.when) chips.push(chip('when', `${t.when === 'someday' ? I.someday : t.when <= T() ? I.today : I.upcoming}${esc(fmtDate(t.when))}${t.remindTime && isDated(t) ? ` ${I.bell}${esc(fmtTime(t.remindTime))}` : ''}`));
  if (t.repeat) chips.push(chip('repeat', `${I.repeat}${esc(repeatText(t.repeat))}`));
  if (t.deadline) chips.push(chip('deadline', `${I.flag}Deadline: ${esc(fmtDate(t.deadline))}`));
  if (t.estimate && feat('estimates')) chips.push(chip('estimate', `${I.hourglass}${fmtMins(t.estimate)}`));
  if ((t.moves || 0) >= 3 && feat('moved') && t.status === 'open') chips.push(`<span class="sc"><span class="sc-main sc-moved">Moved ${t.moves}× · do it, schedule it for real, or drop it?</span></span>`);
  if (t.quad && feat('matrix')) chips.push(chip('quad', `<span class="chip-quad q${t.quad}" style="background:none;padding:0">${Mx.ICON}</span>${esc(Mx.quadName(t.quad))}`));
  if (t.goalId && S.get(t.goalId)) chips.push(chip('goal', `${I.target}${esc(S.get(t.goalId).title || 'Goal')}`));
  { const b = blocker(t); if (b) chips.push(chip('blocked', `${I.lock}After “${esc(b.title || 'New To-Do')}”`)); }
  if (t.waitingOn) chips.push(chip('wait', `${waitWho(t.waitingOn, 'Waiting on…')} · ${sinceText(t.waitingOn.since || T())}`));
  if (p || a) chips.push(chip('list', `${p ? I.project(p.color) : I.area}${esc((p || a).title || 'Untitled')}${t.headingId && S.get(t.headingId) ? ' › ' + esc(S.get(t.headingId).title) : ''}`, false));
  for (const id of t.tagIds) { const tg = S.get(id); if (tg) chips.push(`<button type="button" class="sc-tag" data-act="panel" data-p="tags">${esc(tg.title)}</button>`); }
  const team = Team.shared(t.projectId);
  if ((team || t.directTo) && t.assignee) chips.push(chip(team ? 'assign' : 'people', `${Team.avatar(t.assignee, esc)}${esc(Team.nameOf(t.assignee))}`));
  for (const n of S.list('note', n => n.taskId === t.id)) chips.push(`<button type="button" class="sc-note" data-act="goto-note" data-id="${n.id}" title="Open note">${N.NOTE_ICON}${esc(N.noteTitle(n))}</button>`);

  let panel = '';
  if (P === 'when') panel = `<div class="seg">
      <button type="button" data-act="when" data-v="today">${I.today}Today</button>
      <button type="button" data-act="when" data-v="evening">${I.moon}This Evening</button>
      <button type="button" data-act="when" data-v="tomorrow">Tomorrow</button>
      <button type="button" data-act="when" data-v="next">${I.next}Next</button>
      <button type="button" data-act="when" data-v="someday">${I.someday}Someday</button>
      <input type="date" data-f="when" value="${isDated(t) ? t.when : ''}" aria-label="Pick a date">
    </div>
    <label class="pn-row remind-row">${I.bell}Reminder <input type="time" data-f="remind" value="${esc(t.remindTime || '')}" aria-label="Reminder time">${t.remindTime ? `<button type="button" class="btn-small" data-act="remind-clear">Remove</button>` : ''}</label>`;
  if (P === 'repeat') {
    const r = t.repeat || {}, base = isDated(t) ? t.when : T(), dow = D(base).getDay(), dom = D(base).getDate();
    const pre = (label, val) => `<button type="button" class="${JSON.stringify(r) === JSON.stringify(val) ? 'on' : ''}" data-act="repeat" data-v='${esc(JSON.stringify(val))}'>${label}</button>`;
    panel = `<div class="seg">${pre('Daily', { every: 1, unit: 'day' })}${pre('Weekdays', { every: 1, unit: 'weekday' })}${pre(`Weekly on ${DOW[dow]}`, { every: 1, unit: 'week', dow })}${pre('Every 2 weeks', { every: 2, unit: 'week', dow })}${pre(`Monthly on the ${dom}${['th', 'st', 'nd', 'rd'][(dom % 100 > 10 && dom % 100 < 14) || dom % 10 > 3 ? 0 : dom % 10]}`, { every: 1, unit: 'month', dom })}${pre('Yearly', { every: 1, unit: 'year' })}</div>
      <div class="pn-row" style="margin-top:8px">Every <input type="number" min="1" max="99" data-f="rep-every" value="${r.every || 1}" style="width:64px"> <select data-f="rep-unit">${['day', 'week', 'month', 'year'].map(u => `<option value="${u}"${(r.unit === u || (!r.unit && u === 'week')) ? ' selected' : ''}>${u}s</option>`).join('')}</select>
      <label class="chk"><input type="checkbox" data-f="rep-after"${r.after ? ' checked' : ''}> after I finish it</label></div>
      <p class="muted small" style="margin:8px 0 0">The next one appears only when you finish this one, so missed days never pile up.</p>`;
  }
  if (P === 'assign') panel = `<div class="tag-pick">${Team.people(t.projectId).map(e => `<button type="button" class="tagf${t.assignee === e ? ' on' : ''}" data-act="assign" data-email="${esc(e)}">${Team.avatar(e, esc)} ${esc(Team.nameOf(e))}</button>`).join('')}
      <button type="button" class="tagf${t.assignee ? '' : ' on'}" data-act="assign" data-email="">Nobody</button></div>`;
  if (P === 'deadline') panel = `<label class="pn-row">Deadline <input type="date" data-f="deadline" value="${t.deadline || ''}"></label>`;
  // The children on the kids' login, as one-tap choices.
  const onKids = t.waitingOn && !t.waitingOn.email ? kidsNamed(t.waitingOn.who, Y.kidsList()) : [];
  const kidPick = Y.kidsList().length ? `<div class="tag-pick">${Y.kidsList().map(k => `<button type="button" class="tagf${onKids.includes(k.name) ? ' on' : ''}" data-act="wait-kid" data-name="${esc(k.name)}">${Team.avatar(k.name, esc)} ${esc(k.name)}</button>`).join('')}</div>${Y.otherParent().with.length ? `<p class="muted small pn-hint">${esc(Y.otherParent().with.join(' and '))} can see what you give the kids.</p>` : ''}` : '';
  if (P === 'wait') panel = `${waitPool(t).length ? `<div class="tag-pick">${waitPool(t).map(e => `<button type="button" class="tagf${t.waitingOn?.email === e ? ' on' : ''}" data-act="wait-who" data-email="${esc(e)}">${Team.avatar(e, esc)} ${esc(Team.plainName(e))}</button>`).join('')}</div>` : ''}${kidPick}<div class="pn-row"><input data-f="who" value="${esc(t.waitingOn?.email ? '' : t.waitingOn?.who || '')}" placeholder="${waitPool(t).length ? 'Or someone else…' : 'Waiting on who?'}" aria-label="Waiting on who">
      <label class="muted">since <input type="date" data-f="since" value="${t.waitingOn?.since || T()}"></label></div>`;
  if (P === 'people') {   // explicit account handoff and separate waiting list
    const pool = waitPool(t);
    const personal = !team && Team.me() && !t._received;
    const direct = personal && Y.supportsHandoffs();
    const people = team ? Team.people(t.projectId) : pool;
    panel = `${team || direct ? `<div class="pn-label">Assign to</div><div class="tag-pick">${people.map(e => `<button type="button" class="tagf${t.assignee === e ? ' on' : ''}" data-act="${team ? 'assign' : 'direct'}" data-email="${esc(e)}">${Team.avatar(e, esc)} ${esc(Team.nameOf(e))}</button>`).join('')}</div>` : ''}
      ${direct ? `<div class="pn-row"><input type="email" id="direct-email" aria-label="Daybook account email" placeholder="Daybook account email" autocapitalize="none"><button type="button" class="btn-small" data-act="direct">Assign</button></div><p class="muted small">Shares the task title, notes, checklist, dates and completion.</p>` : ''}
      ${personal && !direct ? '<p class="muted small">Direct assignment needs a sync with the updated server.</p>' : ''}
      <div class="pn-label">Waiting on</div>
      ${!direct && pool.length ? `<div class="tag-pick">${pool.map(e => `<button type="button" class="tagf${t.waitingOn?.email === e ? ' on' : ''}" data-act="wait-who" data-email="${esc(e)}">${Team.avatar(e, esc)} ${esc(Team.plainName(e))}</button>`).join('')}</div>` : ''}${kidPick}
      <div class="pn-row"><input data-f="who" value="${esc(t.waitingOn?.email ? '' : t.waitingOn?.who || '')}" placeholder="${pool.length ? 'Or someone else…' : 'Name, e.g. Pastor João'}" aria-label="Waiting on who" enterkeyhint="done"></div>`;
  }
  if (P === 'tags') panel = `<div class="tag-pick">${S.list('tag').map(tg => `<button type="button" class="tagf${t.tagIds.includes(tg.id) ? ' on' : ''}" data-act="s-tag" data-tag="${tg.id}">${esc(tg.title)}</button>`).join('')}
      <input class="tag-new" data-act="tag-new" placeholder="New tag…" aria-label="New tag" enterkeyhint="done"></div>`;
  if (P === 'list') {
    let o = opt('', 'Inbox (no list)', !t.projectId && !t.areaId);
    for (const ar of S.list('area')) o += opt('area:' + ar.id, `${ar.title} (area)`, !t.projectId && t.areaId === ar.id);
    for (const pr of S.list('project', x => x.status === 'open' || x.id === t.projectId)) o += opt('project:' + pr.id, pr.title || 'New Project', t.projectId === pr.id);
    const hs = t.projectId ? S.list('heading', h => h.projectId === t.projectId) : [];
    panel = `<div class="pn-row"><select data-f="list" aria-label="Move to list">${o}</select>
      ${hs.length ? `<select data-f="headingId" aria-label="Heading">${opt('', 'No heading', !t.headingId)}${hs.map(h => opt(h.id, h.title || 'Heading', h.id === t.headingId)).join('')}</select>` : ''}</div>`;
  }
  const showCl = t.checklist.length || P === 'checklist';
  // Keyboard shortcuts are shown on the Mac only.
  const mac = !isPhone() && !isTablet(), keys = k => mac ? k : '', hint = k => mac ? `<kbd>${k}</kbd>` : '';
  const tool = (k, icon, label, key) => `<button type="button" class="tb${P === k ? ' on' : ''}" data-act="panel" data-p="${k}" aria-label="${label}" title="${label}${key ? ` (${key})` : ''}">${icon}</button>`;

  d.classList.toggle('compose', !!state.compose);
  const attTool = `<button type="button" class="tb" data-act="att-add" aria-label="Add attachment" title="Add a photo or file">${I.clip}</button>`;
  if (P === 'estimate') panel = `<div class="seg">${[15, 30, 45, 60, 90, 120, 180].map(m => `<button type="button" data-act="estimate" data-v="${m}" class="${t.estimate === m ? 'on' : ''}">${fmtMins(m)}</button>`).join('')}
      <label class="muted">min <input type="number" min="1" max="1440" data-f="estimate" value="${t.estimate || ''}" aria-label="Minutes" style="width:70px"></label></div>`;
  if (P === 'blocked') {
    const pool = S.list('task', x => x.id !== t.id && x.status === 'open' && x.blockedBy !== t.id && (t.projectId ? x.projectId === t.projectId : inToday(x))).slice(0, 40);
    panel = `<p class="muted small">This to-do waits, out of Today and Upcoming, until the one you pick is done.</p><div class="more-list">${pool.length ? pool.map(x => `<button type="button" data-act="block-by" data-id="${x.id}" class="${t.blockedBy === x.id ? 'on' : ''}">${I.lock}${esc(x.title || 'New To-Do')}</button>`).join('') : '<p class="muted small">No other open to-dos in this project.</p>'}</div>`;
  }
  if (P === 'quad') panel = `<p class="muted small">Where does it go in the Eisenhower matrix?</p><div class="seg">${Mx.QUADS.map(q => `<button type="button" data-act="s-quad" data-v="${q.k}" class="${+t.quad === q.k ? 'on' : ''}" title="${q.sub}">${q.name}</button>`).join('')}</div>`;
  if (P === 'goal') {
    const gs = S.list('goal', g => g.kind === 'year' && (g.status === 'open' || !g.status) && +g.year >= +T().slice(0, 4));
    panel = `<p class="muted small">Link this to-do to a yearly goal. It counts as one of the goal’s next steps.</p><div class="more-list">${gs.length ? gs.map(g => `<button type="button" data-act="s-goal" data-id="${g.id}" class="${t.goalId === g.id ? 'on' : ''}">${I.target}${esc(g.title || 'Goal')}</button>`).join('') + (t.goalId ? `<button type="button" data-act="s-goal" data-id="">${I.x}Unlink</button>` : '') : '<p class="muted small">No yearly goals yet. Add them under Goals.</p>'}</div>`;
  }
  if (P === 'more') panel = `<div class="more-list menu">
      ${feat('blockedBy') ? `<button type="button" data-act="panel" data-p="blocked">${I.lock}Blocked by…</button>` : ''}
      ${feat('estimates') ? `<button type="button" data-act="panel" data-p="estimate">${I.hourglass}Time estimate${t.estimate ? ': ' + fmtMins(t.estimate) : ''}</button>` : ''}
      ${t.status === 'open' && feat('timer') ? `<button type="button" data-act="s-focus">${I.timer}Start focus timer${Tm.taskMin(t) ? ` · ${Tm.fmtMin(Tm.taskMin(t))} so far` : ''}</button>` : ''}
      ${feat('time') ? `<button type="button" data-act="s-time">${I.plus}Add time by hand</button>` : ''}
      ${feat('matrix') ? `<button type="button" data-act="panel" data-p="quad">${Mx.ICON}Matrix${t.quad ? ': ' + esc(Mx.quadName(t.quad)) : '…'}</button>` : ''}
      <button type="button" data-act="panel" data-p="goal">${I.target}Goal${t.goalId && S.get(t.goalId) ? ': ' + esc(S.get(t.goalId).title || 'Goal') : '…'}</button>
      <button type="button" data-act="panel" data-p="repeat">${I.repeat}Repeat${t.repeat ? ': ' + esc(repeatText(t.repeat)) : ''}${hint('⇧⌘R')}</button>
      <button type="button" data-act="panel" data-p="list">${I.move}Move to project or area${hint('⇧⌘M')}</button>
      <button type="button" data-act="panel" data-p="wait">${I.waiting}Waiting on</button>
      ${team ? `<button type="button" data-act="panel" data-p="assign">${I.person}Assign</button>` : ''}
      <button type="button" data-act="s-note">${I.note}Add a linked note</button>
      <button type="button" data-act="s-to-note">${I.toNote}Turn into note${hint('⇧⌘E')}</button>
      <button type="button" data-act="s-dup">${I.plus}Duplicate</button>
      ${t.status === 'open' ? `<button type="button" data-act="s-cancel">${I.cancel}Cancel to-do</button>` : ''}
      <button type="button" data-act="s-delete" class="danger">${I.trash}Delete</button>
    </div>`;
  if (t._received) {
    d.innerHTML = `<form method="dialog" class="sh"><div class="sh-top">
      <button type="button" class="cb${t.status === 'done' ? ' on' : ''}" data-act="s-toggle" aria-label="Complete">${I.check}</button>
      <textarea class="sh-title" data-f="title" aria-label="Title">${esc(t.title)}</textarea></div>
      ${notesBlock('notes', t.notes)}
      ${t.checklist.length ? `<div class="cl">${t.checklist.map(clRow).join('')}</div>` : ''}
      <div class="pn-row"><label>When <input type="date" data-f="when" value="${esc(t.when || '')}"></label>
      <label>Deadline <input type="date" data-f="deadline" value="${esc(t.deadline || '')}"></label></div>
      <div class="sh-foot">Assigned to me<span class="flex"></span><button class="btn-done">Done</button></div></form>`;
    autoGrow($('#sheet .sh-title'));
    return;
  }
  if (state.compose) {
    const lst = p || a;
    d.innerHTML = `<form method="dialog" class="sh qa">
      <div class="qa-card">
        <div class="sh-top">
          <button class="cb" type="button" data-act="s-toggle" aria-label="Complete">${I.check}</button>
          <textarea class="sh-title" data-f="title" rows="1" placeholder="New To-Do" aria-label="Title" autocomplete="off" enterkeyhint="done">${esc(t.title)}</textarea>
          <button type="button" class="qa-x" data-act="qa-cancel" aria-label="Discard">${I.x}</button>
        </div>
        <textarea class="sh-notes qa-notes" data-f="notes" placeholder="Notes" aria-label="Notes">${esc(t.notes)}</textarea>
        ${showCl ? `<div class="cl">
          ${t.checklist.map(clRow).join('')}
          <div class="cl-row"><span class="cl-plus">${I.plus}</span><input data-act="cl-new" placeholder="Add checklist item" aria-label="Add checklist item" enterkeyhint="done"></div>
        </div>` : ''}
        ${attBlock(t)}
        ${chips.filter(c => !c.includes('data-p="list"')).length ? `<div class="sh-chips">${chips.filter(c => !c.includes('data-p="list"')).join('')}</div>` : ''}
        ${panel ? `<div class="sh-panel">${panel}</div>` : ''}
        <div class="qa-tools">${tool('when', I.upcoming, 'When', '')}${tool('people', I.at, 'Assign or waiting on', '')}${tool('tags', I.tag, 'Tags', '')}${attTool}${tool('checklist', I.list, 'Checklist', '')}${tool('deadline', I.flag, 'Deadline', '')}</div>
      </div>
      <div class="qa-foot">
        <button type="button" class="qa-list" data-act="panel" data-p="list">${lst ? (p ? I.project(p.color) : I.area) : I.inbox}<span>${esc(lst ? lst.title || 'Untitled' : 'Inbox')}</span></button>
        <button class="qa-save" value="close">Save</button>
      </div>
    </form>`;
    autoGrow($('#sheet .qa-notes')); autoGrow($('#sheet .sh-title'));
    hydrateAtt();
    return;
  }
  d.innerHTML = `<form method="dialog" class="sh">
    <div class="sh-top">
      <button class="cb${t.status !== 'open' ? ' on' : ''}" type="button" data-act="s-toggle" aria-label="Complete">${I.check}</button>
      <textarea class="sh-title" data-f="title" rows="1" placeholder="New To-Do" aria-label="Title" autocomplete="off" enterkeyhint="done">${esc(t.title)}</textarea>
    </div>
    ${t.status === 'open' ? `<div class="sh-chips sh-track"><button type="button" class="sc-main" data-act="s-focus-mode">${I.timer}<span>${F.taskElapsed(t.id) != null ? `Focus on this task · <span data-live-task="${t.id}">${Tm.clock(Tm.taskMin(t) * 60000 + F.taskElapsed(t.id))}</span>` : Tm.taskMin(t) ? `${Tm.fmtMin(Tm.taskMin(t))} spent · Focus on this task` : 'Focus mode · start timer'}</span></button></div>` : ''}
    ${notesBlock('notes', t.notes)}
    ${contactActions(t.notes)}
    ${showCl ? `<div class="cl">
      ${t.checklist.map(clRow).join('')}
      <div class="cl-row"><span class="cl-plus">${I.plus}</span><input data-act="cl-new" placeholder="Add checklist item" aria-label="Add checklist item" enterkeyhint="done"></div>
    </div>` : ''}
${attBlock(t)}
    ${chips.length ? `<div class="sh-chips">${chips.join('')}</div>` : ''}
    ${panel ? `<div class="sh-panel">${panel}</div>` : ''}
    ${team ? `<div class="comments">
      ${Team.comments(t.id).map(c => `<div class="cmt">${Team.avatar(c.author, esc)}<div><div class="cmt-meta"><b>${esc(Team.nameOf(c.author))}</b> <span class="muted">${esc(whenText(c.createdAt))}</span></div><div class="cmt-body">${linkify(c.body, mentionFmt(t.projectId))}</div></div></div>`).join('')}
      <div class="cmt-wrap"><input class="cmt-new" data-act="comment-new" placeholder="${Team.mentionable(t.projectId).length ? 'Add a comment, @ to mention' : 'Add a comment'}" aria-label="Add a comment" enterkeyhint="send" autocomplete="off"><div class="mention-pop" hidden></div></div>
    </div>` : ''}
    <div class="sh-foot">
      ${tool('more', I.more, 'More', '')}
      <span class="flex"></span>
      ${tool('when', I.upcoming, 'When', keys('T / S'))}${tool('people', I.at, 'Assign or waiting on', keys('W'))}${tool('tags', I.tag, 'Tags', keys('#'))}${attTool}${tool('checklist', I.list, 'Checklist', keys('C'))}${tool('deadline', I.flag, 'Deadline', keys('D'))}
      <button class="btn-done" value="close">Done</button>
    </div>
  </form>`;
  autoGrow($('#sheet .sh-title')); hydrateAtt();
}

// A field on the card changed (<input data-f="…">).
export function fieldChanged(el) {
  const tid = state.openTask;
    const f = el.dataset.f;
    if (f === 'title' || f === 'notes') { S.update(tid, { [f]: el.value }); if (f === 'title') pullTags(tid); }
    else if (f === 'rep-every' || f === 'rep-unit' || f === 'rep-after') {
      const t = S.get(tid), r = { every: 1, unit: 'week', ...(t.repeat || {}) };
      if (f === 'rep-every') r.every = Math.max(1, Math.min(99, +el.value || 1));
      if (f === 'rep-unit') { r.unit = el.value; delete r.dow; delete r.dom; if (r.unit === 'week') r.dow = D(isDated(t) ? t.when : T()).getDay(); if (r.unit === 'month') r.dom = D(isDated(t) ? t.when : T()).getDate(); }
      if (f === 'rep-after') r.after = el.checked;
      S.update(tid, { repeat: r, ...(isDated(t) ? {} : { when: T() }) }); renderSheet();
    }
    else if (f === 'when') { S.update(tid, { when: el.value || null }); state.panel = null; renderSheet(); }
    else if (f === 'remind') { setReminder(tid, el.value); renderSheet(); }
    else if (f === 'deadline') { S.update(tid, { deadline: el.value || null }); state.panel = null; renderSheet(); }
    else if (f === 'headingId') S.update(tid, { headingId: el.value || null });
    else if (f === 'list') {
      const [kind, id] = el.value.split(':');
      S.moveTask(tid, kind, id);
      renderSheet();
    } else if (f === 'estimate') {
      const m = Math.round(+el.value); S.update(tid, { estimate: m > 0 ? Math.min(m, 1440) : null }); state.panel = null; renderSheet();
    } else if (f === 'who' || f === 'since') {
      const t = S.get(tid);
      let v = { [f]: el.value };
      if (f === 'who') {   // "@Mike" or "Mike" becomes that person, so they can be told
        const email = Team.personNamed(el.value, waitPool(t));
        v = email ? { who: Team.plainName(email), email } : { who: el.value.replace(/^@/, '').trim(), email: null };
      }
      S.update(tid, { waitingOn: f === 'who' && !v.who ? null : { who: '', since: T(), ...t.waitingOn, ...v } });
      if (f === 'who') { state.panel = null; renderSheet(); }
    }
}

registerActions('change', {
  // a step's due date (empty = cleared)
  'cl-due': el => {
    const t = S.get(state.openTask); if (!t) return;
    S.update(t.id, { checklist: t.checklist.map(c => c.id === el.dataset.cl ? { ...c, due: el.value || null } : c) });
    renderSheet();
  },
});
registerActions('click', {
  'wait-who': (el, ev) => {
    const t = S.get(state.openTask); if (!t) return;
    const e = el.dataset.email, on = t.waitingOn?.email === e;
    S.update(t.id, { waitingOn: on ? null : { since: T(), ...t.waitingOn, who: Team.plainName(e), email: e } });   // tap again: back where it was
    state.panel = null; renderSheet();
  },
  // Tap a second child to add them ("Tom, Bea"); tap again to take them off.
  'wait-kid': el => {
    const t = S.get(state.openTask); if (!t) return;
    const n = el.dataset.name, had = t.waitingOn && !t.waitingOn.email ? kidsNamed(t.waitingOn.who, Y.kidsList()) : [];
    const now = had.includes(n) ? had.filter(x => x !== n) : [...had, n];
    S.update(t.id, { waitingOn: now.length ? { since: T(), ...t.waitingOn, who: now.join(', '), email: null } : null });
    renderSheet();
  },
  's-toggle': (el, ev) => { const tid = state.openTask; toggleTask(tid); renderSheet(); },
  'when': (el, ev) => {
    const tid = state.openTask;
    const v = el.dataset.v;
    S.update(tid, v === 'next' ? S.toNext() : { when: v === 'today' || v === 'evening' ? T() : v === 'tomorrow' ? S.addDays(T(), 1) : v || null, evening: v === 'evening' });
    state.panel = null; renderSheet();
  },
  's-tag': (el, ev) => {
    const tid = state.openTask;
    const t = S.get(tid); const id = el.dataset.tag;
    S.update(tid, { tagIds: t.tagIds.includes(id) ? t.tagIds.filter(x => x !== id) : [...t.tagIds, id] });
    renderSheet();
  },
  'cl-toggle': (el, ev) => {
    const tid = state.openTask;
    const t = S.get(tid);
    S.update(tid, { checklist: t.checklist.map(c => c.id === el.dataset.cl ? { ...c, done: !c.done } : c) }); renderSheet();
  },
  'cl-due': el => { try { el.showPicker(); } catch {} },   // Mac/PC: open the calendar, not the typing fields
  'cl-del': (el, ev) => {
    const tid = state.openTask;
    const t = S.get(tid);
    S.update(tid, { checklist: t.checklist.filter(c => c.id !== el.dataset.cl) }); renderSheet();
  },
  'panel': (el, ev) => { setPanel(el.dataset.p); },
  'remind-clear': (el, ev) => { const tid = state.openTask; setReminder(tid, ''); renderSheet(); },
  'repeat': (el, ev) => {
    const tid = state.openTask;
    const r = JSON.parse(el.dataset.v), t = S.get(tid);
    S.update(tid, { repeat: { ...r, after: !!t.repeat?.after }, ...(isDated(t) ? {} : { when: T() }) });
    renderSheet();
  },
  'block-by': (el, ev) => { const tid = state.openTask; S.update(tid, { blockedBy: S.get(tid).blockedBy === el.dataset.id ? null : el.dataset.id }); state.panel = null; renderSheet(); },
  'estimate': (el, ev) => { const tid = state.openTask; S.update(tid, { estimate: S.get(tid).estimate === +el.dataset.v ? null : +el.dataset.v }); state.panel = null; renderSheet(); },
  'clear': (el, ev) => {
    const tid = state.openTask;
    const k = el.dataset.k;
    S.update(tid, k === 'repeat' ? { repeat: null } : k === 'when' ? { when: null, evening: false, remindTime: null, remindAt: null } : k === 'deadline' ? { deadline: null } : k === 'assign' ? { assignee: null, directTo: null } : k === 'estimate' ? { estimate: null } : k === 'blocked' ? { blockedBy: null } : k === 'quad' ? { quad: null } : k === 'goal' ? { goalId: null } : { waitingOn: null });
    state.panel = null; renderSheet();
  },
  's-cancel': (el, ev) => { const tid = state.openTask; S.update(tid, { status: 'canceled', completedAt: Date.now() }); state.keep.add(tid); $('#sheet').close(); },
  's-focus': (el, ev) => { const tid = state.openTask; F.start(tid); $('#sheet').close(); toast('Focus started. It counts down in the Timer tab.'); },
  's-focus-mode': () => { const tid = state.openTask; F.focusTask(tid); $('#sheet').close(); },
  's-time': async () => { await Tm.addTime({ taskId: state.openTask }); if (state.openTask) renderSheet(); },
  'direct': el => {
    const input = $('#direct-email');
    const email = (el.dataset.email || input.value).trim().toLowerCase();
    if (!email || (!el.dataset.email && !input.reportValidity())) return;
    S.update(state.openTask, { assignee: email, directTo: email, waitingOn: null });
    state.panel = null; renderSheet();
  },
  'assign': (el, ev) => { const tid = state.openTask; S.update(tid, { assignee: el.dataset.email || null, directTo: null }); state.panel = null; renderSheet(); },
  's-delete': (el, ev) => { const tid = state.openTask; $('#sheet').close(); deleteTask(tid); },
  'qa-cancel': (el, ev) => { const tid = state.openTask; S.remove(tid); $('#sheet').close(); },
  'att-del': (el, ev) => { const id = el.dataset.id; S.update(id, { deleted: true }); renderSheet(); toast('Attachment removed', () => { S.update(id, { deleted: false }); if (state.openTask) renderSheet(); }); },
  's-dup': (el, ev) => { const tid = state.openTask; state.sel = tid; state.multi.clear(); $('#sheet').close(); duplicateTasks(); },
  'md-check-notes': (el, ev) => {
    ev.stopPropagation();
    const rec = S.get(state.openTask);
    if (rec) { S.update(rec.id, { notes: N.toggleCheck(rec.notes, +el.dataset.line) }); renderSheet(); }
  },
  'goto-note': (el, ev) => { $('#sheet').close(); go('#/note/' + el.dataset.id); },
  's-note': (el, ev) => { const tid = state.openTask; const t = S.get(tid); $('#sheet').close(); newNote({ title: t.title, taskId: t.id, projectId: t.projectId, areaId: t.projectId ? null : t.areaId }); setTimeout(() => editNote(), 40); },
  's-to-note': (el, ev) => { const tid = state.openTask; turnIntoNote(tid); },
  's-quad': (el, ev) => { const tid = state.openTask; const v = +el.dataset.v; S.update(tid, { quad: S.get(tid).quad === v ? null : v, quadOrder: Date.now() }); state.panel = null; renderSheet(); },
  's-goal': (el, ev) => { const tid = state.openTask; S.update(tid, { goalId: el.dataset.id || null }); state.panel = null; renderSheet(); },
});
