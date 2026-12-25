// Feel: haptics, smooth list changes, and the draggable "magic plus".

const reduced = matchMedia('(prefers-reduced-motion: reduce)');

// ---------- haptics ----------
// Android and others: the Vibration API. iPhone (iOS 18+): Safari gives a light
// tap when a switch-style checkbox is toggled, so we toggle a hidden one.
let hapticLabel = null;
const isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export function haptic(kind = 'light') {
  try {
    if (localStorage.getItem('daybook.haptics') === 'off') return;
    if (navigator.vibrate && !isIOS) { navigator.vibrate(kind === 'success' ? [8, 40, 12] : 8); return; }
    if (!isIOS) return;
    if (!hapticLabel) {
      hapticLabel = document.createElement('label');
      hapticLabel.setAttribute('aria-hidden', 'true');
      hapticLabel.style.cssText = 'position:fixed;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none;left:-10px;top:-10px';
      const i = document.createElement('input'); i.type = 'checkbox'; i.setAttribute('switch', ''); i.tabIndex = -1;
      hapticLabel.appendChild(i); document.body.appendChild(hapticLabel);
    }
    hapticLabel.click();
    if (kind === 'success') setTimeout(() => hapticLabel.click(), 90);
  } catch {}
}

// ---------- smooth list changes (FLIP) ----------
// Re-rendering replaces the rows; rows that moved glide to their new place and
// new rows fade in, so completing, reordering or adding never "jumps".
let lastKey = null;
export function flip(main, key, renderFn) {
  const animate = !reduced.matches && key === lastKey && typeof Element.prototype.animate === 'function';
  const before = new Map();
  if (animate) for (const el of main.querySelectorAll('.task[data-id]')) before.set(el.dataset.id, el.getBoundingClientRect().top);
  renderFn();
  lastKey = key;
  if (!animate || !before.size) return;
  for (const el of main.querySelectorAll('.task[data-id]')) {
    const top0 = before.get(el.dataset.id);
    if (top0 == null) { el.animate([{ opacity: 0, transform: 'translateY(-4px)' }, { opacity: 1, transform: 'none' }], { duration: 220, easing: 'ease-out' }); continue; }
    const dy = top0 - el.getBoundingClientRect().top;
    if (Math.abs(dy) > 1 && Math.abs(dy) < 1200) el.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2,.8,.2,1)' });
  }
}

// ---------- magic plus ----------
// Drag the + button into the list: a line shows where the new to-do will go.
// Let go and the to-do is created right there. A plain tap still adds one.
export function initMagicPlus({ onDrop }) {
  let drag = null;
  document.addEventListener('pointerdown', e => {
    const fab = e.target.closest && e.target.closest('#main .fab');
    if (!fab || e.button > 0) return;
    drag = { fab, x: e.clientX, y: e.clientY, on: false, id: e.pointerId };
  });
  document.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.on && document.body.classList.contains('ai-holding')) { drag = null; return; }   // holding + records a Ramble (js/ai.js)
    if (!drag.on) {
      if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < (e.pointerType === 'touch' ? 18 : 10)) return;   // a steady thumb is a hold (Ramble), not a drag
      drag.on = true; haptic();
      drag.ghost = drag.fab.cloneNode(true); drag.ghost.className = 'fab fab-ghost'; drag.ghost.removeAttribute('data-act');
      document.body.appendChild(drag.ghost);
      drag.line = document.createElement('div'); drag.line.className = 'magic-line'; document.body.appendChild(drag.line);
      drag.fab.classList.add('fab-lifted'); document.body.classList.add('magic-dragging');
      try { drag.fab.setPointerCapture(e.pointerId); } catch {}
    }
    e.preventDefault();
    drag.ghost.style.left = e.clientX + 'px'; drag.ghost.style.top = e.clientY + 'px';
    drag.spot = spotAt(e.clientX, e.clientY);
    if (drag.spot) {
      const r = drag.spot.rect;
      drag.line.style.cssText = `display:block;left:${r.left}px;width:${r.width}px;top:${drag.spot.y}px`;
    } else drag.line.style.display = 'none';
  }, { passive: false });
  const end = e => {
    if (!drag) return;
    const d = drag; drag = null;
    if (!d.on) return;
    d.ghost.remove(); d.line.remove(); d.fab.classList.remove('fab-lifted'); document.body.classList.remove('magic-dragging');
    // swallow the click that follows the drag
    const stop = ev => { ev.stopPropagation(); ev.preventDefault(); };
    document.addEventListener('click', stop, { capture: true, once: true }); setTimeout(() => document.removeEventListener('click', stop, true), 50);
    if (e.type === 'pointerup' && d.spot) { haptic(); onDrop(d.spot); }
  };
  document.addEventListener('pointerup', end);
  document.addEventListener('pointercancel', end);
}

// Where in the list the pointer is: the section, and the rows before and after.
function spotAt(x, y) {
  const main = document.querySelector('#main .view'); if (!main) return null;
  const mr = main.getBoundingClientRect();
  if (x < mr.left - 40 || x > mr.right + 40) return null;
  const sections = [...main.querySelectorAll('section.group')];
  if (!sections.length) return null;
  let best = null;
  for (const sec of sections) {
    const r = sec.getBoundingClientRect();
    const dist = y < r.top ? r.top - y : y > r.bottom ? y - r.bottom : 0;
    if (!best || dist < best.dist) best = { sec, dist };
  }
  if (best.dist > 80) return null;
  const sec = best.sec, rows = [...sec.querySelectorAll(':scope > .task[data-id]')];
  let before = null, after = null;
  for (const row of rows) { const r = row.getBoundingClientRect(); if (y < r.top + r.height / 2) { after = row; break; } before = row; }
  const head = sec.querySelector(':scope > .g-head');
  const ref = after ? after.getBoundingClientRect().top : before ? before.getBoundingClientRect().bottom : head ? head.getBoundingClientRect().bottom + 2 : sec.getBoundingClientRect().top;
  const rect = (rows[0] || head || sec).getBoundingClientRect();
  return { section: sec, before: before?.dataset.id || null, after: after?.dataset.id || null, y: ref - 1, rect: { left: rect.left + 12, width: Math.max(40, rect.width - 24) } };
}

// ---------- empty states ----------
// A calm line drawing and one line of text when a list is clear.
const art = inner => `<svg class="empty-art" viewBox="0 0 120 90" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
const ART = {
  today: art('<circle cx="60" cy="52" r="17" class="fill"/><path d="M60 22v-8M35 33l-6-6M85 33l6-6M27 56h-9M102 56h-9"/><path d="M14 70h92M30 78h60" opacity=".55"/>'),
  inbox: art('<path d="M24 50l10-26h52l10 26v20a4 4 0 0 1-4 4H28a4 4 0 0 1-4-4z" class="fill"/><path d="M24 50h22l4 8h20l4-8h22"/><path d="M50 36l7 7 13-14"/>'),
  upcoming: art('<rect x="26" y="22" width="68" height="54" rx="8" class="fill"/><path d="M26 38h68M44 14v14M76 14v14"/><path d="M42 52h8M56 52h8M70 52h8M42 63h8M56 63h8" opacity=".6"/>'),
  anytime: art('<path d="M60 76c-20-8-30-24-26-48 22 2 36 14 26 48z" class="fill"/><path d="M60 76c4-22 14-36 30-42-2 22-12 36-30 42z"/><path d="M60 76V44"/>'),
  next: art('<circle cx="60" cy="46" r="28" class="fill"/><path d="M46 46h28M63 35l11 11-11 11"/>'),
  someday: art('<path d="M36 64a14 14 0 0 1 2-28 18 18 0 0 1 34-4 15 15 0 0 1 12 32z" class="fill"/><path d="M46 74h28" opacity=".55"/>'),
  waiting: art('<path d="M42 16h36M42 76h36M46 16c0 18 28 18 28 30S46 58 46 76M74 16c0 18-28 18-28 30s28 12 28 30" class="fill"/><path d="M52 70h16" opacity=".6"/>'),
  mine: art('<circle cx="60" cy="34" r="13" class="fill"/><path d="M34 76c2-14 12-22 26-22s24 8 26 22"/>'),
  logbook: art('<path d="M30 18h50a6 6 0 0 1 6 6v52H36a6 6 0 0 1-6-6z" class="fill"/><path d="M30 70a6 6 0 0 1 6-6h50"/><path d="M46 36l6 6 12-12"/>'),
  project: art('<rect x="32" y="18" width="56" height="62" rx="8" class="fill"/><path d="M48 18v-4h24v4"/><path d="M44 40h6M56 40h20M44 54h6M56 54h20M44 68h6M56 68h12" opacity=".6"/>'),
  area: art('<path d="M22 70l22-30 14 18 12-12 28 24z" class="fill"/><circle cx="82" cy="28" r="7"/>'),
};
const LINES = {
  today: ['All clear for today', 'Enjoy the quiet, or pull something in from Next.'],
  inbox: ['Inbox zero', 'Everything has a home.'],
  upcoming: ['Nothing scheduled', 'Give a to-do a date and it shows up here.'],
  anytime: ['Nothing waiting for you', 'To-dos without a date land here.'],
  next: ['Nothing in Next', 'To-dos that need doing, just not today, wait here without a date.'],
  someday: ['No parked ideas', 'Ideas park here so they stop nagging you.'],
  waiting: ['Nothing given to others', 'Give someone a to-do and it shows up here under their name.'],
  mine: ['Nothing assigned to you', 'When someone gives you a to-do in a shared project, it shows up here.'],
  logbook: ['Nothing completed yet', 'Completed to-dos land here.'],
  project: ['No to-dos yet', 'Drag the + into the list, or press N.'],
  area: ['Nothing here yet', 'Add a to-do or a project to this area.'],
};
export function emptyState(name, text, esc) {
  const [title, sub] = LINES[name] || ['No to-dos here', ''];
  const s = text && !LINES[name] ? text : sub;
  return `<div class="empty">${ART[name] || ART.project}<p class="empty-title">${esc(title)}</p>${s ? `<p class="empty-sub">${esc(s)}</p>` : ''}</div>`;
}
