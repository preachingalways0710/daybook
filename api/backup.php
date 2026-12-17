<?php
// Daily backups. Once a day (from cron.php) the server writes, for each
// person, a gzipped copy of every record they own, in the same format as the
// app's Settings › Export backup, so Settings › Import restores it.
// Files live in <files dir>/backups/<user id>/daybook-YYYY-MM-DD.json.gz
// (outside the web root, or behind "Require all denied"). The last 14 are kept.
// dropbox.php also copies them to Dropbox when the person has connected it.
//
//   GET  backups                 this person's backups (newest first)
//   GET  backup &name=<file>     download one (plain JSON)
//   POST backup_now              make one now

const BACKUP_KEEP = 14;
const BACKUP_EVERY = 86400;

function backup_dir(string $userId): string {
  if (!preg_match('/^[a-f0-9-]{36}$/', $userId)) fail(400, 'Bad user');
  $d = files_dir() . '/backups/' . $userId;
  if (!is_dir($d)) @mkdir($d, 0750, true);
  return $d;
}

function backup_user(PDO $db, string $userId): array {
  $dir = backup_dir($userId);
  $name = 'daybook-' . gmdate('Y-m-d') . '.json.gz';
  $tmp = $dir . '/' . $name . '.part';
  $gz = gzopen($tmp, 'wb6');
  gzwrite($gz, '{"app":"daybook","version":1,"exportedAt":"' . gmdate('c') . '","fromServer":true,"records":[');
  $st = $db->prepare('SELECT data FROM #__records WHERE owner_id = ? ORDER BY seq');
  $st->execute([$userId]);
  $n = 0;
  while ($row = $st->fetch()) { gzwrite($gz, ($n++ ? ',' : '') . $row['data']); }
  gzwrite($gz, ']}');
  gzclose($gz);
  rename($tmp, $dir . '/' . $name);
  $files = glob($dir . '/daybook-*.json.gz') ?: [];
  rsort($files);
  foreach (array_slice($files, BACKUP_KEEP) as $old) @unlink($old);
  return ['name' => $name, 'records' => $n];
}

// Called every minute by cron.php: does the daily run when it is due.
function run_weekly_backups(PDO $db): int {
  $last = (int)(setting($db, 'backup_last') ?? 0);
  if (time() - $last < BACKUP_EVERY) return 0;
  $db->prepare('REPLACE INTO #__settings (name, value) VALUES (?, ?)')->execute(['backup_last', (string)time()]);
  $n = 0;
  foreach ($db->query('SELECT id FROM ' . $db->prefix . 'users')->fetchAll() as $u) {
    try { backup_user($db, $u['id']); $n++; } catch (Throwable $e) { error_log('daybook backup: ' . $e->getMessage()); }
  }
  return $n;
}

function backup_list(PDO $db, array $u): array {
  $out = [];
  $files = glob(backup_dir($u['id']) . '/daybook-*.json.gz') ?: [];
  rsort($files);
  foreach ($files as $f) $out[] = ['name' => basename($f), 'size' => filesize($f), 'at' => filemtime($f)];
  $last = (int)(setting($db, 'backup_last') ?? 0);
  return ['backups' => $out, 'next' => $last ? $last + BACKUP_EVERY : null];
}

function backup_get(PDO $db, array $u, string $name): never {
  if (!preg_match('/^daybook-\d{4}-\d{2}-\d{2}\.json\.gz$/', $name)) fail(400, 'Bad name');
  $path = backup_dir($u['id']) . '/' . $name;
  if (!is_file($path)) fail(404, 'No such backup');
  header('Content-Type: application/json; charset=utf-8');
  header('Cache-Control: no-store');
  header('Content-Disposition: attachment; filename="' . str_replace('.gz', '', $name) . '"');
  readgzfile($path);
  exit;
}
