#!/bin/bash
# Wszystkie testy w przeglądarce, równolegle (domyślnie po 3 naraz; zmień: JOBS=2 bash run-all.sh).
# Wymaga: npm install (w tym folderze) i Playwright z Chromium.
cd "$(dirname "$0")"
run() { name="$1"; file="run-${name// /-}.out"; timeout 600 node $2 > "$file" 2>&1; code=$?; echo "== $name: $([ $code = 0 ] && ! grep -qE 'PROBLEMS|FAILED|PAGEERROR|MISMATCH|leakToB: true' "$file" && echo OK || echo BŁĄD — patrz tests/browser/$file)"; }
export -f run
printf '%s\n' "gra-makao|games.test.js makao" "gra-kocia-ekipa|games.test.js saboteur" "gra-remik|games.test.js rummy" "gra-poker|games.test.js poker" \
  "funkcje|features.test.js" "makao-online|online.test.js" "telefon|phone-fit.test.js" "telefon-makao|makao-fit.test.js" "poker-turniej|poker-play.test.js tournament" "poker-ciagla|poker-play.test.js cash" \
  "poker-stol|poker-table.test.js" "poker-powtorka|poker-replay.test.js" "poker-online|poker-online.test.js" "poker-czas-na-ruch|poker-online.test.js timer" "wyglad|look.test.js" "remik|rummy.test.js" "remik-online|rummy-online.test.js" \
  | xargs -P "${JOBS:-3}" -I{} bash -c 'IFS="|" read -r n c <<< "{}"; run "$n" "$c"' | tee run-summary.out
! grep -q "BŁĄD" run-summary.out
