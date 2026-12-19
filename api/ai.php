<?php
// AI inside Daybook: each person pastes their own API key (Groq, Claude or OpenAI) in
// Settings › AI. The key is kept here on the server, per person, and is never sent back
// to the app (only its last 4 characters), so people you share projects with can't see
// or use it. The app sends the prompt; this file adds the key and calls the provider.
//
//   GET  ai                                   {provider, model, hasKey, hint, used}
//   POST ai {do:'save', provider, key?, model?}   key left empty keeps the saved one
//   POST ai {do:'off'}                        forget the key
//   POST ai {do:'test'}                       one tiny call → {ok, text}
//   POST ai {do:'run', system, prompt, json?} → {text} (json: the reply must be a JSON object)
//   POST ai_audio  raw recording body (Content-Type audio/mp4, audio/webm…) → {text}
//                  speech to text with Whisper (Groq or OpenAI keys; Claude has no speech API)
declare(strict_types=1);

const AI_PROVIDERS = [
  // key => [chat URL, default model]
  'groq' => ['https://api.groq.com/openai/v1/chat/completions', 'openai/gpt-oss-120b'],
  'claude' => ['https://api.anthropic.com/v1/messages', 'claude-haiku-5-5'],
  'openai' => ['https://api.openai.com/v1/chat/completions', 'gpt-4.1-mini'],
];
const AI_MAX_PROMPT = 60000;     // characters sent per call
const AI_MAX_PER_DAY = 200;      // calls per person per day, so a stuck page can't burn a paid key

function ai_get(PDO $db, string $uid): array { $j = setting($db, 'ai:' . $uid); $c = $j ? json_decode($j, true) : null; return is_array($c) ? $c : []; }
function ai_put(PDO $db, string $uid, ?array $c): void {
  if ($c === null) { $db->prepare('DELETE FROM #__settings WHERE name = ?')->execute(['ai:' . $uid]); return; }
  $db->prepare('REPLACE INTO #__settings (name, value) VALUES (?, ?)')->execute(['ai:' . $uid, json_encode($c)]);
}
function ai_status(array $c): array {
  $p = $c['provider'] ?? 'groq';
  $day = gmdate('Y-m-d');
  return ['provider' => $p, 'model' => $c['model'] ?? '', 'defaultModel' => AI_PROVIDERS[$p][1] ?? '',
    'hasKey' => !empty($c['key']), 'hint' => empty($c['key']) ? '' : substr($c['key'], -4),
    'used' => ($c['day'] ?? '') === $day ? (int)($c['n'] ?? 0) : 0];
}

function ai_api(PDO $db, array $u, array $in): array {
  $c = ai_get($db, $u['id']);
  $do = (string)($in['do'] ?? '');
  if ($do === '' ) return ai_status($c);
  if ($do === 'save') {
    $p = (string)($in['provider'] ?? 'groq');
    if (!isset(AI_PROVIDERS[$p])) fail(400, 'Unknown AI provider');
    $key = trim((string)($in['key'] ?? ''));
    if ($key === '' && ($c['provider'] ?? '') !== $p) $c['key'] = '';   // a different provider needs its own key
    if ($key !== '') {
      if (strlen($key) > 300 || preg_match('/\s/', $key)) fail(400, 'That doesn’t look like an API key');
      $c['key'] = $key;
    }
    $c['provider'] = $p;
    $c['model'] = substr(trim((string)($in['model'] ?? '')), 0, 100);
    ai_put($db, $u['id'], $c);
    return ai_status($c);
  }
  if ($do === 'off') { ai_put($db, $u['id'], null); return ai_status([]); }
  if (empty($c['key'])) fail(400, 'Add your AI key in Settings › AI first');
  if ($do === 'test') return ['ok' => true, 'text' => ai_call($db, $u['id'], $c, 'Reply with one short friendly sentence.', 'Say hello to Daybook.', false)];
  if ($do === 'run') {
    $sys = (string)($in['system'] ?? ''); $prompt = (string)($in['prompt'] ?? '');
    if ($prompt === '') fail(400, 'Nothing to send');
    if (strlen($sys) + strlen($prompt) > AI_MAX_PROMPT) fail(400, 'That’s too long for one go. Try a shorter piece.');
    return ['text' => ai_call($db, $u['id'], $c, $sys, $prompt, !empty($in['json']))];
  }
  fail(400, 'Unknown AI action');
}

function ai_call(PDO $db, string $uid, array $c, string $sys, string $prompt, bool $json): string {
  $day = gmdate('Y-m-d');
  $n = ($c['day'] ?? '') === $day ? (int)($c['n'] ?? 0) : 0;
  if ($n >= AI_MAX_PER_DAY) fail(429, 'Daily AI limit reached in Daybook (' . AI_MAX_PER_DAY . '). It resets tomorrow.');
  $c['day'] = $day; $c['n'] = $n + 1;
  ai_put($db, $uid, $c);

  $p = $c['provider'] ?? 'groq';
  [$url, $def] = AI_PROVIDERS[$p] ?? AI_PROVIDERS['groq'];
  $model = ($c['model'] ?? '') !== '' ? $c['model'] : $def;
  if ($p === 'claude') {
    $headers = ['Content-Type: application/json', 'x-api-key: ' . $c['key'], 'anthropic-version: 2023-06-01'];
    $body = ['model' => $model, 'max_tokens' => 2048, 'messages' => [['role' => 'user', 'content' => $prompt]]];
    if ($sys !== '') $body['system'] = $sys . ($json ? "\nReply with one JSON object only, no other text." : '');
  } else {
    $headers = ['Content-Type: application/json', 'Authorization: Bearer ' . $c['key']];
    $msgs = [];
    if ($sys !== '' || $json) $msgs[] = ['role' => 'system', 'content' => $sys . ($json ? "\nReply with one JSON object only." : '')];
    $msgs[] = ['role' => 'user', 'content' => $prompt];
    $body = ['model' => $model, 'messages' => $msgs, 'temperature' => 0.3];
    if ($json) $body['response_format'] = ['type' => 'json_object'];
    if ($p === 'groq' && str_starts_with($model, 'openai/gpt-oss')) { $body['reasoning_effort'] = 'low'; $body['max_completion_tokens'] = 4096; unset($body['temperature']); }
    elseif ($p === 'openai') $body['max_completion_tokens'] = 2048; else $body['max_tokens'] = 2048;
  }
  $ch = curl_init($url);
  curl_setopt_array($ch, [CURLOPT_POST => true, CURLOPT_HTTPHEADER => $headers, CURLOPT_POSTFIELDS => json_encode($body),
    CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 90, CURLOPT_CONNECTTIMEOUT => 10]);
  $res = (string)curl_exec($ch);
  $code = (int)curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
  $err = curl_error($ch);
  curl_close($ch);
  $name = ['groq' => 'Groq', 'claude' => 'Claude', 'openai' => 'OpenAI'][$p] ?? 'The AI';
  if ($code === 0) fail(502, "Couldn’t reach $name: $err");
  $d = json_decode($res, true) ?: [];
  if ($code === 401 || $code === 403) fail(400, "$name didn’t accept the key. Check it in Settings › AI.");
  if ($code === 429) fail(429, "$name says you’ve hit its limit for now. Wait a minute and try again.");
  if ($code >= 400) { $e = $d['error'] ?? null; fail(502, "$name: " . substr(is_array($e) ? (string)($e['message'] ?? "error $code") : (string)($e ?? "error $code"), 0, 300)); }
  $text = $p === 'claude'
    ? implode('', array_map(fn($b) => ($b['type'] ?? '') === 'text' ? (string)$b['text'] : '', $d['content'] ?? []))
    : (string)($d['choices'][0]['message']['content'] ?? '');
  return trim($text);
}

// ---------- speech to text (Ramble's record button) ----------
const AI_MAX_AUDIO = 24 * 1024 * 1024;   // Groq's free tier takes files up to 25 MB
function ai_audio(PDO $db, array $u): array {
  $c = ai_get($db, $u['id']);
  if (empty($c['key'])) fail(400, 'Add your AI key in Settings › AI first');
  $p = $c['provider'] ?? 'groq';
  if ($p === 'claude') fail(400, 'Claude can’t listen to recordings. Use a Groq (free) or OpenAI key for the record button, or the keyboard’s mic.');
  $len = (int)($_SERVER['CONTENT_LENGTH'] ?? 0);
  if ($len <= 0) fail(400, 'The recording was empty');
  if ($len > AI_MAX_AUDIO) fail(413, 'That recording is too long. Try under 20 minutes.');
  $type = strtolower(explode(';', (string)($_SERVER['CONTENT_TYPE'] ?? 'audio/webm'))[0]);
  $ext = ['audio/mp4' => 'm4a', 'audio/x-m4a' => 'm4a', 'audio/m4a' => 'm4a', 'audio/aac' => 'm4a', 'video/mp4' => 'mp4', 'audio/webm' => 'webm', 'video/webm' => 'webm',
    'audio/ogg' => 'ogg', 'audio/mpeg' => 'mp3', 'audio/wav' => 'wav', 'audio/x-wav' => 'wav'][$type] ?? 'webm';
  $tmp = tempnam(sys_get_temp_dir(), 'dbv');
  $src = fopen('php://input', 'rb'); $dst = fopen($tmp, 'wb');
  $n = stream_copy_to_stream($src, $dst, AI_MAX_AUDIO + 1); fclose($src); fclose($dst);
  if (!$n || $n > AI_MAX_AUDIO) { @unlink($tmp); fail(400, 'Upload failed'); }

  $day = gmdate('Y-m-d');
  $cnt = ($c['day'] ?? '') === $day ? (int)($c['n'] ?? 0) : 0;
  if ($cnt >= AI_MAX_PER_DAY) { @unlink($tmp); fail(429, 'Daily AI limit reached in Daybook (' . AI_MAX_PER_DAY . '). It resets tomorrow.'); }
  $c['day'] = $day; $c['n'] = $cnt + 1; ai_put($db, $u['id'], $c);

  [$url, $model, $name] = $p === 'openai'
    ? ['https://api.openai.com/v1/audio/transcriptions', 'whisper-1', 'OpenAI']
    : ['https://api.groq.com/openai/v1/audio/transcriptions', 'whisper-large-v3-turbo', 'Groq'];
  $ch = curl_init($url);
  curl_setopt_array($ch, [CURLOPT_POST => true, CURLOPT_HTTPHEADER => ['Authorization: Bearer ' . $c['key']],
    CURLOPT_POSTFIELDS => ['file' => new CURLFile($tmp, $type, 'ramble.' . $ext), 'model' => $model, 'response_format' => 'json', 'temperature' => '0',
      'prompt' => 'A to-do list, spoken in English or Portuguese.'],
    CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 120, CURLOPT_CONNECTTIMEOUT => 10]);
  $res = (string)curl_exec($ch);
  $code = (int)curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
  $err = curl_error($ch);
  curl_close($ch);
  @unlink($tmp);
  if ($code === 0) fail(502, "Couldn’t reach $name: $err");
  $d = json_decode($res, true) ?: [];
  if ($code === 401 || $code === 403) fail(400, "$name didn’t accept the key. Check it in Settings › AI.");
  if ($code === 429) fail(429, "$name says you’ve hit its limit for now. Wait a minute and try again.");
  if ($code >= 400) { $e = $d['error'] ?? null; fail(502, "$name: " . substr(is_array($e) ? (string)($e['message'] ?? "error $code") : (string)($e ?? "error $code"), 0, 300)); }
  return ['text' => trim((string)($d['text'] ?? ''))];
}
