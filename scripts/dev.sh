#!/usr/bin/env bash
# Local Forgejo instances. Usage: dev.sh up|down|logs|reset [major|all]
set -euo pipefail
cd "$(dirname "$0")/.."
source scripts/dev-lib.sh

# Print the image for a major. Preview majors may only exist as RC images
# in the forgejo-experimental registry namespace. A local image is used without
# a registry check. Return codes: 0 found, 1 no image, 2 the registry check
# failed (dev_image_remote prints the error).
resolve_image() {
  local major="$1" main exp ref is_preview rc
  main="codeberg.org/forgejo/forgejo:${major}-rootless"
  exp="codeberg.org/forgejo-experimental/forgejo:${major}-rootless"
  is_preview="$(jq -r --argjson m "$major" '[.preview[] | select(.major == $m)] | length > 0' support.json)"
  local refs=("$main")
  [ "$is_preview" = "true" ] && refs+=("$exp")
  for ref in "${refs[@]}"; do
    if dev_image_local "$ref"; then
      echo "$ref"
      return 0
    fi
  done
  for ref in "${refs[@]}"; do
    rc=0
    dev_image_remote "$ref" || rc=$?
    case "$rc" in
      0)
        echo "$ref"
        return 0
        ;;
      1) ;;
      *) return 2 ;;
    esac
  done
  return 1
}

wait_healthy() {
  local url="$1" i
  for ((i = 0; i < 90; i++)); do
    if curl -fsS -o /dev/null "$url/api/healthz" 2>/dev/null; then return 0; fi
    sleep 1
  done
  return 1
}

up_one() {
  local major="$1" name port data image url
  name="$(dev_container "$major")"
  port="$(dev_port "$major")"
  data="$(dev_data "$major")"
  url="$(dev_url "$major")"

  if dev_is_running "$name"; then
    echo "Forgejo $major is running: $url"
    return 0
  fi
  if dev_exists "$name"; then
    $CLI start "$name" >/dev/null
  else
    local rc=0
    image="$(resolve_image "$major")" || rc=$?
    if [ "$rc" -eq 1 ]; then
      echo "No image for Forgejo $major (not in codeberg.org/forgejo/forgejo or forgejo-experimental/forgejo). Skipping." >&2
      return 2
    elif [ "$rc" -ne 0 ]; then
      echo "Cannot check the image for Forgejo $major (see the error above). Skipping." >&2
      return 3
    fi
    # Create the mount points as the host user. Otherwise the runtime creates them
    # as root and the "git" user cannot write to custom/.
    mkdir -p dist locale_next "$data/custom/public/assets/css" "$data/custom/options/locale_next"
    local args=(run -d --name "$name" -p "127.0.0.1:${port}:3000")
    # Rootless podman: map the host user to uid/gid 1000 (user "git" in the image).
    # shellcheck disable=SC2054 # the comma is part of the value
    [ "$CLI" = "podman" ] && args+=(--userns=keep-id:uid=1000,gid=1000)
    # "z" (shared label) lets several containers mount the same files on SELinux hosts.
    local z=""
    [ "$CLI" = "podman" ] && z=",z"
    args+=(-v "$data:/var/lib/gitea:rw$z")
    args+=(-v "$REPO_ROOT/dist:/var/lib/gitea/custom/public/assets/css:ro$z")
    if [ "$major" -ge 18 ]; then
      args+=(-v "$REPO_ROOT/locale_next:/var/lib/gitea/custom/options/locale_next:ro$z")
    fi
    # shellcheck disable=SC2054 # the commas are part of the THEMES value
    args+=(
      -e FORGEJO__security__INSTALL_LOCK=true
      -e FORGEJO__database__DB_TYPE=sqlite3
      -e "FORGEJO__server__ROOT_URL=http://127.0.0.1:${port}/"
      -e FORGEJO__server__DOMAIN=127.0.0.1
      -e FORGEJO__server__HTTP_PORT=3000
      -e FORGEJO__server__DISABLE_SSH=true
      -e FORGEJO__server__STATIC_CACHE_TIME=1s
      -e FORGEJO__ui__DEFAULT_THEME=bw-auto
      -e FORGEJO__ui__THEMES=bw-auto,bw-light,bw-dark,forgejo-auto,forgejo-light,forgejo-dark
      -e FORGEJO__service__DISABLE_REGISTRATION=true
      -e FORGEJO__repository__ENABLE_PUSH_CREATE_USER=true
      -e FORGEJO__webhook__ALLOWED_HOST_LIST=private
      "$image"
    )
    echo "Starting $image as $name"
    $CLI "${args[@]}" >/dev/null
  fi
  if wait_healthy "$url"; then
    echo "Forgejo $major is ready: $url"
  else
    echo "Forgejo $major did not become healthy in 90 s. Logs: mise run dev:logs $major" >&2
    return 1
  fi
}

down_one() {
  local name
  name="$(dev_container "$1")"
  if dev_exists "$name"; then
    $CLI rm -f "$name" >/dev/null
    echo "Removed container $name"
  fi
}

cmd="${1:-}"
shift || true
case "$cmd" in
  up)
    dev_require_env || exit 1
    rc=0
    for m in $(dev_targets "${1:-}"); do up_one "$m" || rc=$?; done
    exit "$rc"
    ;;
  down)
    dev_require_env || exit 1
    for m in $(dev_targets "${1:-all}"); do down_one "$m"; done
    ;;
  reset)
    dev_require_env || exit 1
    for m in $(dev_targets "${1:-all}"); do
      down_one "$m"
      data="$(dev_data "$m")"
      if [ -e "$data" ]; then
        # Rootless podman can leave files owned by sub-uids.
        if [ "$CLI" = "podman" ]; then podman unshare rm -rf "$data"; else rm -rf "$data"; fi
        echo "Removed $data"
      fi
    done
    ;;
  logs)
    dev_require_env || exit 1
    m="$(dev_targets "${1:-}")"
    exec $CLI logs -f --tail 100 "$(dev_container "$m")"
    ;;
  *)
    echo "Usage: dev.sh up|down|logs|reset [major|all]" >&2
    exit 1
    ;;
esac
