#!/bin/bash
# Uruchamia wszystkie testy w przeglądarce po kolei. Wymaga: npm install (w tym folderze) i Playwright z Chromium.
cd "$(dirname "$0")"
status=0
for t in games features online poker-play poker-online poker-look; do
  echo "===== $t"
  if [ "$t" = "poker-play" ]; then
    timeout 600 node $t.test.js tournament || status=1
    timeout 600 node $t.test.js cash || status=1
  else
    timeout 900 node $t.test.js || status=1
  fi
done
exit $status
