<?php
// Sends due reminders, turns emails into to-dos (mailin.php) and makes the daily backups (backup.php, dropbox.php). Run every minute by the host's cron:
//   php /path/to/todo/api/cron.php
// or over the web: cron.php?key=<the cron_key setting>  (made on first run, see Settings on the server).
declare(strict_types=1);
require __DIR__ . '/lib.php';
require __DIR__ . '/daybook.php';
require __DIR__ . '/webpush.php';
require __DIR__ . '/backup.php';
require __DIR__ . '/mailin.php';
require __DIR__ . '/dropbox.php';

$cfg = require __DIR__ . '/config.php';
$db = connect($cfg);
if (PHP_SAPI !== 'cli') {
  $key = setting($db, 'cron_key');
  if (!$key || !hash_equals($key, (string)($_GET['key'] ?? ''))) { http_response_code(403); exit('Forbidden'); }
}
$n = send_due_reminders($db, true);
try { mailin_poll($db); } catch (Throwable $e) { error_log('daybook mailin: ' . $e->getMessage()); }
try { run_weekly_backups($db); } catch (Throwable $e) { error_log('daybook backup: ' . $e->getMessage()); }
try { run_dropbox_backups($db); } catch (Throwable $e) { error_log('daybook dropbox: ' . $e->getMessage()); }
if (PHP_SAPI !== 'cli') { header('Content-Type: application/json'); echo json_encode(['sent' => $n]); }
