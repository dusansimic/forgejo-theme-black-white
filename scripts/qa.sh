#!/usr/bin/env bash
# Screenshot QA against local dev instances.
# Usage: qa.sh shots [major]   start the instance, seed it, run Playwright
#        qa.sh matrix          every supported major, then preview majors (non-blocking)
set -euo pipefail
cd "$(dirname "$0")/.."
source scripts/dev-lib.sh
dev_require_env

# Start, seed and screenshot one major. One Playwright worker (set in playwright.config.ts).
shots_one() {
  local major="$1"
  bash scripts/dev.sh up "$major"
  bash scripts/dev-seed.sh "$major"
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
