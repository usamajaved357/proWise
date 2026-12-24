#!/usr/bin/env bash
# Draw the extension's icons from the website's logo, with transparent corners.
# Run after changing landing/public/assets/logo.svg. Uses headless Chrome.
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
chrome="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
render() { # size out
  printf '<html><body style="margin:0;background:transparent"><img src="file://%s" width="%s" height="%s" style="display:block"></body></html>' \
    "$root/landing/public/assets/logo.svg" "$1" "$1" > "$tmp/i.html"
  "$chrome" --headless=new --disable-gpu --hide-scrollbars --allow-file-access-from-files \
    --default-background-color=00000000 --force-device-scale-factor=1 \
    --user-data-dir="$tmp/p" --window-size="$1,$1" --screenshot="$2" "file://$tmp/i.html" 2>/dev/null
  echo "rendered ${2#$root/} ($1px)"
}
cp "$root/landing/public/assets/logo.svg" "$root/extension/icons/logo.svg"
for s in 16 32 48 128 256; do render $s "$root/extension/icons/icon$s.png"; done
