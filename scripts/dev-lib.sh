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
