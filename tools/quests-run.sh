#!/bin/sh
# one shot: server, headless chrome, the quest run, then clean up. usage: sh tools/quests-run.sh happy
set -e
MODE="${1:-happy}"
VP="${2:-desktop}"
case "$VP" in phone) SZ="390,844";; phonel) SZ="844,390";; *) SZ="900,430";; esac
cd /downloads/quests
pkill -f remote-debugging-port=9333 2>/dev/null || true; sleep 1; PROF=$(mktemp -d /tmp/qprof.XXXX); rm -f /tmp/srv.log
OPEN_ACCESS=1 ROOM_STORE=memory PORT=3011 nohup node server.js > /tmp/srv.log 2>&1 &
SRV=$!
sleep 2.5
google-chrome --headless=new --no-sandbox --disable-gpu --disable-dev-shm-usage --window-size=$SZ \
  --remote-debugging-port=9333 --user-data-dir=$PROF about:blank > /tmp/chrome.log 2>&1 &
CHR=$!
sleep 4
if [ "$MODE" = old ]; then QBASE=http://127.0.0.1:3011 node tools/quests-old.mjs || true; else QBASE=http://127.0.0.1:3011 QVP="$VP" node tools/quests-e2e.mjs "$MODE" || true; fi
kill $CHR 2>/dev/null || true
kill $SRV 2>/dev/null || true
pkill -f 'remote-debugging-port=9333' 2>/dev/null || true
pkill -f 'node server.js' 2>/dev/null || true
