# Data model

Everything is a **record** in one IndexedDB store (`records`, key `id`). Types: `task`, `project`, `area`, `heading`, `tag`, `note`, `folder`.

Common fields on every record:

| field | meaning |
|---|---|
| `id` | random UUID (safe to create offline on any device) |
| `type` | record type |
| `createdAt`, `updatedAt` | ms timestamps (monotonic per device) |
| `deviceId` | device that made the last change |
| `deleted` | tombstone instead of a hard delete, so deletes can sync |
| `clock` | `{ field: timestamp }` for every field, set when that field last changed |
| `order` | sort key |

## Task
`title, notes, when (null | 'YYYY-MM-DD' | 'someday'), nextAt (ms it was put on the Next list, or null; only counts while `when` is null), deadline, projectId, headingId, areaId, tagIds[], checklist[{id,title,done,due}] (due: optional 'YYYY-MM-DD'; the earliest open step's due date makes the to-do show up in Today/Upcoming like a deadline), waitingOn ({who, since, email?} | null), assignee (account email or null), directTo (account email or null), doneBy ({name, at}: checked off on the kids' page; counts only while `at` equals `completedAt`), status ('open'|'done'|'canceled'), completedAt`

## Project
`title, notes, areaId, when, deadline, tagIds, status, completedAt, color`

## Note
`title, body (Markdown text), folderId, projectId, areaId, taskId (linked to-do or null), pinned`

Notes live in their own folders (`folder` records: `title`), not in the task projects. `projectId`/`areaId`/`taskId` are optional links back to tasks. Deleting a folder keeps its notes (they lose the folder). Deleting a project keeps its notes linked to the project's area. Backups and imports carry notes and folders as ordinary records, so older backup files still import unchanged.

Photos and files in a note are `attachment` records with `noteId` (and `taskId` set to the same id, so app versions before 1.57 leave them alone). The body points to them on a line of their own: `![](att:<id>)` for a photo, `[name.pdf](att:<id>)` for a file. Older notes hold photos as `data:` images in the body.

Imported notes and folders carry `importId`, `importName` and `importAt` (their `updatedAt` on arrival). `S.imports()` lists imports and `S.removeImport(id)` takes one out. An import file is a backup file with an optional `files` map (attachment id to `data:` URL).

### Locked notes
A locked note has `enc {v, lock, iv, ct}`: AES-256-GCM over `{title, body}`, with `daybook:note:<id>` as additional data. `title` is "Locked note" and `body` is empty (never leave the title empty: older app versions delete empty notes). `folderId`, dates, `pinned`, links and the `import*` fields stay readable. Its attachments are records with their own `enc` (`{name, mime, size}`) and sealed file contents (12-byte iv + ciphertext); `name` is "Locked file".

`lock` records: `wrap {v, iter, salt, iv, ct}` (a random key wrapped with PBKDF2-SHA-256 of the password), `hint` (readable). `enc.lock` says which one a note uses.

Locking makes new attachment records. The old ones become `deleted, gone, goneTo`: devices delete their copy of the file, and once the new file is uploaded the app calls `file_drop` to remove the old one from the server and Dropbox (`dropped`).

**Importing notes already locked:** a file with `"app": "daybook-lock"`, otherwise shaped like an import file (`records` of type `folder`, `note`, `attachment` with `noteId`, and `files`: attachment id to `data:` URL), readable text and all. Settings › Backup › Import backup asks for the notes password and seals everything before storing it. An ordinary import and older app versions refuse the file. Only known fields are kept. Notes whose id is already in Daybook are skipped; attachments get new ids.

## Journal entry (`entry`, Journal add-on)
`title, body (Markdown), date 'YYYY-MM-DD', time 'HH:MM', starred, tags[], place, lat, lng, weather {t °C, code WMO} (from Open-Meteo when the entry is made), madeTodos[] (list lines already turned into to-dos), goalTasks[] (goal lines and their to-dos: {id, text, done} as last agreed, js/daygoals.js), template (true = the daily template)`

Private to its owner (no project scope on the server). Photos are `attachment` records with `entryId` instead of `taskId`; they are deleted when their entry is.

## Prayer (`prayerlist`, `prayer`, Prayer add-on)
`prayerlist`: `title, icon, perDay` (subjects per session), `pick ('turn'|'random')`, `always` (every subject every session), `inbox` (Quick add's list). `prayer`: `listId, title, points[] ({id, text, answered, answeredAt, answer, archived}), notes (old single text), phone, email, every ('rotate'|'daily' = every session|'weekday'|'monthly'|'date'), dows[] / doms[] / dates[] (dow, dom, on are the older single values), priority (1 high, 0, -1 low), added, lastPrayed, count, history[], contacted {at, via}, answered, answeredAt, answer, archived` (= in the Archive). Private to the owner. Today's session is worked out from these (js/prayer.js `session()`), so every device shows the same ones; session size, "specific lists" and "new set" are per device (localStorage `daybook.praySize`, `daybook.prayOnly`, `daybook.praySet`). Messages: localStorage `daybook.prayMsg` {lang auto|en|pt, en[], pt[]}; auto = Portuguese when the device's time zone is in Brazil/Portugal/Angola/Mozambique. PrayerMate backups (JSON, UTF-16 on iPhone) import with ids from their syncID.

## Time (`time`)
`taskId, projectId, date 'YYYY-MM-DD', min, startedAt (ms, null when added by hand), by (email)`

One session per finished or stopped focus. Shared with the project. `projectId` follows the to-do when it moves; a deleted to-do leaves its time with the project. Before v1.67 minutes were kept on the to-do (`focusMin`, `focusDays`); those are only read now and still count in every total. The running timer itself is per device (localStorage `daybook-focus`). A task stopwatch uses the timer's `open` count-up state with `elapsed: true`; it is independent of Pomodoro preferences and saves to the same `time` records when stopped or replaced.

## Area / Heading / Tag
`title` (+ `projectId` for headings)

## How lists are derived
- **Inbox:** open, no project, no area, no date, not on Next, not waiting
- **Next:** `nextAt` set and no `when`, and not in Today through its deadline. Setting or clearing `when` clears `nextAt` (`S.update`)
- **Today:** dated today or earlier, or deadline today or earlier
- **Upcoming:** dated after today (or only a future deadline)
- **Anytime:** everything active that is not in Inbox, Someday, future-dated or waiting
- **Someday:** `when === 'someday'`
- **Assigned to Others** (route `waiting`, called Waiting On before v1.60): tasks the account has waiting on another person or has assigned to another account, plus shared-project assignments. The other parent's private child tasks are not included; both parents' child tasks remain available on the kids' page.
- **Assigned to Me:** `assignee` or `waitingOn` is me
- Direct account handoffs share the task title, notes, checklist, dates, status and completion with the assignee. A personal task waiting on a known Daybook account is delivered as a handoff too.
- **Logbook:** done or canceled, newest first

## Sync plan (step 2)
- Push: `changedSince(lastSync)` sends records changed since the last sync.
- Pull: `mergeRemote(record)` merges per field: the newer `clock[field]` wins, ties broken by `deviceId`. Two people editing different fields of the same task never lose each other's change.
- Sharing: a project gets an owner and members; its tasks and headings sync to every member.

## Claude connector (step 3)
`create`, `update`, `remove`, `list` in `store.js` are the operations an MCP server will expose (list tasks for a view, add, complete, set waiting on).

## Goals and the Eisenhower matrix (add-ons, v1.40)
- `task.quad`: matrix box 1 Do first, 2 Schedule, 3 Delegate, 4 Later (null = not sorted); `task.quadOrder` orders inside a box (js/matrix.js).
- `task.goalId`: links a to-do to a yearly goal as a next step.
- `goal.kind`: `week` (Weekly Big 3 on Today, may carry `goalId`), `year` (a Best Year Ever goal), `review` (a Weekly / Quarterly Preview or year look-back, keyed by `period` `W:<monday>`, `Q:<year>-<n>`, `Y:<year>`). Field list in js/goals.js. Old weekly goals have no `kind` and count as `week`.
