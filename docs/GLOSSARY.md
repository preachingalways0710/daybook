# Glossary

Words used in Daybook's code, docs and conversations, so everyone (people and AI sessions) means the same thing.

| Term | Meaning |
|---|---|
| **Record** | Any stored item: task, project, area, heading, tag, note, folder, and add-on types (goal, journal entry, prayer list…). One IndexedDB store, synced as a whole record. See `docs/data-model.md`. |
| **To-do** | What the UI calls a `task` record. |
| **Area** | A standing part of life (Ministry, Home). Holds projects and loose to-dos. Shown as a coloured bar in the sidebar. |
| **Project** | A to-do list with an end. May sit in an area (`areaId`) or be loose. |
| **Pinned project** | A project with `pinned: true` (ordered by `pinnedAt`): also listed in the sidebar's top list under Goals, while it stays in its area. |
| **Heading** | A divider inside a project; to-dos point to it with `headingId`. |
| **Order** | A record's numeric sort key. Moving something gives it the midpoint of its new neighbours (`js/order.js`), so only that one record changes and syncs. |
| **When** | The day a to-do is planned for (`when`: date, or `someday`). Not the deadline. |
| **Deadline** | The day a to-do is due (`deadline`). |
| **Step due** | A checklist step's own due date (`checklist[].due`). The earliest open one counts like a deadline for Today/Upcoming (`S.dueOf`). |
| **This Evening** | A Today to-do marked `evening`. |
| **Next** | The list of to-dos that need doing, just not today. No date; project, tags and deadline stay (`nextAt`, `S.isNext`, `js/next.js`). A deadline still brings it to Today. After 30 days the list asks if you still want it; it never moves or removes anything by itself. |
| **Leftover** | A to-do planned for an earlier day and still open. Today asks about it in the “Left from before” card. |
| **Inbox / Today / Upcoming / Anytime / Someday / Logbook** | Things-style smart lists computed from records, not stored. |
| **Locked note** | A note whose title, text and files are sealed with the person's notes password (`js/lock.js`, `js/lockbox.js`). Its record only says "Locked note". "Open" means readable on this device for now; "closed" means the password is needed. |
| **Lock** | A `lock` record: the key for locked notes, wrapped with the password. New notes use the newest one. Never delete one. |
| **Add-on (feature)** | An optional part switched on in Settings › Features (goals, journal, prayer, matrix, AI…). Off by default unless noted. |
| **Waiting on / Assigned to Others** | "Waiting on" is the field on a to-do (`waitingOn`): who has it. "Assigned to Others" lists the account's tasks waiting on another person, direct account handoffs, and shared-project assignments. The other parent's private child tasks stay off this list. |
| **Kids' login** | One shared sign-in for the children, set in Settings › Kids' login. Opens only `kids.html`: tap a name, see and check off the to-dos Waiting On that child. Not an account (`api/kids.php`). |
| **Organize** | Quick questions that suggest tidy-ups; never changes anything without a yes. A button on Inbox, a tab of Plan on Today. |
| **Plan** | The one planning button on Today. Its panel has three tabs: Plan my day, Shut down and Organize; it opens on the one that fits the time of day. |
| **The whole year** | The full Goals page (`#/goals/all`): quarters, life domains, the five steps and every goal. Goals itself shows this week and this quarter. |
| **Light start** | A new person begins with only Notes and Calendar on (`prefs.light`). Devices from before v1.64, and new devices of older accounts, keep the usual add-ons. |
| **Time / session** | One stretch of work: minutes on a day, on a project and/or a to-do (`time` record, `js/time.js`). Made when the focus timer stops, or added by hand. A project's **total** is all of them. |
| **Floating timer** | The small timer window that stays on top of other apps (`js/floater.js`). Chrome, Edge and newer Firefox on a computer; the button is hidden elsewhere. |
| **Action** | What a button, form or switch does, named by its `data-act` and registered in `js/actions.js`. |
| **Sheet** | The to-do details card (`#sheet` dialog), built in `js/sheet.js`; on phones a new to-do opens it as the compose card. |
| **Card** | One box on the Settings screen (Appearance, Sidebar, Features, Connections…), built in `js/settings.js`. |
| **Section** | A row inside a Settings card (Calendars, Sync, Backup…) that starts closed and opens to show its settings. |
| **Grip** | The ⋮⋮ handle on phone sidebar rows used to drag them. |
| **Dirty** | A record changed on this device and not yet uploaded. |
| **Shell** | The files the service worker caches so the app opens offline (`sw.js` SHELL list). |
| **Tablet (iPad) layout** | The wide layout on a touch screen: bigger buttons and a button that hides the sidebar (`js/tablet.js`, `TABLET_MQ`). Narrow split screen uses the phone layout. |
| **Day's rows** | The numbered, ruled lines under a “goals for the day” heading in a journal entry (`js/dayrows.js`): five to start, stored as checklist lines. Each written line in today's entry is also an ordinary to-do on Today; `entry.goalTasks` links them and checks and renames go both ways (`js/daygoals.js`). |
| **Tucked sidebar** | On an iPad in portrait, Notes, Calendar, Journal, Goals and Matrix hide the sidebar; it slides in over the page. |
