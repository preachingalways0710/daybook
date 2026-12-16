<?php
// Sign-in for the Claude connector: a small OAuth 2.1 server (authorization
// code + PKCE S256, dynamic client registration, refresh tokens).
// todo/.htaccess routes here:
//   /.well-known/oauth-protected-resource    ?r=prm
//   /.well-known/oauth-authorization-server  ?r=meta
//   /oauth/register | /oauth/authorize | /oauth/token
// Access tokens are ordinary Daybook session tokens labelled "<client name> (connector)",
// listed (and revocable) in Daybook Settings > Connect an assistant.
declare(strict_types=1);
require __DIR__ . '/lib.php';

const BASE = 'https://todo.brazilministry.com';
const CODE_TTL = 300;

header('Cache-Control: no-store');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Headers: Authorization, Content-Type, MCP-Protocol-Version');
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') { http_response_code(204); exit; }

$r = (string)($_GET['r'] ?? '');
if ($r === 'prm') json_out(['resource' => BASE . '/mcp', 'authorization_servers' => [BASE], 'bearer_methods_supported' => ['header'], 'resource_name' => 'Daybook']);
if ($r === 'meta') json_out([
  'issuer' => BASE,
  'authorization_endpoint' => BASE . '/oauth/authorize',
  'token_endpoint' => BASE . '/oauth/token',
  'registration_endpoint' => BASE . '/oauth/register',
  'response_types_supported' => ['code'],
  'grant_types_supported' => ['authorization_code', 'refresh_token'],
  'code_challenge_methods_supported' => ['S256'],
  'token_endpoint_auth_methods_supported' => ['none', 'client_secret_post', 'client_secret_basic'],
  'scopes_supported' => ['daybook', 'offline_access'],
]);

$cfg = require __DIR__ . '/config.php';
$db = connect($cfg);

if ($r === 'register') register($db);
if ($r === 'authorize') authorize($db);
if ($r === 'token') token($db);
http_response_code(404); json_out(['error' => 'not_found']);

function json_out(array $d, int $code = 200): never {
  http_response_code($code);
  header('Content-Type: application/json; charset=utf-8');
  echo json_encode($d, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE); exit;
}
function oerr(string $err, string $desc, int $code = 400): never { json_out(['error' => $err, 'error_description' => $desc], $code); }
function b64url(string $b): string { return rtrim(strtr(base64_encode($b), '+/', '-_'), '='); }

// Redirect targets must be https (or a localhost loopback for desktop apps).
function uri_ok(string $u): bool {
  $p = parse_url($u);
  if (!$p || empty($p['scheme']) || empty($p['host']) || isset($p['fragment'])) return false;
  return $p['scheme'] === 'https' || ($p['scheme'] === 'http' && in_array($p['host'], ['localhost', '127.0.0.1'], true));
}

function register(PDO $db): never {
  if ($_SERVER['REQUEST_METHOD'] !== 'POST') oerr('invalid_request', 'POST only', 405);
  $in = json_decode(file_get_contents('php://input') ?: '', true) ?: [];
  $uris = array_values(array_filter((array)($in['redirect_uris'] ?? []), 'is_string'));
  if (!$uris || count($uris) > 10) oerr('invalid_redirect_uri', 'Give one or more redirect_uris');
  foreach ($uris as $u) if (!uri_ok($u)) oerr('invalid_redirect_uri', "Not allowed: $u");
  $name = mb_substr(trim((string)($in['client_name'] ?? '')) ?: 'Assistant', 0, 100);
  $id = bin2hex(random_bytes(16));
  $db->prepare('INSERT INTO #__oauth_clients (client_id, name, redirect_uris) VALUES (?, ?, ?)')->execute([$id, $name, json_encode($uris, JSON_UNESCAPED_SLASHES)]);
  json_out(['client_id' => $id, 'client_name' => $name, 'redirect_uris' => $uris, 'grant_types' => ['authorization_code', 'refresh_token'],
            'response_types' => ['code'], 'token_endpoint_auth_method' => 'none', 'client_id_issued_at' => time()], 201);
}

function client(PDO $db, string $id): ?array {
  $c = one($db, 'SELECT client_id, name, redirect_uris FROM #__oauth_clients WHERE client_id = ?', [$id]);
  if ($c) $c['uris'] = json_decode($c['redirect_uris'], true) ?: [];
  return $c ?: null;
}

function authorize(PDO $db): never {
  $p = $_SERVER['REQUEST_METHOD'] === 'POST' ? $_POST : $_GET;
  $c = client($db, (string)($p['client_id'] ?? ''));
  $redirect = (string)($p['redirect_uri'] ?? '');
  // Never redirect to an address the client did not register.
  if (!$c || !in_array($redirect, $c['uris'], true)) page('This sign-in link is not valid. Remove the Daybook connector and add it again.');
  $state = (string)($p['state'] ?? '');
  $back = function (array $q) use ($redirect, $state): never {
    if ($state !== '') $q['state'] = $state;
    header('Location: ' . $redirect . (str_contains($redirect, '?') ? '&' : '?') . http_build_query($q)); exit;
  };
  if (($p['response_type'] ?? '') !== 'code') $back(['error' => 'unsupported_response_type']);
  $challenge = (string)($p['code_challenge'] ?? '');
  if (($p['code_challenge_method'] ?? '') !== 'S256' || !preg_match('/^[A-Za-z0-9_-]{43,128}$/', $challenge)) $back(['error' => 'invalid_request', 'error_description' => 'PKCE S256 required']);

  $err = '';
  if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    if (($p['decision'] ?? '') === 'deny') $back(['error' => 'access_denied']);
    $u = one($db, 'SELECT id, email, pass_hash FROM #__users WHERE email = ?', [clean_email($p['email'] ?? '')]);
    if ($u && password_verify((string)($p['password'] ?? ''), $u['pass_hash'])) {
      $code = bin2hex(random_bytes(32));
      $db->prepare('INSERT INTO #__oauth_codes (code_hash, client_id, user_id, redirect_uri, challenge, expires_at) VALUES (?, ?, ?, ?, ?, DATE_ADD(NOW(), INTERVAL ' . CODE_TTL . ' SECOND))')
         ->execute([hash('sha256', $code), $c['client_id'], $u['id'], $redirect, $challenge]);
      $back(['code' => $code]);
    }
    usleep(600000);
    $err = 'Wrong email or password.';
  }
  $h = fn($s) => htmlspecialchars((string)$s, ENT_QUOTES);
  $hidden = '';
  foreach (['client_id', 'redirect_uri', 'state', 'response_type', 'code_challenge', 'code_challenge_method', 'scope', 'resource'] as $k)
    if (isset($p[$k])) $hidden .= '<input type="hidden" name="' . $k . '" value="' . $h($p[$k]) . '">';
  $host = parse_url($redirect, PHP_URL_HOST);
  page('', '<p><b>' . $h($c['name']) . '</b> (' . $h($host) . ') wants to read and change your Daybook to-dos and notes.</p>'
    . ($err ? '<p class="err">' . $h($err) . '</p>' : '')
    . '<form method="post">' . $hidden
    . '<label>Email<input type="email" name="email" autocomplete="username" required value="' . $h($p['email'] ?? '') . '"></label>'
    . '<label>Daybook password<input type="password" name="password" autocomplete="current-password" required></label>'
    . '<button name="decision" value="allow">Allow</button></form>'
    . '<form method="post">' . $hidden . '<button class="ghost" name="decision" value="deny" formnovalidate>Cancel</button></form>'
    . '<p class="small">You can disconnect it any time in Daybook › Settings › Connect an assistant.</p>');
}

function page(string $error, string $body = ''): never {
  header('Content-Type: text/html; charset=utf-8');
  header('X-Frame-Options: DENY');
  header("Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; form-action 'self' https: http://localhost:* http://127.0.0.1:*; frame-ancestors 'none'");
  if ($error) { http_response_code(400); $body = '<p class="err">' . htmlspecialchars($error) . '</p>'; }
  echo '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Connect to Daybook</title><style>
body{font:16px/1.5 -apple-system,system-ui,sans-serif;background:#f5f6f8;color:#1d1f23;margin:0;display:flex;justify-content:center;padding:48px 16px}
main{background:#fff;border-radius:14px;box-shadow:0 2px 12px rgba(0,0,0,.08);padding:28px;max-width:380px;width:100%}
h1{font-size:20px;margin:0 0 12px}label{display:block;margin:12px 0;font-size:14px;color:#555}
input[type=email],input[type=password]{display:block;width:100%;box-sizing:border-box;margin-top:4px;padding:10px;border:1px solid #d6d8dc;border-radius:8px;font-size:16px}
button{width:100%;padding:11px;border:0;border-radius:8px;background:#2f6fe4;color:#fff;font-size:16px;margin-top:8px;cursor:pointer}
button.ghost{background:none;color:#555}.err{color:#c0392b}.small{font-size:13px;color:#777}</style></head><body><main><h1>Connect to Daybook</h1>' . $body . '</main></body></html>';
  exit;
}

function token(PDO $db): never {
  if ($_SERVER['REQUEST_METHOD'] !== 'POST') oerr('invalid_request', 'POST only', 405);
  $p = $_POST ?: (json_decode(file_get_contents('php://input') ?: '', true) ?: []);
  $cid = (string)($p['client_id'] ?? '');
  if ($cid === '' && preg_match('/^Basic\s+(.+)$/i', (string)($_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? ''), $m)) $cid = urldecode(explode(':', (string)base64_decode($m[1]))[0]);
  $c = client($db, $cid);
  if (!$c) oerr('invalid_client', 'Unknown client', 401);
  $grant = (string)($p['grant_type'] ?? '');

  if ($grant === 'authorization_code') {
    $ch = hash('sha256', (string)($p['code'] ?? ''));
    $row = one($db, 'SELECT * FROM #__oauth_codes WHERE code_hash = ? AND expires_at > NOW()', [$ch]);
    $db->prepare('DELETE FROM #__oauth_codes WHERE code_hash = ? OR expires_at < NOW()')->execute([$ch]);   // one use only
    if (!$row || $row['client_id'] !== $cid || $row['redirect_uri'] !== (string)($p['redirect_uri'] ?? $row['redirect_uri'])) oerr('invalid_grant', 'Code is wrong or expired');
    if (!hash_equals($row['challenge'], b64url(hash('sha256', (string)($p['code_verifier'] ?? ''), true)))) oerr('invalid_grant', 'PKCE check failed');
    issue($db, $c, $row['user_id']);
  }
  if ($grant === 'refresh_token') {
    $rh = hash('sha256', (string)($p['refresh_token'] ?? ''));
    $row = one($db, 'SELECT * FROM #__oauth_refresh WHERE token_hash = ? AND client_id = ?', [$rh, $cid]);
    if (!$row) oerr('invalid_grant', 'Refresh token is not valid');
    $db->prepare('DELETE FROM #__oauth_refresh WHERE token_hash = ?')->execute([$rh]);
    $db->prepare('DELETE FROM #__sessions WHERE token_hash = ?')->execute([$row['session_hash']]);
    issue($db, $c, $row['user_id']);
  }
  oerr('unsupported_grant_type', 'Use authorization_code or refresh_token');
}

// Access token = a Daybook session. It does not expire on its own; revoke it in Settings.
function issue(PDO $db, array $c, string $userId): never {
  $access = new_session($db, $userId, mb_substr($c['name'], 0, 80) . ' (connector)');
  $refresh = bin2hex(random_bytes(32));
  $db->prepare('INSERT INTO #__oauth_refresh (token_hash, client_id, user_id, session_hash) VALUES (?, ?, ?, ?)')
     ->execute([hash('sha256', $refresh), $c['client_id'], $userId, hash('sha256', $access)]);
  json_out(['access_token' => $access, 'token_type' => 'Bearer', 'refresh_token' => $refresh, 'scope' => 'daybook']);
}
