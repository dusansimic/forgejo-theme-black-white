#!/usr/bin/env bash
# Screenshot QA against local dev instances.
# Usage: qa.sh shots [major]   start the instance, seed it, run Playwright
#        qa.sh matrix          every supported major, then preview majors (non-blocking)
set -euo pipefail
cd "$(dirname "$0")/.."
source scripts/dev-lib.sh
dev_require_env

# Start, seed and screenshot one major. One Playwright worker (set in playwright.config.ts).
# Stops at the first step that fails. Each step has an explicit check, because
# "set -e" does nothing in a function that is called as "shots_one ... || ...".
shots_one() {
  local major="$1"
  if ! bash scripts/dev.sh up "$major"; then
    echo "Forgejo $major did not start (see the message above). No screenshots for Forgejo $major." >&2
    return 1
  fi
  if ! bash scripts/dev-seed.sh "$major"; then
    echo "Seed failed for Forgejo $major. No screenshots for Forgejo $major." >&2
    return 1
  fi
  echo "Screenshots for Forgejo $major -> screenshots/forgejo-$major/"
  FORGEJO_URL="$(dev_url "$major")" FORGEJO_MAJOR="$major" nice -n 10 \
    pnpm exec playwright test
}

cmd="${1:-}"
shift || true
case "$cmd" in
  shots)
    major="$(dev_targets "${1:-}")"
    shots_one "$major"
    ;;
  matrix)
    failed=0
    supported="$(jq -r '.supported[].major' support.json)"
    preview="$(jq -r '.preview[].major' support.json)"
    for m in $supported; do
      echo "=== Forgejo $m ==="
      shots_one "$m" || {
        echo "FAIL: Forgejo $m" >&2
        failed=1
      }
    done
    for m in $preview; do
      echo "=== Forgejo $m (preview, not blocking) ==="
      shots_one "$m" || echo "WARN: preview Forgejo $m failed. This does not change the exit code." >&2
      bash scripts/dev.sh down "$m" || true
    done
    exit "$failed"
    ;;
  *)
    echo "Usage: qa.sh shots [major] | matrix" >&2
    exit 1
    ;;
esac
