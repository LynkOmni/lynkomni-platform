#!/usr/bin/env bash
# Runs several test modules side by side, one process each, and fails when any of them fails (v0.404.1). The layout parts use it: one
# after the other, the two big screen checks took 22 of a part's 25 minutes and two parts were stopped by their time limit.
#   bash tools/ci/together.sh tests.test_layout_i18n tests.test_fit_guard
set -u
[ "$#" -gt 0 ] || { echo "name at least one test module"; exit 2; }
out=$(mktemp -d); pids=(); names=("$@")
for m in "${names[@]}"; do python -m unittest "$m" > "$out/$m.log" 2>&1 & pids+=("$!"); done
bad=0
for i in "${!names[@]}"; do
  if wait "${pids[$i]}"; then word=passed; else word=FAILED; bad=1; fi
  echo "===== ${names[$i]}: $word"; cat "$out/${names[$i]}.log"
done
rm -rf "$out"
exit "$bad"
