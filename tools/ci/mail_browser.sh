#!/usr/bin/env bash
# Gets one browser and the system parts it needs for the mail checks: mail_browser.sh <chromium|webkit|firefox>.
# Ubuntu's servers are sometimes very slow (a hundredth of their speed), and WebKit needs 221 MB from them. So what was
# fetched once is kept in the CI cache (~/mail-debs) and only what is new is fetched. A download that stands still is ended
# after 90 seconds and the next try goes on where it stopped; putting the parts in place is never cut off half way.
set -uo pipefail
KEPT="$HOME/mail-debs"; APT=/var/cache/apt/archives; mkdir -p "$KEPT"
pip install -q playwright==1.63.0 || exit 1
printf 'DPkg::Lock::Timeout "200"; Acquire::Retries "3"; Acquire::http::Timeout "30"; Acquire::http::Pipeline-Depth "0"; APT::Keep-Downloaded-Packages "true"; Binary::apt::APT::Keep-Downloaded-Packages "true";' | sudo tee /etc/apt/apt.conf.d/90wait >/dev/null
tries() { for i in 1 2 3 4 5 6 7 8; do timeout -k 5 90 "$@" && return 0; echo "try $i ended: $*" | cut -c1-120; sudo pkill -f "apt-get .*download-only" || true; sleep 3; done; return 1; }
sudo cp -n "$KEPT"/*.deb "$APT"/ 2>/dev/null || true
# the list of parts comes from the browser's own installer, which only says it here and does nothing
PARTS=$(python -m playwright install-deps --dry-run "$1" | grep -o 'no-install-recommends .*' | sed 's/no-install-recommends//; s/["'"'"']//g')
[ -n "$PARTS" ] || { echo "the installer did not say which parts $1 needs"; exit 1; }
tries sudo apt-get update -q || exit 1
# shellcheck disable=SC2086
tries sudo apt-get install -y -q --no-install-recommends --download-only $PARTS || exit 1
# shellcheck disable=SC2086
sudo apt-get install -y -q --no-install-recommends $PARTS || exit 1
rm -f "$KEPT"/*.deb; cp "$APT"/*.deb "$KEPT"/ 2>/dev/null || true; du -sh "$KEPT"
tries python -m playwright install "$1"
