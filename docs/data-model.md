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
`title, notes, when (null | 'YYYY-MM-DD' | 'someday'), deadline, projectId, headingId, areaId, tagIds[], checklist[{id,title,done}], waitingOn ({who, since} | null), status ('open'|'done'|'canceled'), completedAt`

## Project
`title, notes, areaId, when, deadline, tagIds, status, completedAt, color`

## Note
`title, body (Markdown text), folderId, projectId, areaId, taskId (linked to-do or null), pinned`

Notes live in their own folders (`folder` records: `title`), not in the task projects. `projectId`/`areaId`/`taskId` are optional links back to tasks. Deleting a folder keeps its notes (they lose the folder). Deleting a project keeps its notes linked to the project's area. Backups and imports carry notes and folders as ordinary records, so older backup files still import unchanged.

## Journal entry (`entry`, Journal add-on)
`title, body (Markdown), date 'YYYY-MM-DD', time 'HH:MM', starred, tags[], place, lat, lng, madeTodos[] (list lines already turned into to-dos), template (true = the daily template)`

Private to its owner (no project scope on the server). Photos are `attachment` records with `entryId` instead of `taskId`; they are deleted when their entry is.

## Prayer (`prayerlist`, `prayer`, Prayer add-on)
`prayerlist`: `title, perDay` (how many of its subjects come up each day). `prayer`: `listId, title, notes, every ('rotate'|'daily'|'weekday'|'monthly'), dow, dom, lastPrayed, count, answered, answeredAt, answer`. Private to the owner. Today's cards are worked out from these (see js/prayer.js `session()`), so every device shows the same ones.

## Area / Heading / Tag
`title` (+ `projectId` for headings)

## How lists are derived
- **Inbox:** open, no project, no area, no date, not waiting
- **Today:** dated today or earlier, or deadline today or earlier
- **Upcoming:** dated after today (or only a future deadline)
- **Next 7 Days:** today plus the next 6 days, by day
- **Anytime:** everything active that is not in Inbox, Someday, future-dated or waiting
- **Someday:** `when === 'someday'`
- **Waiting On:** `waitingOn` set
- **Logbook:** done or canceled, newest first

## Sync plan (step 2)
- Push: `changedSince(lastSync)` sends records changed since the last sync.
- Pull: `mergeRemote(record)` merges per field: the newer `clock[field]` wins, ties broken by `deviceId`. Two people editing different fields of the same task never lose each other's change.
- Sharing: a project gets an owner and members; its tasks and headings sync to every member.

## Claude connector (step 3)
`create`, `update`, `remove`, `list` in `store.js` are the operations an MCP server will expose (list tasks for a view, add, complete, set waiting on).
