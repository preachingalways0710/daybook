# Sync (step 2)

Daybook stays offline-first: the app reads and writes IndexedDB, and `js/sync.js` keeps it in step with a small PHP API (`api/`) on Mike's Hostinger server at **https://todo.brazilministry.com/api/** (MariaDB, tables prefixed `daybook_` in the WordPress database).

## How it works
- Every local change marks the record `_dirty`. Sync uploads dirty records (`push`), then downloads everything changed since the last `seq` it saw (`pull`).
- Merging is per field: the newer `clock[field]` wins, ties go to the higher `deviceId`. The same rule runs in the browser (`store.js mergeOne`) and on the server (`api/lib.php merge_record`), so two people editing different fields never lose each other's change.
- Sync runs 2.5 s after a change, every minute while open, when the app comes back to the foreground, and when the device comes back online.
- First sign-in on a device asks before uploading, offers a backup export, and can remove the first-run sample to-dos.

## Accounts and sharing
- Sign up is allowed for the first account (Mike) and for emails that someone shared a project with. Nobody else can create an account.
- Passwords are hashed (`password_hash`). Sign-in returns a random token, stored server-side only as a SHA-256 hash; it lasts until sign-out.
- Share a project from its ••• menu. Members see that project, its headings and its to-dos, nothing else. Tags and areas stay private.

## Working together (v1.5.0)
In a shared project each to-do can be **assigned** to a person (person button in the to-do, `task.assignee` = email) and gets **comments** (`comment` records: taskId, projectId, body, author). The ••• menu has **Activity**: `activity` records (projectId, taskId, text, by) written by `js/team.js` when someone adds, completes, cancels, reopens, assigns, schedules, moves in or deletes a to-do, or comments. All three sync like any record, scoped to the project. The API's `shared` action lists the shared projects and their people.

Outside a shared project, assigning a task to a Daybook account or choosing that account under Waiting on sends a direct handoff. The recipient sees the task in Assigned to Me and edits it in the regular task details sheet. Handoffs share the title, notes, checklist, dates, status and completion, and can be updated by either account. The recipient's toolbar shows only these supported shared fields. The API backfills saved account-addressed Waiting on tasks when handoff support is upgraded.

## API (for the Claude connector and Apple Shortcuts later)
`api/index.php?a=…`, JSON, `Authorization: Bearer <token>`:
`signup`, `login`, `logout`, `me`, `push {records}`, `pull &since=`, `shared`, `members &project=`, `share {project,email}`, `unshare {project,email}`. See the top of `api/index.php`.

## Deploying the API
Copy `api/index.php`, `api/lib.php`, `api/schema.sql`, `api/.htaccess` to `public_html/todo/api/`. `api/config.php` (not in git) holds the database settings; `api/setup.php` can write it from a form if needed. Tables are created on the first request.

## Reminders (v1.21.0)
A to-do's `remindTime` ("HH:MM") sits on its When date; the app keeps `remindAt` (ms, the device's time zone) in step and `remindBy` (who set it). `send_due_reminders()` in `api/webpush.php` sends one push per reminder (table `#__reminders_sent`), for reminders due in the last 3 hours, to `remindBy` or the owner. It runs from the host's cron every minute (`php …/todo/api/cron.php`, set in hPanel › Advanced › Cron Jobs), and at most once a minute after any API request as a backup. Tapping the notification opens `#/open/<taskId>`.
- A record over 1 MB is refused by the server. `sync.js` keeps it marked as not uploaded and Settings names it. Uploads go in batches of up to 400 records or about 4 MB.

## ProBiblia (prayers only)
ProBiblia (estudo.meuibbv.com and its Mac app) shows the same prayer list. `api/prayers.php`: `prayer_login` takes the normal email and password but gives a key from its own table, `prayer_sessions`, so every normal endpoint and the connector refuse it.
- That key reads and changes only the person's own `prayerlist` and `prayer` records. An id that belongs to anything else is skipped.
- Other sites may call only the `prayer_*` actions (`PRAYER_ORIGINS` in `api/lib.php`). The Mac app uses `http://127.0.0.1:<port>`.
- Settings lists these devices as "ProBiblia, prayers only" and can disconnect them.
- If a field of `prayerlist` or `prayer` changes meaning, change ProBiblia too.

## Kids' login
One shared email (or username) and password for the children, set by a parent in Settings › Kids' login (`api/kids.php`, page `kids.html` + `js/kids.js`).
- It is not an account. Its keys are in `kids_sessions`, not `sessions`, so every normal endpoint, the connector and sync refuse them. They open only `kids_list` and `kids_done`.
- `kids_list` sends the names and the to-dos Waiting On one of them: title, dates, who, done. Notes and steps only if the parent ticks that box. Never projects, tags, comments or files.
- Names are compared whole, ignoring capitals and accents, with other spellings and "Tom and Bea" (`kids_named()` in PHP, `js/kidnames.js` in the app: keep them the same).
- The normal sign-in form accepts it too and moves on to `kids.html`. Nobody can create an account with that email.
- A finished to-do gets `doneBy {name, at}`; the parent sees "Done by Tom" and gets a notification. A child can take back only what was checked off there.
- The other parent is a row in `kids_parents` (added on the server, not in the app: it opens that person's to-dos Waiting On a child to the kids' page). Both pick from the same names, each gets the notification for the to-dos they made, and either can end it in Settings. The kids' page shows both parents' child tasks. The normal Daybook app receives only the other parent's name for the Waiting On hint, not their private child tasks; those stay off Assigned to Others.
- A new password, or Turn off, signs out every device.
