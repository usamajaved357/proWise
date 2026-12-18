#!/usr/bin/env bash
# Render design/logo-mark.svg to the extension icons, site logo and favicons
# with headless Chrome (transparent corners). Run after editing the SVG.
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
chrome="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
render() { # size out
  printf '<html><body style="margin:0;background:transparent"><img src="file://%s" width="%s" height="%s" style="display:block"></body></html>' \
    "$root/design/logo-mark.svg" "$1" "$1" > "$tmp/i.html"
  "$chrome" --headless=new --disable-gpu --hide-scrollbars --allow-file-access-from-files \
    --default-background-color=00000000 --force-device-scale-factor=1 \
    --user-data-dir="$tmp/p" --window-size="$1,$1" --screenshot="$2" "file://$tmp/i.html" 2>/dev/null
  echo "rendered ${2#$root/} ($1px)"
}
for s in 16 32 48 128 256; do render $s "$root/extension/icons/icon$s.png"; done
render 128 "$root/landing/assets/logo.png"
render 16  "$root/landing/assets/favicon-16.png"
render 32  "$root/landing/assets/favicon-32.png"
