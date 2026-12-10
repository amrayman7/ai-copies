#!/bin/sh
# Local verification without a deploy: start the app, drive it in headless Chrome, print what it saw.
# usage: sh tools/localtest.sh /tmp/check.js [/tmp/pre.js]
set -e
CHECK="${1:?need a check file}"
PRE="${2:-}"
cd "$(dirname "$0")/.."
ROOM_STORE=memory nohup node server.js > /tmp/srv.log 2>&1 &
sleep 2
PW=$(grep -o 'owner-[A-Za-z0-9]*' /tmp/srv.log | head -1)
sed -i "s/__PW__/$PW/" "$CHECK"
[ -n "$PRE" ] && sed -i "s/__PW__/$PW/" "$PRE"
nohup google-chrome --headless=new --no-sandbox --disable-gpu --disable-dev-shm-usage \
  --remote-debugging-port=9222 --user-data-dir=/tmp/cprof-run about:blank > /tmp/chrome.log 2>&1 &
sleep 5
node tools/localtest-cdp.mjs 'http://127.0.0.1:3000/?rname=tester&rjob=%D9%85%D8%B7%D9%88%D8%B1#/' "$CHECK" "$PRE" || true
pkill -f 'google-chrome' || true
pkill -f 'node server.js' || true
