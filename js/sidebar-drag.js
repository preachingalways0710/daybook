// Moving projects and areas around the sidebar.
//
// Three gestures, one set of moves:
//   Mac/PC   drag a project or an area with the mouse (HTML5 drag and drop)
//   phone    drag the grip on the right of a row, or hold an area's bar and drag
// Every gesture ends in moveProjectBeside / moveProjectInto / moveArea below, so a
// project or area lands in the same place whichever way it was moved. The new
// `order` (and `areaId`) is saved on the record, so it syncs.
import * as S from './store.js';
import * as Ord from './order.js';
import { orderedItems, moveItem } from './sidebar-order.js';
import { haptic } from './polish.js';

let ctx = { renderSidebar() {}, prefs: {}, savePrefs() {} };
export function initSidebarDrag(c) { ctx = { ...ctx, ...c }; }

const sidebar = () => document.getElementById('sidebar');

// ---------- the moves ----------
// The area a project shows under (none if it has no area, or its area was deleted).
const areaOf = p => (p.areaId && S.get(p.areaId) ? p.areaId : null);
const openProjectsIn = (areaId, without) => S.list('project', p => p.status === 'open' && areaOf(p) === areaId && p.id !== without);

// Put project `id` just above or below project `targetId`, in the target's area.
export function moveProjectBeside(id, targetId, after) {
  const target = S.get(targetId); if (!target || targetId === id) return;
  const areaId = areaOf(target);
  S.update(id, { areaId, order: Ord.beside(openProjectsIn(areaId, id), targetId, after) });
}
// Put project `id` into an area (null = no area), first or last in it.
export function moveProjectInto(id, areaId, where = 'last') {
  const sibs = openProjectsIn(areaId || null, id);
  S.update(id, { areaId: areaId || null, order: where === 'first' ? Ord.first(sibs) : Ord.last(sibs) });
  if (areaId && ctx.prefs.collapsed?.[areaId]) { delete ctx.prefs.collapsed[areaId]; ctx.savePrefs(); }   // show where it went
}
// Put area `id` just above or below area `targetId`.
export function moveArea(id, targetId, after) {
  if (!targetId || targetId === id) return;
  const order = Ord.beside(S.list('area', a => a.id !== id), targetId, after);
  if (order != null) S.update(id, { order });
}
export function moveSidebarItemBeside(id, targetId, after) {
  const full = ['today', 'next', 'upcoming', 'anytime', 'someday', 'mine', 'waiting', 'goals', 'prayer', 'planner', 'matrix'];
  const order = orderedItems(full, ctx.prefs.sidebarOrder);
  const moved = moveItem(order, id, targetId, after);
  if (moved.every((key, i) => key === order[i])) return;
  ctx.prefs.sidebarOrder = moved;
  ctx.savePrefs();
  ctx.renderSidebar();
}

// ---------- rows ----------
const ROWS = '#sidebar [data-proj], #sidebar .nav-area-row';
const areaRow = id => document.querySelector(`#sidebar .nav-area-row[data-drop-area="${id}"]`);
// The area row an area drag is over: a project row stands for its area; loose projects for none.
function areaRowAt(el) {
  const r = el && el.closest && el.closest(ROWS); if (!r) return null;
  if (!r.dataset.proj) return r;
  return r.dataset.area ? areaRow(r.dataset.area) : null;
}
// Where a moved area will land: a line above its bar, or below the last project under it.
function markArea(t, after) {
  document.querySelectorAll('.area-drop-above, .area-drop-below').forEach(x => x.classList.remove('area-drop-above', 'area-drop-below'));
  if (!t) return;
  let m = t;
  if (after) while (m.nextElementSibling && m.nextElementSibling.matches('[data-proj]')) m = m.nextElementSibling;
  m.classList.add(after ? 'area-drop-below' : 'area-drop-above');
}
const halfBelow = (el, y) => { const b = el.getBoundingClientRect(); return y > b.top + b.height / 2; };

// ---------- phone: grip, or hold an area's bar, then drag ----------
let drag = null, dropClick = 0;
// While a finger is moving a row the sidebar must not be rebuilt; it is redrawn when the finger lifts.
export function holding() { if (drag) drag.stale = true; return !!drag; }

function mark(t, after) {
  document.querySelectorAll('.g-before, .g-after').forEach(x => x.classList.remove('g-before', 'g-after'));
  if (t) t.classList.add(after ? 'g-after' : 'g-before');
}
function start(row, y) {
  drag = { row, id: row.dataset.navSort || row.dataset.proj || row.dataset.dropArea, kind: row.dataset.navSort ? 'nav' : row.dataset.proj ? 'project' : 'area', y0: y, t: null, after: false };
  row.classList.add('lifting');
  if (!row.dataset.proj && !row.dataset.navSort) {   // an area takes its projects along: dim them so it is clear what moves
    for (let n = row.nextElementSibling; n && n.matches('[data-proj]'); n = n.nextElementSibling) n.classList.add('area-lifting');
  }
}
function end(drop) {
  const d = drag; if (!d) return;
  drag = null; dropClick = Date.now();
  d.row.classList.remove('lifting'); d.row.style.transform = ''; mark(null); markArea(null);
  document.querySelectorAll('.area-lifting').forEach(x => x.classList.remove('area-lifting'));
  const t = d.t;
  if (drop && t) {
    if (d.kind === 'nav') moveSidebarItemBeside(d.id, t.dataset.navSort, d.after);
    else if (d.kind === 'area') moveArea(d.id, t.dataset.dropArea, d.after);
    else if (t.dataset.proj) moveProjectBeside(d.id, t.dataset.proj, d.after);
    else moveProjectInto(d.id, t.dataset.dropArea, 'first');   // onto an area's bar: first in that area
  }
  if (d.stale || !(drop && t)) ctx.renderSidebar();
}

document.addEventListener('pointerdown', e => {
  const g = e.target.closest && e.target.closest('#sidebar .side-grip'); if (!g) return;
  e.preventDefault(); e.stopPropagation();
  const row = g.closest('[data-nav-sort], [data-proj], .nav-area-row');
  if (!row) return;
  start(row, e.clientY);
  try { g.setPointerCapture(e.pointerId); } catch {}
}, true);

let press = null;   // holding an area's bar (not its buttons) for a moment picks it up
document.addEventListener('pointerdown', e => {
  if (e.pointerType !== 'touch' || drag) return;
  const row = e.target.closest && e.target.closest('#sidebar .nav-area-row');
  if (!row || e.target.closest('button, .side-grip')) return;
  const xy = [e.clientX, e.clientY];
  press = { xy, timer: setTimeout(() => { press = null; haptic(); start(row, xy[1]); }, 450) };
});
const endPress = () => { if (press) { clearTimeout(press.timer); press = null; } };

document.addEventListener('pointermove', e => {
  if (press && Math.hypot(e.clientX - press.xy[0], e.clientY - press.xy[1]) > 8) endPress();   // a scroll, not a hold
  const d = drag; if (!d) return;
  e.preventDefault();
  const edge = 70, sb = sidebar();
  if (e.clientY < edge) sb.scrollBy(0, -10); else if (e.clientY > innerHeight - edge) sb.scrollBy(0, 10);
  d.row.style.transform = `translateY(${e.clientY - d.y0}px)`;
  let t = null, after = false;
  const targets = d.kind === 'nav' ? document.querySelectorAll('#sidebar [data-nav-sort]') : document.querySelectorAll(ROWS);
  for (const r of targets) {
    if (r === d.row) continue;
    const b = r.getBoundingClientRect();
    if (e.clientY >= b.top && e.clientY < b.bottom) { t = r; after = halfBelow(r, e.clientY); break; }
  }
  if (t && d.kind === 'area') {   // areas only move among areas: a project row stands for its area
    if (t.dataset.proj) { t = areaRowAt(t); after = true; }
    if (t === d.row) t = null;
  }
  if (t && d.kind === 'project' && !t.dataset.proj) after = true;   // onto an area's bar: first in that area
  d.t = t; d.after = after;
  if (d.kind === 'area') markArea(t, after); else mark(t, after);
}, { passive: false });
document.addEventListener('pointerup', () => { endPress(); end(true); });
document.addEventListener('pointercancel', () => { endPress(); end(false); });
document.addEventListener('touchmove', e => { if (drag) e.preventDefault(); }, { passive: false });   // no scrolling under the finger
document.addEventListener('contextmenu', e => { if (e.target.closest && e.target.closest('#sidebar .nav-area-row') && (drag || matchMedia('(hover: none)').matches)) e.preventDefault(); });
// the lift that ends a drag is not a tap on the row
document.addEventListener('click', e => { if (Date.now() - dropClick < 400 && e.target.closest('#sidebar')) { e.preventDefault(); e.stopPropagation(); } }, true);

// ---------- Mac/PC: drag areas up and down ----------
const clearAreaDrop = () => document.querySelectorAll('.area-drop-above, .area-drop-below').forEach(x => x.classList.remove('area-drop-above', 'area-drop-below'));
// Dropping on a project row, or on the lower half of an area bar, means "after that area".
const areaDropAfter = (e, t) => { const over = e.target.closest(ROWS); return !!(over && over.dataset.proj) || halfBelow(t, e.clientY); };
document.addEventListener('dragstart', e => {
  const nav = e.target.closest && e.target.closest('#sidebar [data-nav-sort]');
  if (nav) { e.dataTransfer.setData('text/x-daybook-nav', nav.dataset.navSort); e.dataTransfer.effectAllowed = 'move'; return; }
  const row = e.target.closest && e.target.closest('#sidebar .nav-area-row'); if (!row) return;
  e.dataTransfer.setData('text/x-daybook-area', row.dataset.dropArea);
  e.dataTransfer.effectAllowed = 'move';
  requestAnimationFrame(() => { row.classList.add('dragging-area'); for (let n = row.nextElementSibling; n && n.matches('[data-proj]'); n = n.nextElementSibling) n.classList.add('area-lifting'); });
});
document.addEventListener('dragend', () => { clearAreaDrop(); document.querySelectorAll('.dragging-area, .area-lifting').forEach(x => x.classList.remove('dragging-area', 'area-lifting')); });
document.addEventListener('dragover', e => {
  if (e.dataTransfer.types.includes('text/x-daybook-nav')) {
    const t = e.target.closest && e.target.closest('#sidebar [data-nav-sort]'); if (!t) return;
    e.preventDefault(); mark(t, halfBelow(t, e.clientY)); return;
  }
  if (!e.dataTransfer.types.includes('text/x-daybook-area')) return;
  const t = areaRowAt(e.target); if (!t) return;
  e.preventDefault();
  markArea(t, areaDropAfter(e, t));
});
document.addEventListener('drop', e => {
  if (e.dataTransfer.types.includes('text/x-daybook-nav')) {
    const id = e.dataTransfer.getData('text/x-daybook-nav'), t = e.target.closest && e.target.closest('#sidebar [data-nav-sort]');
    e.preventDefault(); mark(null);
    if (id && t) moveSidebarItemBeside(id, t.dataset.navSort, halfBelow(t, e.clientY));
    return;
  }
  if (!e.dataTransfer.types.includes('text/x-daybook-area')) return;
  const id = e.dataTransfer.getData('text/x-daybook-area'), t = areaRowAt(e.target);
  e.preventDefault(); clearAreaDrop();
  if (id && t) moveArea(id, t.dataset.dropArea, areaDropAfter(e, t));
});

// ---------- Mac/PC: drag projects up and down, or into another area ----------
const clearProjDrop = () => document.querySelectorAll('.drop-on, .drop-above, .drop-below').forEach(x => x.classList.remove('drop-on', 'drop-above', 'drop-below'));
// Over a project: a line above or below it. Over an area (or the loose list): into that area.
const projDropTarget = e => e.target.closest && (e.target.closest('[data-proj]') || e.target.closest('[data-drop-area]'));
document.addEventListener('dragstart', e => {
  const p = e.target.closest && e.target.closest('[data-proj]'); if (!p) return;
  e.dataTransfer.setData('text/x-daybook-project', p.dataset.proj);
  e.dataTransfer.effectAllowed = 'move';
  requestAnimationFrame(() => sidebar().classList.add('dragging'));
});
document.addEventListener('dragend', () => { sidebar().classList.remove('dragging'); clearProjDrop(); });
document.addEventListener('dragover', e => {
  if (!e.dataTransfer.types.includes('text/x-daybook-project')) return;
  const t = projDropTarget(e); if (!t) return;
  e.preventDefault();
  const cls = t.dataset.proj ? (halfBelow(t, e.clientY) ? 'drop-below' : 'drop-above') : 'drop-on';
  if (t.classList.contains(cls)) return;
  clearProjDrop(); t.classList.add(cls);
});
document.addEventListener('drop', e => {
  const id = e.dataTransfer.getData('text/x-daybook-project'), t = projDropTarget(e);
  if (!id || !t) return;
  e.preventDefault(); clearProjDrop();
  if (t.dataset.proj) moveProjectBeside(id, t.dataset.proj, halfBelow(t, e.clientY));
  else moveProjectInto(id, t.dataset.dropArea || null, 'last');
});
