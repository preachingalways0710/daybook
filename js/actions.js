// Actions: what a button, form or switch does, looked up by its data-act name.
//
// Each feature module registers its own actions next to the screen that shows them,
// instead of one long switch in app.js:
//   registerActions('click',  { 'feed-add': el => addFeed() })
//   registerActions('submit', { 'mail-save': (form, e) => { e.preventDefault(); … } })
//   registerActions('change', { 'push-pref': el => … })
// app.js's document listeners call runAction first and fall back to their own switch
// for actions that have not moved yet.
const maps = { click: new Map(), submit: new Map(), change: new Map() };

export function registerActions(kind, handlers) {
  for (const [act, fn] of Object.entries(handlers)) {
    if (maps[kind].has(act)) console.warn(`Daybook: action "${act}" registered twice`);
    maps[kind].set(act, fn);
  }
}
// Runs the registered action; true if there was one (the caller then stops).
export function runAction(kind, act, el, e) {
  const fn = act && maps[kind].get(act);
  if (!fn) return false;
  Promise.resolve(fn(el, e)).catch(err => console.error(err));
  return true;
}
export const hasAction = (kind, act) => maps[kind].has(act);
