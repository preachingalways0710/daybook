<?php
// One-time setup: type the database details here (never in a chat).
// It tests the connection, creates the tables and saves config.php next to
// this file. Once config.php exists, this page does nothing.
declare(strict_types=1);
require __DIR__ . '/lib.php';
header('Cache-Control: no-store');
$cfgFile = __DIR__ . '/config.php';
$msg = ''; $done = is_file($cfgFile);

if (!$done && $_SERVER['REQUEST_METHOD'] === 'POST') {
  $cfg = [
    'host' => trim($_POST['host'] ?? 'localhost') ?: 'localhost',
    'name' => trim($_POST['name'] ?? ''),
    'user' => trim($_POST['user'] ?? ''),
    'pass' => (string)($_POST['pass'] ?? ''),
    'prefix' => 'daybook_',
  ];
  try {
    connect($cfg);   // tests the login and creates the tables
    $php = "<?php\n// Daybook database settings, written by setup.php. Keep private.\nreturn " . var_export($cfg, true) . ";\n";
    if (file_put_contents($cfgFile, $php, LOCK_EX) === false) throw new Exception('Could not save config.php (folder not writable).');
    @chmod($cfgFile, 0600);
    $done = true; $msg = 'All set. Daybook sync is ready.';
  } catch (Throwable $e) {
    $msg = 'Could not connect: ' . htmlspecialchars($e->getMessage());
  }
}
?><!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Daybook sync setup</title>
<style>body{font:16px -apple-system,system-ui,sans-serif;max-width:420px;margin:40px auto;padding:0 16px;color:#222}
label{display:block;margin:12px 0 4px;font-weight:600}input{width:100%;box-sizing:border-box;padding:10px;border:1px solid #ccc;border-radius:8px;font:inherit}
button{margin-top:18px;padding:10px 18px;border:0;border-radius:8px;background:#2f6fe4;color:#fff;font:inherit}.msg{padding:10px;border-radius:8px;background:#f3f5f8}</style></head>
<body><h1>Daybook sync setup</h1>
<?php if ($msg): ?><p class="msg"><?= $msg ?></p><?php endif; ?>
<?php if ($done): ?>
  <p>Setup is finished. You can close this page and go back to Daybook › Settings › Sync to sign in.</p>
<?php else: ?>
  <p>Enter the database you made in hPanel › Databases. These details stay on this server.</p>
  <form method="post" autocomplete="off">
    <label>Database name</label><input name="name" placeholder="u123456_daybook" required>
    <label>Database user</label><input name="user" placeholder="u123456_daybook" required>
    <label>Password</label><input name="pass" type="password" required>
    <label>Host</label><input name="host" value="localhost">
    <button>Save and set up</button>
  </form>
<?php endif; ?>
</body></html>
