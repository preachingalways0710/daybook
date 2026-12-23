// iPad: the wide layout on a touch screen. (Phones, and narrow split screen, use the phone layout.)
//
// A Mac has no touch screen, so TABLET_MQ never matches there, with or without a keyboard on the iPad.
//   - In portrait and 2/3 split screen, screens that need the width (Notes, Calendar, Journal,
//     Goals, Matrix) tuck the sidebar away: a button slides it in over the page.
//   - Anywhere else the same button hides or shows it, like ⌘/.
// The bigger buttons are in css/app.css under "iPad".
import { registerActions } from './actions.js';

export const TABLET_MQ = '(any-pointer: coarse) and (min-width: 761px) and (min-height: 501px)';
const PORTRAIT_MQ = '(max-width: 1000px)';
const WIDE_ROUTES = ['notes', 'note', 'calendar', 'journal', 'entry', 'goals', 'goal', 'matrix'];
const ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="3" y="4.5" width="18" height="15" rx="3"/><path d="M9.5 4.5v15"/></svg>';

const tabletMQ = matchMedia(TABLET_MQ), portraitMQ = matchMedia(PORTRAIT_MQ);
export const isTablet = () => tabletMQ.matches;
// Should the sidebar give its room to this screen? (route names as in parseRoute)
export const tucksSidebar = (route, tablet, portrait) => tablet && portrait && WIDE_ROUTES.includes(route);

let ctx = { app: null, route: () => '', sideHidden: () => false, setSideHidden() {}, isWideRoute: () => false };
let btn, scrim;
const cls = () => ctx.app.classList;
const tucked = () => cls().contains('tuck');

// The button inside the sidebar that puts it away (shown only on iPad, see CSS).
export const sideButton = () => `<button class="top-btn side-hide" data-act="side-toggle" aria-label="Hide sidebar" title="Hide sidebar (⌘/)">${ICON}</button>`;

export function syncTablet() {
  if (!btn) return;
  const route = ctx.route();
  const tuck = tucksSidebar(ctx.isWideRoute(route) ? 'journal' : route, isTablet(), portraitMQ.matches);
  cls().toggle('tuck', tuck);
  if (!tuck) cls().remove('side-open');
  const gone = isTablet() && (tuck || ctx.sideHidden());
  cls().toggle('side-gone', gone);
  btn.hidden = !gone || cls().contains('side-open');
  scrim.hidden = !cls().contains('side-open');
}
export function closeDrawer(refocus = false) {
  if (!btn || !cls().contains('side-open')) return false;
  cls().remove('side-open'); syncTablet();
  if (refocus) btn.focus({ preventScroll: true });
  return true;
}
// Shows or hides the sidebar; returns false when this is not an iPad (the caller does its own thing).
export function toggleSide() {
  if (!isTablet()) return false;
  if (!tucked()) ctx.setSideHidden(!ctx.sideHidden());
  else if (!closeDrawer(true)) cls().add('side-open');
  syncTablet();
  return true;
}

export function initTablet(c) {
  ctx = { ...ctx, ...c };
  btn = document.createElement('button');
  btn.className = 'side-show'; btn.dataset.act = 'side-toggle'; btn.hidden = true;
  btn.setAttribute('aria-label', 'Show sidebar'); btn.title = 'Show sidebar (⌘/)'; btn.innerHTML = ICON;
  scrim = document.createElement('div');
  scrim.className = 'side-scrim'; scrim.hidden = true;
  scrim.addEventListener('click', () => closeDrawer());
  ctx.app.append(btn, scrim);
  registerActions('click', { 'side-toggle': () => { toggleSide(); } });
  addEventListener('hashchange', () => closeDrawer());
  document.addEventListener('keydown', e => {
    if (document.querySelector('dialog[open]')) return;
    if (e.key === 'Escape' && closeDrawer(true)) { e.preventDefault(); e.stopImmediatePropagation(); }
    else if (e.key === '/' && (e.metaKey || e.ctrlKey) && toggleSide()) { e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);
  for (const mq of [tabletMQ, portraitMQ]) mq.addEventListener('change', syncTablet);
  syncTablet();
}
