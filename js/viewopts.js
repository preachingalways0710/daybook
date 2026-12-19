// View options: the ••• next to Organize on Today and Next 7 Days, like WordPress's Screen Options.
// Each list keeps its own on/off choices in prefs.view[list]; defaults are the quiet look.
import { registerActions } from './actions.js';

let C, openFor = null;
// [key, label, default, needs feature]
const OPTS = {
  today: [['dayGoals', 'Today’s goals from the journal', true, 'journal'], ['yearGoals', 'Year goals (flags)', true], ['weekGoals', 'This week’s goals (circles)', true], ['weekPrompt', '“Set up goals for this week” prompt', false],
    ['preview', 'Weekly preview button', false], ['tagBar', 'Tag filter chips', false], ['tagLabels', 'Tags on to-dos', true], ['project', 'Project name on to-dos', true],
    ['planned', 'Time planned', true, 'estimates'], ['appts', 'Appointments', true, 'todayEvents']],
  week: [['yearGoals', 'Year goals (flags)', true], ['weekGoals', 'This week’s goals (circles)', true], ['tagBar', 'Tag filter chips', false], ['tagLabels', 'Tags on to-dos', true], ['project', 'Project name on to-dos', true]],
};

export function on(list, k) {
  const o = OPTS[list]?.find(x => x[0] === k); if (!o) return false;
  return (C.prefs.view?.[list] || {})[k] ?? o[2];
}
export const has = list => !!OPTS[list];
export const button = list => has(list) ? `<button class="icon-btn more vo-btn" data-act="view-opts" data-v="${list}" aria-expanded="${openFor === list}" aria-label="View options" title="View options">${C.I.more}</button>` : '';
export function panel(list) {
  if (openFor !== list) return '';
  const opts = OPTS[list].filter(o => !o[3] || C.feat(o[3]));
  return `<section class="vo card" aria-label="View options"><div class="vo-head"><b>Show on this list</b><button class="icon-btn" data-act="view-opts" data-v="${list}" aria-label="Close">${C.I.x}</button></div>
    <div class="vo-grid">${opts.map(([k, label]) => `<label class="vo-opt"><input type="checkbox" data-act="view-opt" data-list="${list}" data-k="${k}"${on(list, k) ? ' checked' : ''}><span>${C.esc(label)}</span></label>`).join('')}</div>
    <p class="muted small">Only this list changes. Turn whole add-ons on or off in Settings › Features.</p></section>`;
}
export function initViewOpts(ctx) {
  C = ctx;
  registerActions('click', { 'view-opts': el => { openFor = openFor === el.dataset.v ? null : el.dataset.v; C.render(); } });
  registerActions('change', { 'view-opt': el => {
    const l = el.dataset.list, v = C.prefs.view || {};
    C.prefs.view = { ...v, [l]: { ...(v[l] || {}), [el.dataset.k]: el.checked } };
    C.savePrefs(); C.render();
  } });
}
