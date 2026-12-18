#!/usr/bin/env bash
# Create test data in a dev instance through the API. Safe to run many times.
# Usage: dev-seed.sh [major]
set -euo pipefail
cd "$(dirname "$0")/.."
source scripts/dev-lib.sh
dev_require_env

command -v jq >/dev/null || { echo "jq is required." >&2; exit 1; }

MAJOR="$(dev_targets "${1:-}")"
NAME="$(dev_container "$MAJOR")"
URL="$(dev_url "$MAJOR")"
DATA="$(dev_data "$MAJOR")"
SEED=dev/seed
ADMIN=dev
PASS=dev-password-123
OWNER=dev
REPO=showcase

dev_is_running "$NAME" || { echo "Instance $MAJOR is not running. Run: mise run dev:up $MAJOR" >&2; exit 1; }

log() { echo "  $*"; }

# ---------- admin user and token ----------
user_exists() { curl -fsS -o /dev/null -u "$ADMIN:$PASS" "$URL/api/v1/user" 2>/dev/null; }

echo "Seeding Forgejo $MAJOR at $URL"
if ! user_exists; then
  $CLI exec "$NAME" forgejo admin user create --admin --username "$ADMIN" --password "$PASS" \
    --email dev@example.invalid --must-change-password=false >/dev/null
  log "created admin user $ADMIN"
fi

TOKEN_FILE="$DATA/token"
TOKEN="$(cat "$TOKEN_FILE" 2>/dev/null || true)"
if [ -z "$TOKEN" ] || ! curl -fsS -o /dev/null -H "Authorization: token $TOKEN" "$URL/api/v1/user"; then
  TOKEN="$($CLI exec "$NAME" forgejo admin user generate-access-token --username "$ADMIN" \
    --token-name "seed-$(date +%s)" --scopes all --raw | tr -d '\r\n')"
  printf '%s' "$TOKEN" >"$TOKEN_FILE"
  chmod 600 "$TOKEN_FILE"
  log "created API token (saved in $TOKEN_FILE)"
fi

# ---------- API helpers ----------
# api METHOD PATH [JSON] [extra curl args]: prints the body, fails on HTTP errors.
api() {
  local method="$1" path="$2" body="${3:-}"
  shift 3 || shift $#
  local args=(-sS -X "$method" -H "Authorization: token $TOKEN" -H 'Content-Type: application/json' "$@")
  [ -n "$body" ] && args+=(-d "$body")
  local out code
  out="$(curl "${args[@]}" -w '\n%{http_code}' "$URL/api/v1$path")"
  code="${out##*$'\n'}"
  out="${out%$'\n'*}"
  if [ "${code:0:1}" != "2" ]; then
    echo "API $method $path failed ($code): $out" >&2
    return 1
  fi
  printf '%s' "$out"
}
# api_ok METHOD PATH: true when the endpoint answers 2xx.
api_ok() {
  curl -fsS -o /dev/null -H "Authorization: token $TOKEN" "$URL/api/v1$2" 2>/dev/null
}
b64() { base64 -w0 <"$1"; }

# put_file BRANCH PATH LOCALFILE MESSAGE: create or update a file in the repo.
put_file() {
  local branch="$1" path="$2" file="$3" msg="$4" sha
  sha="$(api GET "/repos/$OWNER/$REPO/contents/$path?ref=$branch" "" 2>/dev/null | jq -r '.sha // empty' || true)"
  if [ -n "$sha" ]; then
    api PUT "/repos/$OWNER/$REPO/contents/$path" "$(jq -n --arg b "$branch" --arg m "$msg" --arg c "$(b64 "$file")" --arg s "$sha" \
      '{branch:$b,message:$m,content:$c,sha:$s}')" >/dev/null
  else
    api POST "/repos/$OWNER/$REPO/contents/$path" "$(jq -n --arg b "$branch" --arg m "$msg" --arg c "$(b64 "$file")" \
      '{branch:$b,message:$m,content:$c}')" >/dev/null
  fi
}
file_exists() { api_ok GET "/repos/$OWNER/$REPO/contents/$2?ref=$1"; }
seed_file() { # BRANCH PATH LOCALFILE
  if file_exists "$1" "$2"; then return 0; fi
  put_file "$1" "$2" "$3" "docs: add $2"
  log "added $2"
}

# ---------- users and organization ----------
if ! api_ok GET /users/alice; then
  api POST /admin/users '{"username":"alice","email":"alice@example.invalid","password":"dev-password-123","must_change_password":false}' >/dev/null
  log "created user alice"
fi
if ! api_ok GET /orgs/acme; then
  api POST /orgs '{"username":"acme","full_name":"Acme Inc.","description":"Example organization","visibility":"public"}' >/dev/null
  log "created organization acme"
fi
owners="$(api GET /orgs/acme/teams | jq -r '.[] | select(.name == "Owners") | .id')"
api PUT "/teams/$owners/members/alice" "" >/dev/null
if ! api_ok GET /repos/acme/tools; then
  api POST /orgs/acme/repos '{"name":"tools","description":"Organization repository","auto_init":true,"default_branch":"main"}' >/dev/null
  log "created repository acme/tools"
fi

# ---------- repository and files ----------
if ! api_ok GET "/repos/$OWNER/$REPO"; then
  api POST /user/repos "$(jq -n --arg n "$REPO" '{name:$n,description:"Content for theme checks",auto_init:true,default_branch:"main",readme:"Default",private:false}')" >/dev/null
  log "created repository $OWNER/$REPO"
fi
# The README always comes from dev/seed (it replaces the generated one once).
if ! api GET "/repos/$OWNER/$REPO/contents/README.md?ref=main" | jq -e '.content' >/dev/null ||
  ! api GET "/repos/$OWNER/$REPO/contents/README.md?ref=main" | jq -r '.content' | base64 -d | grep -q '^# Showcase'; then
  put_file main README.md "$SEED/README.md" "docs: add showcase README"
  log "wrote README.md"
fi
seed_file main src/main.go "$SEED/main.go"
seed_file main src/app.ts "$SEED/app.ts"
seed_file main scripts/tool.py "$SEED/tool.py"
seed_file main ansi.sh-session "$SEED/ansi.sh-session"

# ---------- labels ----------
labels_json="$(api GET "/repos/$OWNER/$REPO/labels?limit=100")"
make_label() { # NAME COLOR [exclusive]
  if jq -e --arg n "$1" 'any(.[]; .name == $n)' <<<"$labels_json" >/dev/null; then return 0; fi
  api POST "/repos/$OWNER/$REPO/labels" "$(jq -n --arg n "$1" --arg c "$2" --argjson e "${3:-false}" \
    '{name:$n,color:$c,description:("Label "+$n),exclusive:$e}')" >/dev/null
  log "label $1"
}
make_label red ea0027
make_label orange f27500
make_label yellow e8b800
make_label green 1a9f29
make_label teal 009c8f
make_label cyan 00a3cc
make_label blue 1a64ff
make_label violet 6f42c1
make_label purple a52dc9
make_label pink e6399b
make_label gray 808080
make_label black 000000
make_label white ffffff
make_label priority/high ea0027 true
make_label priority/medium f27500 true
make_label priority/low 1a9f29 true
make_label kind/bug ea0027 true
make_label kind/feature 1a64ff true
labels_json="$(api GET "/repos/$OWNER/$REPO/labels?limit=100")"
label_id() { jq -r --arg n "$1" '.[] | select(.name == $n) | .id' <<<"$labels_json"; }

# ---------- milestone ----------
ms="$(api GET "/repos/$OWNER/$REPO/milestones?state=all&limit=50" | jq -r '.[] | select(.title == "v1.0") | .id')"
if [ -z "$ms" ]; then
  ms="$(api POST "/repos/$OWNER/$REPO/milestones" '{"title":"v1.0","description":"First stable release","due_on":"2027-06-01T00:00:00Z"}' | jq -r .id)"
  log "created milestone v1.0"
fi

# ---------- issues ----------
issues_json="$(api GET "/repos/$OWNER/$REPO/issues?state=all&type=issues&limit=50")"
make_issue() { # TITLE BODY LABELS(json array of names) [closed]
  local title="$1" body="$2" names="$3" ids num
  if jq -e --arg t "$title" 'any(.[]; .title == $t)' <<<"$issues_json" >/dev/null; then return 0; fi
  ids="$(jq -c --argjson n "$names" --argjson l "$labels_json" '[$l[] | select(.name as $x | $n | index($x)) | .id]' <<<null)"
  num="$(api POST "/repos/$OWNER/$REPO/issues" "$(jq -n --arg t "$title" --arg b "$body" --argjson l "$ids" --argjson m "$ms" \
    '{title:$t,body:$b,labels:$l,milestone:$m}')" | jq -r .number)"
  log "issue #$num $title"
  ISSUE_LAST="$num"
  [ -n "${4:-}" ] && api PATCH "/repos/$OWNER/$REPO/issues/$num" '{"state":"closed"}' >/dev/null
  return 0
}
ISSUE_LAST=""
make_issue "Dark mode contrast is too low" $'The muted text in the **dark** theme is hard to read.\n\nSteps:\n1. Open a repository\n2. Look at the file list\n\n- [x] Reproduced\n- [ ] Fixed' '["kind/bug","priority/high","red"]'
if [ -n "$ISSUE_LAST" ]; then
  api POST "/repos/$OWNER/$REPO/issues/$ISSUE_LAST/comments" "$(jq -n --arg b $'I can see it too. The color comes from this rule:\n\n```css\n:root {\n  --color-text-light-3: #6b6b6b;\n}\n```\n\n> Quoted text from the report.' '{body:$b}')" >/dev/null
  api POST "/repos/$OWNER/$REPO/issues/$ISSUE_LAST/reactions" '{"content":"+1"}' >/dev/null
  api POST "/repos/$OWNER/$REPO/issues/$ISSUE_LAST/reactions" '{"content":"heart"}' >/dev/null
  ISSUE_LAST=""
fi
make_issue "Add a high-contrast variant" 'Maybe a variant with thicker borders.' '["kind/feature","priority/low","violet","teal"]'
make_issue "Typo in the README" 'The word "colour" should be "color".' '["gray","white","black"]' closed

# ---------- feature branch and open PR ----------
prs_json="$(api GET "/repos/$OWNER/$REPO/pulls?state=all&limit=50")"
pr_exists() { jq -e --arg h "$1" 'any(.[]; .head.ref == $h)' <<<"$prs_json" >/dev/null; }
branch_exists() { api_ok GET "/repos/$OWNER/$REPO/branches/$1"; }

if ! pr_exists feature/colors; then
  branch_exists feature/colors || api POST "/repos/$OWNER/$REPO/branches" '{"new_branch_name":"feature/colors","old_branch_name":"main"}' >/dev/null
  put_file feature/colors src/main.go "$SEED/main.feature.go" "feat: change greeting and add colors"
  sed -e 's/^- \[ \] Check contrast/- [x] Check contrast/' -e 's/^## Quote/## Colors\n\nAccent colors: red, orange, yellow, green, blue, violet.\n\n## Quote/' "$SEED/README.md" >"${TMPDIR:-/tmp}/seed-readme.md"
  put_file feature/colors README.md "${TMPDIR:-/tmp}/seed-readme.md" "docs: list the colors"
  pr="$(api POST "/repos/$OWNER/$REPO/pulls" "$(jq -n --arg b $'Changes the greeting and lists the accent colors.\n\n- [x] Tests\n- [ ] Docs' --argjson m "$ms" \
    '{title:"feat: change greeting and add colors",head:"feature/colors",base:"main",body:$b,milestone:$m,labels:[]}')" | jq -r .number)"
  log "opened PR #$pr"
fi
# Review comment from alice on a changed line of src/main.go.
pr="$(api GET "/repos/$OWNER/$REPO/pulls?state=all&limit=50" | jq -r '.[] | select(.head.ref == "feature/colors") | .number')"
if [ "$(api GET "/repos/$OWNER/$REPO/pulls/$pr/reviews" | jq length)" = 0 ]; then
  api POST "/repos/$OWNER/$REPO/pulls/$pr/reviews" \
    '{"event":"COMMENT","body":"Looks good overall. One question.","comments":[{"path":"src/main.go","body":"Why `everyone` instead of `world`?","new_position":16}]}' \
    -H 'Sudo: alice' >/dev/null && log "added review comment to PR #$pr" || log "review comment skipped"
fi

# ---------- merged PR ----------
if ! pr_exists docs/contributing; then
  branch_exists docs/contributing || api POST "/repos/$OWNER/$REPO/branches" '{"new_branch_name":"docs/contributing","old_branch_name":"main"}' >/dev/null
  printf '# Contributing\n\nOpen an issue first. Then send a pull request.\n' >"${TMPDIR:-/tmp}/seed-contributing.md"
  put_file docs/contributing CONTRIBUTING.md "${TMPDIR:-/tmp}/seed-contributing.md" "docs: add contributing guide"
  pr="$(api POST "/repos/$OWNER/$REPO/pulls" '{"title":"docs: add contributing guide","head":"docs/contributing","base":"main","body":"Adds `CONTRIBUTING.md`."}' | jq -r .number)"
  log "opened PR #$pr"
  for _ in 1 2 3 4 5 6 7 8 9 10; do
    if api POST "/repos/$OWNER/$REPO/pulls/$pr/merge" '{"Do":"merge"}' >/dev/null 2>&1; then
      log "merged PR #$pr"
      break
    fi
    sleep 1
  done
fi

# ---------- release ----------
if ! api_ok GET "/repos/$OWNER/$REPO/releases/tags/v0.1.0"; then
  api POST "/repos/$OWNER/$REPO/releases" "$(jq -n --arg b $'## Changes\n\n- First release\n- `code` and **bold**\n\n> [!NOTE]\n> This is a test release.' \
    '{tag_name:"v0.1.0",target_commitish:"main",name:"v0.1.0",body:$b,draft:false,prerelease:false}')" >/dev/null
  log "created release v0.1.0"
fi

# ---------- wiki ----------
if ! api_ok GET "/repos/$OWNER/$REPO/wiki/page/Home"; then
  wiki="$(printf '# Wiki\n\nHome page with a table:\n\n| A | B |\n| - | - |\n| 1 | 2 |\n' | base64 -w0)"
  api POST "/repos/$OWNER/$REPO/wiki/new" "$(jq -n --arg c "$wiki" '{title:"Home",content_base64:$c,message:"Add Home"}')" >/dev/null ||
    log "wiki page skipped (API not supported)"
fi

# ---------- star and watch from alice ----------
api PUT "/user/starred/$OWNER/$REPO" "" -H 'Sudo: alice' >/dev/null || log "star skipped"
api PUT "/repos/$OWNER/$REPO/subscription" "" -H 'Sudo: alice' >/dev/null || log "watch skipped"

echo "Done. $URL/$OWNER/$REPO  (login: $ADMIN / $PASS)"
