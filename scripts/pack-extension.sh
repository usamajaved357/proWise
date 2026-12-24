#!/usr/bin/env bash
# Make the zip for the Chrome Web Store: the extension without the address of this computer.
#   scripts/pack-extension.sh   writes snag-ai-<version>.zip next to this folder
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
cp -R "$root/extension/." "$tmp"
find "$tmp" -name '.DS_Store' -delete
version="$(node -e '
  const fs = require("fs"), file = process.argv[1], m = JSON.parse(fs.readFileSync(file));
  m.host_permissions = m.host_permissions.filter((h) => !h.includes("localhost"));
  fs.writeFileSync(file, JSON.stringify(m, null, 2));
  console.log(m.version);' "$tmp/manifest.json")"
out="$root/snag-ai-$version.zip"
rm -f "$out"
(cd "$tmp" && zip -qr "$out" .)
echo "$out"
