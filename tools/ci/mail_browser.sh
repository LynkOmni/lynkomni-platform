#!/usr/bin/env bash
# Gets one browser and the system parts it needs for the mail checks: mail_browser.sh <chromium|webkit|firefox>.
# Ubuntu's servers are sometimes very slow (a hundredth of their speed), and WebKit needs 221 MB from them. So what was
# fetched once is kept in the CI cache (~/mail-debs) and only what is new is fetched; a try that stands still is ended after
# 90 seconds, and the next one goes on where it stopped.
set -uo pipefail
KEPT="$HOME/mail-debs"; APT=/var/cache/apt/archives; mkdir -p "$KEPT"
pip install -q playwright==1.63.0 || exit 1
printf 'DPkg::Lock::Timeout "200"; Acquire::Retries "3"; Acquire::http::Timeout "30"; Acquire::http::Pipeline-Depth "0"; APT::Keep-Downloaded-Packages "true"; Binary::apt::APT::Keep-Downloaded-Packages "true";' | sudo tee /etc/apt/apt.conf.d/90wait >/dev/null
sudo cp -n "$KEPT"/*.deb "$APT"/ 2>/dev/null || true
for i in 1 2 3 4 5 6 7 8; do
  if timeout 90 python -m playwright install --with-deps "$1"; then
    rm -f "$KEPT"/*.deb; cp "$APT"/*.deb "$KEPT"/ 2>/dev/null || true; du -sh "$KEPT"; exit 0
  fi
  echo "try $i ended; $(du -sh "$APT" 2>/dev/null | cut -f1) fetched so far"
  sudo pkill apt-get || true; sleep 3; sudo dpkg --configure -a || true
done
exit 1
