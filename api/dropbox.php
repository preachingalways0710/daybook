<?php
// Daily backups to Dropbox, like PrayerMate: everything goes in the app's own
// folder, Dropbox › Apps › Daybook, which is all the app can see.
//
//   Apps/Daybook/Backups/daybook-YYYY-MM-DD.json.gz   one snapshot a day (same format as
//                                                      Settings › Export backup). The last 30 days
//                                                      are kept, plus the 1st of each month for a year.
//   Apps/Daybook/Attachments/<id>-<file name>         each attachment, copied once.
//
// Setup (once, by the owner): make a Dropbox app at dropbox.com/developers/apps with
// "App folder" access named Daybook, add the redirect URI shown in Settings, and paste its
// App key in Settings › Backup. Then each person taps Connect Dropbox. Sign-in uses PKCE,
// so no app secret is stored; the server keeps a refresh token per person.
//
//   GET  dropbox                    status: {app, connected, account, last, error, redirect}
//   POST dropbox {do:'app', key}    owner: save the App key
//   POST dropbox {do:'start'}       → {url} to open; Dropbox comes back to dropbox_cb.php
//   POST dropbox {do:'now'}         back up now
//   POST dropbox {do:'list'}        snapshots in Dropbox, newest first
//   POST dropbox {do:'restore', name}  → the snapshot (JSON) for the app to import; also puts back
//                                       attachment files missing on the server
//   POST dropbox {do:'disconnect'}
declare(strict_types=1);

const DBX_KEEP_DAYS = 30;
const DBX_KEEP_MONTHS = 12;
const DBX_HOUR_UTC = 7;          // daily run after 07:00 UTC (3 AM in Rondônia)

function dbx_get(PDO $db, string $uid): ?array { $j = setting($db, 'dropbox:' . $uid); $c = $j ? json_decode($j, true) : null; return is_array($c) ? $c : null; }
function dbx_put(PDO $db, string $uid, ?array $c): void {
  if ($c === null) { $db->prepare('DELETE FROM #__settings WHERE name = ?')->execute(['dropbox:' . $uid]); return; }
  $db->prepare('REPLACE INTO #__settings (name, value) VALUES (?, ?)')->execute(['dropbox:' . $uid, json_encode($c)]);
}
function dbx_redirect(): string {
  $host = $_SERVER['HTTP_HOST'] ?? 'todo.brazilministry.com';
  $dir = rtrim(str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'] ?? '/api/index.php')), '/');
  return 'https://' . $host . $dir . '/dropbox_cb.php';
}
function b64url(string $s): string { return rtrim(strtr(base64_encode($s), '+/', '-_'), '='); }

// One HTTP call. $arg goes in the Dropbox-API-Arg header (content calls); json_encode's
// default \u escaping keeps the header ASCII, which Dropbox requires.
function dbx_http(string $url, array $headers, $body, ?string $saveTo = null): array {
  $ch = curl_init($url);
  $fh = $saveTo ? fopen($saveTo, 'wb') : null;
  $opts = [CURLOPT_POST => true, CURLOPT_HTTPHEADER => $headers, CURLOPT_TIMEOUT => 120, CURLOPT_CONNECTTIMEOUT => 10];
  if ($body !== null) $opts[CURLOPT_POSTFIELDS] = $body;
  if ($fh) $opts[CURLOPT_FILE] = $fh; else $opts[CURLOPT_RETURNTRANSFER] = true;
  curl_setopt_array($ch, $opts);
  $res = curl_exec($ch);
  $code = (int)curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
  $err = curl_error($ch);
  curl_close($ch);
  if ($fh) fclose($fh);
  if ($fh && $code !== 200) { $res = (string)file_get_contents($saveTo); @unlink($saveTo); }
  if ($code === 0) throw new RuntimeException('Could not reach Dropbox: ' . $err);
  return [$code, is_string($res) ? $res : ''];
}
function dbx_token(PDO $db, string $uid, array &$c): string {
  if (!empty($c['access']) && ($c['exp'] ?? 0) > time() + 60) return $c['access'];
  $key = setting($db, 'dropbox_app');
  [$code, $res] = dbx_http('https://api.dropboxapi.com/oauth2/token', ['Content-Type: application/x-www-form-urlencoded'],
    http_build_query(['grant_type' => 'refresh_token', 'refresh_token' => $c['refresh'] ?? '', 'client_id' => $key]));
  $j = json_decode($res, true);
  if ($code !== 200 || empty($j['access_token'])) {
    if ($code === 400 || $code === 401) { $c['error'] = 'Dropbox sign-in expired. Connect Dropbox again.'; $c['refresh'] = ''; dbx_put($db, $uid, $c); }
    throw new RuntimeException('Dropbox sign-in failed (' . $code . ')');
  }
  $c['access'] = $j['access_token']; $c['exp'] = time() + (int)($j['expires_in'] ?? 14400);
  dbx_put($db, $uid, $c);
  return $c['access'];
}
function dbx_rpc(string $tok, string $endpoint, ?array $args): array {
  $h = ['Authorization: Bearer ' . $tok];
  if ($args !== null) $h[] = 'Content-Type: application/json';
  [$code, $res] = dbx_http('https://api.dropboxapi.com/2/' . $endpoint, $h, $args === null ? '' : json_encode($args, JSON_UNESCAPED_SLASHES));
  $j = json_decode($res, true);
  if ($code !== 200) throw new RuntimeException('Dropbox ' . $endpoint . ': ' . ($j['error_summary'] ?? $code));
  return is_array($j) ? $j : [];
}
function dbx_upload(string $tok, string $path, string $file): void {
  [$code, $res] = dbx_http('https://content.dropboxapi.com/2/files/upload', ['Authorization: Bearer ' . $tok, 'Content-Type: application/octet-stream',
    'Dropbox-API-Arg: ' . json_encode(['path' => $path, 'mode' => 'overwrite', 'mute' => true], JSON_UNESCAPED_SLASHES)], file_get_contents($file));
  if ($code !== 200) { $j = json_decode($res, true); throw new RuntimeException('Dropbox upload: ' . ($j['error_summary'] ?? $code)); }
}
function dbx_download(string $tok, string $path, string $to): bool {
  [$code] = dbx_http('https://content.dropboxapi.com/2/files/download', ['Authorization: Bearer ' . $tok, 'Content-Type: application/octet-stream',
    'Dropbox-API-Arg: ' . json_encode(['path' => $path], JSON_UNESCAPED_SLASHES)], '', $to);
  return $code === 200;
}
function dbx_list(string $tok, string $path): array {
  try { $r = dbx_rpc($tok, 'files/list_folder', ['path' => $path, 'limit' => 2000]); }
  catch (RuntimeException $e) { if (str_contains($e->getMessage(), 'not_found')) return []; throw $e; }
  $out = $r['entries'] ?? [];
  while (!empty($r['has_more'])) { $r = dbx_rpc($tok, 'files/list_folder/continue', ['cursor' => $r['cursor']]); $out = array_merge($out, $r['entries'] ?? []); }
  return array_values(array_filter($out, fn($e) => ($e['.tag'] ?? '') === 'file'));
}
function dbx_safe_name(string $n): string {
  $n = preg_replace('#[\\\\/:*?"<>|\x00-\x1f]+#u', '_', $n) ?? 'file';
  return mb_substr(trim($n) ?: 'file', 0, 120);
}

// The day's snapshot, old snapshots pruned, then any attachments not copied yet
// (at most $maxSec s / 150 MB per run, the rest continue on the next cron minute).
function dbx_backup(PDO $db, string $uid, bool $snapshot = true, int $maxSec = 45): array {
  $c = dbx_get($db, $uid);
  if (!$c || empty($c['refresh'])) throw new RuntimeException('Dropbox is not connected');
  try {
    $tok = dbx_token($db, $uid, $c);
    $res = ['files' => 0];
    if ($snapshot) {
      $b = backup_user($db, $uid);
      dbx_upload($tok, '/Backups/' . $b['name'], backup_dir($uid) . '/' . $b['name']);
      $names = array_map(fn($e) => $e['name'], dbx_list($tok, '/Backups'));
      $names = array_values(array_filter($names, fn($n) => preg_match('/^daybook-\d{4}-\d{2}-\d{2}\.json\.gz$/', $n)));
      rsort($names);
      $keep = array_slice($names, 0, DBX_KEEP_DAYS);
      $keep = array_merge($keep, array_slice(array_values(array_filter($names, fn($n) => substr($n, 16, 2) === '01')), 0, DBX_KEEP_MONTHS));
      foreach (array_diff($names, $keep) as $old) { try { dbx_rpc($tok, 'files/delete_v2', ['path' => '/Backups/' . $old]); } catch (RuntimeException $e) {} }
    }
    // attachments: copy each file once
    $doneFile = backup_dir($uid) . '/dropbox-files.txt';
    $done = is_file($doneFile) ? array_flip(file($doneFile, FILE_IGNORE_NEW_LINES) ?: []) : [];
    $st = $db->prepare("SELECT id, data FROM #__records WHERE owner_id = ? AND type = 'attachment'");
    $st->execute([$uid]);
    $t0 = time(); $bytes = 0; $pending = 0;
    while ($row = $st->fetch()) {
      if (isset($done[$row['id']])) continue;
      $r = json_decode($row['data']);
      $path = files_dir() . '/' . $row['id'];
      if (!empty($r->deleted) || !is_file($path)) continue;
      if (time() - $t0 > $maxSec || $bytes > 150 * 1024 * 1024) { $pending++; continue; }
      dbx_upload($tok, '/Attachments/' . $row['id'] . '-' . dbx_safe_name((string)($r->name ?? 'file')), $path);
      file_put_contents($doneFile, $row['id'] . "\n", FILE_APPEND);
      $bytes += filesize($path); $res['files']++;
    }
    $c = dbx_get($db, $uid) ?? $c;
    if ($snapshot) { $c['last'] = time(); $c['lastName'] = $b['name']; $c['records'] = $b['records']; }
    $c['pending'] = $pending; $c['error'] = '';
    dbx_put($db, $uid, $c);
    return $res + ['name' => $c['lastName'] ?? null, 'records' => $c['records'] ?? 0, 'pending' => $pending];
  } catch (Throwable $e) {
    $c = dbx_get($db, $uid) ?? $c;
    if (empty($c['error'])) $c['error'] = $e->getMessage();
    $c['errorAt'] = time();
    dbx_put($db, $uid, $c);
    throw $e;
  }
}

// Delete the Dropbox copies of these attachments (file_drop in lib.php). Throws if Dropbox can't be reached, so the app tries again.
function dbx_drop_files(PDO $db, string $uid, array $ids): void {
  $doneFile = backup_dir($uid) . '/dropbox-files.txt';
  $copied = is_file($doneFile) ? array_intersect($ids, file($doneFile, FILE_IGNORE_NEW_LINES) ?: []) : [];
  $c = $copied ? dbx_get($db, $uid) : null;
  if (!$c || empty($c['refresh'])) return;
  try {
    $tok = dbx_token($db, $uid, $c);
    foreach (dbx_list($tok, '/Attachments') as $e)
      foreach ($copied as $id) if (str_starts_with($e['name'], $id . '-')) dbx_rpc($tok, 'files/delete_v2', ['path' => $e['path_lower']]);
  } catch (RuntimeException $e) { fail(502, 'Dropbox: ' . $e->getMessage()); }
}

// From cron.php, every minute: each connected person once a day, plus leftover attachments.
function run_dropbox_backups(PDO $db): void {
  if (!setting($db, 'dropbox_app')) return;
  $lock = fopen(files_dir() . '/dropbox.lock', 'c');
  if (!$lock || !flock($lock, LOCK_EX | LOCK_NB)) return;
  $rows = $db->query("SELECT name, value FROM " . $db->prefix . "settings WHERE name LIKE 'dropbox:%'")->fetchAll();
  foreach ($rows as $row) {
    $uid = substr($row['name'], 8);
    $c = json_decode($row['value'], true);
    if (!is_array($c) || empty($c['refresh'])) continue;
    $due = (int)gmdate('G') >= DBX_HOUR_UTC && gmdate('Y-m-d', (int)($c['last'] ?? 0)) !== gmdate('Y-m-d');
    if ($due && ($c['errorAt'] ?? 0) > time() - 3600) $due = false;   // after a failure, wait an hour before trying again
    if (!$due && empty($c['pending'])) continue;
    try { dbx_backup($db, $uid, $due); } catch (Throwable $e) { error_log('daybook dropbox: ' . $e->getMessage()); }
  }
  flock($lock, LOCK_UN);
}

function dropbox_api(PDO $db, array $u, array $in): array {
  $key = setting($db, 'dropbox_app');
  $c = dbx_get($db, $u['id']);
  $do = (string)($in['do'] ?? '');
  if ($do === 'app') {
    if (!is_admin($db, $u)) fail(403, 'Only the owner can set this up');
    $k = trim((string)($in['key'] ?? ''));
    if ($k !== '' && !preg_match('/^[a-z0-9]{8,32}$/i', $k)) fail(400, 'That doesn’t look like a Dropbox App key');
    if ($k === '') $db->prepare('DELETE FROM #__settings WHERE name = ?')->execute(['dropbox_app']);
    else $db->prepare('REPLACE INTO #__settings (name, value) VALUES (?, ?)')->execute(['dropbox_app', $k]);
    $key = $k ?: null;
  } elseif ($do === 'start') {
    if (!$key) fail(400, 'Dropbox isn’t set up on the server yet');
    $state = bin2hex(random_bytes(16)); $verifier = b64url(random_bytes(48));
    $db->prepare('DELETE FROM #__settings WHERE name LIKE ? AND value < ?')->execute(['dbxstate:%', '{"at":' . (time() - 3600)]);
    $db->prepare('REPLACE INTO #__settings (name, value) VALUES (?, ?)')->execute(['dbxstate:' . $state, json_encode(['at' => time(), 'uid' => $u['id'], 'verifier' => $verifier])]);
    return ['url' => 'https://www.dropbox.com/oauth2/authorize?' . http_build_query([
      'client_id' => $key, 'response_type' => 'code', 'token_access_type' => 'offline', 'redirect_uri' => dbx_redirect(),
      'state' => $state, 'code_challenge' => b64url(hash('sha256', $verifier, true)), 'code_challenge_method' => 'S256'])];
  } elseif ($do === 'now') {
    try { return dbx_backup($db, $u['id'], true, 20); } catch (Throwable $e) { fail(502, $e->getMessage()); }
  } elseif ($do === 'list' || $do === 'restore') {
    if (!$c || empty($c['refresh'])) fail(400, 'Dropbox is not connected');
    try {
      $tok = dbx_token($db, $u['id'], $c);
      if ($do === 'list') {
        $list = array_map(fn($e) => ['name' => $e['name'], 'size' => $e['size'] ?? 0], dbx_list($tok, '/Backups'));
        usort($list, fn($a, $b) => strcmp($b['name'], $a['name']));
        return ['backups' => $list];
      }
      $name = (string)($in['name'] ?? '');
      if (!preg_match('/^daybook-\d{4}-\d{2}-\d{2}\.json\.gz$/', $name)) fail(400, 'Bad name');
      $tmp = backup_dir($u['id']) . '/restore.part';
      if (!dbx_download($tok, '/Backups/' . $name, $tmp)) fail(404, 'That backup isn’t in Dropbox');
      $json = gzdecode((string)file_get_contents($tmp)); @unlink($tmp);
      $data = $json === false ? null : json_decode($json);
      if (!$data || !isset($data->records)) fail(500, 'That backup file is damaged');
      // put back attachment files the server no longer has
      $want = [];
      foreach ($data->records as $r) if (($r->type ?? '') === 'attachment' && empty($r->deleted) && preg_match('/^[a-zA-Z0-9-]{8,64}$/', (string)$r->id) && !is_file(files_dir() . '/' . $r->id)) $want[$r->id] = 1;
      $got = 0;
      if ($want) {
        $t0 = time();
        foreach (dbx_list($tok, '/Attachments') as $e) {
          $id = substr($e['name'], 0, 36);
          if (!isset($want[$id]) || time() - $t0 > 60) continue;
          if (dbx_download($tok, $e['path_lower'], files_dir() . '/' . $id . '.part')) { rename(files_dir() . '/' . $id . '.part', files_dir() . '/' . $id); $got++; unset($want[$id]); }
        }
      }
      header('Content-Type: application/json; charset=utf-8');
      echo '{"filesRestored":' . $got . ',"filesMissing":' . count($want) . ',"backup":' . $json . '}';
      exit;
    } catch (RuntimeException $e) { fail(502, $e->getMessage()); }
  } elseif ($do === 'disconnect') {
    if ($c && !empty($c['refresh'])) { try { $tok = dbx_token($db, $u['id'], $c); dbx_rpc($tok, 'auth/token/revoke', null); } catch (Throwable $e) {} }
    dbx_put($db, $u['id'], null); $c = null;
  }
  return ['app' => (bool)$key, 'owner' => is_admin($db, $u), 'redirect' => dbx_redirect(),
    'connected' => !empty($c['refresh']), 'account' => $c['account'] ?? '', 'last' => $c['last'] ?? null, 'lastName' => $c['lastName'] ?? null,
    'pending' => $c['pending'] ?? 0, 'error' => $c['error'] ?? ''];
}
