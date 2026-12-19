# Architecture review, 2026-12-19

Done in the style of Matt Pocock's `improve-codebase-architecture` skill (aihero.dev): look for **shallow** spots, where one idea is spread over many places, and pull each into a **deep module** (lots of behaviour behind a small interface). Each candidate gets the *deletion test*: if the new module were deleted, would its complexity spread back out over many callers? Only then is it real.

Starting point: `js/app.js` 3,476 lines with 61 page-wide event listeners and a 147-case click switch; `css/app.css` 1,805 lines; no tests; no glossary or decision log. The store (`js/store.js`) and sync (`js/sync.js`) already have small, deep interfaces and were left alone.

## Strong (done in this pass, v1.45.1)

1. **List ordering maths** was written inline 8 times with small differences. Now `js/order.js` (`between`, `beside`, `first`, `last`) with 7 unit tests. Callers: to-do drag, ⌘↑/⌘↓ move, magic plus, heading drag, project and area moves. ADR 0001.
2. **Sidebar moves** were three separate systems (mouse drag of projects, mouse drag of areas, phone grip / hold) that disagreed: mouse drops could attach a project to a deleted area, and dropping into a collapsed area hid the project. Now one module, `js/sidebar-drag.js`, where every gesture ends in `moveProjectBeside`, `moveProjectInto` or `moveArea`. About 170 lines left app.js. ADR 0002.
3. **Shared vocabulary and safety net**: `docs/GLOSSARY.md`, `docs/adr/`, `CLAUDE.md` (release checklist for AI sessions), `tests/` and a GitHub Action that runs the tests and syntax-checks every module on each push.

## Worth exploring (not done, needs mike's OK)

4. **Started v1.46.0, continued v1.47.0** (`js/actions.js`; Settings' 24 actions moved in v1.46.0; the to-do details card and its 25 actions moved to `js/sheet.js` in v1.47.0; ~65 list/sidebar/notes actions remain in app.js). **The click switch** (`// ---------- events` in app.js, ~150 `data-act` cases): each feature module could register its own actions (`registerActions({ 'area-collapse': fn })`). Biggest remaining win for locality; touches most of app.js, so do it in a few steps.
5. **Done v1.46.0** (`js/settings.js`, ~500 lines out of app.js). **Settings pages** (calendars, notifications, email-in, people, backups, ~600 lines) could move to `js/settings.js`. Locality only, little depth gained.
6. **Done v1.45.2.** **"Move a to-do somewhere"** builds the same `{ projectId, areaId, headingId: null }` patch in 5 places (incl. `ai.js`): a `moveTask(id, { project | area | inbox })` in the store would make the rule one place.

## Speculative

7. Split `css/app.css` by feature. Easier to read, but no behaviour gained and easy to break the cascade.
