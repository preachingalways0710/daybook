#!/usr/bin/env bash
# Run from repo root. Requires Python Playwright + WebKit, PHP PDO MySQL,
# mbstring and an empty local MariaDB database. A fresh prefix is used per run.
# Set TEST_DATABASE, TEST_USER, TEST_PASSWORD and optionally TEST_PORT.
set -eu
: "${TEST_DATABASE:?Use an isolated local test database}" "${TEST_USER:?}"
tmp=$(mktemp -d)
cp -r api js index.html css icons manifest.webmanifest sw.js "$tmp/"
sed 's#https://todo.brazilministry.com/api/#/api/#' js/config.js > "$tmp/js/config.js"
cat > "$tmp/api/config.php" <<'PHP'
<?php
return ['host'=>'127.0.0.1;port='.(getenv('TEST_PORT') ?: '3306'),
        'name'=>getenv('TEST_DATABASE'), 'user'=>getenv('TEST_USER'),
        'pass'=>getenv('TEST_PASSWORD') ?: '', 'prefix'=>getenv('TEST_PREFIX')];
PHP
export TEST_PREFIX="test_${RANDOM}_${RANDOM}_"
php -S 127.0.0.1:8000 -t "$tmp" >"$tmp/server.log" 2>&1 &
server=$!
trap 'kill "$server" 2>/dev/null || true; rm -rf "$tmp"' EXIT
sleep 1
kill -0 "$server"
set -o pipefail
php -r '
require "api/lib.php";
$db=connect(require $argv[1]);
foreach(["a","b","c"] as $id) {
  $db->prepare("INSERT INTO #__users (id,email,pass_hash) VALUES (?,?,?)")->execute([$id,"$id@example.test","unused"]);
  $tokens[$id]=new_session($db,$id);
}
echo json_encode($tokens);
' "$tmp/api/config.php" | python tests/handoff.py
