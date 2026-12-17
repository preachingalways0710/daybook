<?php
// Email to Inbox: a mailbox on the server (made in hPanel › Emails, e.g. daybook@brazilministry.com).
// cron.php checks it every minute. A message from a Daybook user's own email address becomes a to-do
// in that person's Inbox: the subject is the title (Fwd:/Re: removed), the text goes in its notes.
// Messages from anyone else are thrown away. The owner sets the address and password in Settings.
declare(strict_types=1);

function mailin_cfg(PDO $db): ?array { $j = setting($db, 'mail_in'); $c = $j ? json_decode($j, true) : null; return is_array($c) && !empty($c['address']) ? $c : null; }
function mailin_open(string $host, string $user, string $pass) {
  return @imap_open('{' . $host . ':993/imap/ssl}INBOX', $user, $pass, 0, 1, ['DISABLE_AUTHENTICATOR' => 'GSSAPI']);
}
function mailin_note(PDO $db, string $addr, string $result): void {
  $db->prepare('REPLACE INTO #__settings (name, value) VALUES (?, ?)')->execute(['mail_in_try', json_encode(['at' => gmdate('c'), 'address' => $addr, 'result' => $result])]);
}
function mailin_api(PDO $db, array $u, array $in): array {
  $cfg = mailin_cfg($db); $owner = is_admin($db, $u);
  if (($in['do'] ?? '') === 'save') {
    if (!$owner) fail(403, 'Only the owner can set this up');
    $addr = strtolower(trim((string)($in['address'] ?? '')));
    if ($addr === '' && ($in['password'] ?? '') !== '') fail(400, 'Enter the mailbox address too, like daybook@brazilministry.com');
    if ($addr === '') { $db->prepare('DELETE FROM #__settings WHERE name = ?')->execute(['mail_in']); return ['address' => '', 'owner' => true]; }
    if (!filter_var($addr, FILTER_VALIDATE_EMAIL)) fail(400, 'Enter the mailbox address, like daybook@brazilministry.com');
    $pass = (string)($in['password'] ?? '');
    if ($pass === '' && $cfg && $cfg['address'] === $addr) $pass = (string)$cfg['password'];
    if ($pass === '') fail(400, 'Enter the mailbox password');
    $host = preg_replace('/[^a-z0-9.-]/i', '', (string)($in['host'] ?? '')) ?: 'imap.hostinger.com';
    if (!function_exists('imap_open')) fail(500, 'This server cannot read email (no IMAP)');
    $m = mailin_open($host, $addr, $pass);
    if (!$m) {
      $e = imap_last_error() ?: 'unknown error'; imap_errors();
      mailin_note($db, $addr, $e);   // so a failed try can be looked up later (never the password)
      fail(400, stripos($e, 'auth') !== false ? 'The mailbox password was not accepted. Copy it again from Hostinger › Emails and paste it here.' : 'Could not sign in to that mailbox: ' . $e);
    }
    imap_close($m); imap_errors(); imap_alerts();
    mailin_note($db, $addr, 'ok');
    $db->prepare('REPLACE INTO #__settings (name, value) VALUES (?, ?)')->execute(['mail_in', json_encode(['address' => $addr, 'password' => $pass, 'host' => $host])]);
    return ['address' => $addr, 'owner' => true, 'ok' => true];
  }
  return ['address' => $cfg['address'] ?? '', 'owner' => $owner];
}

function mailin_decode(string $s, int $enc, string $charset): string {
  if ($enc === 3) $s = base64_decode($s); elseif ($enc === 4) $s = quoted_printable_decode($s);
  if ($charset && strtoupper($charset) !== 'UTF-8') { $c = @mb_convert_encoding($s, 'UTF-8', $charset); if ($c !== false) $s = $c; }
  return $s;
}
// The message text: the first text/plain part, or text/html with the tags removed.
function mailin_text($m, int $num): string {
  $st = imap_fetchstructure($m, $num); $found = ['plain' => null, 'html' => null];
  $walk = function ($p, string $sec) use (&$walk, $m, $num, &$found) {
    if (!empty($p->parts)) { foreach ($p->parts as $i => $sub) $walk($sub, $sec === '' ? (string)($i + 1) : "$sec." . ($i + 1)); return; }
    if ((int)$p->type !== 0) return;
    $kind = strtolower((string)($p->subtype ?? '')) === 'html' ? 'html' : 'plain';
    if ($found[$kind] !== null) return;
    $cs = ''; foreach (array_merge($p->parameters ?? [], $p->dparameters ?? []) as $x) if (strtolower($x->attribute) === 'charset') $cs = $x->value;
    $found[$kind] = mailin_decode((string)imap_fetchbody($m, $num, $sec === '' ? '1' : $sec, FT_PEEK), (int)$p->encoding, $cs);
  };
  $walk($st, '');
  $t = $found['plain'] ?? ($found['html'] !== null ? html_entity_decode(strip_tags(preg_replace('/<(br|\/p|\/div|\/li)[^>]*>/i', "\n", $found['html'])), ENT_QUOTES, 'UTF-8') : '');
  $t = preg_replace("/\r\n?/", "\n", $t);
  return trim(preg_replace("/\n{3,}/", "\n\n", $t));
}
function mailin_poll(PDO $db): int {
  $cfg = mailin_cfg($db);
  if (!$cfg || !function_exists('imap_open')) return 0;
  $m = mailin_open((string)($cfg['host'] ?? 'imap.hostinger.com'), (string)$cfg['address'], (string)$cfg['password']);
  if (!$m) { error_log('daybook mailin: ' . imap_last_error()); imap_errors(); return 0; }
  $n = 0;
  foreach (array_slice(imap_search($m, 'UNSEEN') ?: [], 0, 20) as $num) {
    $h = imap_headerinfo($m, $num);
    $f = $h->from[0] ?? null;
    $from = $f ? strtolower(($f->mailbox ?? '') . '@' . ($f->host ?? '')) : '';
    $raw = (string)imap_fetchheader($m, $num);
    // A forged sender is dropped: when the mail server checked it, SPF or DKIM must pass.
    $forged = preg_match('/^Authentication-Results:(.+?)(?=^\S)/ims', $raw, $ar) && !preg_match('/\b(dkim|spf)=pass\b/i', $ar[1]);
    $u = $from && !$forged ? one($db, 'SELECT id, email FROM #__users WHERE email = ?', [$from]) : null;
    if ($u) {
      $subject = trim(iconv_mime_decode((string)($h->subject ?? ''), ICONV_MIME_DECODE_CONTINUE_ON_ERROR, 'UTF-8') ?: '');
      $subject = trim(preg_replace('/^((fwd?|fw|enc|res?|re|tr|wg)\s*:\s*)+/i', '', $subject)) ?: 'Email to do';
      $body = mailin_text($m, $num);
      try { capture($db, $u, ['title' => $subject, 'notes' => mb_substr("✉️ Emailed in " . date('M j') . "\n\n" . $body, 0, 20000)]); $n++; }
      catch (Throwable $e) { error_log('daybook mailin capture: ' . $e->getMessage()); }
    }
    imap_delete($m, (string)$num);
  }
  imap_expunge($m); imap_close($m); imap_errors(); imap_alerts();
  return $n;
}
