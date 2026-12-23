# 4. Locked notes are sealed on the device

Date: 2026-12-23 · Status: accepted

mike wants some notes (passwords, ID numbers) that the server, backups and the Claude connector can't read, while everything else keeps working as before. So only chosen notes are encrypted, not the whole of Daybook.

- WebCrypto only, no library: PBKDF2-SHA-256 (600,000 rounds, OWASP) wraps a random key; AES-256-GCM seals notes and files. Changing the password wraps the key again and leaves the notes alone.
- Titles are sealed too (Apple Notes shows them), because some titles are secrets.
- Readable text of an open note lives only in memory in `js/lock.js`. Never write it to a record, localStorage or a cache. Screens read notes through `see(n)`, not `n.title` / `n.body`.
- Locking clears the note from the undo history.
- A forgotten password can't be recovered. "Forgot password" makes a new lock for later notes; the old lock record stays.
- Backups made before a note was locked still hold its readable text until they age out (14 days on the server, up to a year in Dropbox). The lock dialog says so.
- The server must know a record type (`TYPES` in `api/lib.php`) before an app version that uses it goes live.
