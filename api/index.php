<?php
// Daybook sync API. One file, plain PHP + PDO (MariaDB/MySQL). No framework.
//
// Every request: index.php?a=<action>, JSON in and out.
// Auth: "Authorization: Bearer <token>" from signup/login. Tokens are random,
// stored only as SHA-256 hashes, and last until sign-out.
//
//   POST signup  {email, password}       first account, or an email someone invited
//   POST login   {email, password, label?}
//   POST logout
//   GET  me
//   POST push    {records: [...]}       merge records field by field
//   GET  pull    &since=<seq>            records changed after seq (1000 at a time)
//   GET  shared                          shared projects I'm in, with their people
//   GET  members &project=<id>
//   POST share   {project, email}       owner only
//   POST unshare {project, email}       owner, or the member leaving
//   GET  tokens                          signed-in devices, assistants and connectors
//   POST token   {name}                  new assistant token (shown once)
//   POST revoke  {id}                    sign one of them out
//   GET  ical     &id=<feed id>         a calendar subscription's .ics, fetched by the server
//   POST capture {title, notes?, when?}  new to-do in the Inbox (Apple Shortcut / Siri)
//   GET  backups / GET backup &name= / POST backup_now   daily server backups (backup.php)
//   GET/POST ai {do}                     your own AI key (Groq/Claude/OpenAI) for Ramble, brief, Organize (ai.php)
//   GET/POST dropbox {do}                daily backups to Dropbox › Apps › Daybook (dropbox.php)
//   GET/POST kids {do}                   the kids' shared login; kids_login / kids_list / kids_done / kids_logout are its own side (kids.php)
//   prayer_login / prayer_logout / prayer_pull / prayer_push   ProBiblia: the prayer list and nothing else (prayers.php)
//   push_key / push_sub / push_unsub / push_prefs / push_test   notifications (webpush.php)
//   POST file_put &id=<attachment id>   raw file body (to-do attachments, up to 25 MB)
//   GET  file     &id=<attachment id>   download it
//   POST file_drop {ids}                remove old files that a locked copy replaced
//
// The Claude connector (MCP) lives in mcp.php, its sign-in in oauth.php.

declare(strict_types=1);
require __DIR__ . '/lib.php';
require __DIR__ . '/daybook.php';
require __DIR__ . '/webpush.php';
require __DIR__ . '/backup.php';
require __DIR__ . '/mailin.php';
require __DIR__ . '/dropbox.php';
require __DIR__ . '/ai.php';
require __DIR__ . '/kids.php';
require __DIR__ . '/prayers.php';

cors();
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') { http_response_code(204); exit; }

$cfgFile = __DIR__ . '/config.php';
if (!is_file($cfgFile)) fail(503, 'Daybook sync is not set up yet. Open setup.php on this server.');
$cfg = require $cfgFile;
$db = connect($cfg);
$GLOBALS['daybook_db'] = $db;

$a = $_GET['a'] ?? '';
$in = ($a === 'file_put' || $a === 'ai_audio') ? [] : (json_decode(file_get_contents('php://input') ?: '{}', true) ?: []);

try {
  switch ($a) {
    case 'signup':
      $kids = kids_login_on($db, (string)($in['email'] ?? ''));
      if ($kids !== null) fail(409, $kids ? 'This is the kids’ login. Tap Sign in instead.' : 'This email is kept for the kids’ login. A parent turns it on first, in Settings › Kids’ login.');
      out(signup($db, $in)); break;
    case 'login':
      if (kids_login_on($db, (string)($in['email'] ?? ''))) out(['kids' => true] + kids_login($db, ['login' => $in['email'], 'password' => $in['password'] ?? '']));
      out(login($db, $in)); break;
    case 'logout': $u = auth($db); $db->prepare('DELETE FROM #__sessions WHERE token_hash = ?')->execute([$u['token_hash']]); out(['ok' => true]); break;
    case 'me': $u = auth($db); out(['user' => ['id' => $u['id'], 'email' => $u['email'], 'name' => names_for($db, [$u['email']])[$u['email']] ?? '']]); break;
    case 'name': out(set_name($db, auth($db), $in)); break;
    case 'push': out(push($db, auth($db), $in['records'] ?? null)); break;
    case 'pull': out(pull($db, auth($db), (int)($_GET['since'] ?? 0))); break;
    case 'shared': out(shared($db, auth($db))); break;
    case 'members': out(members($db, auth($db), (string)($_GET['project'] ?? ''))); break;
    case 'share': out(share($db, auth($db), (string)($in['project'] ?? ''), (string)($in['email'] ?? ''))); break;
    case 'people': out(people($db, auth($db), $in)); break;
    case 'invite': out(invite($db, auth($db), (string)($in['project'] ?? ''))); break;
    case 'join': out(join_project($db, auth($db), (string)($in['code'] ?? ''))); break;
    case 'unshare': out(unshare($db, auth($db), (string)($in['project'] ?? ''), (string)($in['email'] ?? ''))); break;
    case 'tokens': out(token_list($db, auth($db))); break;
    case 'token': out(token_new($db, auth($db), (string)($in['name'] ?? ''))); break;
    case 'revoke': out(token_revoke($db, auth($db), (string)($in['id'] ?? ''))); break;
    case 'push_key': out(['key' => vapid_keys($db)[1]]); break;
    case 'push_sub': out(push_sub($db, auth($db), $in)); break;
    case 'push_unsub': out(push_unsub($db, auth($db), $in)); break;
    case 'push_prefs': out(push_prefs($db, auth($db), $in)); break;
    case 'nudge': out(push_nudge($db, auth($db), $in)); break;
    case 'push_test': out(push_test($db, auth($db))); break;
    case 'file_put': out(file_put($db, auth($db), (string)($_GET['id'] ?? ''))); break;
    case 'file_drop': out(file_drop($db, auth($db), $in['ids'] ?? null)); break;
    case 'file': file_get($db, auth($db), (string)($_GET['id'] ?? ''));
    case 'ical': $txt = ical_get($db, auth($db), (string)($_GET['id'] ?? '')); header('Content-Type: text/calendar; charset=utf-8'); header('Cache-Control: no-store'); echo $txt; exit;
    case 'capture': out(capture($db, auth($db), $in)); break;
    case 'clienterr': { $u = auth($db); $db->prepare('REPLACE INTO #__settings (name, value) VALUES (?, ?)')->execute(['clienterr_' . $u['id'], json_encode(['at' => gmdate('c'), 'msg' => mb_substr((string)($in['msg'] ?? ''), 0, 500), 'status' => (int)($in['status'] ?? 0), 'where' => mb_substr((string)($in['where'] ?? ''), 0, 40), 'v' => mb_substr((string)($in['v'] ?? ''), 0, 20), 'ua' => mb_substr($_SERVER['HTTP_USER_AGENT'] ?? '', 0, 160)])]); out(['ok' => true]); break; }
    case 'mailin': out(mailin_api($db, auth($db), $in)); break;
    case 'backups': out(backup_list($db, auth($db))); break;
    case 'backup': backup_get($db, auth($db), (string)($_GET['name'] ?? ''));
    case 'backup_now': out(backup_user($db, auth($db)['id'])); break;
    case 'dropbox': out(dropbox_api($db, auth($db), $in)); break;
    case 'ai': out(ai_api($db, auth($db), $in)); break;
    case 'ai_audio': out(ai_audio($db, auth($db))); break;
    case 'kids': out(kids_api($db, auth($db), $in)); break;
    case 'kids_login': out(kids_login($db, $in)); break;
    case 'kids_logout': out(kids_logout($db)); break;
    case 'kids_list': out(kids_list($db)); break;
    case 'kids_done': out(kids_done($db, $in)); break;
    case 'prayer_login': out(prayer_login($db, $in)); break;
    case 'prayer_logout': out(prayer_logout($db)); break;
    case 'prayer_pull': prayer_pull($db, (int)($_GET['since'] ?? 0));
    case 'prayer_push': out(prayer_push($db)); break;
    default: fail(404, 'Unknown action');
  }
} catch (PDOException $e) {
  error_log('daybook: ' . $e->getMessage());
  fail(500, 'Database error');
}
