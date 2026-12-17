# Claude, Duet and Siri (step 3)

## The Claude connector (MCP)
`https://todo.brazilministry.com/mcp` is a remote MCP server (`api/mcp.php`, stateless JSON-RPC over HTTPS). `todo/.htaccess` (copy of `api/root.htaccess`) routes `/mcp`, `/.well-known/oauth-*` and `/oauth/*` into `api/`.

**Sign-in:** OAuth 2.1 (`api/oauth.php`): dynamic client registration, authorization code with PKCE S256, refresh tokens. The sign-in page asks for the Daybook email and password. The access token is a normal Daybook session labelled "<client> (connector)", so it shows in Settings › Connect an assistant and can be disconnected there. Personal tokens ("New token") work as `Authorization: Bearer <token>` for anything that cannot do OAuth.

**Tools:** `list_tasks` (inbox, today, upcoming, next7, anytime, someday, waiting, logbook, all; filter by project, area, tag, words), `get_task`, `add_task`, `update_task` (rename, reschedule, move, tags, checklist, waiting on, status), `complete_task`, `list_projects`, `add_project`, `list_notes`, `get_note`, `add_note`, `update_note`. No delete tool on purpose.

Changes are written with `push_records()` and per-field clocks (device id `server-assistant`), so they merge like edits from another device and appear in the app at its next sync. In shared projects they add an Activity line ending "(via assistant)". "Today" uses `America/Porto_Velho` unless `config.php` sets `timezone`.

### Add it to Claude (Pro)
1. Open claude.ai › Settings › Connectors (or claude.ai/customize/connectors).
2. Click **+ Add** › **Add custom connector**.
3. Name: `Daybook`. URL: `https://todo.brazilministry.com/mcp`. Continue.
4. Sign-in method: OAuth, Automatic registration (the defaults). Click **Add**, then **Connect**.
5. A Daybook page opens: enter your Daybook email and password, tap **Allow**.
6. In a chat, the **+** button › Connectors shows Daybook switched on. It also works in the Claude iPhone app and in Duet, which use the same connectors.

## Prompts: Morning brief and Ramble (v1.25.1)
`api/mcp.php` offers two MCP prompts (Claude's **+** menu › Daybook): `morning_brief` (today + overdue, next-7 deadlines, waiting on > a week, inbox count, a suggested top 3; changes nothing) and `ramble` (optional `text`; turns a messy EN/PT brain-dump into to-dos, shows the list, adds with `add_task` after a yes). Mike chose this over an AI key in the app (Dec 16).

## Apple Shortcut: Siri and Reminders → Inbox
`POST https://todo.brazilministry.com/api/index.php?a=capture` with `Authorization: Bearer <token>` and JSON `{"title": "...", "notes": "...", "when": "YYYY-MM-DD"}` adds a to-do to the Inbox. Make the token in Settings › Connect an assistant › New token.

**"Add to Daybook" (Siri):**
1. Shortcuts › **+**. Name it `Add to Daybook`.
2. Add **Ask for Input** (Text), prompt "What should I add?".
3. Add **Get Contents of URL**. URL: the capture address above. Tap the arrow: Method **POST**; Headers: `Authorization` = `Bearer <your token>`; Request Body **JSON**: key `title` (Text) = *Provided Input*.
4. Add **Show Notification** "Added to Daybook".
5. Say "Hey Siri, Add to Daybook".

**"Reminders to Daybook" (sweep):**
1. New shortcut. Add **Find Reminders** where *Is Not Completed* (optionally *List is Reminders*).
2. Add **Repeat with Each**. Inside: **Get Contents of URL** as above, with JSON `title` = *Repeat Item › Title* and `notes` = *Repeat Item › Notes*; then **Remove Reminders** (*Repeat Item*).
3. Automation tab › **+** › **App** › Reminders › *Is Closed* › **Run Immediately** › this shortcut. Anything you tell Siri to "remind me" lands in Daybook after you next close Reminders.

## Organize (v1.8.0)
`js/organize.js`: an **Organize** button on Today and Inbox, and a panel that opens by itself on Today once a day until "Done for today". Built-in rules, no AI key, no network:
- **Top 3 for today:** overdue and near deadlines first, then what is planned for today, then what has waited longest. Buttons: *Do today* / *Put first*.
- **Tidy up:** Inbox items whose title names a project (*Move*), Inbox items older than 14 days (*Someday* / *Today*), dates 3+ days past (*Today* / *Someday*), Waiting On for 7+ days (*Follow up today*).
Nothing changes until a button is tapped; each change has Undo. *Skip* hides a suggestion for 7 days (localStorage). Quick capture is untouched.
