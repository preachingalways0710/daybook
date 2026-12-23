<?php
// Daybook push notifications (Web Push, no libraries): shared-list alerts now,
// reminders later. Works for the iPhone/iPad home-screen app (iOS 16.4+), Safari
// on the Mac and Chrome.
//
//   GET  push_key                        the server's public (VAPID) key
//   POST push_sub   {endpoint, keys:{p256dh, auth}, prefs?, label?}
//   POST push_unsub {endpoint}
//   POST push_prefs {endpoint, prefs:{added, completed, moved}}
//   POST push_test  {}                   a test notification to my devices
//
// Payload encryption is RFC 8291 (aes128gcm); the sender proves who it is with
// VAPID (RFC 8292), an ES256 token signed with a key made on first use and kept
// in the settings table.

declare(strict_types=1);

function push_table(PDO $db): void {
  static $done = false; if ($done) return; $done = true;
  $db->exec('CREATE TABLE IF NOT EXISTS #__push_subs (
    endpoint_hash CHAR(64) NOT NULL PRIMARY KEY,
    user_id CHAR(36) NOT NULL,
    endpoint TEXT NOT NULL,
    p256dh VARCHAR(200) NOT NULL,
    auth VARCHAR(64) NOT NULL,
    prefs VARCHAR(255) NOT NULL DEFAULT \'{}\',
    label VARCHAR(100) NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY (user_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
}

function b64u(string $s): string { return rtrim(strtr(base64_encode($s), '+/', '-_'), '='); }
function b64u_dec(string $s): string { return (string)base64_decode(strtr($s, '-_', '+/') . str_repeat('=', (4 - strlen($s) % 4) % 4)); }

// A raw P-256 public point (65 bytes, 0x04|x|y) as a PEM key openssl can use.
function p256_pem(string $point): string {
  $der = hex2bin('3059301306072a8648ce3d020106082a8648ce3d030107034200') . $point;
  return "-----BEGIN PUBLIC KEY-----\n" . chunk_split(base64_encode($der), 64, "\n") . "-----END PUBLIC KEY-----\n";
}
function p256_point($key): string {
  $d = openssl_pkey_get_details($key);
  return "\x04" . str_pad($d['ec']['x'], 32, "\0", STR_PAD_LEFT) . str_pad($d['ec']['y'], 32, "\0", STR_PAD_LEFT);
}

function vapid_keys(PDO $db): array {
  $pem = setting($db, 'vapid_private');
  if (!$pem) {
    $k = openssl_pkey_new(['curve_name' => 'prime256v1', 'private_key_type' => OPENSSL_KEYTYPE_EC]);
    openssl_pkey_export($k, $pem);
    $db->prepare('INSERT IGNORE INTO #__settings (name, value) VALUES (?, ?)')->execute(['vapid_private', $pem]);
    $pem = setting($db, 'vapid_private');   // another request may have won the race
  }
  $key = openssl_pkey_get_private($pem);
  return [$key, b64u(p256_point($key))];
}

// DER ECDSA signature -> the 64-byte r|s that JWT ES256 wants.
function der_to_jose(string $der): string {
  $o = 2; if (ord($der[1]) & 0x80) $o += ord($der[1]) & 0x7f;
  $out = '';
  for ($i = 0; $i < 2; $i++) {
    $len = ord($der[$o + 1]); $int = substr($der, $o + 2, $len); $o += 2 + $len;
    $out .= str_pad(ltrim($int, "\0"), 32, "\0", STR_PAD_LEFT);
  }
  return $out;
}

function vapid_header(PDO $db, string $endpoint): string {
  [$key, $pub] = vapid_keys($db);
  $p = parse_url($endpoint);
  $aud = $p['scheme'] . '://' . $p['host'] . (isset($p['port']) ? ':' . $p['port'] : '');
  $jwt = b64u('{"typ":"JWT","alg":"ES256"}') . '.' . b64u(json_encode(['aud' => $aud, 'exp' => time() + 12 * 3600, 'sub' => 'mailto:daybook@brazilministry.com'], JSON_UNESCAPED_SLASHES));
  openssl_sign($jwt, $sig, $key, OPENSSL_ALGO_SHA256);
  return 'vapid t=' . $jwt . '.' . b64u(der_to_jose($sig)) . ', k=' . $pub;
}

// RFC 8291 aes128gcm body for one subscription.
function webpush_encrypt(string $payload, string $uaPublic, string $authSecret): string {
  $eph = openssl_pkey_new(['curve_name' => 'prime256v1', 'private_key_type' => OPENSSL_KEYTYPE_EC]);
  $asPublic = p256_point($eph);
  $shared = openssl_pkey_derive(openssl_pkey_get_public(p256_pem($uaPublic)), $eph, 32);
  $ikm = hash_hkdf('sha256', $shared, 32, "WebPush: info\0" . $uaPublic . $asPublic, $authSecret);
  $salt = random_bytes(16);
  $cek = hash_hkdf('sha256', $ikm, 16, "Content-Encoding: aes128gcm\0", $salt);
  $nonce = hash_hkdf('sha256', $ikm, 12, "Content-Encoding: nonce\0", $salt);
  $ct = openssl_encrypt($payload . "\x02", 'aes-128-gcm', $cek, OPENSSL_RAW_DATA, $nonce, $tag);
  return $salt . pack('N', 4096) . chr(65) . $asPublic . $ct . $tag;
}

// Send to one subscription row. Returns the HTTP status (410/404 = gone).
function webpush_send(PDO $db, array $sub, array $msg): int {
  $body = webpush_encrypt(json_encode($msg, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES), b64u_dec($sub['p256dh']), b64u_dec($sub['auth']));
  $ch = curl_init($sub['endpoint']);
  curl_setopt_array($ch, [CURLOPT_POST => true, CURLOPT_POSTFIELDS => $body, CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 10,
    CURLOPT_HTTPHEADER => ['Content-Type: application/octet-stream', 'Content-Encoding: aes128gcm', 'TTL: 86400', 'Urgency: normal',
      'Authorization: ' . vapid_header($db, $sub['endpoint'])]]);
  curl_exec($ch);
  $code = (int)curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
  curl_close($ch);
  if ($code === 404 || $code === 410) $db->prepare('DELETE FROM #__push_subs WHERE endpoint_hash = ?')->execute([hash('sha256', $sub['endpoint'])]);
  return $code;
}

function push_to_user(PDO $db, string $userId, array $msg, ?string $pref = null): int {
  push_table($db);
  $st = $db->prepare('SELECT * FROM #__push_subs WHERE user_id = ?'); $st->execute([$userId]);
  $sent = 0;
  foreach ($st->fetchAll() as $sub) {
    $prefs = json_decode($sub['prefs'] ?: '{}', true) ?: [];
    if ($pref !== null && array_key_exists($pref, $prefs) && !$prefs[$pref]) continue;
    try { if (webpush_send($db, $sub, $msg) < 300) $sent++; } catch (Throwable $e) { error_log('daybook push: ' . $e->getMessage()); }
  }
  return $sent;
}

function push_endpoint_ok(string $e): bool {
  return (bool)preg_match('#^https://[a-z0-9.-]+(:\d+)?/#i', $e) && strlen($e) < 2000;
}
function push_sub(PDO $db, array $u, array $in): array {
  push_table($db);
  $e = (string)($in['endpoint'] ?? ''); $p = (string)($in['keys']['p256dh'] ?? ''); $a = (string)($in['keys']['auth'] ?? '');
  if (!push_endpoint_ok($e) || strlen(b64u_dec($p)) !== 65 || strlen(b64u_dec($a)) < 16) fail(400, 'Bad subscription');
  $prefs = json_encode(array_map('boolval', array_intersect_key((array)($in['prefs'] ?? []), ['added' => 1, 'completed' => 1, 'moved' => 1, 'mentions' => 1])) ?: new stdClass());
  $db->prepare('REPLACE INTO #__push_subs (endpoint_hash, user_id, endpoint, p256dh, auth, prefs, label) VALUES (?, ?, ?, ?, ?, ?, ?)')
     ->execute([hash('sha256', $e), $u['id'], $e, $p, $a, $prefs, substr((string)($in['label'] ?? ''), 0, 100)]);
  return ['ok' => true];
}
function push_unsub(PDO $db, array $u, array $in): array {
  push_table($db);
  $db->prepare('DELETE FROM #__push_subs WHERE endpoint_hash = ? AND user_id = ?')->execute([hash('sha256', (string)($in['endpoint'] ?? '')), $u['id']]);
  return ['ok' => true];
}
function push_prefs(PDO $db, array $u, array $in): array {
  push_table($db);
  $prefs = json_encode(array_map('boolval', array_intersect_key((array)($in['prefs'] ?? []), ['added' => 1, 'completed' => 1, 'moved' => 1, 'mentions' => 1])) ?: new stdClass());
  $db->prepare('UPDATE #__push_subs SET prefs = ? WHERE endpoint_hash = ? AND user_id = ?')->execute([$prefs, hash('sha256', (string)($in['endpoint'] ?? '')), $u['id']]);
  return ['ok' => true];
}
function push_test(PDO $db, array $u): array {
  $n = push_to_user($db, $u['id'], ['title' => 'Daybook', 'body' => 'Notifications are on for this device.', 'url' => '#/today', 'tag' => 'test']);
  return ['sent' => $n];
}

// ---------- shared-list alerts ----------
// push_records() calls note_change() for each to-do it saves; after the response
// has gone out, the people in that shared project (not the one who made the
// change) get one notification per project.
$GLOBALS['daybook_changes'] = [];
$GLOBALS['daybook_direct'] = [];
function note_change(array $u, ?object $before, object $after): void {
  $type = $after->type ?? '';
  if (!$before && $type === 'comment' && !empty($after->projectId) && empty($after->deleted) && !empty($after->mentions) && is_array($after->mentions)) {
    $body = trim(preg_replace('/\s+/', ' ', (string)($after->body ?? '')));
    if (mb_strlen($body) > 140) $body = mb_substr($body, 0, 139) . '…';
    foreach (array_slice(array_unique(array_map('strval', $after->mentions)), 0, 10) as $to)
      $GLOBALS['daybook_direct'][] = ['to' => $to, 'by' => $u, 'project' => (string)$after->projectId, 'task' => (string)($after->taskId ?? ''),
        'kind' => 'mentioned', 'text' => display_name($u['email']) . ' mentioned you: ' . $body];
  }
  if ($type === 'task' && !empty($after->projectId) && empty($after->deleted) && !empty($after->assignee) && ($before->assignee ?? null) !== $after->assignee)
    $GLOBALS['daybook_direct'][] = ['to' => (string)$after->assignee, 'by' => $u, 'project' => (string)$after->projectId, 'task' => (string)$after->id,
      'kind' => 'assigned', 'text' => display_name($u['email']) . ' assigned you “' . ((string)($after->title ?? '') ?: 'a to-do') . '”'];
  $wFor = is_object($after->waitingOn ?? null) ? (string)($after->waitingOn->email ?? '') : '';
  $wWas = is_object($before->waitingOn ?? null) ? (string)($before->waitingOn->email ?? '') : '';
  if ($type === 'task' && !empty($after->projectId) && empty($after->deleted) && $wFor !== '' && $wFor !== $wWas)
    $GLOBALS['daybook_direct'][] = ['to' => $wFor, 'by' => $u, 'project' => (string)$after->projectId, 'task' => (string)$after->id,
      'kind' => 'waiting', 'text' => display_name($u['email']) . ' is waiting on you: “' . ((string)($after->title ?? '') ?: 'a to-do') . '”'];
  if (($after->type ?? '') !== 'task' || empty($after->projectId) || !empty($after->deleted)) return;
  $kind = null;
  if (!$before) $kind = 'added';
  elseif (($before->status ?? 'open') === 'open' && ($after->status ?? '') === 'done') $kind = 'completed';
  elseif (($before->projectId ?? null) !== ($after->projectId ?? null) || ($before->headingId ?? null) !== ($after->headingId ?? null)) $kind = 'moved';
  if (!$kind) return;
  $GLOBALS['daybook_changes'][] = ['by' => $u, 'kind' => $kind, 'project' => (string)$after->projectId, 'title' => (string)($after->title ?? '')];
}
function display_name(string $email): string {
  try { $n = names_for($GLOBALS['daybook_db'], [$email])[$email] ?? ''; if ($n !== '') return explode(' ', $n)[0]; } catch (Throwable $e) {}
  return ucfirst(preg_replace('/[._+-].*$/', '', explode('@', $email)[0]));
}

function send_shared_alerts(PDO $db): void {
  $changes = $GLOBALS['daybook_changes']; if (!$changes) return;
  $GLOBALS['daybook_changes'] = [];
  $byProject = [];
  foreach ($changes as $c) $byProject[$c['project']][] = $c;
  foreach ($byProject as $pid => $list) {
    $members = $db->prepare('SELECT email FROM #__project_members WHERE project_id = ?'); $members->execute([$pid]);
    $emails = $members->fetchAll(PDO::FETCH_COLUMN);
    if (!$emails) continue;   // not shared
    $proj = one($db, "SELECT r.owner_id, r.data, u.email FROM #__records r JOIN #__users u ON u.id = r.owner_id WHERE r.id = ? AND r.type = 'project'", [$pid]);
    if (!$proj) continue;
    $ptitle = (string)(json_decode($proj['data'])->title ?? '') ?: 'a shared project';
    $actor = $list[0]['by'];
    $kinds = array_values(array_unique(array_column($list, 'kind')));
    $name = $actor['as'] ?? display_name($actor['email']);   // 'as': one of the kids (kids.php)
    if (count($list) === 1) {
      $verb = ['added' => 'added', 'completed' => 'completed', 'moved' => 'moved'][$list[0]['kind']];
      $msg = ['title' => $ptitle, 'body' => "$name $verb “" . ($list[0]['title'] ?: 'a to-do') . '”'];
    } else {
      $msg = ['title' => $ptitle, 'body' => "$name made " . count($list) . ' changes: ' . implode(', ', array_map(fn($k) => count(array_filter($list, fn($c) => $c['kind'] === $k)) . " $k", $kinds))];
    }
    $msg += ['url' => '#/project/' . $pid, 'tag' => 'proj-' . $pid];
    $pref = count($kinds) === 1 ? $kinds[0] : null;
    $people = array_unique(array_merge([$proj['email']], $emails));
    foreach ($people as $email) {
      if ($email === $actor['email']) continue;
      $usr = one($db, 'SELECT id FROM #__users WHERE email = ?', [$email]);
      if ($usr) push_to_user($db, $usr['id'], $msg, $pref);
    }
  }
}
// "Nudge": someone in a shared project reminds the assignee of a to-do that hasn't moved.
function push_nudge(PDO $db, array $u, array $in): array {
  $row = one($db, "SELECT data FROM #__records WHERE id = ? AND type = 'task'", [(string)($in['task'] ?? '')]);
  if (!$row) fail(404, 'No such to-do');
  $t = json_decode($row['data']);
  $pid = (string)($t->projectId ?? '');
  if (!$pid || !can_access($db, $u, $pid) || empty($t->assignee) || $t->assignee === $u['email'] || !empty($t->deleted)) fail(400, 'Only a to-do assigned to someone else in a shared project can be nudged');
  $GLOBALS['daybook_direct'][] = ['to' => (string)$t->assignee, 'by' => $u, 'project' => $pid, 'task' => (string)($t->id ?? ''), 'kind' => 'nudge',
    'text' => display_name($u['email']) . ' nudged you: “' . ((string)($t->title ?? '') ?: 'a to-do') . '”'];
  $usr = one($db, 'SELECT id FROM #__users WHERE email = ?', [(string)$t->assignee]);
  $subs = 0; if ($usr) { push_table($db); $c = one($db, 'SELECT COUNT(*) AS n FROM #__push_subs WHERE user_id = ?', [$usr['id']]); $subs = (int)($c['n'] ?? 0); }
  return ['ok' => true, 'sent' => $subs > 0];
}
// @mentions in comments and "assigned to you": straight to that person, if they are in the project.
function send_direct_alerts(PDO $db): void {
  $list = $GLOBALS['daybook_direct'] ?? []; $GLOBALS['daybook_direct'] = [];
  foreach ($list as $d) {
    if ($d['to'] === $d['by']['email']) continue;
    $proj = one($db, "SELECT r.data, u.email FROM #__records r JOIN #__users u ON u.id = r.owner_id WHERE r.id = ? AND r.type = 'project'", [$d['project']]);
    if (!$proj) continue;
    $in = $proj['email'] === $d['to'] || one($db, 'SELECT 1 AS x FROM #__project_members WHERE project_id = ? AND email = ?', [$d['project'], $d['to']]);
    if (!$in) continue;
    $usr = one($db, 'SELECT id FROM #__users WHERE email = ?', [$d['to']]);
    if (!$usr) continue;
    $ptitle = (string)(json_decode($proj['data'])->title ?? '') ?: 'Daybook';
    push_to_user($db, $usr['id'], ['title' => $ptitle, 'body' => $d['text'], 'url' => '#/project/' . $d['project'] . ($d['task'] ? '/' . $d['task'] : ''), 'tag' => $d['kind'] . '-' . $d['task']], 'mentions');
  }
}
// ---------- reminders at a set time ----------
// A to-do with remindAt (ms) in the past few hours, still open, gets one notification to
// whoever set it (remindBy) or its owner. Runs from cron.php every minute, and at most once a
// minute after API requests as a backup. #__reminders_sent makes sure each one goes out once.
function send_due_reminders(PDO $db, bool $force = false): int {
  $now = (int)(microtime(true) * 1000);
  if (!$force) {
    $last = (int)(setting($db, 'reminders_last') ?? 0);
    if ($now - $last < 55000) return 0;
  }
  $db->prepare('REPLACE INTO #__settings (name, value) VALUES (?, ?)')->execute(['reminders_last', (string)$now]);
  $db->exec('CREATE TABLE IF NOT EXISTS #__reminders_sent (task_id VARCHAR(64) NOT NULL, remind_at BIGINT NOT NULL, sent_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY (task_id, remind_at)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
  $st = $db->prepare("SELECT id, owner_id, data FROM #__records WHERE type = 'task' AND data LIKE ?"); $st->execute(['%"remindAt":1%']);
  $sent = 0;
  foreach ($st->fetchAll() as $row) {
    $t = json_decode($row['data']); if (!$t) continue;
    $at = (int)($t->remindAt ?? 0);
    if (!empty($t->deleted) || ($t->status ?? 'open') !== 'open' || $at > $now || $at < $now - 3 * 3600000) continue;
    $ins = $db->prepare('INSERT IGNORE INTO #__reminders_sent (task_id, remind_at) VALUES (?, ?)'); $ins->execute([$row['id'], $at]);
    if ($ins->rowCount() !== 1) continue;
    $uid = $row['owner_id'];
    if (!empty($t->remindBy)) { $by = one($db, 'SELECT id FROM #__users WHERE email = ?', [(string)$t->remindBy]); if ($by) $uid = $by['id']; }
    $sent += push_to_user($db, $uid, ['title' => 'Reminder', 'body' => (string)($t->title ?? '') ?: 'A to-do', 'url' => '#/open/' . $row['id'], 'tag' => 'rem-' . $row['id']]);
  }
  return $sent;
}

// Send after the reply has reached the app, so syncing never waits on Apple or Google.
register_shutdown_function(function () {
  if (empty($GLOBALS['daybook_db']) || PHP_SAPI === 'cli') return;
  if (function_exists('litespeed_finish_request')) litespeed_finish_request();
  elseif (function_exists('fastcgi_finish_request')) fastcgi_finish_request();
  try { send_due_reminders($GLOBALS['daybook_db']); } catch (Throwable $e) { error_log('daybook reminders: ' . $e->getMessage()); }
  try { send_direct_alerts($GLOBALS['daybook_db']); } catch (Throwable $e) { error_log('daybook mentions: ' . $e->getMessage()); }
  try { send_shared_alerts($GLOBALS['daybook_db']); } catch (Throwable $e) { error_log('daybook alerts: ' . $e->getMessage()); }
});
