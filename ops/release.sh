#!/usr/bin/env bash
# Ships the tip of main once CI has passed on exactly that commit.
# Runs from a systemd timer as an installed copy (ops/install.sh), never from the checkout it updates.
# Usage: release.sh          ship a new approved commit, if any
#        release.sh retry    forget the last failed release, then do the same
set -euo pipefail

STATE=${SSE_STATE:-/var/lib/substreamedu}
REPO=${SSE_REPO:-/srv/substreamedu/repo}
LIB=${SSE_LIB:-/usr/local/lib/substreamedu}
API=https://api.github.com/repos/zyoneal/substreamedu-go/actions/workflows/ci.yml/runs
EDGE=http://127.0.0.1:8088
SERVICES=(iam-service dictionary-service media-service notification-service gateway frontend)
export COMPOSE_ENV_FILES=${SSE_ENV:-/etc/substreamedu/runtime.conf} COMPOSE_PROJECT_NAME=substreamedu

log() { echo "[$(date -u +%FT%TZ)] $*"; }
compose() { docker compose -f docker-compose.yml -f ops/production.yml "$@"; }
state() { cat "$STATE/$1" 2>/dev/null || true; }
tip() { git fetch -q --force origin main && git rev-parse FETCH_HEAD; }

ci_passed() {
  curl -fsS --max-time 20 "$API?branch=main&event=push&head_sha=$1&per_page=20" |
    jq -e --arg sha "$1" -f "$LIB/eligible.jq" >/dev/null
}

# Called from a condition, where bash ignores set -e: every step needs its own check.
build() {
  local svc
  # Compose would fill a missing password with the default published in the repository.
  ./check-env.sh "$COMPOSE_ENV_FILES" || return 1
  bash ops/test.sh || return 1
  for svc in "${SERVICES[@]}"; do
    log "Building $svc"
    compose build -q "$svc" || return 1
  done
  compose run --rm --no-deps -T caddy caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile </dev/null
}

# The page must be the build from this release's image, not the previous one still in the volume.
healthy() {
  local want page
  want=$(docker exec substreamedu-frontend cat /app/build/index.html) && [ -n "$want" ] || return 1
  for _ in $(seq 30); do
    if page=$(curl -fsS --max-time 5 "$EDGE/") && [ "$page" = "$want" ] &&
      curl -fsS --max-time 5 "$EDGE/api/health" >/dev/null; then return 0; fi
    sleep "${SSE_HEALTH_DELAY:-2}"
  done
  return 1
}

rollout() {
  export SSE_RELEASE=$1
  compose up -d --no-build --remove-orphans --wait --wait-timeout 240 || return 1
  # git replaces the file, so a running container still sees the old bind mount.
  if ! docker exec substreamedu-caddy cat /etc/caddy/Caddyfile | cmp -s - Caddyfile; then
    compose up -d --no-build --no-deps --force-recreate --wait caddy || return 1
  fi
  healthy || return 1
  docker exec substreamedu-caddy sh -c \
    "mkdir -p /var/www/frontend/.well-known && echo $1 >/var/www/frontend/.well-known/release.txt"
}

prune_images() {
  local image
  docker images --format '{{.Repository}}:{{.Tag}}' 'sse/*' | while read -r image; do
    case $image in *:"$1" | *:"${2:-$1}") ;; *) docker rmi "$image" >/dev/null || true ;; esac
  done
  docker builder prune -f --keep-storage 6GB >/dev/null || true
}

# Containers bind-mount files from the checkout, so it must match what is running.
restore_checkout() { [ -z "$1" ] || git checkout -q --force --detach "$1"; }

fail() {
  log "Release $1 failed: $2"
  echo "$1" >"$STATE/failed"
  exit 1
}

main() {
  local target previous
  mkdir -p "$STATE"
  exec 9>"$STATE/lock"
  flock -n 9 || { log "Another release is running"; exit 0; }
  [ "${1:-}" != retry ] || rm -f "$STATE/failed"

  cd "$REPO"
  previous=$(state current)
  target=$(tip)
  if [ "$target" = "$previous" ] || [ "$target" = "$(state failed)" ]; then exit 0; fi
  ci_passed "$target" || { log "Waiting for CI on $target"; exit 0; }

  log "Preparing $target"
  export SSE_RELEASE=$target
  git checkout -q --force --detach "$target"
  build || {
    restore_checkout "$previous"
    fail "$target" "build"
  }
  [ "$(tip)" = "$target" ] || {
    restore_checkout "$previous"
    log "main moved on or is unreachable, the next run decides again"
    exit 0
  }

  "$LIB/backup.sh" release || {
    restore_checkout "$previous"
    fail "$target" "backup"
  }

  if rollout "$target"; then
    if [ -n "$previous" ]; then echo "$previous" >"$STATE/previous"; fi
    echo "$target" >"$STATE/current"
    rm -f "$STATE/failed"
    prune_images "$target" "$previous"
    log "Released $target"
    return
  fi

  compose ps -a || true
  compose logs --tail 30 "${SERVICES[@]}" 2>&1 | tail -n 120 || true
  if [ -n "$previous" ]; then
    log "Rolling back to $previous"
    restore_checkout "$previous"
    rollout "$previous" || fail "$target" "rollout, and the rollback to $previous is not healthy"
    log "Rolled back to $previous"
  fi
  fail "$target" "rollout"
}

if [ "${BASH_SOURCE[0]}" = "$0" ]; then
  main "$@"
fi
