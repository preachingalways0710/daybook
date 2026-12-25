<?php
// Prayers only: ProBiblia (estudo.meuibbv.com and its Mac app) shows the same prayer list as Daybook.
//
// Sign-in uses the normal Daybook email and password, but the key it gets is not a Daybook key.
// These keys live in their own table, so auth() never accepts one: a prayer key opens only the
// actions below, and those only ever read or change the signed-in person's own `prayerlist`
// and `prayer` records. Settings lists these devices with the others, and can sign them out.
//
//   POST prayer_login  {email, password, label?}
//   POST prayer_logout
//   GET  prayer_pull   &since=<seq>
//   POST prayer_push   {records: [...]}      same merge as push
declare(strict_types=1);

const PRAYER_TYPES = ['prayerlist', 'prayer'];
const PRAYER_LABEL = 'ProBiblia, prayers only';

function prayer_tables(PDO $db): void {
  static $done = false; if ($done) return; $done = true;
  $db->exec('CREATE TABLE IF NOT EXISTS #__prayer_sessions (token_hash CHAR(64) NOT NULL PRIMARY KEY, user_id CHAR(36) NOT NULL, label VARCHAR(100) NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, last_used DATETIME NULL, KEY (user_id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
  $db->exec('CREATE TABLE IF NOT EXISTS #__prayer_tries (who CHAR(64) NOT NULL, at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, KEY (who, at)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
}

function prayer_login(PDO $db, array $in): array {
  prayer_tables($db);
  $email = clean_email($in['email'] ?? '');
  // Guessing: 10 wrong tries per address in 15 minutes, 60 per email in an hour (as in kids.php).
  $ip = hash('sha256', 'ip:' . ($_SERVER['REMOTE_ADDR'] ?? '')); $name = hash('sha256', 'email:' . $email);
  $db->exec('DELETE FROM #__prayer_tries WHERE at < NOW() - INTERVAL 1 DAY');
  if ((int)one($db, 'SELECT COUNT(*) n FROM #__prayer_tries WHERE who = ? AND at > NOW() - INTERVAL 15 MINUTE', [$ip])['n'] >= 10
   || (int)one($db, 'SELECT COUNT(*) n FROM #__prayer_tries WHERE who = ? AND at > NOW() - INTERVAL 1 HOUR', [$name])['n'] >= 60) fail(429, 'Too many tries. Wait 15 minutes and try again.');
  $u = one($db, 'SELECT id, email, pass_hash FROM #__users WHERE email = ?', [$email]);
  if (!$u || !password_verify((string)($in['password'] ?? ''), $u['pass_hash'])) {
    $st = $db->prepare('INSERT INTO #__prayer_tries (who) VALUES (?)'); $st->execute([$ip]); $st->execute([$name]);
    usleep(600000);
    fail(401, 'Wrong email or password');
  }
  $db->prepare('DELETE FROM #__prayer_tries WHERE who = ?')->execute([$ip]);
  $token = bin2hex(random_bytes(32));
  $where = mb_substr(trim(preg_replace('/\s+/u', ' ', (string)($in['label'] ?? ''))), 0, 40);
  $db->prepare('INSERT INTO #__prayer_sessions (token_hash, user_id, label) VALUES (?, ?, ?)')
     ->execute([hash('sha256', $token), $u['id'], PRAYER_LABEL . ($where !== '' ? " ($where)" : '')]);
  return ['token' => $token, 'user' => ['id' => $u['id'], 'email' => $u['email']]];
}

function prayer_auth(PDO $db): array {
  prayer_tables($db);
  $t = bearer();
  if ($t === '') fail(401, 'Please sign in');
  $th = hash('sha256', $t);
  $u = one($db, 'SELECT u.id, u.email, s.token_hash FROM #__prayer_sessions s JOIN #__users u ON u.id = s.user_id WHERE s.token_hash = ?', [$th]);
  if (!$u) fail(401, 'Signed out. Please sign in again.');
  $db->prepare('UPDATE #__prayer_sessions SET last_used = NOW() WHERE token_hash = ?')->execute([$th]);
  return $u;
}

function prayer_logout(PDO $db): array {
  $u = prayer_auth($db);
  $db->prepare('DELETE FROM #__prayer_sessions WHERE token_hash = ?')->execute([$u['token_hash']]);
  return ['ok' => true];
}

function prayer_pull(PDO $db, int $since): never {
  $u = prayer_auth($db);
  $st = $db->prepare("SELECT data, seq FROM #__records WHERE seq > ? AND owner_id = ? AND type IN ('prayerlist', 'prayer') ORDER BY seq LIMIT 1000");
  $st->execute([$since, $u['id']]);
  $rows = $st->fetchAll();
  // Raw JSON strings are spliced in so objects stay objects (as in pull()).
  echo '{"seq":' . ($rows ? (int)end($rows)['seq'] : $since) . ',"more":' . (count($rows) === 1000 ? 'true' : 'false') . ',"records":[' . implode(',', array_column($rows, 'data')) . ']}';
  exit;
}

function prayer_push(PDO $db): array {
  $u = prayer_auth($db);
  $raw = json_decode(file_get_contents('php://input') ?: '', false);   // objects keep {} vs []
  $records = is_object($raw) ? ($raw->records ?? null) : null;
  if (!is_array($records)) fail(400, 'records must be a list');
  if (count($records) > MAX_BATCH) fail(400, 'Send at most ' . MAX_BATCH . ' records at a time');
  // push_records() finds a stored record by id alone and keeps its type, so an id that belongs to
  // something else (a to-do, another person's prayer) has to be turned away here.
  $ok = array_values(array_filter($records, function ($r) use ($db, $u) {
    if (!is_object($r) || !is_string($r->id ?? null) || !in_array($r->type ?? '', PRAYER_TYPES, true)) return false;
    $row = one($db, 'SELECT owner_id, type FROM #__records WHERE id = ?', [$r->id]);
    return !$row || ($row['owner_id'] === $u['id'] && $row['type'] === $r->type);
  }));
  $res = push_records($db, $u, $ok);
  $res['skipped'] += count($records) - count($ok);
  return $res;
}
