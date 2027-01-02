// Offline support: the app shell is cached, so Daybook opens with no internet.
// Bump VERSION whenever any file below changes so devices pick up the update.
const VERSION = 'daybook-1.82.2';
const SHELL = ['./', 'index.html', 'css/app.css', 'js/app.js', 'js/store.js', 'js/notes.js', 'js/lock.js', 'js/lockbox.js', 'js/noteeditor.js', 'js/dayrows.js', 'js/daygoals.js', 'js/calendar.js', 'js/sync.js', 'js/team.js', 'js/focus.js', 'js/time.js', 'js/floater.js', 'js/organize.js', 'js/ai.js', 'js/feeds.js', 'js/journal.js', 'js/prayer.js', 'js/planner.js', 'js/matrix.js', 'js/next.js', 'js/goals.js', 'js/viewopts.js', 'js/order.js', 'js/sidebar-order.js', 'js/sidebar-drag.js', 'js/settings.js', 'js/actions.js', 'js/sheet.js', 'js/tablet.js', 'js/filedrop.js', 'js/polish.js', 'js/config.js', 'js/kidnames.js', 'js/assigned.js', 'js/kids.js', 'kids.html', 'css/kids.css', 'kids.webmanifest', 'manifest.webmanifest',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION && k !== 'daybook-badge').map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

// Open instantly: try the network, but if it has not answered in 1.2 s use the
// cached copy (the network answer still refreshes the cache for next time).
// Update checks (?check=) always go to the network.
self.addEventListener('fetch', e => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin || url.searchParams.has('check')) return;
  const net = fetch(req, { cache: 'no-cache' }).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); }
    return res;
  });
  const cached = () => caches.match(req, { ignoreSearch: true }).then(r => r || (req.mode === 'navigate' ? caches.match('index.html') : undefined));
  e.waitUntil(net.catch(() => {}));
  e.respondWith(new Promise(resolve => {
    let done = false;
    const give = r => { if (!done && r) { done = true; resolve(r); } };
    net.then(give, () => cached().then(r => r ? give(r) : resolve(Response.error())));
    setTimeout(() => { if (!done) cached().then(give); }, 1200);
  }));
});

// App icon badge: +1 for each notification; the app sets the real count when opened.
async function bumpBadge() {
  try {
    const c = await caches.open('daybook-badge'), r = await c.match('badge'), m = await c.match('mode');
    if (m && (await m.text()) !== 'activity') return;   // Today / Due counts are set by the app
    const n = (r ? +(await r.text()) || 0 : 0) + 1;
    await c.put('badge', new Response(String(n)));
    if (self.navigator.setAppBadge) await self.navigator.setAppBadge(n);
  } catch {}
}
// Push notifications (shared-list alerts, reminders): see api/webpush.php.
self.addEventListener('push', e => {
  let m = {}; try { m = e.data ? e.data.json() : {}; } catch { m = { body: e.data && e.data.text() }; }
  e.waitUntil(Promise.all([self.registration.showNotification(m.title || 'Daybook', {
    body: m.body || '', tag: m.tag || undefined, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', data: { url: m.url || '#/today' },
  }), bumpBadge()]));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL(e.notification.data?.url || '#/today', self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    const c = list.find(w => w.url.startsWith(self.registration.scope));
    if (c) { c.navigate ? c.navigate(url).catch(() => {}) : null; return c.focus(); }
    return self.clients.openWindow(url);
  }));
});
