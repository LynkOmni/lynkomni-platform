#!/usr/bin/env bash
# Runs the checks of .github/workflows/ci.yml on this machine, job by job, for the time GitHub Actions cannot run them
# (owner decision 2026-12-09: merge on local results while Actions is locked by a pending GitHub payment).
# Usage: bash tools/ci/local_ci.sh [out_dir]   -> one log per job in out_dir and a summary in out_dir/summary.txt
# Swift (ios) and CodeQL need GitHub's runners; they are reported as skipped. Layout parts run two at a time.
set -u
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"; cd "$ROOT"
OUT="${1:-/tmp/local-ci}"; mkdir -p "$OUT"; : > "$OUT/summary.txt"
job() { local name="$1"; shift; if (cd "$ROOT" && bash -c "$*") > "$OUT/$name.log" 2>&1; then echo "pass $name" >> "$OUT/summary.txt"; else echo "FAIL $name" >> "$OUT/summary.txt"; fi; }
layout() {
  local k="$1" extra=""
  case "$k" in 1) extra="tests.test_speed_budget";; 2) extra="tests.test_device_shell tests.test_business_app tests.test_placements";;
    3) extra="tests.test_turning tests.test_panel_pin tests.test_choosers tests.test_panels tests.test_keyboard tests.test_kiosk_language";;
    4) extra="tests.test_history_walk";; 5) extra="tests.test_typing_stays";; 6) extra="tests.test_storage_browser";; 7) extra="tests.test_outlinks";; esac
  job "layout-part-$k" "LAYOUT_SHARD=$k/8 python3 -m unittest tests.test_layout_i18n tests.test_fit_guard ${extra}"
}
job typescript "cd ts && npx tsc -p tsconfig.ci.json && node --test 'dist/test/*.test.js' && cd .. && TSC=ts/node_modules/.bin/tsc node web/build.mjs --check"
# the browser tests run in the layout parts below (GitHub's python job has no browser, so they skip there)
job python-reference "python3 -m pytest -q tests -p no:cacheprovider --ignore=tests/test_layout_i18n.py --ignore=tests/test_fit_guard.py --ignore=tests/test_turning.py --ignore=tests/test_panels.py --ignore=tests/test_history_walk.py --ignore=tests/test_typing_stays.py --ignore=tests/test_panel_pin.py --ignore=tests/test_choosers.py --ignore=tests/test_keyboard.py --ignore=tests/test_kiosk_language.py --ignore=tests/test_storage_browser.py --ignore=tests/test_outlinks.py --ignore=tests/test_speed_budget.py && python3 contract/tools/validate_contract.py"
job providers "python3 providers/check.py && python3 -m unittest tests.test_providers tests.test_merchant_logo"
job brand "python3 brand/check.py && python3 design/check_fonts.py && python3 -m unittest tests.test_brand tests.test_fonts"
job visuals "python3 visuals/check.py && python3 -m unittest tests.test_visuals"
job names-and-secrets "! grep -rInF --exclude-dir=.git --exclude-dir=node_modules --exclude=naming.py --exclude=test_foundations.py --exclude=ci.yml --exclude=footer.test.ts --exclude=footer.test.js --exclude=local_ci.sh -e LynkAI -e LynkDocs -e support.lynkomni.com -e docs.lynkomni.com . && python3 tools/security/scan_secrets.py"
job rust "cd rust/lynk-offline && cargo test"
job kotlin "cd android && gradle :core:test"
for pair in "1 2" "3 4" "5 6" "7 8"; do set -- $pair; layout "$1" & layout "$2" & wait; done
echo "skipped postgres-schema (needs a database server)" >> "$OUT/summary.txt"; echo "skipped swift (needs a Mac runner)" >> "$OUT/summary.txt"; echo "skipped codeql (needs GitHub)" >> "$OUT/summary.txt"
cat "$OUT/summary.txt"
