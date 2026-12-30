#!/bin/bash
# Builds dist/device-frames.zip: one folder, device-frames/, to unzip into ~/.claude/skills.
# Before this, after changes to devices or sets: node tools/catalog.mjs
set -euo pipefail
cd "$(dirname "$0")/.."
node tools/check-docs.mjs
mkdir -p dist; rm -f dist/device-frames.zip
(cd skills && zip -rq -X ../dist/device-frames.zip device-frames -x '*.DS_Store' '*/node_modules/*' '*.part.mp4' '*.silent.mp4')
if unzip -l dist/device-frames.zip | grep -E "node_modules|\.env|auth.*\.json|/Users/"; then echo "Something is in the zip that must not be." >&2; exit 1; fi
if grep -rIl "/Users/\|$(whoami)@" skills/device-frames --exclude-dir=node_modules; then echo "Paths of this computer are in the files above." >&2; exit 1; fi
echo "→ $PWD/dist/device-frames.zip ($(unzip -l dist/device-frames.zip | tail -1 | awk '{print $2}') files, $(du -h dist/device-frames.zip | cut -f1 | tr -d ' '))"
