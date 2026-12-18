#!/usr/bin/env bash
# Copy the Signal design tokens (design/signal-tokens.css) to the website and
# the extension, which are deployed separately. Run after editing the tokens.
#   scripts/sync-tokens.sh          copy
#   scripts/sync-tokens.sh --check  exit 1 if any copy is out of date
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
src="$root/design/signal-tokens.css"
targets=("$root/landing/signal-tokens.css" "$root/extension/shared/signal-tokens.css")

if [[ "${1:-}" == "--check" ]]; then
  status=0
  for t in "${targets[@]}"; do
    cmp -s "$src" "$t" || { echo "out of date: ${t#$root/}"; status=1; }
  done
  exit $status
fi

for t in "${targets[@]}"; do
  mkdir -p "$(dirname "$t")"
  cp "$src" "$t"
  echo "synced ${t#$root/}"
done
