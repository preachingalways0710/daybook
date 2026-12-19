# 2. Sidebar moves live in one module

Date: 2026-12-19 · Status: accepted

Projects and areas can be moved by mouse drag (Mac/PC), by the phone grip, and by holding an area's bar on the phone. All three gestures live in `js/sidebar-drag.js` and end in the same three moves: `moveProjectBeside`, `moveProjectInto`, `moveArea`. A new gesture should call these, not set `order`/`areaId` itself, so a row lands in the same place however it was moved.
