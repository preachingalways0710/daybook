<?php
// Reading and changing Daybook records on the server, for the Claude connector
// (mcp.php) and the Apple Shortcut (index.php?a=capture). Changes go through
// push_records(), so they merge field by field exactly like an app device and
// show up in the app at its next sync.
declare(strict_types=1);

const DEVICE = 'server-assistant';
const DEFAULTS = [
  'task' => ['title' => '', 'notes' => '', 'when' => null, 'nextAt' => null, 'deadline' => null, 'projectId' => null, 'headingId' => null, 'areaId' => null,
             'tagIds' => [], 'checklist' => [], 'waitingOn' => null, 'assignee' => null, 'focusMin' => 0, 'status' => 'open', 'completedAt' => null, 'order' => 0],
  'project' => ['title' => '', 'notes' => '', 'areaId' => null, 'when' => null, 'deadline' => null, 'tagIds' => [], 'status' => 'open', 'completedAt' => null, 'order' => 0, 'color' => '#2f6fe4'],
  'area' => ['title' => '', 'order' => 0],
  'heading' => ['title' => '', 'projectId' => null, 'order' => 0],
  'tag' => ['title' => '', 'order' => 0],
  'note' => ['title' => '', 'body' => '', 'folderId' => null, 'projectId' => null, 'areaId' => null, 'taskId' => null, 'pinned' => false, 'order' => 0],
  'folder' => ['title' => '', 'order' => 0],
  'activity' => ['taskId' => null, 'projectId' => null, 'text' => '', 'by' => '', 'order' => 0],
];

// Milliseconds, never going backwards within one request.
function now_ms(): int { static $last = 0; $last = max((int)floor(microtime(true) * 1000), $last + 1); return $last; }

// Mike's "today" (Rondônia). config.php may set 'timezone'.
function today_iso(array $cfg): string {
  return (new DateTimeImmutable('now', new DateTimeZone($cfg['timezone'] ?? 'America/Porto_Velho')))->format('Y-m-d');
}

// Every live record of these types the user can see (own + shared projects), by id.
// $like narrows it in the database, e.g. '%"waitingOn":{%'.
function load(PDO $db, array $u, array $types, string $like = '%'): array {
  $in = implode(',', array_fill(0, count($types), '?'));
  $st = $db->prepare(
    "SELECT data FROM #__records
     WHERE type IN ($in) AND data LIKE ? AND (owner_id = ?
       OR scope IN (SELECT id FROM (SELECT id FROM #__records WHERE type = 'project' AND owner_id = ?) own)
       OR scope IN (SELECT project_id FROM #__project_members WHERE email = ?))");
  $st->execute([...$types, $like, $u['id'], $u['id'], $u['email']]);
  $out = [];
  foreach ($st->fetchAll(PDO::FETCH_COLUMN) as $j) {
    $r = json_decode($j, true);
    if (is_array($r) && empty($r['deleted'])) $out[$r['id']] = $r;
  }
  uasort($out, fn($a, $b) => ($a['order'] ?? 0) <=> ($b['order'] ?? 0));
  return $out;
}

function get_rec(PDO $db, array $u, string $id, string $type): ?array {
  $row = one($db, 'SELECT owner_id, scope, data FROM #__records WHERE id = ? AND type = ?', [$id, $type]);
  if (!$row || ($row['owner_id'] !== $u['id'] && !can_access($db, $u, $row['scope']))) return null;
  $r = json_decode($row['data'], true);
  return empty($r['deleted']) ? $r : null;
}

function write(PDO $db, array $u, array $rec): void {
  $res = push_records($db, $u, [json_decode(json_encode($rec, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES))]);
  if ($res['skipped']) throw new RuntimeException('Daybook did not accept that change (no access to that project?)');
}

// New to-dos go to the top of whatever list they land in (Mike, Dec 19), like the app's topOrder().
function top_order(PDO $db, array $u, int $t): int {
  $min = $t;
  foreach (load($db, $u, ['task']) as $r) if (($r['status'] ?? 'open') === 'open' && isset($r['order']) && is_numeric($r['order'])) $min = min($min, (int)floor((float)$r['order']));
  return $min - 1000;
}
function create_rec(PDO $db, array $u, string $type, array $fields): array {
  $t = now_ms();
  $rec = array_merge(DEFAULTS[$type], $fields, ['id' => uuid4(), 'type' => $type, 'createdAt' => $t, 'updatedAt' => $t, 'deviceId' => DEVICE, 'deleted' => false]);
  if (!$rec['order']) $rec['order'] = $type === 'task' ? top_order($db, $u, $t) : $t;
  $rec['clock'] = (object)array_fill_keys(array_keys(DEFAULTS[$type]), $t);
  write($db, $u, $rec);
  return $rec;
}

// Only the changed fields travel, each with a new clock, like store.update().
function update_rec(PDO $db, array $u, array $cur, array $patch, string $via = 'via assistant'): array {
  $t = now_ms(); $send = ['id' => $cur['id'], 'type' => $cur['type'], 'updatedAt' => $t, 'deviceId' => DEVICE, 'clock' => []];
  foreach ($patch as $k => $v) {
    if (($cur[$k] ?? null) === $v) continue;
    $send[$k] = $v; $send['clock'][$k] = $t; $cur[$k] = $v;
  }
  if (!$send['clock']) return $cur;
  $send['clock'] = (object)$send['clock'];
  write($db, $u, $send);
  if ($cur['type'] === 'task') log_activity($db, $u, $cur, array_keys((array)$send['clock']), false, $via);
  return $cur;
}

// Shared projects keep a "who changed what" log (same texts as js/team.js).
function log_activity(PDO $db, array $u, array $t, array $keys, bool $isNew = false, string $via = 'via assistant'): void {
  if (empty($t['projectId']) || !one($db, 'SELECT 1 FROM #__project_members WHERE project_id = ? LIMIT 1', [$t['projectId']])) return;
  $q = '"' . ($t['title'] ?: 'New To-Do') . '"';
  $texts = [];
  if ($isNew) $texts[] = "added $q";
  else {
    if (in_array('status', $keys, true)) $texts[] = ($t['status'] === 'done' ? 'completed ' : ($t['status'] === 'canceled' ? 'canceled ' : 'reopened ')) . $q;
    if (in_array('projectId', $keys, true)) $texts[] = "moved $q into this project";
    if (in_array('when', $keys, true) && $t['when'] && $t['when'] !== 'someday') $texts[] = "scheduled $q for {$t['when']}";
  }
  foreach ($texts as $x) create_rec($db, $u, 'activity', ['projectId' => $t['projectId'], 'taskId' => $t['id'], 'text' => "$x ($via)", 'by' => $u['email']]);
}

// A project/area/folder/tag given by id or by (case-insensitive) title.
function find_by(array $recs, string $ref): ?array {
  $ref = trim($ref);
  if ($ref === '') return null;
  if (isset($recs[$ref])) return $recs[$ref];
  foreach ($recs as $r) if (mb_strtolower($r['title'] ?? '') === mb_strtolower($ref)) return $r;
  foreach ($recs as $r) if (str_starts_with($r['id'], $ref) && strlen($ref) >= 6) return $r;
  return null;
}

// Quick capture: a new to-do in the Inbox (Apple Shortcut / Siri).
function capture(PDO $db, array $u, array $in): array {
  $title = trim((string)($in['title'] ?? ''));
  if ($title === '') fail(400, 'Send a title');
  $f = ['title' => mb_substr($title, 0, 500), 'notes' => mb_substr(trim((string)($in['notes'] ?? '')), 0, 20000)];
  $when = trim((string)($in['when'] ?? ''));
  // "2026-12-24", or a due date with time from the Reminders Shortcut ("2026-12-24T09:30:00-04:00"):
  // the date becomes When, a time other than midnight (all-day reminders) becomes a reminder at that time.
  if (preg_match('/^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}):(\d{2}))?/', $when, $m)) {
    $f['when'] = $m[1];
    if (!empty($m[2]) && "$m[2]:$m[3]" !== '00:00') {
      try { $f['remindAt'] = (new DateTimeImmutable($when))->getTimestamp() * 1000; $f['remindTime'] = "$m[2]:$m[3]"; $f['remindBy'] = $u['email']; }
      catch (Exception $e) { /* unreadable time: keep the date only */ }
    }
  }
  else $f['captured'] = true;   // the app reads typed dates and #tags in the title ("Call Pedro friday #church")
  $f['order'] = -now_ms();   // top of the Inbox, newest first
  $t = create_rec($db, $u, 'task', $f);
  return ['ok' => true, 'id' => $t['id'], 'title' => $t['title']];
}
