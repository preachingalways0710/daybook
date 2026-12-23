<?php
// Kids' login: one shared username and password for the children (kids.html).
//
// It is not an account. Its keys live in their own table, so auth() never accepts
// one: a kids' key opens only kids_list and kids_done below, and those only ever
// touch to-dos that are Waiting On one of the names on the list.
//
//   GET/POST kids {do}                 (parent, normal sign-in) read / save / turn off
//   POST kids_login  {login, password}
//   POST kids_logout
//   GET  kids_list                     names, and the to-dos waiting on them
//   POST kids_done   {id, kid, done}   check one off, or take that back
declare(strict_types=1);

const KIDS_DONE_FOR_MS = 36 * 3600 * 1000;   // how long a finished to-do stays on the kids' screen (it shows today's)

function kids_tables(PDO $db): void {
  static $done = false; if ($done) return; $done = true;
  $db->exec("CREATE TABLE IF NOT EXISTS #__kids_login (user_id CHAR(36) NOT NULL PRIMARY KEY, login VARCHAR(190) NULL UNIQUE, pass_hash VARCHAR(255) NOT NULL DEFAULT '', kids TEXT NOT NULL, notes TINYINT NOT NULL DEFAULT 0) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
  $db->exec('CREATE TABLE IF NOT EXISTS #__kids_sessions (token_hash CHAR(64) NOT NULL PRIMARY KEY, user_id CHAR(36) NOT NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, last_used DATETIME NULL, KEY (user_id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
  // The other parent: their to-dos waiting on a child reach the same page. Only linked by hand on the server, because it opens those to-dos to the kids' login.
  $db->exec('CREATE TABLE IF NOT EXISTS #__kids_parents (user_id CHAR(36) NOT NULL PRIMARY KEY, owner_id CHAR(36) NOT NULL, KEY (owner_id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
  $db->exec('CREATE TABLE IF NOT EXISTS #__kids_tries (who CHAR(64) NOT NULL, at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, KEY (who, at)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
}
function kids_row(PDO $db, string $userId): ?array {
  kids_tables($db);
  $r = one($db, 'SELECT * FROM #__kids_login WHERE user_id = ?', [$userId]);
  if (!$r) return null;
  $r['kids'] = json_decode($r['kids'], true) ?: [];
  return $r;
}

// The parent who set up the login this user is linked to as the other parent, or null.
function kids_linked_to(PDO $db, string $userId): ?array {
  kids_tables($db);
  return one($db, 'SELECT u.id, u.email FROM #__kids_parents p JOIN #__users u ON u.id = p.owner_id WHERE p.user_id = ?', [$userId]) ?: null;
}
// The children's names this user can pick under Waiting on.
function kids_names(PDO $db, string $userId): array {
  $row = kids_row($db, $userId);
  if (!$row && ($o = kids_linked_to($db, $userId))) $row = kids_row($db, $o['id']);
  return $row['kids'] ?? [];
}
// Everyone whose to-dos reach this kids' page: who set it up, then the other parents.
function kids_parents(PDO $db, array $owner): array {
  $st = $db->prepare('SELECT u.id, u.email FROM #__kids_parents p JOIN #__users u ON u.id = p.user_id WHERE p.owner_id = ?');
  $st->execute([$owner['id']]);
  return [$owner, ...$st->fetchAll()];
}

// ---------- names ----------
// "Waiting on" is typed by hand, so compare without capitals, accents or spaces. "Tom and Bea" is both.
// Whole names only: "Tom's teacher" is not Tom. Same rule as js/kidnames.js.
function kid_norm(string $s): string {
  $s = strtr(mb_strtolower(trim($s, " \t\n\r@.")), ['á'=>'a','à'=>'a','â'=>'a','ã'=>'a','ä'=>'a','é'=>'e','è'=>'e','ê'=>'e','ë'=>'e','í'=>'i','ï'=>'i','ó'=>'o','ò'=>'o','ô'=>'o','õ'=>'o','ö'=>'o','ú'=>'u','ü'=>'u','ç'=>'c','ñ'=>'n']);
  return preg_replace('/\s+/u', ' ', $s);
}
function kids_named(string $who, array $kids): array {
  $parts = array_map('kid_norm', preg_split('/\s*[,&+\/;]\s*|\s+(?:and|e)\s+/iu', $who) ?: []);
  $out = [];
  foreach ($kids as $k) if (array_intersect(array_map('kid_norm', [$k['name'], ...$k['also']]), $parts)) $out[] = $k['name'];
  return $out;
}
// The kids a to-do is waiting on. One waiting on a person with an account (email) is not for the kids.
function kids_of(array $t, array $kids): array {
  $w = $t['waitingOn'] ?? null;
  return is_array($w) && empty($w['email']) ? kids_named((string)($w['who'] ?? ''), $kids) : [];
}
function kids_clean(array $list): array {
  $out = []; $seen = [];
  foreach (array_slice($list, 0, 20) as $k) {
    $names = [];
    foreach (array_slice([(string)($k['name'] ?? ''), ...array_map('strval', (array)($k['also'] ?? []))], 0, 6) as $n) {
      $n = mb_substr(trim(preg_replace('/\s+/u', ' ', $n)), 0, 40); $key = kid_norm($n);
      if ($key === '' || in_array($key, array_map('kid_norm', $names), true)) continue;
      if (isset($seen[$key])) fail(400, "“{$n}” is on the list twice");
      $names[] = $n;
    }
    foreach ($names as $n) $seen[kid_norm($n)] = true;
    if ($names) $out[] = ['name' => $names[0], 'also' => array_slice($names, 1)];
  }
  return $out;
}

// ---------- the parent's side (Settings › Kids' login) ----------
function kids_api(PDO $db, array $u, array $in): array {
  $row = kids_row($db, $u['id']);
  $do = (string)($in['do'] ?? '');
  if (!$row && ($o = kids_linked_to($db, $u['id']))) {   // the other parent: can give to-dos or stop, but not change the login
    if ($do !== 'leave') {
      if ($do !== '') fail(403, 'Only ' . display_name($o['email']) . ' can change the kids’ login');
      $r = kids_row($db, $o['id']);
      return ['linked' => display_name($o['email']), 'on' => ($r['pass_hash'] ?? '') !== '', 'kids' => $r['kids'] ?? [], 'notes' => !empty($r['notes'])];
    }
    $db->prepare('DELETE FROM #__kids_parents WHERE user_id = ?')->execute([$u['id']]);
  }
  if ($do === 'unparent') $db->prepare('DELETE p FROM #__kids_parents p JOIN #__users x ON x.id = p.user_id WHERE p.owner_id = ? AND x.email = ?')->execute([$u['id'], clean_email($in['email'] ?? '')]);
  if ($do === 'save') {
    $login = strtolower(trim((string)($in['login'] ?? ''))); $pass = (string)($in['password'] ?? '');
    $kids = kids_clean((array)($in['kids'] ?? []));
    if (!$kids) fail(400, 'Add at least one name');
    if (!preg_match('/^[a-z0-9][a-z0-9._+-]{2,39}$/', $login) && !(strlen($login) <= 190 && filter_var($login, FILTER_VALIDATE_EMAIL))) fail(400, 'Use an email, or a username of 3 or more letters or numbers with no spaces');
    if (one($db, 'SELECT 1 FROM #__users WHERE email = ?', [$login])) fail(409, 'That email already has its own Daybook account. Use another one for the kids.');
    if ($pass === '' && ($row['pass_hash'] ?? '') === '') fail(400, 'Choose a password for the kids');
    if ($pass !== '' && mb_strlen($pass) < 8) fail(400, 'Use a password of 8 or more characters');
    if (one($db, 'SELECT 1 FROM #__kids_login WHERE login = ? AND user_id <> ?', [$login, $u['id']])) fail(409, 'That one is taken. Try another.');
    $hash = $pass !== '' ? password_hash($pass, PASSWORD_DEFAULT) : $row['pass_hash'];
    $db->prepare('REPLACE INTO #__kids_login (user_id, login, pass_hash, kids, notes) VALUES (?, ?, ?, ?, ?)')
       ->execute([$u['id'], $login, $hash, json_encode($kids, JSON_UNESCAPED_UNICODE), empty($in['notes']) ? 0 : 1]);
    if ($pass !== '') $db->prepare('DELETE FROM #__kids_sessions WHERE user_id = ?')->execute([$u['id']]);   // a new password signs every device out
  } elseif ($do === 'off') {   // keeps the names
    $db->prepare("UPDATE #__kids_login SET pass_hash = '' WHERE user_id = ?")->execute([$u['id']]);
    $db->prepare('DELETE FROM #__kids_sessions WHERE user_id = ?')->execute([$u['id']]);
  }
  if ($do !== '') $row = kids_row($db, $u['id']);
  return ['on' => ($row['pass_hash'] ?? '') !== '', 'login' => $row['login'] ?? '', 'kids' => $row['kids'] ?? [], 'notes' => !empty($row['notes']),
          'parents' => array_map(fn($p) => ['email' => $p['email'], 'name' => display_name($p['email'])], array_slice(kids_parents($db, $u), 1)),
          'devices' => (int)one($db, 'SELECT COUNT(*) n FROM #__kids_sessions WHERE user_id = ?', [$u['id']])['n']];
}

// ---------- the kids' side ----------
function kids_login(PDO $db, array $in): array {
  kids_tables($db);
  $login = strtolower(trim((string)($in['login'] ?? '')));
  // Guessing: 10 wrong tries per address in 15 minutes, 60 per username in an hour.
  $ip = hash('sha256', 'ip:' . ($_SERVER['REMOTE_ADDR'] ?? '')); $name = hash('sha256', 'login:' . $login);
  $db->exec('DELETE FROM #__kids_tries WHERE at < NOW() - INTERVAL 1 DAY');
  if ((int)one($db, 'SELECT COUNT(*) n FROM #__kids_tries WHERE who = ? AND at > NOW() - INTERVAL 15 MINUTE', [$ip])['n'] >= 10
   || (int)one($db, 'SELECT COUNT(*) n FROM #__kids_tries WHERE who = ? AND at > NOW() - INTERVAL 1 HOUR', [$name])['n'] >= 60) fail(429, 'Too many tries. Wait 15 minutes and try again.');
  $r = one($db, "SELECT user_id, pass_hash FROM #__kids_login WHERE login = ? AND pass_hash <> ''", [$login]);
  if (!$r || !password_verify((string)($in['password'] ?? ''), $r['pass_hash'])) {
    $st = $db->prepare('INSERT INTO #__kids_tries (who) VALUES (?)'); $st->execute([$ip]); $st->execute([$name]);
    usleep(600000);
    fail(401, 'Wrong email or password');
  }
  $db->prepare('DELETE FROM #__kids_tries WHERE who = ?')->execute([$ip]);
  $token = bin2hex(random_bytes(32));
  $db->prepare('INSERT INTO #__kids_sessions (token_hash, user_id) VALUES (?, ?)')->execute([hash('sha256', $token), $r['user_id']]);
  return ['token' => $token];
}
// Is this email the kids' login? Then it can't be signed up as an account, and the normal
// sign-in form hands over a kids' key (index.php). null = no, false = not turned on yet.
function kids_login_on(PDO $db, string $login): ?bool {
  kids_tables($db);
  $r = one($db, 'SELECT pass_hash FROM #__kids_login WHERE login = ?', [strtolower(trim($login))]);
  return $r ? $r['pass_hash'] !== '' : null;
}
// The parent this kids' key belongs to, with the names list.
function kids_auth(PDO $db): array {
  kids_tables($db);
  $th = hash('sha256', bearer());
  $u = one($db, 'SELECT u.id, u.email FROM #__kids_sessions s JOIN #__users u ON u.id = s.user_id WHERE s.token_hash = ?', [$th]);
  if (!$u) fail(401, 'Please sign in again');
  $row = kids_row($db, $u['id']);
  if (!$row || $row['pass_hash'] === '') fail(401, 'Please sign in again');
  $db->prepare('UPDATE #__kids_sessions SET last_used = NOW() WHERE token_hash = ?')->execute([$th]);
  return [$u, $row];
}
function kids_logout(PDO $db): array {
  kids_tables($db);
  $db->prepare('DELETE FROM #__kids_sessions WHERE token_hash = ?')->execute([hash('sha256', bearer())]);
  return ['ok' => true];
}
// Checked off here by one of the kids, and not reopened or finished again by someone else since.
function kid_who_did(array $t): string {
  $d = $t['doneBy'] ?? null;
  return ($t['status'] ?? '') === 'done' && is_array($d) && ($d['at'] ?? 0) === ($t['completedAt'] ?? null) ? (string)($d['name'] ?? '') : '';
}
const WAITING = '%"waitingOn":{%';   // for load(): only to-dos that wait on someone
// The part of a to-do that leaves its owner's Daybook, for the kids' page and the other parent:
// no project, tags, comments, files or people. Notes and steps only if that is switched on.
function kids_view(array $t, array $for, array $row): array {
  $o = ['id' => $t['id'], 'title' => (string)($t['title'] ?? ''), 'when' => $t['when'] ?? null, 'deadline' => $t['deadline'] ?? null, 'kids' => $for];
  if ($row['notes']) {
    $o['notes'] = (string)($t['notes'] ?? '');
    $o['steps'] = array_map(fn($c) => ['title' => (string)($c['title'] ?? ''), 'done' => !empty($c['done'])], array_values((array)($t['checklist'] ?? [])));
  }
  return $o;
}
// What the other parent gave the kids, still open, so the two don't over-assign. View only.
// To-dos in a project both are in are left out: those sync the normal way.
function kids_other_parent(PDO $db, array $u): array {
  $owner = kids_row($db, $u['id']) ? $u : kids_linked_to($db, $u['id']);
  if (!$owner) return ['with' => [], 'tasks' => []];
  $row = kids_row($db, $owner['id']); $with = []; $tasks = [];
  if (!$row) return ['with' => [], 'tasks' => []];
  foreach (kids_parents($db, $owner) as $p) {
    if ($p['id'] === $u['id']) continue;
    $with[] = $name = display_name($p['email']);
    foreach (load($db, $p, ['task'], WAITING) as $t) {
      if (($t['status'] ?? 'open') !== 'open' || !($for = kids_of($t, $row['kids'])) || can_access($db, $u, scope_of((object)$t))) continue;
      $tasks[] = kids_view($t, $for, $row) + ['by' => $name, 'since' => (string)($t['waitingOn']['since'] ?? '')];
    }
  }
  return ['with' => $with, 'tasks' => $tasks];
}
function kids_list(PDO $db): array {
  [$u, $row] = kids_auth($db);
  $tasks = []; $since = now_ms() - KIDS_DONE_FOR_MS;
  $all = [];
  foreach (kids_parents($db, $u) as $p) $all += load($db, $p, ['task'], WAITING);   // a shared to-do comes once
  foreach ($all as $t) {
    $for = kids_of($t, $row['kids']); if (!$for) continue;
    $by = kid_who_did($t);
    if (($t['status'] ?? 'open') !== 'open' && ($by === '' || $t['completedAt'] < $since)) continue;
    $tasks[] = kids_view($t, $for, $row) + ['doneBy' => $by, 'doneAt' => $by !== '' ? $t['completedAt'] : null];
  }
  return ['kids' => array_column($row['kids'], 'name'), 'tasks' => $tasks];
}
function kids_done(PDO $db, array $in): array {
  [$u, $row] = kids_auth($db);
  $kid = (string)($in['kid'] ?? '');
  // Act for the parent who made the to-do, so that parent gets the notification.
  $id = (string)($in['id'] ?? ''); $parents = kids_parents($db, $u);
  $made = one($db, 'SELECT owner_id FROM #__records WHERE id = ?', [$id])['owner_id'] ?? '';
  usort($parents, fn($a, $b) => ($b['id'] === $made) <=> ($a['id'] === $made));
  $t = null;
  foreach ($parents as $u) if ($t = get_rec($db, $u, $id, 'task')) break;
  if (!$t || !in_array($kid, kids_of($t, $row['kids']), true)) fail(404, 'That one is not on your list any more');
  $as = $u + ['as' => $kid];   // shared-project alerts and activity name the child
  if (!empty($in['done'])) {
    if (($t['status'] ?? 'open') !== 'open') return ['ok' => true];
    $at = now_ms();
    update_rec($db, $as, $t, ['status' => 'done', 'completedAt' => $at, 'doneBy' => ['name' => $kid, 'at' => $at]], 'by ' . $kid);
    $GLOBALS['daybook_kids'][] = [$u['id'], $kid, $t];
  } else {
    if (($t['status'] ?? 'open') === 'open') return ['ok' => true];
    if (kid_who_did($t) === '') fail(403, 'Ask Mom or Dad to bring that one back');
    // Like toggleTask() in the app: a repeating to-do takes back its untouched next copy.
    $next = !empty($t['nextId']) ? get_rec($db, $u, (string)$t['nextId'], 'task') : null;
    if ($next && $next['status'] === 'open' && $next['updatedAt'] === $next['createdAt']) update_rec($db, $as, $next, ['deleted' => true]);
    update_rec($db, $as, $t, ['status' => 'open', 'completedAt' => null, 'nextId' => null], 'by ' . $kid);
  }
  return ['ok' => true];
}
// "Tom finished …" on the parent's devices, after the reply has gone out (webpush.php registers first and closes it).
register_shutdown_function(function () {
  foreach ($GLOBALS['daybook_kids'] ?? [] as [$uid, $kid, $t]) {
    try { push_to_user($GLOBALS['daybook_db'], $uid, ['title' => "$kid finished a to-do", 'body' => $t['title'] ?: 'A to-do', 'url' => '#/open/' . $t['id'], 'tag' => 'kid-' . $t['id']], 'completed'); }
    catch (Throwable $e) { error_log('daybook kids: ' . $e->getMessage()); }
  }
});
