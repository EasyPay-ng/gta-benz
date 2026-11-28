#!/usr/bin/env bash
# Play MetroVenture 3D completely offline: no server, no install, no internet.
# Opens a single self-contained HTML file in your default browser.
# Your save lives in that browser's localStorage, on this device only.

set -euo pipefail
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
GAME="$DIR/offline/MetroVenture-3D-offline.html"

if [ ! -f "$GAME" ]; then
  echo "Offline build not found — building it now..."
  if ! command -v node >/dev/null 2>&1; then
    echo "Node.js is required to build. Install it from https://nodejs.org" >&2
    exit 1
  fi
  node "$DIR/tools/build-offline.mjs"
fi

if command -v xdg-open >/dev/null 2>&1; then
  xdg-open "$GAME" >/dev/null 2>&1 &
elif command -v open >/dev/null 2>&1; then
  open "$GAME"
else
  echo "Open this file in your browser: $GAME"
fi
