<?php
// Dropbox sends people back here after they allow Daybook (see dropbox.php).
// Swaps the one-time code for a refresh token, then says "connected".
declare(strict_types=1);
require __DIR__ . '/lib.php';
require __DIR__ . '/dropbox.php';
header('Content-Type: text/html; charset=utf-8');
header('Cache-Control: no-store');

function page(string $title, string $msg): never {
  echo '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>Daybook</title>'
    . '<body style="font:17px -apple-system,system-ui,sans-serif;max-width:30em;margin:15vh auto;padding:0 1em;text-align:center;color:#222">'
    . '<h1 style="font-size:1.4em">' . htmlspecialchars($title) . '</h1><p>' . htmlspecialchars($msg) . '</p>'
    . '<p><a href="https://preachingalways0710.github.io/daybook/#/settings" style="color:#1a73e8">Back to Daybook</a></p>'
    . '<script>try{window.opener&&window.opener.postMessage("daybook-dropbox","*")}catch(e){}</script>';
  exit;
}

$cfg = require __DIR__ . '/config.php';
$db = connect($cfg);
$state = (string)($_GET['state'] ?? '');
if (!preg_match('/^[a-f0-9]{32}$/', $state)) page('Something went wrong', 'That link is not from Daybook.');
$row = setting($db, 'dbxstate:' . $state);
$db->prepare('DELETE FROM #__settings WHERE name = ?')->execute(['dbxstate:' . $state]);
$st = $row ? json_decode($row, true) : null;
if (!$st || $st['at'] < time() - 3600) page('That took too long', 'Go back to Daybook and tap Connect Dropbox again.');
if (!empty($_GET['error'])) page('Dropbox not connected', 'You didn’t allow Daybook in Dropbox. You can try again from Settings.');

$key = setting($db, 'dropbox_app');
[$code, $res] = dbx_http('https://api.dropboxapi.com/oauth2/token', ['Content-Type: application/x-www-form-urlencoded'], http_build_query([
  'grant_type' => 'authorization_code', 'code' => (string)($_GET['code'] ?? ''), 'client_id' => $key,
  'code_verifier' => $st['verifier'], 'redirect_uri' => dbx_redirect()]));
$j = json_decode($res, true);
if ($code !== 200 || empty($j['refresh_token'])) page('Dropbox not connected', 'Dropbox said: ' . ($j['error_description'] ?? $j['error'] ?? 'error ' . $code));

$c = ['refresh' => $j['refresh_token'], 'access' => $j['access_token'], 'exp' => time() + (int)($j['expires_in'] ?? 14400), 'account' => ''];
try { $acct = dbx_rpc($c['access'], 'users/get_current_account', null); $c['account'] = (string)($acct['email'] ?? ''); } catch (Throwable $e) {}
dbx_put($db, $st['uid'], $c);
try { dbx_backup($db, $st['uid'], true, 5); $msg = 'Your first backup is in Dropbox › Apps › Daybook. From now on Daybook backs up every night.'; }
catch (Throwable $e) { $msg = 'Connected, but the first backup didn’t work yet (' . $e->getMessage() . '). Daybook will try again tonight.'; }
page('Dropbox connected', $msg);
