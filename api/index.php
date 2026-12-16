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
//
// The same endpoints are what a Claude connector or Apple Shortcut can use later.

declare(strict_types=1);
require __DIR__ . '/lib.php';

cors();
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') { http_response_code(204); exit; }

$cfgFile = __DIR__ . '/config.php';
if (!is_file($cfgFile)) fail(503, 'Daybook sync is not set up yet. Open setup.php on this server.');
$cfg = require $cfgFile;
$db = connect($cfg);

$a = $_GET['a'] ?? '';
$in = json_decode(file_get_contents('php://input') ?: '{}', true) ?: [];

try {
  switch ($a) {
    case 'signup': out(signup($db, $in)); break;
    case 'login': out(login($db, $in)); break;
    case 'logout': $u = auth($db); $db->prepare('DELETE FROM sessions WHERE token_hash = ?')->execute([$u['token_hash']]); out(['ok' => true]); break;
    case 'me': $u = auth($db); out(['user' => ['id' => $u['id'], 'email' => $u['email']]]); break;
    case 'push': out(push($db, auth($db), $in['records'] ?? null)); break;
    case 'pull': out(pull($db, auth($db), (int)($_GET['since'] ?? 0))); break;
    case 'shared': out(shared($db, auth($db))); break;
    case 'members': out(members($db, auth($db), (string)($_GET['project'] ?? ''))); break;
    case 'share': out(share($db, auth($db), (string)($in['project'] ?? ''), (string)($in['email'] ?? ''))); break;
    case 'unshare': out(unshare($db, auth($db), (string)($in['project'] ?? ''), (string)($in['email'] ?? ''))); break;
    default: fail(404, 'Unknown action');
  }
} catch (PDOException $e) {
  error_log('daybook: ' . $e->getMessage());
  fail(500, 'Database error');
}
