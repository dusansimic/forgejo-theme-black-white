#!/usr/bin/env bash
# Fail when dist/ is not up to date with src/.
set -euo pipefail
cd "$(dirname "$0")/.."
node scripts/build.ts
git diff --exit-code -- dist/
untracked="$(git ls-files --others --exclude-standard -- dist/)"
if [ -n "$untracked" ]; then
  echo "Untracked files in dist/:" >&2
  echo "$untracked" >&2
  exit 1
fi
echo "dist/ is up to date"
