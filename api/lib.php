<?php
// Daybook sync API internals. See index.php for the endpoint list.
declare(strict_types=1);

const TYPES = ['task', 'time', 'project', 'area', 'heading', 'tag', 'lock', 'note', 'folder', 'comment', 'activity', 'attachment', 'feed', 'goal', 'entry', 'prayerlist', 'prayer'];
const ALLOWED_ORIGINS = [
  'https://todo.brazilministry.com',
  'https://preachingalways0710.github.io',
  'http://localhost:8000',
];
// ProBiblia may call the prayer_* actions only (prayers.php). Its Mac app serves itself on a changing local port.
const PRAYER_ORIGINS = '~^(https://estudo\.meuibbv\.com|http://127\.0\.0\.1:\d{2,5})$~D';
const MAX_BATCH = 500;
const MAX_RECORD_BYTES = 1000000;

function cors(): void {
  $o = $_SERVER['HTTP_ORIGIN'] ?? '';
  $prayers = str_starts_with((string)($_GET['a'] ?? ''), 'prayer_') && preg_match(PRAYER_ORIGINS, $o);
  if ($prayers || in_array($o, ALLOWED_ORIGINS, true)) {
    header("Access-Control-Allow-Origin: $o");
    header('Vary: Origin');
    header('Access-Control-Allow-Headers: Authorization, Content-Type');
    header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
    header('Access-Control-Max-Age: 86400');
  }
  header('Content-Type: application/json; charset=utf-8');
  header('Cache-Control: no-store');
}

function out($data): never { echo json_encode($data, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE); exit; }
function fail(int $code, string $msg): never { http_response_code($code); out(['error' => $msg]); }

// PDO that writes the table prefix (config 'prefix', e.g. "daybook_") where SQL says #__
class DB extends PDO {
  public string $prefix = '';
  public function prepare(string $q, array $o = []): PDOStatement|false { return parent::prepare(str_replace('#__', $this->prefix, $q), $o); }
  public function exec(string $q): int|false { return parent::exec(str_replace('#__', $this->prefix, $q)); }
}

function connect(array $cfg): DB {
  $dsn = "mysql:host={$cfg['host']};dbname={$cfg['name']};charset=utf8mb4";
  $db = new DB($dsn, $cfg['user'], $cfg['pass'], [
    PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
    PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    PDO::ATTR_EMULATE_PREPARES => false,
  ]);
  $db->prefix = preg_replace('/[^A-Za-z0-9_]/', '', $cfg['prefix'] ?? '');
  ensure_schema($db);
  return $db;
}

// Create the tables the first time (cheap check on every request). schema.sql
// only uses IF NOT EXISTS / INSERT IGNORE, so re-running it adds new tables.
function ensure_schema(DB $db): void {
  try { $db->prepare('SELECT 1 FROM #__handoffs LIMIT 1')->execute(); }
  catch (PDOException $e) {
    $sql = preg_replace('/^--.*$/m', '', file_get_contents(__DIR__ . '/schema.sql'));
    foreach (array_filter(array_map('trim', explode(';', $sql))) as $q) $db->exec($q);
  }
  backfill_handoffs($db);
}

function uuid4(): string {
  $b = random_bytes(16);
  $b[6] = chr((ord($b[6]) & 0x0f) | 0x40); $b[8] = chr((ord($b[8]) & 0x3f) | 0x80);
  return vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($b), 4));
}

function one(PDO $db, string $sql, array $args = []) {
  $st = $db->prepare($sql); $st->execute($args); return $st->fetch();
}

// ---------- accounts ----------
function clean_email($e): string { return strtolower(trim((string)$e)); }

function new_session(PDO $db, string $userId, string $label = ''): string {
  $token = bin2hex(random_bytes(32));
  $db->prepare('INSERT INTO #__sessions (token_hash, user_id, label) VALUES (?, ?, ?)')
     ->execute([hash('sha256', $token), $userId, substr($label, 0, 100) ?: null]);
  return $token;
}

function signup(PDO $db, array $in): array {
  $email = clean_email($in['email'] ?? '');
  $pass = (string)($in['password'] ?? '');
  if (!filter_var($email, FILTER_VALIDATE_EMAIL)) fail(400, 'Enter a valid email');
  if (strlen($pass) < 8) fail(400, 'Use a password of 8 or more characters');
  // Only the first account (the owner) or someone invited to a project may join.
  $anyUser = one($db, 'SELECT 1 FROM #__users LIMIT 1');
  $invited = one($db, 'SELECT 1 FROM #__project_members WHERE email = ? LIMIT 1', [$email])
    || invite_project($db, (string)($in['invite'] ?? ''))
    || one($db, 'SELECT 1 FROM #__allowed WHERE email = ?', [$email])
    || setting($db, 'open_signup') === '1';
  if ($anyUser && !$invited) fail(403, 'Sign-up is closed right now. Ask the person who invited you to send an invite link.');
  if (one($db, 'SELECT 1 FROM #__users WHERE email = ?', [$email])) fail(409, 'That email already has an account. Sign in instead.');
  // Basic brake on mass sign-ups: at most 10 new accounts an hour.
  if ((int)one($db, 'SELECT COUNT(*) n FROM #__users WHERE created_at > NOW() - INTERVAL 1 HOUR')['n'] >= 10) fail(429, 'Too many new accounts right now. Try again in an hour.');
  $id = uuid4();
  $db->prepare('INSERT INTO #__users (id, email, pass_hash) VALUES (?, ?, ?)')
     ->execute([$id, $email, password_hash($pass, PASSWORD_DEFAULT)]);
  return ['token' => new_session($db, $id, (string)($in['label'] ?? '')), 'user' => ['id' => $id, 'email' => $email]];
}

function login(PDO $db, array $in): array {
  $email = clean_email($in['email'] ?? '');
  $u = one($db, 'SELECT id, email, pass_hash FROM #__users WHERE email = ?', [$email]);
  if (!$u || !password_verify((string)($in['password'] ?? ''), $u['pass_hash'])) {
    usleep(600000);   // slow down guessing
    fail(401, 'Wrong email or password');
  }
  return ['token' => new_session($db, $u['id'], (string)($in['label'] ?? '')), 'user' => ['id' => $u['id'], 'email' => $u['email']]];
}

function bearer(): string {
  $h = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '';
  if (!$h && function_exists('getallheaders')) { foreach (getallheaders() as $k => $v) if (strtolower($k) === 'authorization') $h = $v; }
  return preg_match('/^Bearer\s+([a-f0-9]{64})$/i', trim($h), $m) ? strtolower($m[1]) : '';
}

// The signed-in user for a token, or null. Tokens come from sign-in, from
// "Connect an assistant" in Settings, or from the Claude connector's OAuth.
function token_user(PDO $db, string $token): ?array {
  if ($token === '') return null;
  $th = hash('sha256', $token);
  $u = one($db, 'SELECT u.id, u.email, s.token_hash, s.label FROM #__sessions s JOIN #__users u ON u.id = s.user_id WHERE s.token_hash = ?', [$th]);
  if (!$u) return null;
  $db->prepare('UPDATE #__sessions SET last_used = NOW() WHERE token_hash = ?')->execute([$th]);
  // The Reminders Shortcut cleans up its own keys: once one is in use, the others that were never used,
  // or not for 3 days, stop working. (iPhone and Mac may briefly hold different keys, so in-use ones stay.)
  if ($u['label'] === REMINDERS_KEY) $db->prepare('DELETE FROM #__sessions WHERE user_id = ? AND label = ? AND token_hash <> ? AND (last_used IS NULL OR last_used < NOW() - INTERVAL 3 DAY)')->execute([$u['id'], REMINDERS_KEY, $th]);
  unset($u['label']);
  return $u;
}

function auth(PDO $db): array {
  $t = bearer();
  if ($t === '') fail(401, 'Please sign in');
  return token_user($db, $t) ?? fail(401, 'Signed out. Please sign in again.');
}

// ---------- assistant tokens (Settings > Connect an assistant) ----------
// Every token is a row in sessions; `label` says what it is for. Assistant
// tokens end in "(token)", Claude connector ones in "(connector)".
function token_list(PDO $db, array $u): array {
  prayer_tables($db);
  $st = $db->prepare('SELECT token_hash, label, created_at, last_used FROM #__sessions WHERE user_id = ?
    UNION ALL SELECT token_hash, label, created_at, last_used FROM #__prayer_sessions WHERE user_id = ? ORDER BY created_at DESC');
  $st->execute([$u['id'], $u['id']]);
  $out = [];
  foreach ($st->fetchAll() as $r) $out[] = ['id' => substr($r['token_hash'], 0, 12), 'label' => $r['label'] ?: 'Daybook app', 'created' => $r['created_at'], 'lastUsed' => $r['last_used'], 'current' => $r['token_hash'] === $u['token_hash']];
  return ['tokens' => $out];
}

const REMINDERS_KEY = 'Reminders Shortcut (token)';
function token_new(PDO $db, array $u, string $name): array {
  $name = trim(preg_replace('/\s+/', ' ', $name)) ?: 'Assistant';
  // A new Reminders key replaces earlier ones that were never used; one in use stays until the new one is used.
  if ($name . ' (token)' === REMINDERS_KEY) $db->prepare('DELETE FROM #__sessions WHERE user_id = ? AND label = ? AND last_used IS NULL')->execute([$u['id'], REMINDERS_KEY]);
  return ['token' => new_session($db, $u['id'], mb_substr($name, 0, 80) . ' (token)')];
}

function token_revoke(PDO $db, array $u, string $id): array {
  if (!preg_match('/^[a-f0-9]{12}$/', $id)) fail(400, 'Unknown token');
  $db->prepare('DELETE FROM #__sessions WHERE user_id = ? AND token_hash LIKE ?')->execute([$u['id'], $id . '%']);
  prayer_tables($db);
  $db->prepare('DELETE FROM #__prayer_sessions WHERE user_id = ? AND token_hash LIKE ?')->execute([$u['id'], $id . '%']);
  $db->prepare('DELETE FROM #__oauth_refresh WHERE user_id = ? AND session_hash LIKE ?')->execute([$u['id'], $id . '%']);
  return ['ok' => true];
}

// ---------- access rules ----------
// A record's scope is the project it belongs to (projects, their to-dos and headings).
// Records with no scope are private to their owner.
function scope_of(object $r): ?string {
  $t = $r->type ?? '';
  if ($t === 'project') return (string)$r->id;
  if (in_array($t, ['task', 'time', 'heading', 'comment', 'activity', 'attachment'], true)) return isset($r->projectId) && $r->projectId !== '' ? (string)$r->projectId : null;
  return null;
}

function can_access(PDO $db, array $u, ?string $scope): bool {
  if ($scope === null) return false;
  if (one($db, "SELECT 1 FROM #__records WHERE id = ? AND type = 'project' AND owner_id = ?", [$scope, $u['id']])) return true;
  return (bool)one($db, 'SELECT 1 FROM #__project_members WHERE project_id = ? AND email = ?', [$scope, $u['email']]);
}

// May a record point at this project? Yes if it is not uploaded yet, or the user can access it.
function scope_ok(PDO $db, array $u, ?string $scope): bool {
  if ($scope === null) return true;
  if (!one($db, 'SELECT 1 FROM #__records WHERE id = ?', [$scope])) return true;
  return can_access($db, $u, $scope);
}

function is_owner(PDO $db, array $u, string $project): bool {
  return (bool)one($db, "SELECT 1 FROM #__records WHERE id = ? AND type = 'project' AND owner_id = ?", [$project, $u['id']]);
}

// ---------- merge ----------
// Field-level last-writer-wins: for each field, the newer clock wins; ties
// go to the higher deviceId. Same rule as mergeOne() in js/store.js.
function merge_record(object $cur, object $in): object {
  $m = clone $cur;
  $m->clock = isset($cur->clock) && is_object($cur->clock) ? clone $cur->clock : new stdClass();
  $inDev = (string)($in->deviceId ?? ''); $curDev = (string)($cur->deviceId ?? '');
  foreach ((array)($in->clock ?? []) as $k => $rt) {
    if (!is_int($rt) && !is_float($rt)) continue;
    $lt = $m->clock->{$k} ?? 0;
    if ($rt > $lt || ($rt == $lt && strcmp($inDev, $curDev) > 0)) {
      $m->{$k} = property_exists($in, $k) ? $in->{$k} : null;
      $m->clock->{$k} = $rt;
    }
  }
  $m->updatedAt = max((int)($cur->updatedAt ?? 0), (int)($in->updatedAt ?? 0));
  return $m;
}

function enc(object $r): string { return json_encode($r, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE); }

// A handoff shares the task content and the fields needed to schedule and finish it.
const HANDOFF_FIELDS = ['title','notes','checklist','when','deadline','status','completedAt'];
function handoff_view(object $task): object {
  $keys = array_flip(HANDOFF_FIELDS);
  $v = (object)array_intersect_key((array)$task, $keys);
  $v->clock = (object)array_intersect_key((array)($task->clock ?? []), $keys);
  $v->updatedAt = max([0, ...array_values((array)$v->clock)]);
  return $v;
}

function handoff_email(object $task): ?string {
  $email = $task->directTo ?? null;
  if (!$email && is_object($task->waitingOn ?? null)) $email = $task->waitingOn->email ?? null;
  if (!is_string($email) || trim($email) === '') return null;
  return clean_email($email);
}

// Older clients stored account-directed tasks as Waiting On email values. Keep those
// handoffs working after the handoff table is added or upgraded.
function backfill_handoffs(DB $db): void {
  if (setting($db, 'handoffs_email_waiters_migrated') === '1') return;
  $insert = $db->prepare('REPLACE INTO #__handoffs (task_id, recipient) VALUES (?, ?)');
  $users = [];
  $records = $db->prepare("SELECT id, data FROM #__records WHERE type = 'task'");
  $records->execute();
  foreach ($records->fetchAll() as $row) {
    $task = json_decode($row['data']);
    if (!is_object($task) || !empty($task->deleted)) continue;
    $email = handoff_email($task);
    if (!$email) continue;
    if (!array_key_exists($email, $users)) $users[$email] = one($db, 'SELECT id FROM #__users WHERE email = ?', [$email])['id'] ?? null;
    if ($users[$email]) $insert->execute([$row['id'], $users[$email]]);
  }
  $db->prepare('REPLACE INTO #__settings (name, value) VALUES (?, ?)')->execute(['handoffs_email_waiters_migrated', '1']);
}

function update_handoff(PDO $db, object $task): bool {
  if ($task->type !== 'task') return true;
  $email = handoff_email($task);
  if (!$email || !empty($task->deleted)) {
    $db->prepare('DELETE FROM #__handoffs WHERE task_id = ?')->execute([$task->id]);
    return true;
  }
  if (!empty($task->directTo) && $email !== clean_email($task->assignee ?? '')) return false;
  $user = one($db, 'SELECT id, email FROM #__users WHERE email = ?', [$email]);
  if (!$user || $user['email'] !== $email) return false;
  $db->prepare('REPLACE INTO #__handoffs (task_id, recipient) VALUES (?, ?)')->execute([$task->id, $user['id']]);
  return true;
}

// ---------- push / pull ----------
function push(PDO $db, array $u, $records): array {
  if (!is_array($records)) fail(400, 'records must be a list');
  if (count($records) > MAX_BATCH) fail(400, 'Send at most ' . MAX_BATCH . ' records at a time');
  $raw = json_decode(file_get_contents('php://input'), false);   // objects keep {} vs []
  return push_records($db, $u, $raw->records);
}

// Merge a list of record objects (from the app, the MCP server or a Shortcut).
function push_records(PDO $db, array $u, array $records): array {
  $changed = 0; $skipped = 0; $accepted = [];
  $db->beginTransaction();
  // One push at a time: the counter row lock keeps seq in commit order.
  $seq = (int)one($db, 'SELECT seq FROM #__counter WHERE id = 1 FOR UPDATE')['seq'];
  foreach ($records as $r) {
    if (!is_object($r) || !is_string($r->id ?? null) || strlen($r->id) > 64 || $r->id === ''
        || !in_array($r->type ?? '', TYPES, true) || strlen(enc($r)) > MAX_RECORD_BYTES) { $skipped++; continue; }
    unset($r->_dirty, $r->_received);
    $row = one($db, 'SELECT owner_id, scope, data FROM #__records WHERE id = ?', [$r->id]);
    if ($row) {
      $cur = json_decode($row['data'], false);
      $owner = $row['owner_id'] === $u['id'];
      if (!$owner && !can_access($db, $u, $row['scope'])) {
        if ($cur->type !== 'task' || !empty($cur->deleted) || handoff_email($cur) !== $u['email'] || !one($db, 'SELECT 1 FROM #__handoffs WHERE task_id = ? AND recipient = ?', [$cur->id, $u['id']])) { $skipped++; continue; }
        $r = handoff_view($r);
        $r->id = $cur->id;
      }
      unset($r->clock->_received, $r->clock->id, $r->clock->clock);
      $m = merge_record($cur, $r);
      $m->type = $cur->type;
      if (!$owner && handoff_email($m) !== handoff_email($cur)) { $skipped++; continue; }
      $scope = scope_of($m);
      if ($scope !== $row['scope'] && !scope_ok($db, $u, $scope)) { $skipped++; continue; }
      if (handoff_email($cur) || handoff_email($m)) {
        if (!update_handoff($db, $m)) { $skipped++; continue; }
      }
      $accepted[] = $r->id;
      $data = enc($m);
      if ($data === $row['data']) continue;
      $db->prepare('UPDATE #__records SET data = ?, scope = ?, seq = ? WHERE id = ?')->execute([$data, $scope, ++$seq, $r->id]);
      $changed++;
      if (function_exists('note_change')) note_change($u, $cur, $m);
    } else {
      if (!isset($r->clock) || !is_object($r->clock)) $r->clock = new stdClass();
      $scope = scope_of($r);
      if ($r->type !== 'project' && !scope_ok($db, $u, $scope)) { $skipped++; continue; }
      if (handoff_email($r) && !update_handoff($db, $r)) { $skipped++; continue; }
      $accepted[] = $r->id;
      $db->prepare('INSERT INTO #__records (id, owner_id, type, scope, seq, data) VALUES (?, ?, ?, ?, ?, ?)')
         ->execute([$r->id, $u['id'], $r->type, $scope, ++$seq, enc($r)]);
      $changed++;
      if (function_exists('note_change')) note_change($u, null, $r);
    }
  }
  $db->prepare('UPDATE #__counter SET seq = ? WHERE id = 1')->execute([$seq]);
  $db->commit();
  return ['accepted' => $accepted, 'changed' => $changed, 'skipped' => $skipped, 'seq' => $seq];
}

function pull(PDO $db, array $u, int $since): array {
  $st = $db->prepare(
    "SELECT data, seq FROM #__records
     WHERE seq > ? AND (owner_id = ?
       OR scope IN (SELECT id FROM (SELECT id FROM #__records WHERE type = 'project' AND owner_id = ?) own)
       OR scope IN (SELECT project_id FROM #__project_members WHERE email = ?))
     ORDER BY seq LIMIT 1000");
  $st->execute([$since, $u['id'], $u['id'], $u['email']]);
  $rows = $st->fetchAll();
  $last = $rows ? (int)end($rows)['seq'] : $since;
  // A complete snapshot on the last page also revokes old recipients on reconnect.
  $direct = [];
  if (count($rows) < 1000) {
    $q = $db->prepare('SELECT r.data, r.scope FROM #__handoffs h JOIN #__records r ON r.id = h.task_id WHERE h.recipient = ? AND r.owner_id <> ?');
    $q->execute([$u['id'], $u['id']]);
    foreach ($q as $row) {
      if (can_access($db, $u, $row['scope'])) continue;
      $t = json_decode($row['data']);
      if (handoff_email($t) !== $u['email'] || !empty($t->deleted)) continue;
      $direct[] = (object)(['id'=>$t->id, 'type'=>'task', 'assignee'=>$u['email'], '_received'=>true,
        'tagIds'=>[], 'order'=>0] + (array)handoff_view($t));
    }
  }
  // Raw JSON strings are spliced in so objects stay objects.
  $body = '{"direct":' . json_encode($direct) . ',"seq":' . $last . ',"more":' . (count($rows) === 1000 ? 'true' : 'false') . ',"records":[' . implode(',', array_column($rows, 'data')) . ']}';
  echo $body; exit;
}

// ---------- sharing ----------
function bump_project(PDO $db, string $project): void {
  $db->beginTransaction();
  $seq = (int)one($db, 'SELECT seq FROM #__counter WHERE id = 1 FOR UPDATE')['seq'];
  $ids = $db->prepare('SELECT id FROM #__records WHERE id = ? OR scope = ? ORDER BY id');
  $ids->execute([$project, $project]);
  $up = $db->prepare('UPDATE #__records SET seq = ? WHERE id = ?');
  foreach ($ids->fetchAll(PDO::FETCH_COLUMN) as $id) $up->execute([++$seq, $id]);
  $db->prepare('UPDATE #__counter SET seq = ? WHERE id = 1')->execute([$seq]);
  $db->commit();
}

function members(PDO $db, array $u, string $project): array {
  if (!is_owner($db, $u, $project) && !can_access($db, $u, $project)) return ['members' => []];
  $st = $db->prepare('SELECT email FROM #__project_members WHERE project_id = ? ORDER BY created_at');
  $st->execute([$project]);
  return ['members' => $st->fetchAll(PDO::FETCH_COLUMN)];
}

// ---------- display names ("Mike" instead of the email), used for @mentions and alerts ----------
function names_table(PDO $db): void {
  static $done = false; if ($done) return; $done = true;
  $db->exec('CREATE TABLE IF NOT EXISTS #__names (email VARCHAR(190) NOT NULL PRIMARY KEY, name VARCHAR(60) NOT NULL, updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
}
function names_for(PDO $db, array $emails): array {
  $emails = array_values(array_unique(array_filter($emails))); if (!$emails) return [];
  names_table($db);
  $st = $db->prepare('SELECT email, name FROM #__names WHERE email IN (' . implode(',', array_fill(0, count($emails), '?')) . ')');
  $st->execute($emails);
  $out = []; foreach ($st->fetchAll() as $r) $out[$r['email']] = $r['name'];
  return $out;
}
function set_name(PDO $db, array $u, array $in): array {
  $name = trim(preg_replace('/\s+/u', ' ', (string)($in['name'] ?? '')));
  if (mb_strlen($name) > 60) $name = mb_substr($name, 0, 60);
  names_table($db);
  if ($name === '') $db->prepare('DELETE FROM #__names WHERE email = ?')->execute([$u['email']]);
  else $db->prepare('REPLACE INTO #__names (email, name) VALUES (?, ?)')->execute([$u['email'], $name]);
  return ['ok' => true, 'name' => $name];
}

// Every shared project this user can see, with everyone in it (owner first).
function shared(PDO $db, array $u): array {
  $st = $db->prepare(
    "SELECT m.project_id, m.email, o.email AS owner FROM #__project_members m
     JOIN #__records r ON r.id = m.project_id AND r.type = 'project'
     JOIN #__users o ON o.id = r.owner_id
     WHERE r.owner_id = ? OR m.project_id IN (SELECT project_id FROM #__project_members WHERE email = ?)
     ORDER BY m.created_at");
  $st->execute([$u['id'], $u['email']]);
  $out = [];
  foreach ($st->fetchAll() as $row) {
    $out[$row['project_id']] ??= [$row['owner']];
    if (!in_array($row['email'], $out[$row['project_id']], true)) $out[$row['project_id']][] = $row['email'];
  }
  $emails = [$u['email']]; foreach ($out as $list) $emails = array_merge($emails, $list);
  return ['projects' => (object)$out, 'names' => (object)names_for($db, $emails), 'kids' => function_exists('kids_names') ? kids_names($db, $u['id']) : [],
          'otherParent' => function_exists('kids_other_parent') ? kids_other_parent($db, $u) : null];
}

function share(PDO $db, array $u, string $project, string $email): array {
  $email = clean_email($email);
  if (!filter_var($email, FILTER_VALIDATE_EMAIL)) fail(400, 'Enter a valid email');
  if (!is_owner($db, $u, $project)) fail(403, 'Only the person who made this project can share it');
  if ($email === $u['email']) fail(400, 'That is you');
  $db->prepare('INSERT IGNORE INTO #__project_members (project_id, email, invited_by) VALUES (?, ?, ?)')->execute([$project, $email, $u['id']]);
  bump_project($db, $project);   // so the new member's next sync downloads it
  return ['ok' => true];
}

// ---------- people allowed to sign up (owner = the first account) ----------
function setting(PDO $db, string $name): ?string { $r = one($db, 'SELECT value FROM #__settings WHERE name = ?', [$name]); return $r ? $r['value'] : null; }
function is_admin(PDO $db, array $u): bool {
  $first = one($db, 'SELECT id FROM #__users ORDER BY created_at, id LIMIT 1');
  return $first && $first['id'] === $u['id'];
}
function people(PDO $db, array $u, array $in): array {
  if (!is_admin($db, $u)) fail(403, 'Only the owner can manage who signs up');
  $act = (string)($in['do'] ?? '');
  $email = clean_email($in['email'] ?? '');
  if ($act === 'allow') {
    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) fail(400, 'Enter a valid email');
    $db->prepare('INSERT IGNORE INTO #__allowed (email) VALUES (?)')->execute([$email]);
  } elseif ($act === 'remove') {
    $db->prepare('DELETE FROM #__allowed WHERE email = ?')->execute([$email]);
  } elseif ($act === 'open') {
    $db->prepare('REPLACE INTO #__settings (name, value) VALUES (?, ?)')->execute(['open_signup', !empty($in['open']) ? '1' : '0']);
  }
  $st = $db->prepare('SELECT a.email, (u.id IS NOT NULL) AS joined FROM #__allowed a LEFT JOIN #__users u ON u.email = a.email ORDER BY a.created_at');
  $st->execute();
  $acc = $db->prepare('SELECT email FROM #__users ORDER BY created_at'); $acc->execute();
  return ['allowed' => array_map(fn($r) => ['email' => $r['email'], 'joined' => (bool)$r['joined']], $st->fetchAll()),
          'accounts' => $acc->fetchAll(PDO::FETCH_COLUMN), 'open' => setting($db, 'open_signup') === '1'];
}

// ---------- invite links ----------
function invite_project(PDO $db, string $code): ?string {
  if (!preg_match('/^[a-f0-9]{32}$/', $code)) return null;
  $r = one($db, 'SELECT project_id FROM #__invites WHERE code = ? AND created_at > NOW() - INTERVAL 30 DAY', [$code]);
  return $r ? $r['project_id'] : null;
}

function invite(PDO $db, array $u, string $project): array {
  if (!is_owner($db, $u, $project)) fail(403, 'Only the person who made this project can share it');
  $code = bin2hex(random_bytes(16));
  $db->prepare('INSERT INTO #__invites (code, project_id, created_by) VALUES (?, ?, ?)')->execute([$code, $project, $u['id']]);
  return ['code' => $code];
}

function join_project(PDO $db, array $u, string $code): array {
  $project = invite_project($db, $code);
  if (!$project) fail(404, 'This invite link has expired. Ask for a new one.');
  if (!is_owner($db, $u, $project)) {
    $by = one($db, 'SELECT created_by FROM #__invites WHERE code = ?', [$code])['created_by'];
    $db->prepare('INSERT IGNORE INTO #__project_members (project_id, email, invited_by) VALUES (?, ?, ?)')->execute([$project, $u['email'], $by]);
    bump_project($db, $project);
  }
  $p = one($db, 'SELECT data FROM #__records WHERE id = ?', [$project]);
  return ['project' => $project, 'title' => $p ? (json_decode($p['data'])->title ?? '') : ''];
}

function unshare(PDO $db, array $u, string $project, string $email): array {
  $email = clean_email($email);
  if (!is_owner($db, $u, $project) && $email !== $u['email']) fail(403, 'Only the owner can remove people');
  $db->prepare('DELETE FROM #__project_members WHERE project_id = ? AND email = ?')->execute([$project, $email]);
  return ['ok' => true];
}

// ---------- attachment files ----------
// The attachment record (type 'attachment') syncs like any record; the file itself
// is kept on disk, outside the website folder when possible. Access follows the
// record: its owner, or anyone in the shared project it belongs to.
const MAX_FILE_BYTES = 25 * 1024 * 1024;
// ---------- calendar subscriptions ----------
// The app can't read Google's or Apple's .ics files itself (browsers block it), so the
// server fetches the address saved in one of the user's `feed` records. Only public
// http(s) hosts; 10-minute cache on disk; 5 MB at most.
function ical_get(PDO $db, array $u, string $id): string {
  $row = one($db, "SELECT data FROM #__records WHERE id = ? AND type = 'feed' AND owner_id = ?", [$id, $u['id']]);
  if (!$row) fail(404, 'No such calendar');
  $f = json_decode($row['data']);
  if (!empty($f->deleted)) fail(404, 'No such calendar');
  $url = preg_replace('#^webcals?://#i', 'https://', trim((string)($f->url ?? '')));
  $p = parse_url($url);
  if (!$p || !in_array(strtolower($p['scheme'] ?? ''), ['http', 'https'], true) || empty($p['host'])) fail(400, 'That calendar address doesn’t look right');
  $ip = gethostbyname($p['host']);
  if (!filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE)) fail(400, 'That calendar address can’t be reached');
  $cache = files_dir() . '/ical-' . sha1($url) . '.ics';
  if (is_file($cache) && time() - filemtime($cache) < 600) return (string)file_get_contents($cache);
  $ch = curl_init($url);
  $body = '';
  curl_setopt_array($ch, [CURLOPT_FOLLOWLOCATION => true, CURLOPT_MAXREDIRS => 3, CURLOPT_TIMEOUT => 20, CURLOPT_CONNECTTIMEOUT => 8,
    CURLOPT_PROTOCOLS => CURLPROTO_HTTP | CURLPROTO_HTTPS, CURLOPT_REDIR_PROTOCOLS => CURLPROTO_HTTP | CURLPROTO_HTTPS, CURLOPT_USERAGENT => 'Daybook calendar',
    CURLOPT_WRITEFUNCTION => function ($ch, $chunk) use (&$body) { $body .= $chunk; return strlen($body) > 5 * 1024 * 1024 ? 0 : strlen($chunk); }]);
  curl_exec($ch);
  $code = (int)curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
  curl_close($ch);
  if ($code !== 200 || !str_contains($body, 'BEGIN:VCALENDAR')) {
    if (is_file($cache)) return (string)file_get_contents($cache);   // keep showing the last good copy
    fail(502, $code === 404 || $code === 403 ? 'The calendar address no longer works' : 'Couldn’t load that calendar');
  }
  file_put_contents($cache, $body);
  return $body;
}

function files_dir(): string {
  foreach ([dirname(__DIR__, 3) . '/daybook-files', __DIR__ . '/files'] as $d) {
    if (is_dir($d) || @mkdir($d, 0750, true)) {
      if (str_starts_with($d, __DIR__) && !is_file($d . '/.htaccess')) file_put_contents($d . '/.htaccess', "Require all denied\n");
      if (is_writable($d)) return $d;
    }
  }
  fail(500, 'No folder to keep files in');
}
function file_record(PDO $db, array $u, string $id): object {
  if (!preg_match('/^[a-zA-Z0-9-]{8,64}$/', $id)) fail(400, 'Bad file id');
  $row = one($db, "SELECT owner_id, scope, data FROM #__records WHERE id = ? AND type = 'attachment'", [$id]);
  if (!$row) fail(404, 'Not synced yet');
  if ($row['owner_id'] !== $u['id'] && !can_access($db, $u, $row['scope'])) fail(403, 'Not yours');
  return json_decode($row['data'], false);
}
function file_put(PDO $db, array $u, string $id): array {
  $rec = file_record($db, $u, $id);
  $len = (int)($_SERVER['CONTENT_LENGTH'] ?? 0);
  if ($len <= 0) fail(400, 'Empty file');
  if ($len > MAX_FILE_BYTES) fail(413, 'File is over 25 MB');
  $tmp = files_dir() . '/' . $id . '.part';
  $src = fopen('php://input', 'rb'); $dst = fopen($tmp, 'wb');
  $n = stream_copy_to_stream($src, $dst, MAX_FILE_BYTES + 1); fclose($src); fclose($dst);
  if ($n === false || $n === 0 || $n > MAX_FILE_BYTES) { @unlink($tmp); fail(400, 'Upload failed'); }
  rename($tmp, files_dir() . '/' . $id);
  return ['ok' => true, 'size' => $n];
}
// Files replaced by a locked copy (js/lock.js): remove the old readable copy from the disk and from Dropbox.
// Only the person's own attachments, and only ones already deleted and marked `gone`.
function file_drop(PDO $db, array $u, $ids): array {
  $done = [];
  foreach (array_slice(is_array($ids) ? $ids : [], 0, 500) as $id) {
    if (!is_string($id) || !preg_match('/^[a-zA-Z0-9-]{8,64}$/', $id)) continue;
    $row = one($db, "SELECT data FROM #__records WHERE id = ? AND type = 'attachment' AND owner_id = ?", [$id, $u['id']]);
    $r = $row ? json_decode($row['data']) : null;
    if (!$r || empty($r->deleted) || empty($r->gone)) continue;
    if (is_file(files_dir() . '/' . $id)) unlink(files_dir() . '/' . $id);
    $done[] = $id;
  }
  if ($done && function_exists('dbx_drop_files')) dbx_drop_files($db, $u['id'], $done);
  return ['ok' => true, 'dropped' => count($done)];
}
function file_get(PDO $db, array $u, string $id): never {
  $rec = file_record($db, $u, $id);
  $path = files_dir() . '/' . $id;
  if (!is_file($path)) fail(404, 'File not uploaded yet');
  $mime = preg_match('#^[\w.+-]+/[\w.+-]+$#', (string)($rec->mime ?? '')) ? $rec->mime : 'application/octet-stream';
  header('Content-Type: ' . $mime);
  header('Content-Length: ' . filesize($path));
  header('Cache-Control: private, max-age=31536000');
  header('X-Content-Type-Options: nosniff');
  header("Content-Disposition: attachment");
  readfile($path);
  exit;
}

