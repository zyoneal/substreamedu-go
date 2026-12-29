#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
for script in ops/*.sh; do bash -n "$script"; done

sha=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa
run=$(jq -n --arg sha "$sha" '{workflow_runs:[{repository:{id:1124303283},head_repository:{id:1124303283},workflow_id:352556046,head_branch:"main",head_sha:$sha,event:"push",status:"completed",conclusion:"success"}]}')
eligible() { jq -e --arg sha "$sha" -f ops/eligible.jq >/dev/null; }
eligible <<<"$run"
for change in '.conclusion="failure"' '.event="pull_request"' '.head_branch="other"' \
  '.head_repository.id=1' '.workflow_id=2' '.head_sha="obsolete"' '.status="in_progress"'; do
  changed=$(jq ".workflow_runs[0] |= ($change)" <<<"$run")
  if eligible <<<"$changed"; then
    echo "Unexpected approval for $change" >&2; exit 1
  fi
done
export SSE_RELEASE="$sha" YOUTUBE_API_KEY=server-only-probe
docker compose --env-file /dev/null -f docker-compose.yml -f ops/production.yml config --format json 2>/dev/null |
  jq -e --arg sha "$sha" '
    (.services.frontend.build.args.REACT_APP_GOOGLE_API_KEY != "server-only-probe") and
    (.services["media-service"].environment.YOUTUBE_API_KEY == "server-only-probe") and
    ([.services[] | .volumes[]? | select(.target == "/var/www/shared_media") | .source] == ["/srv/substreamedu/shared_media", "/srv/substreamedu/shared_media"]) and
    (.services.frontend.image == "sse/frontend:"+$sha) and
    ([.services[] | .ports[]? | select(.host_ip != "127.0.0.1") | .target] | unique == [80,443])' >/dev/null
echo "Release policy and production configuration OK"

# Release flow against a throwaway repository, with docker, curl and flock replaced.
work=$(mktemp -d); trap 'rm -rf "$work"' EXIT
mkdir -p "$work/bin" "$work/lib" "$work/seed/ops"
cp ops/release.sh ops/eligible.jq "$work/lib/"
printf '#!/bin/sh\necho "backup $1" >>"$CALLS"\n' >"$work/lib/backup.sh"
printf '#!/bin/sh\nexit 0\n' >"$work/bin/flock"
cat >"$work/bin/curl" <<'SH'
#!/bin/sh
for url; do :; done
case $url in
  https://api.github.com/*) jq -n --arg sha "$(git rev-parse FETCH_HEAD)" --arg result "$CI_RESULT" '{workflow_runs:[{repository:{id:1124303283},head_repository:{id:1124303283},workflow_id:352556046,head_branch:"main",head_sha:$sha,event:"push",status:"completed",conclusion:$result}]}' ;;
  *) echo page ;;
esac
SH
printf '#!/bin/sh\n[ -z "$BAD_ENV" ]\n' >"$work/seed/check-env.sh"
cat >"$work/bin/docker" <<'SH'
#!/bin/sh
echo "$SSE_RELEASE docker $*" >>"$CALLS"
case "$*" in
  *"build -q frontend"*) [ -z "$MOVE_MAIN" ] || git -C "$MOVE_MAIN" commit -q --allow-empty -m moved ;;
  *"build -q gateway"*) [ "$SSE_RELEASE" != "$BAD_BUILD" ] ;;
  *" up "*) [ "$SSE_RELEASE" != "$BAD_ROLLOUT" ] ;;
  *index.html*) echo page ;;
  *"cat /etc/caddy/Caddyfile"*) cat Caddyfile ;;
esac
SH
chmod +x "$work"/bin/* "$work"/lib/*.sh "$work/seed/check-env.sh"
(
  export PATH="$work/bin:$PATH" CALLS="$work/calls" SSE_STATE="$work/state" SSE_REPO="$work/repo" SSE_LIB="$work/lib"
  export CI_RESULT=success MOVE_MAIN='' BAD_BUILD='' BAD_ROLLOUT='' BAD_ENV='' SSE_HEALTH_DELAY=0
  export GIT_AUTHOR_NAME=t GIT_AUTHOR_EMAIL=t@t GIT_COMMITTER_NAME=t GIT_COMMITTER_EMAIL=t@t GIT_CONFIG_GLOBAL=/dev/null
  unset SSE_RELEASE
  seed() { git -C "$work/seed" "$@"; }
  commit() { echo "$1" >"$work/seed/Caddyfile"; seed add -A; seed commit -qm "$1"; seed rev-parse HEAD; }
  release() { : >"$CALLS"; "$work/lib/release.sh" "$@" >"$work/log" 2>&1; }
  current() { cat "$work/state/current" 2>/dev/null || echo none; }
  expect() { [ "$2" = "$3" ] || { echo "$1: expected $3, got $2" >&2; cat "$work/log" >&2; exit 1; }; }
  seed init -q -b main; echo : >"$work/seed/ops/test.sh"
  one=$(commit one); git clone -q "$work/seed" "$work/repo"

  CI_RESULT=failure release; expect "failed CI" "$(current)" none
  expect "failed CI must not touch docker" "$(wc -l <"$CALLS" | tr -d ' ')" 0
  release; expect "first release" "$(current)" "$one"
  expect "backup before release" "$(grep -c '^backup release' "$CALLS")" 1
  release; expect "repeat is a no-op" "$(wc -l <"$CALLS" | tr -d ' ')" 0

  two=$(commit two)
  if BAD_BUILD=$two release; then echo "Broken build was released" >&2; exit 1; fi
  expect "broken build" "$(current)" "$one"
  expect "broken build never reaches containers" "$(grep -c ' up ' "$CALLS" || true)" 0
  release; expect "failed commit is not retried by itself" "$(current)" "$one"
  if BAD_ROLLOUT=$two release retry; then echo "Broken rollout was released" >&2; exit 1; fi
  expect "rollback state" "$(current)" "$one"
  expect "rollback checkout" "$(git -C "$work/repo" rev-parse HEAD)" "$one"
  expect "rollback containers" "$(grep ' up ' "$CALLS" | tail -1 | cut -d' ' -f1)" "$one"
  if BAD_ENV=1 release retry; then echo "Released with incomplete settings" >&2; exit 1; fi
  expect "incomplete settings stop before containers" "$(grep -c ' up ' "$CALLS" || true)" 0
  release retry; expect "manual retry" "$(current)" "$two"
  expect "previous release is kept" "$(cat "$work/state/previous")" "$one"

  commit three >/dev/null
  MOVE_MAIN="$work/seed" release; expect "main moved during the build" "$(current)" "$two"
  expect "checkout matches the running release" "$(git -C "$work/repo" rev-parse HEAD)" "$two"
  release; expect "the newer commit ships next" "$(current)" "$(seed rev-parse HEAD)"
)
echo "Release flow OK"
