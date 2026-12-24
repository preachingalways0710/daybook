// The floating timer: a small window that stays on top of other apps (Chrome, Edge and newer Firefox on a computer,
// through Document Picture-in-Picture). It belongs to this page: it closes when Daybook closes or reloads.
// What it shows comes from js/focus.js; this file only opens the window and keeps it up to date.
let win = null, src = null;   // src: { html(), update(doc), click(event), tick() }
export const initFloater = s => { src = s; };
export const canFloat = () => 'documentPictureInPicture' in window;
export const floating = () => !!win;
export const close = () => win?.close();

export async function open() {
  if (win) return win.focus();
  const w = await window.documentPictureInPicture.requestWindow({ width: 320, height: 190 });
  win = w;
  const d = w.document, base = d.createElement('base');
  base.href = document.baseURI; d.head.append(base);
  for (const l of document.querySelectorAll('link[rel="stylesheet"]')) { const c = d.createElement('link'); c.rel = 'stylesheet'; c.href = l.href; d.head.append(c); }
  d.title = 'Daybook timer';
  d.body.className = 'float-body main';
  d.addEventListener('click', src.click);
  w.addEventListener('pagehide', () => { if (win === w) win = null; src.closed(); });
  // Browsers slow down the clock of a hidden page, so the floating window keeps its own.
  w.setInterval(src.tick, 1000);
  paint();
}
export function paint() {
  if (!win) return;
  const from = document.documentElement, to = win.document.documentElement;
  for (const k of ['theme', 'palette']) if (from.dataset[k]) to.dataset[k] = from.dataset[k]; else delete to.dataset[k];
  win.document.body.innerHTML = `<div class="float timer-view">${src.html()}</div>`;
}
export function update() { if (win) src.update(win.document); }
