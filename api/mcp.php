<?php
// Daybook MCP server (Model Context Protocol, Streamable HTTP, stateless JSON).
// URL: https://todo.brazilministry.com/mcp  (rewritten here by todo/.htaccess)
// Auth: Bearer token, from the Claude connector's OAuth sign-in (oauth.php) or
// a token made in Daybook Settings > Connect an assistant.
declare(strict_types=1);
require __DIR__ . '/lib.php';
require __DIR__ . '/daybook.php';
require __DIR__ . '/webpush.php';

const PROTOCOL = '2025-06-18';
const BASE = 'https://todo.brazilministry.com';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') { http_response_code(204); exit; }
if ($_SERVER['REQUEST_METHOD'] !== 'POST') { http_response_code(405); header('Allow: POST'); out(['error' => 'Use POST']); }

$cfg = require __DIR__ . '/config.php';
$db = connect($cfg);
$GLOBALS['daybook_db'] = $db;
$u = token_user($db, bearer());
if (!$u) {
  header('WWW-Authenticate: Bearer resource_metadata="' . BASE . '/.well-known/oauth-protected-resource"');
  fail(401, 'Sign in to Daybook');
}

$msg = json_decode(file_get_contents('php://input') ?: '', true);
if (!is_array($msg)) rpc_out(null, null, [-32700, 'Parse error']);
if (array_is_list($msg)) {   // batch (older clients)
  $res = [];
  foreach ($msg as $m) if (($r = handle($db, $u, $cfg, $m)) !== null) $res[] = $r;
  if (!$res) { http_response_code(202); exit; }
  out($res);
}
$r = handle($db, $u, $cfg, $msg);
if ($r === null) { http_response_code(202); exit; }
out($r);

function rpc_out($id, $result, ?array $err = null): never {
  out($err ? ['jsonrpc' => '2.0', 'id' => $id, 'error' => ['code' => $err[0], 'message' => $err[1]]] : ['jsonrpc' => '2.0', 'id' => $id, 'result' => $result]);
}

function handle(PDO $db, array $u, array $cfg, array $m): ?array {
  $id = $m['id'] ?? null; $method = (string)($m['method'] ?? ''); $p = $m['params'] ?? [];
  if (!array_key_exists('id', $m)) return null;   // notification
  $ok = fn($result) => ['jsonrpc' => '2.0', 'id' => $id, 'result' => $result];
  switch ($method) {
    case 'initialize':
      $v = (string)($p['protocolVersion'] ?? PROTOCOL);
      return $ok([
        'protocolVersion' => in_array($v, ['2024-11-05', '2025-03-26', '2025-06-18'], true) ? $v : PROTOCOL,
        'capabilities' => ['tools' => (object)[], 'prompts' => (object)[]],
        'serverInfo' => ['name' => 'daybook', 'title' => 'Daybook', 'version' => '1.0.0'],
        'instructions' => "Daybook is Mike's Things-style task and notes app. Lists: inbox, today, next (needs doing, just not today; no date), upcoming, anytime, someday, waiting, logbook. Dates are YYYY-MM-DD in Mike's time zone; today is " . today_iso($cfg) . ". Ask before deleting or bulk-changing many items.",
      ]);
    case 'ping': return $ok((object)[]);
    case 'prompts/list': return $ok(['prompts' => array_map(fn($x) => array_diff_key($x, ['text' => 1]), prompts($cfg))]);
    case 'prompts/get':
      foreach (prompts($cfg) as $pr) if ($pr['name'] === ($p['name'] ?? '')) {
        $text = str_replace('{text}', trim((string)($p['arguments']['text'] ?? '')) ?: '(I will type or paste it next.)', $pr['text']);
        return $ok(['description' => $pr['description'], 'messages' => [['role' => 'user', 'content' => ['type' => 'text', 'text' => $text]]]]);
      }
      return ['jsonrpc' => '2.0', 'id' => $id, 'error' => ['code' => -32602, 'message' => 'Unknown prompt']];
    case 'tools/list': return $ok(['tools' => tools()]);
    case 'tools/call':
      $name = (string)($p['name'] ?? ''); $args = is_array($p['arguments'] ?? null) ? $p['arguments'] : [];
      try {
        $data = call_tool($db, $u, $cfg, $name, $args);
        return $ok(['content' => [['type' => 'text', 'text' => json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT)]], 'structuredContent' => (object)$data]);
      } catch (InvalidArgumentException | RuntimeException $e) {
        return $ok(['content' => [['type' => 'text', 'text' => $e->getMessage()]], 'isError' => true]);
      }
    default: return ['jsonrpc' => '2.0', 'id' => $id, 'error' => ['code' => -32601, 'message' => "Unknown method $method"]];
  }
}

// ---------- prompts (Claude's + menu / slash commands) ----------
// Morning brief and Ramble run in Claude or Duet, using the tools below: no AI key in the app.
function prompts(array $cfg): array {
  $today = today_iso($cfg);
  return [
    ['name' => 'morning_brief', 'title' => 'Morning brief', 'description' => "Today's plan from Daybook: what's due, what's late, top 3.",
     'text' => "Give me my Daybook morning brief for today, $today. Use the Daybook tools:\n"
       . "1. list_tasks list=today (it includes anything overdue).\n2. list_tasks list=next7 for deadlines coming up.\n3. list_tasks list=waiting, and point out anything waiting more than a week.\n4. list_tasks list=inbox, just the count.\n"
       . "Then suggest my top 3 for today, one short line each on why. Keep the whole brief short and easy to skim. Don't change anything until I say so. Answer in the language I write in."],
    ['name' => 'ramble', 'title' => 'Ramble to to-dos', 'description' => 'Dump what is on your mind (English or Portuguese); Claude turns it into Daybook to-dos.',
     'arguments' => [['name' => 'text', 'description' => 'Everything on your mind, as messy as you like', 'required' => false]],
     'text' => "Here is a ramble of things on my mind, in English or Portuguese:\n\n{text}\n\n"
       . "Turn it into Daybook to-dos: one per real action, short titles in the language I used, extra detail in notes. Today is $today: add when/deadline only where I mentioned a time (\"sexta\", \"next week\", \"by the 20th\"). "
       . "Check list_projects and put a to-do in a project or area only when it clearly fits. Show me the list first; after I say yes, add them with add_task. Leave anything unclear in the Inbox."],
  ];
}

// ---------- tool list ----------
function tools(): array {
  $s = fn(string $d) => ['type' => 'string', 'description' => $d];
  $date = $s('YYYY-MM-DD, "today", "tomorrow", "someday", or "" to clear');
  $ro = ['readOnlyHint' => true, 'openWorldHint' => false];
  $rw = ['readOnlyHint' => false, 'destructiveHint' => false, 'openWorldHint' => false];
  $taskFields = [
    'title' => $s('To-do title'), 'notes' => $s('Notes (plain text or Markdown)'),
    'when' => $s('YYYY-MM-DD, "today", "tomorrow", "next" (the Next list: needs doing, just not today), "someday", or "" to clear'), 'deadline' => $date,
    'project' => $s('Project id or name ("" = no project)'), 'area' => $s('Area id or name ("" = none)'),
    'heading' => $s('Heading name inside the project'),
    'tags' => ['type' => 'array', 'items' => ['type' => 'string'], 'description' => 'Tag names (replaces the list; new tags are created)'],
    'checklist' => ['type' => 'array', 'items' => ['anyOf' => [['type' => 'string'], ['type' => 'object', 'properties' => ['title' => $s('Step'), 'done' => ['type' => 'boolean'], 'due' => $s('Due date YYYY-MM-DD, today or tomorrow ("" = none)')], 'required' => ['title']]]],
      'description' => 'Checklist steps, replacing the list. Each is a title, or {title, done, due} to give a step its own due date. A step whose title is unchanged keeps its done state and due date unless you set them.'],
    'waiting_on' => $s('Who you are waiting on ("" = not waiting)'),
  ];
  return [
    ['name' => 'list_tasks', 'title' => 'List to-dos', 'annotations' => $ro,
     'description' => 'List open to-dos in a Daybook list, project, area or tag, or search them. Returns ids for other tools.',
     'inputSchema' => ['type' => 'object', 'properties' => [
       'list' => ['type' => 'string', 'enum' => ['inbox', 'today', 'next', 'upcoming', 'next7', 'anytime', 'someday', 'waiting', 'logbook', 'all'], 'description' => 'Which list (default today)'],
       'project' => $s('Only this project (id or name)'), 'area' => $s('Only this area (id or name)'), 'tag' => $s('Only this tag'),
       'search' => $s('Words to find in title or notes'), 'limit' => ['type' => 'integer', 'description' => 'Max results (default 100)'],
     ]]],
    ['name' => 'get_task', 'title' => 'Get a to-do', 'annotations' => $ro, 'description' => 'Full details of one to-do.',
     'inputSchema' => ['type' => 'object', 'properties' => ['id' => $s('To-do id')], 'required' => ['id']]],
    ['name' => 'add_task', 'title' => 'Add a to-do', 'annotations' => $rw, 'description' => 'Add a to-do. With no when/project/area it goes to the Inbox.',
     'inputSchema' => ['type' => 'object', 'properties' => $taskFields, 'required' => ['title']]],
    ['name' => 'update_task', 'title' => 'Change a to-do', 'annotations' => $rw,
     'description' => 'Change a to-do: rename, reschedule (when/deadline), move (project/area/heading), tags, notes, checklist, waiting on, or status (open, done, canceled). Only the fields you send change.',
     'inputSchema' => ['type' => 'object', 'properties' => ['id' => $s('To-do id')] + $taskFields + ['status' => ['type' => 'string', 'enum' => ['open', 'done', 'canceled']]], 'required' => ['id']]],
    ['name' => 'complete_task', 'title' => 'Complete a to-do', 'annotations' => $rw, 'description' => 'Mark a to-do done.',
     'inputSchema' => ['type' => 'object', 'properties' => ['id' => $s('To-do id')], 'required' => ['id']]],
    ['name' => 'list_projects', 'title' => 'Areas, projects and tags', 'annotations' => $ro,
     'description' => 'Areas with their open projects (and headings, open to-do counts, minutes spent), plus tags and note folders.',
     'inputSchema' => ['type' => 'object', 'properties' => (object)[]]],
    ['name' => 'add_project', 'title' => 'Add a project', 'annotations' => $rw, 'description' => 'Add a project, optionally in an area.',
     'inputSchema' => ['type' => 'object', 'properties' => ['title' => $s('Project name'), 'area' => $s('Area id or name'), 'notes' => $s('Notes'), 'deadline' => $date], 'required' => ['title']]],
    ['name' => 'list_notes', 'title' => 'List notes', 'annotations' => $ro, 'description' => 'List notes (title, folder, first lines), newest first, optionally in a folder or matching words.',
     'inputSchema' => ['type' => 'object', 'properties' => ['folder' => $s('Folder id or name'), 'search' => $s('Words to find'), 'limit' => ['type' => 'integer']]]],
    ['name' => 'get_note', 'title' => 'Read a note', 'annotations' => $ro, 'description' => 'Full text of one note.',
     'inputSchema' => ['type' => 'object', 'properties' => ['id' => $s('Note id')], 'required' => ['id']]],
    ['name' => 'add_note', 'title' => 'Add a note', 'annotations' => $rw, 'description' => 'Add a Markdown note, optionally in a folder (created if new).',
     'inputSchema' => ['type' => 'object', 'properties' => ['title' => $s('Title'), 'body' => $s('Markdown text'), 'folder' => $s('Folder name or id')], 'required' => ['title']]],
    ['name' => 'update_note', 'title' => 'Change a note', 'annotations' => $rw, 'description' => 'Rename, rewrite, append to, or move a note to another folder.',
     'inputSchema' => ['type' => 'object', 'properties' => ['id' => $s('Note id'), 'title' => $s('New title'), 'body' => $s('Replace the whole text'), 'append' => $s('Text to add at the end'), 'folder' => $s('Folder name or id ("" = no folder)')], 'required' => ['id']]],
  ];
}

// ---------- helpers ----------
function to_date(?string $v, array $cfg, bool $allowSomeday = true): ?string {
  $v = trim((string)$v);
  if ($v === '') return null;
  $l = strtolower($v);
  if ($l === 'someday' && $allowSomeday) return 'someday';
  if ($l === 'today') return today_iso($cfg);
  if ($l === 'tomorrow') return (new DateTimeImmutable(today_iso($cfg)))->modify('+1 day')->format('Y-m-d');
  if (preg_match('/^\d{4}-\d{2}-\d{2}$/', $v) && checkdate((int)substr($v, 5, 2), (int)substr($v, 8, 2), (int)substr($v, 0, 4))) return $v;
  throw new InvalidArgumentException("Use a date like 2026-12-24, today, tomorrow, next or someday (got \"$v\")");
}

function need(PDO $db, array $u, array $a, string $type): array {
  $id = trim((string)($a['id'] ?? ''));
  $r = $id !== '' ? get_rec($db, $u, $id, $type) : null;
  if (!$r) throw new InvalidArgumentException("No $type with id \"$id\"");
  return $r;
}

function tag_ids(PDO $db, array $u, array $names): array {
  $tags = load($db, $u, ['tag']); $ids = [];
  foreach ($names as $n) {
    $n = ltrim(trim((string)$n), '#'); if ($n === '') continue;
    $t = find_by($tags, $n) ?? create_rec($db, $u, 'tag', ['title' => $n]);
    $tags[$t['id']] = $t; $ids[] = $t['id'];
  }
  return array_values(array_unique($ids));
}

// Turn tool arguments into task fields.
function task_fields(PDO $db, array $u, array $cfg, array $a, ?array $cur): array {
  $f = [];
  if (array_key_exists('title', $a)) { $f['title'] = trim((string)$a['title']); if ($f['title'] === '') throw new InvalidArgumentException('Title cannot be empty'); }
  if (array_key_exists('notes', $a)) $f['notes'] = (string)$a['notes'];
  if (array_key_exists('when', $a)) {   // Next = no date, plus when it was put there (js/next.js)
    $next = strtolower(trim((string)$a['when'])) === 'next';
    $f['when'] = $next ? null : to_date($a['when'], $cfg);
    $f['nextAt'] = $next ? (empty($cur['when']) && !empty($cur['nextAt']) ? $cur['nextAt'] : now_ms()) : null;
  }
  if (array_key_exists('deadline', $a)) $f['deadline'] = to_date($a['deadline'], $cfg, false);
  if (array_key_exists('project', $a)) {
    if (trim((string)$a['project']) === '') { $f['projectId'] = null; $f['headingId'] = null; }
    else {
      $p = find_by(load($db, $u, ['project']), (string)$a['project']) ?? throw new InvalidArgumentException("No project \"{$a['project']}\" (see list_projects)");
      $f['projectId'] = $p['id']; $f['areaId'] = null;
      if (($cur['projectId'] ?? null) !== $p['id']) $f['headingId'] = null;
    }
  }
  if (array_key_exists('area', $a)) {
    if (trim((string)$a['area']) === '') $f['areaId'] = null;
    else {
      $ar = find_by(load($db, $u, ['area']), (string)$a['area']) ?? throw new InvalidArgumentException("No area \"{$a['area']}\"");
      $f['areaId'] = $ar['id'];
      if (!array_key_exists('project', $a)) { $f['projectId'] = null; $f['headingId'] = null; }
    }
  }
  if (array_key_exists('heading', $a)) {
    $pid = $f['projectId'] ?? $cur['projectId'] ?? null;
    if (trim((string)$a['heading']) === '') $f['headingId'] = null;
    else {
      $hs = array_filter(load($db, $u, ['heading']), fn($h) => $h['projectId'] === $pid);
      $h = find_by($hs, (string)$a['heading']) ?? throw new InvalidArgumentException("No heading \"{$a['heading']}\" in that project");
      $f['headingId'] = $h['id'];
    }
  }
  if (array_key_exists('tags', $a)) $f['tagIds'] = tag_ids($db, $u, (array)$a['tags']);
  if (array_key_exists('checklist', $a)) $f['checklist'] = checklist_in((array)$a['checklist'], $cur['checklist'] ?? [], $cfg);
  if (array_key_exists('waiting_on', $a)) $f['waitingOn'] = trim((string)$a['waiting_on']) === '' ? null : ['who' => trim((string)$a['waiting_on']), 'since' => $cur['waitingOn']['since'] ?? today_iso($cfg)];
  if (array_key_exists('status', $a)) {
    $st = (string)$a['status'];
    if (!in_array($st, ['open', 'done', 'canceled'], true)) throw new InvalidArgumentException('status is open, done or canceled');
    $f['status'] = $st; $f['completedAt'] = $st === 'open' ? null : (($cur['status'] ?? 'open') === $st ? $cur['completedAt'] : now_ms());
  }
  return $f;
}

// Checklist steps from a tool call: strings or {title, done, due}. A step with the same
// title as before keeps its id, done state and due date unless the call sets them.
function checklist_in(array $items, array $old, array $cfg): array {
  $byTitle = [];
  foreach ($old as $c) $byTitle[mb_strtolower(trim($c['title'] ?? ''))] ??= $c;
  $out = [];
  foreach ($items as $x) {
    $x = is_array($x) ? $x : ['title' => (string)$x];
    $title = trim((string)($x['title'] ?? ''));
    if ($title === '') continue;
    $prev = $byTitle[mb_strtolower($title)] ?? null;
    $c = ['id' => $prev['id'] ?? uuid4(), 'title' => $title, 'done' => array_key_exists('done', $x) ? (bool)$x['done'] : (bool)($prev['done'] ?? false)];
    $due = array_key_exists('due', $x) ? to_date((string)$x['due'], $cfg, false) : ($prev['due'] ?? null);
    if ($due) $c['due'] = $due;
    $out[] = $c;
  }
  return $out;
}
// The earliest due date among open checklist steps (same as S.stepDue in the app).
function step_due(array $t): ?string {
  $d = null;
  foreach ($t['checklist'] ?? [] as $c) if (empty($c['done']) && !empty($c['due']) && ($d === null || $c['due'] < $d)) $d = $c['due'];
  return $d;
}
// When a to-do is due: the earlier of its deadline and its first open step's due date (S.dueOf).
function due_of(array $t): ?string {
  $s = step_due($t); $dl = $t['deadline'] ?? null;
  return $dl && $s ? min($dl, $s) : ($dl ?: $s);
}

// What a tool shows for a to-do: names instead of ids.
function show_task(array $t, array $ctx, bool $full = false): array {
  $o = ['id' => $t['id'], 'title' => $t['title']];
  if ($t['status'] !== 'open') $o['status'] = $t['status'];
  if (!empty($t['when'])) $o['when'] = $t['when'];
  elseif (!empty($t['nextAt'])) $o['when'] = 'next';
  if (!empty($t['deadline'])) $o['deadline'] = $t['deadline'];
  if ($t['status'] === 'open' && ($sd = step_due($t))) $o['next_step_due'] = $sd;
  if (!empty($t['projectId'])) $o['project'] = $ctx['project'][$t['projectId']]['title'] ?? $t['projectId'];
  if (!empty($t['headingId']) && isset($ctx['heading'][$t['headingId']])) $o['heading'] = $ctx['heading'][$t['headingId']]['title'];
  if (!empty($t['areaId'])) $o['area'] = $ctx['area'][$t['areaId']]['title'] ?? $t['areaId'];
  $tags = array_values(array_filter(array_map(fn($id) => $ctx['tag'][$id]['title'] ?? null, $t['tagIds'] ?? [])));
  if ($tags) $o['tags'] = $tags;
  if (!empty($t['waitingOn'])) $o['waiting_on'] = trim(($t['waitingOn']['who'] ?? '') . ' since ' . ($t['waitingOn']['since'] ?? ''));
  if (!empty($t['assignee'])) $o['assignee'] = $t['assignee'];
  if ($full) {
    if ($t['notes'] !== '') $o['notes'] = $t['notes'];
    if (!empty($t['checklist'])) $o['checklist'] = array_map(fn($c) => ($c['done'] ? '[x] ' : '[ ] ') . $c['title'] . (!empty($c['due']) ? " (due {$c['due']})" : ''), $t['checklist']);
    if ($m = ($t['focusMin'] ?? 0) + ($ctx['time'][$t['id']] ?? 0)) $o['focus_minutes'] = $m;
    if (!empty($t['completedAt'])) $o['completed_at'] = date('c', intdiv((int)$t['completedAt'], 1000));
  } elseif ($t['notes'] !== '') $o['has_notes'] = true;
  return $o;
}

function ctx(PDO $db, array $u): array {
  $all = load($db, $u, ['project', 'area', 'heading', 'tag']); $c = ['project' => [], 'area' => [], 'heading' => [], 'tag' => []];
  foreach ($all as $r) $c[$r['type']][$r['id']] = $r;
  $c['time'] = [];   // minutes logged per to-do
  foreach (load($db, $u, ['time']) as $r) if (!empty($r['taskId'])) $c['time'][$r['taskId']] = ($c['time'][$r['taskId']] ?? 0) + (int)($r['min'] ?? 0);
  return $c;
}

function show_note(array $n, array $folders, bool $full): array {
  $o = ['id' => $n['id'], 'title' => $n['title'] ?: 'Untitled'];
  if (!empty($n['folderId'])) $o['folder'] = $folders[$n['folderId']]['title'] ?? null;
  if (!empty($n['pinned'])) $o['pinned'] = true;
  $o['updated'] = date('Y-m-d', intdiv((int)($n['updatedAt'] ?? 0), 1000));
  if (!empty($n['enc'])) return ['title' => 'Locked note', 'locked' => true, 'info' => 'Locked with a password. It can only be read in the Daybook app.'] + $o;
  $body = preg_replace('/!\[[^\]]*\]\(data:image[^)]*\)/', '[photo]', (string)($n['body'] ?? ''));   // photos are kept in the note as data, don't send them to Claude
  if ($full) $o['body'] = $body;
  else $o['preview'] = mb_substr(trim(preg_replace('/\s+/', ' ', $body)), 0, 160);
  return $o;
}

function matches(array $r, string $q, array $fields): bool {
  if ($q === '') return true;
  $hay = mb_strtolower(implode(' ', array_map(fn($f) => (string)($r[$f] ?? ''), $fields)));
  foreach (preg_split('/\s+/', mb_strtolower(trim($q))) as $w) if (!str_contains($hay, $w)) return false;
  return true;
}

// ---------- tools ----------
function call_tool(PDO $db, array $u, array $cfg, string $name, array $a): array {
  $today = today_iso($cfg);
  switch ($name) {
    case 'list_tasks': {
      $ctx = ctx($db, $u);
      $list = (string)($a['list'] ?? (empty($a['project']) && empty($a['area']) && empty($a['tag']) && empty($a['search']) ? 'today' : 'all'));
      $tasks = load($db, $u, ['task']);
      $dated = fn($t) => !empty($t['when']) && $t['when'] !== 'someday';
      $inbox = fn($t) => empty($t['projectId']) && empty($t['areaId']) && empty($t['when']) && empty($t['nextAt']) && empty($t['waitingOn']);
      $active = fn($t) => empty($t['projectId']) || (($ctx['project'][$t['projectId']]['status'] ?? 'open') === 'open');
      $inToday = fn($t) => ($dated($t) && $t['when'] <= $today) || (due_of($t) && due_of($t) <= $today);
      $in7 = (new DateTimeImmutable($today))->modify('+6 days')->format('Y-m-d');
      $f = match ($list) {
        'inbox' => $inbox,
        'today' => fn($t) => $inToday($t) && $active($t),
        'next' => fn($t) => empty($t['when']) && !empty($t['nextAt']) && !$inToday($t) && $active($t),
        'upcoming' => fn($t) => ($dated($t) && $t['when'] > $today) || (empty($t['when']) && due_of($t) && due_of($t) > $today),
        'next7' => fn($t) => $inToday($t) || ($dated($t) && $t['when'] <= $in7) || (empty($t['when']) && due_of($t) && due_of($t) <= $in7),
        'anytime' => fn($t) => !$inbox($t) && ($t['when'] ?? null) !== 'someday' && !($dated($t) && $t['when'] > $today) && empty($t['waitingOn']) && $active($t),
        'someday' => fn($t) => ($t['when'] ?? null) === 'someday',
        'waiting' => fn($t) => !empty($t['waitingOn']),
        'logbook', 'all' => fn($t) => true,
        default => throw new InvalidArgumentException("Unknown list \"$list\""),
      };
      $wantOpen = $list !== 'logbook';
      $pid = !empty($a['project']) ? (find_by($ctx['project'], (string)$a['project'])['id'] ?? throw new InvalidArgumentException("No project \"{$a['project']}\"")) : null;
      $aid = !empty($a['area']) ? (find_by($ctx['area'], (string)$a['area'])['id'] ?? throw new InvalidArgumentException("No area \"{$a['area']}\"")) : null;
      $tid = !empty($a['tag']) ? (find_by($ctx['tag'], ltrim((string)$a['tag'], '#'))['id'] ?? throw new InvalidArgumentException("No tag \"{$a['tag']}\"")) : null;
      $q = (string)($a['search'] ?? '');
      $out = [];
      foreach ($tasks as $t) {
        if (($t['status'] === 'open') !== $wantOpen || !$f($t)) continue;
        if ($pid && $t['projectId'] !== $pid) continue;
        if ($aid && $t['areaId'] !== $aid && (($ctx['project'][$t['projectId'] ?? '']['areaId'] ?? null) !== $aid)) continue;
        if ($tid && !in_array($tid, $t['tagIds'] ?? [], true)) continue;
        if (!matches($t, $q, ['title', 'notes'])) continue;
        $out[] = $t;
      }
      if ($list === 'logbook') usort($out, fn($x, $y) => ($y['completedAt'] ?? 0) <=> ($x['completedAt'] ?? 0));
      if (in_array($list, ['upcoming', 'next7'], true)) usort($out, fn($x, $y) => strcmp(($dated($x) ? $x['when'] : due_of($x)) ?? '', ($dated($y) ? $y['when'] : due_of($y)) ?? ''));
      $limit = max(1, min(500, (int)($a['limit'] ?? 100)));
      return ['list' => $list, 'today' => $today, 'count' => count($out), 'tasks' => array_map(fn($t) => show_task($t, $ctx), array_slice($out, 0, $limit))];
    }
    case 'get_task': return ['task' => show_task(need($db, $u, $a, 'task'), ctx($db, $u), true)];
    case 'add_task': {
      $t = create_rec($db, $u, 'task', task_fields($db, $u, $cfg, $a, null));
      log_activity($db, $u, $t, [], true);
      return ['added' => show_task($t, ctx($db, $u), true)];
    }
    case 'update_task': {
      $cur = need($db, $u, $a, 'task'); unset($a['id']);
      $t = update_rec($db, $u, $cur, task_fields($db, $u, $cfg, $a, $cur));
      return ['updated' => show_task($t, ctx($db, $u), true)];
    }
    case 'complete_task': {
      $cur = need($db, $u, $a, 'task');
      $t = update_rec($db, $u, $cur, ['status' => 'done', 'completedAt' => $cur['status'] === 'done' ? $cur['completedAt'] : now_ms()]);
      return ['completed' => show_task($t, ctx($db, $u))];
    }
    case 'list_projects': {
      $ctx = ctx($db, $u); $open = []; $spent = [];
      foreach (load($db, $u, ['task']) as $t) {
        if (empty($t['projectId'])) continue;
        if ($t['status'] === 'open') $open[$t['projectId']] = ($open[$t['projectId']] ?? 0) + 1;
        if (!empty($t['focusMin'])) $spent[$t['projectId']] = ($spent[$t['projectId']] ?? 0) + $t['focusMin'];
      }
      foreach (load($db, $u, ['time']) as $r) if (!empty($r['projectId'])) $spent[$r['projectId']] = ($spent[$r['projectId']] ?? 0) + ($r['min'] ?? 0);
      $proj = fn($p) => array_filter(['id' => $p['id'], 'title' => $p['title'], 'open_todos' => $open[$p['id']] ?? 0, 'minutes_spent' => $spent[$p['id']] ?? null, 'deadline' => $p['deadline'] ?? null,
        'headings' => array_values(array_map(fn($h) => $h['title'], array_filter($ctx['heading'], fn($h) => $h['projectId'] === $p['id'])))], fn($v) => $v !== null && $v !== []);
      $live = array_filter($ctx['project'], fn($p) => $p['status'] === 'open');
      $areas = [];
      foreach ($ctx['area'] as $ar) $areas[] = ['id' => $ar['id'], 'title' => $ar['title'], 'projects' => array_values(array_map($proj, array_filter($live, fn($p) => $p['areaId'] === $ar['id'])))];
      return ['areas' => $areas,
        'projects_without_area' => array_values(array_map($proj, array_filter($live, fn($p) => empty($p['areaId']) || !isset($ctx['area'][$p['areaId']])))),
        'tags' => array_values(array_map(fn($t) => $t['title'], $ctx['tag'])),
        'note_folders' => array_values(array_map(fn($f) => $f['title'], load($db, $u, ['folder'])))];
    }
    case 'add_project': {
      $f = ['title' => trim((string)($a['title'] ?? '')), 'notes' => (string)($a['notes'] ?? '')];
      if ($f['title'] === '') throw new InvalidArgumentException('Give the project a title');
      if (!empty($a['area'])) $f['areaId'] = (find_by(load($db, $u, ['area']), (string)$a['area']) ?? throw new InvalidArgumentException("No area \"{$a['area']}\""))['id'];
      if (!empty($a['deadline'])) $f['deadline'] = to_date($a['deadline'], $cfg, false);
      $p = create_rec($db, $u, 'project', $f);
      return ['added' => ['id' => $p['id'], 'title' => $p['title']]];
    }
    case 'list_notes': {
      $folders = load($db, $u, ['folder']); $fid = null;
      if (!empty($a['folder'])) $fid = (find_by($folders, (string)$a['folder']) ?? throw new InvalidArgumentException("No folder \"{$a['folder']}\""))['id'];
      $notes = array_filter(load($db, $u, ['note']), fn($n) => (!$fid || $n['folderId'] === $fid) && matches($n, (string)($a['search'] ?? ''), ['title', 'body']));
      usort($notes, fn($x, $y) => ($y['updatedAt'] ?? 0) <=> ($x['updatedAt'] ?? 0));
      $limit = max(1, min(200, (int)($a['limit'] ?? 50)));
      return ['count' => count($notes), 'notes' => array_map(fn($n) => show_note($n, $folders, false), array_slice($notes, 0, $limit))];
    }
    case 'get_note': return ['note' => show_note(need($db, $u, $a, 'note'), load($db, $u, ['folder']), true)];
    case 'add_note': case 'update_note': {
      $folders = load($db, $u, ['folder']); $f = [];
      $cur = $name === 'update_note' ? need($db, $u, $a, 'note') : null;
      if (!empty($cur['enc']) && array_intersect(['title', 'body', 'append'], array_keys($a))) throw new InvalidArgumentException('This note is locked with a password. Its title and text can only be changed in the Daybook app.');
      if (array_key_exists('title', $a)) $f['title'] = trim((string)$a['title']);
      if (array_key_exists('body', $a)) {
        $f['body'] = (string)$a['body'];
        // Claude saw photos as "[photo]": put the real photos back in the same order.
        if ($cur && preg_match_all('/!\[[^\]]*\]\(data:image[^)]*\)/', (string)$cur['body'], $ph)) {
          $i = 0; $f['body'] = preg_replace_callback('/\[photo\]/', function () use (&$i, $ph) { return $ph[0][$i++] ?? '[photo]'; }, $f['body']);
        }
      }
      if (!empty($a['append'])) $f['body'] = rtrim($f['body'] ?? $cur['body'] ?? '') . "\n\n" . (string)$a['append'];
      if (array_key_exists('folder', $a)) {
        $fn = trim((string)$a['folder']);
        if ($fn === '') $f['folderId'] = null;
        else { $fo = find_by($folders, $fn) ?? create_rec($db, $u, 'folder', ['title' => $fn]); $folders[$fo['id']] = $fo; $f['folderId'] = $fo['id']; }
      }
      $n = $cur ? update_rec($db, $u, $cur, $f) : create_rec($db, $u, 'note', $f);
      return [$cur ? 'updated' : 'added' => show_note($n, $folders, false)];
    }
  }
  throw new InvalidArgumentException("Unknown tool $name");
}
