# Daybook

A calm, Things-style task manager that works offline and installs on iPhone and Mac as a home-screen app (PWA). Plain HTML, CSS and JavaScript: no build step, no dependencies.

**Live app:** https://preachingalways0710.github.io/daybook/

## What's in step 1

- Inbox, Today, Upcoming, Next 7 Days, Anytime, Someday, Assigned to Me, Assigned to Others, Logbook
- Areas, projects, and headings inside projects
- Tags (type `#tag` while adding) with a filter bar on every list
- Assigned to Others: what you gave to someone or are waiting on them for, by person
- To-do details: notes, checklist, when date, deadline, tags, cancel, delete
- Works offline; data is stored on the device (IndexedDB)
- Backup export/import in Settings
- **Notes tab** (switch at the top of the sidebar, or press `\`): Apple Notes–style, with folders, a formatting toolbar, checklists, tables and photos (stored as Markdown), pinning, accent-insensitive search, links to to-dos, and "Turn into note" for a to-do

## Install

- **iPhone/iPad:** open the link in Safari, Share, *Add to Home Screen*.
- **Mac:** Safari, File, *Add to Dock*. Or Chrome's install icon in the address bar.

## Run locally

```
python3 -m http.server 8000
```
then open http://localhost:8000.

## Code map

- `js/sync.js` — sign-in, sync and sharing (talks to `api/`).
- `api/` — PHP + MariaDB sync server.
- `kids.html`, `js/kids.js`, `api/kids.php` — the kids' page and its shared login.
- `js/store.js` — data layer (records, IndexedDB, merge for future sync). See [docs/data-model.md](docs/data-model.md).
- `js/app.js` — views and interactions.
- `js/notes.js` — Notes tab: folders, note list, search.
- `js/noteeditor.js` — Apple Notes–style editor (Markdown in, Markdown out).
- `css/app.css` — styles (desktop sidebar layout; phone uses a Things-like lists home screen).
- `sw.js` — offline cache. **Bump `VERSION` when shipping changes.**

## Roadmap

1. Core app
2. Accounts, sync across devices with conflict resolution, shared projects (see [docs/sync.md](docs/sync.md))
3. Claude connector (read, add, complete tasks) and Ramble capture
4. Attachments, focus timer, templates, daily top 3, weekly review
