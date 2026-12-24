#!/bin/bash
# Switch the landing pages between a server on this computer and the live one:
# edits the SNAG_IS_LIVE flag in landing/src/config.js. The extension needs no switch:
# loaded from this folder it uses http://localhost:5500, from the store snagai.pro.
#
# Usage:
#   ./switch-env.sh live
#   ./switch-env.sh local

set -e

MODE="$1"
if [ "$MODE" == "live" ]; then
  VALUE=true
elif [ "$MODE" == "local" ]; then
  VALUE=false
else
  echo "Usage: ./switch-env.sh live|local"
  exit 1
fi

cd "$(dirname "$0")"

sed -i '' "s/const SNAG_IS_LIVE = .*/const SNAG_IS_LIVE = $VALUE;/" landing/src/config.js

echo "Switched to $MODE (SNAG_IS_LIVE = $VALUE) in:"
echo "  - landing/src/config.js"
echo ""
echo "Next steps:"
echo "  Refresh any open landing page tabs"
