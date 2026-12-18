#!/usr/bin/env bash
# Shared helpers for the dev scripts. Source this file.
# shellcheck shell=bash

CLI="${CONTAINER_CLI:-podman}"
REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

dev_require_env() {
  if [ -z "${FORGEJO_PORT_BASE:-}" ] || [ -z "${FORGEJO_INSTANCE:-}" ]; then
    echo "FORGEJO_PORT_BASE or FORGEJO_INSTANCE is not set. Run: mise run dev:init" >&2
    return 1
  fi
}

# All majors in port order: supported first, then preview.
dev_majors() {
  jq -r '(.supported + .preview)[].major' "$REPO_ROOT/support.json"
}

dev_default_major() {
  jq -r '.supported[-1].major' "$REPO_ROOT/support.json"
}

# Entry index of a major. Fails for an unknown major.
dev_index() {
  local i=0 m
  for m in $(dev_majors); do
    if [ "$m" = "$1" ]; then
      echo "$i"
      return 0
    fi
    i=$((i + 1))
  done
  echo "Unknown major '$1'. Known: $(dev_majors | tr '\n' ' ')" >&2
  return 1
}

dev_port() { echo $((FORGEJO_PORT_BASE + $(dev_index "$1"))); }
dev_container() { echo "${FORGEJO_INSTANCE}-$1"; }
dev_data() { echo "$REPO_ROOT/.dev/$1"; }
dev_url() { echo "http://127.0.0.1:$(dev_port "$1")"; }

# "all" or empty -> every major; a number -> that major.
dev_targets() {
  case "${1:-}" in
    all) dev_majors ;;
    "") dev_default_major ;;
    *)
      dev_index "$1" >/dev/null
      echo "$1"
      ;;
  esac
}

dev_is_running() { [ "$($CLI inspect -f '{{.State.Running}}' "$1" 2>/dev/null || true)" = "true" ]; }
dev_exists() { $CLI inspect "$1" >/dev/null 2>&1; }

# Is the image in local storage? "image inspect" works with podman and docker
# (docker has no "image exists").
dev_image_local() { $CLI image inspect "$1" >/dev/null 2>&1; }

# Does the image exist in its registry? Return codes:
#   0  it exists
#   1  the registry says it does not exist ("manifest unknown")
#   2  the check failed for another reason (network, 5xx, timeout) after all tries.
#      The last skopeo error goes to stderr.
# Other errors are tried again after each delay in DEV_SKOPEO_DELAYS (seconds).
# DEV_SKOPEO_TIMEOUT limits each skopeo call.
dev_image_remote() {
  local ref="$1" err rc delay try=1
  local timeout="${DEV_SKOPEO_TIMEOUT:-30s}"
  local delays="${DEV_SKOPEO_DELAYS-2 5}"
  for delay in $delays ""; do
    rc=0
    err="$(skopeo --command-timeout "$timeout" inspect --no-tags "docker://$ref" 2>&1 >/dev/null)" || rc=$?
    [ "$rc" -eq 0 ] && return 0
    # skopeo exits with 2 when the image is not found. The message is the fallback.
    if [ "$rc" -eq 2 ] || grep -qiE 'manifest unknown|name unknown' <<<"$err"; then
      return 1
    fi
    [ -z "$delay" ] && break
    echo "Image check for $ref failed (try $try): $(tail -n 1 <<<"$err")" >&2
    echo "Trying again in ${delay}s." >&2
    sleep "$delay"
    try=$((try + 1))
  done
  echo "Cannot check image $ref after $try tries. skopeo error:" >&2
  echo "$err" >&2
  return 2
}
