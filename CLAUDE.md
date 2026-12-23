# Daybook: notes for AI sessions

- Plain ES modules, no build step, no package.json. Served by GitHub Pages from `main`; API in `api/` (PHP, Hostinger).
- Read `docs/GLOSSARY.md` and `docs/adr/` before larger changes; use those words.
- Every release: bump `APP_VERSION` in `js/app.js` and `VERSION` in `sw.js`; add any new js file to `SHELL` in `sw.js`.  Also the `?v=` numbers in `index.html` and `kids.html`.
- List ordering: use `js/order.js`. Moving a to-do to a project/area/Inbox: `S.moveTask` / `S.taskHome`. Sidebar drag of projects/areas: `js/sidebar-drag.js`.
- New buttons/forms/switches: register `data-act` handlers in the feature's own module via `js/actions.js` (ADR 0003). Settings screen: `js/settings.js`. To-do details card (sheet): `js/sheet.js`.
- Tests: `node --test tests/*.test.mjs` (pure modules only).
- Check phone (≤760px) and Mac, light and dark, after UI changes.
