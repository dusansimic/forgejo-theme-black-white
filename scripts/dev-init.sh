#!/usr/bin/env bash
# Choose a port range and an instance name for this worktree.
# Writes mise.local.toml (gitignored). Usage: dev-init.sh [--force]
set -euo pipefail
cd "$(dirname "$0")/.."

force=0
[ "${1:-}" = "--force" ] && force=1

if [ -f mise.local.toml ] && [ "$force" = 0 ]; then
  echo "mise.local.toml exists. Keeping it (use --force to replace)."
  cat mise.local.toml
  exit 0
fi

# Number of instances = supported + preview entries.
count="$(jq '(.supported + .preview) | length' support.json)"

port_free() {
  # A port is free when nothing listens on it.
  ! ss -H -ltn "sport = :$1" | grep -q .
}

base=3000
while :; do
  ok=1
  for ((i = 0; i < count + 1; i++)); do
    if ! port_free $((base + i)); then
      ok=0
      break
    fi
  done
  [ "$ok" = 1 ] && break
  base=$((base + 1))
  if [ "$base" -gt 65000 ]; then
    echo "No free port range found." >&2
    exit 1
  fi
done

hash="$(printf '%s' "$PWD" | sha1sum | cut -c1-8)"
cat >mise.local.toml <<TOML
[env]
FORGEJO_PORT_BASE = "$base"
FORGEJO_INSTANCE = "forgejo-bw-$hash"
TOML
echo "Wrote mise.local.toml (ports $base-$((base + count - 1)), instance forgejo-bw-$hash)"
