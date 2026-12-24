#!/bin/bash
set -eo pipefail

PROJECT_DIR="${PROJECT_DIR:-/app}"
ENABLE_AUTO_ROLLBACK="${ENABLE_AUTO_ROLLBACK:-true}"
BACKUP_REQUIRE_OFFSITE="${BACKUP_REQUIRE_OFFSITE:-false}"

echo "========================================="
echo "🚀 Starting Automated Enterprise CD Rollout"
echo "Time: $(date -u +'%Y-%m-%dT%H:%M:%SZ')"
echo "========================================="

if [ -d "$PROJECT_DIR" ]; then
    cd "$PROJECT_DIR"
elif [ -d "$HOME/substreamedu-go" ]; then
    cd "$HOME/substreamedu-go"
else
    echo "⚠️ Warning: Target directory not found, using current directory: $(pwd)"
fi

# Safely load optional BACKUP_* / ENABLE_AUTO_ROLLBACK overrides from .env if unset in environment
load_optional_env_var() {
    local key="$1"
    if [ -n "${!key:-}" ] || [ ! -f ".env" ]; then
        return 0
    fi
    local raw
    raw=$(grep -E "^${key}=" .env 2>/dev/null | tail -n 1 | cut -d'=' -f2- || true)
    raw="${raw%\"}"
    raw="${raw#\"}"
    raw="${raw%\'}"
    raw="${raw#\'}"
    if [ -n "$raw" ]; then
        printf -v "$key" '%s' "$raw"
        export "${key?}"
    fi
}

load_optional_env_var "BACKUP_S3_URI"
load_optional_env_var "BACKUP_S3_ENDPOINT_URL"
load_optional_env_var "BACKUP_RCLONE_REMOTE"
load_optional_env_var "BACKUP_REQUIRE_OFFSITE"
load_optional_env_var "ENABLE_AUTO_ROLLBACK"
load_optional_env_var "BACKUP_ALLOW_MISSING"

# Concurrency Mutex Lock (Self-Healing Host Mutex)
exec 200>/tmp/substreamedu_deploy.lock
if ! flock -n 200; then
    echo "⚠️ Another deployment holds /tmp/substreamedu_deploy.lock. Checking active processes..."
    CURRENT_PID=$$
    PARENT_PID=$PPID
    LOCK_PIDS=$(fuser /tmp/substreamedu_deploy.lock 2>/dev/null | tr -s ' ' '\n' | grep -vE "^(${CURRENT_PID}|${PARENT_PID})$" | tr '\n' ' ' || true)
    if [ -n "$LOCK_PIDS" ]; then
        echo "⏳ Active deployment processes detected [$LOCK_PIDS]. Waiting up to 120s for graceful completion..."
        if ! flock -w 120 200; then
            echo "⚠️ Timeout waiting for previous run. Terminating stale deployment processes: $LOCK_PIDS"
            kill -15 $LOCK_PIDS 2>/dev/null || true
            sleep 3
            kill -9 $LOCK_PIDS 2>/dev/null || true
            flock -w 30 200 || { echo "❌ Failed to acquire deployment lock after terminating stale processes."; exit 1; }
        fi
    else
        flock -w 60 200 || { echo "❌ Could not acquire deployment lock after 60s."; exit 1; }
    fi
fi
echo "✅ Acquired deployment mutex lock."

# Step 1: Synchronize Git Repository
PREV_COMMIT="${1:-}"
STATE_FILE=".last_deployed_commit"
CHANGED_FILES=""
NEW_COMMIT=""

# Compare against the last successful deploy, not the caller's checkout: after an
# aborted deploy the checkout has moved on while the old containers still run.
if [ -f "$STATE_FILE" ]; then
    STATE_COMMIT=$(cat "$STATE_FILE" 2>/dev/null || true)
    if [ -n "$STATE_COMMIT" ] && git cat-file -e "${STATE_COMMIT}^{commit}" 2>/dev/null; then
        PREV_COMMIT="$STATE_COMMIT"
    fi
fi

if [ -d ".git" ]; then
    # Clean up stale locks in case an earlier session was aborted
    rm -f .git/index.lock .git/refs/remotes/origin/main.lock .git/refs/heads/main.lock .git/shallow.lock 2>/dev/null || true

    if [ -z "$PREV_COMMIT" ]; then
        PREV_COMMIT=$(git rev-parse HEAD 2>/dev/null || cat .git/ORIG_HEAD 2>/dev/null || git rev-parse HEAD@{1} 2>/dev/null || true)
    fi

    echo "📦 Pulling latest code changes from origin/main..."
    git fetch --prune --force origin main
    git reset --hard origin/main
    NEW_COMMIT=$(git rev-parse HEAD 2>/dev/null || true)

    if [ -n "$PREV_COMMIT" ] && [ -n "$NEW_COMMIT" ] && [ "$PREV_COMMIT" != "$NEW_COMMIT" ]; then
        CHANGED_FILES=$(git diff --name-only "$PREV_COMMIT" "$NEW_COMMIT" 2>/dev/null || true)
    fi

    if [ -n "$CHANGED_FILES" ]; then
        echo "📝 Changed files in this deployment (diff: ${PREV_COMMIT:0:8}..${NEW_COMMIT:0:8}):"
        echo "$CHANGED_FILES"
    fi
fi

# Stop before building anything if the settings cannot give a working release.
echo "🔐 Checking .env..."
EXISTING_DATABASE=false
if [ -n "$(docker volume ls -q --filter "name=wordstream_pg_v3")" ]; then
    EXISTING_DATABASE=true
fi
EXISTING_DATABASE="$EXISTING_DATABASE" ./check-env.sh .env

# Determine which application services will be updated
SERVICES_TO_BUILD=()
if [ -z "$CHANGED_FILES" ] || echo "$CHANGED_FILES" | grep -qE "(docker-compose|deploy\.sh|\.env)"; then
    echo "⚡ Configuration changes detected: selective verification..."
    SERVICES_TO_BUILD=("iam-service" "dictionary-service" "media-service" "notification-service" "gateway" "frontend")
else
    echo "$CHANGED_FILES" | grep -q "^substreamedu-iam-service-go" && SERVICES_TO_BUILD+=("iam-service")
    echo "$CHANGED_FILES" | grep -q "^substreamedu-dictionary-service-go" && SERVICES_TO_BUILD+=("dictionary-service")
    echo "$CHANGED_FILES" | grep -q "^substreamedu-media-service-go" && SERVICES_TO_BUILD+=("media-service")
    echo "$CHANGED_FILES" | grep -q "^substreamedu-notification-service-go" && SERVICES_TO_BUILD+=("notification-service")
    echo "$CHANGED_FILES" | grep -q "^substreamedu-gateway-go" && SERVICES_TO_BUILD+=("gateway")
    echo "$CHANGED_FILES" | grep -q "^substreamedu-frontend" && SERVICES_TO_BUILD+=("frontend")
fi

# Step 1.5: Snapshot Running Container Images for Fast Automatic Rollback
ROLLBACK_SNAPSHOTS=()
snapshot_service_images() {
    local svc cid img_id img_name rollback_tag
    for svc in "${SERVICES_TO_BUILD[@]}"; do
        cid=$(docker compose ps -q "$svc" 2>/dev/null | head -n 1 || true)
        if [ -z "$cid" ]; then
            cid=$(docker inspect --format='{{.Id}}' "$svc" 2>/dev/null || docker inspect --format='{{.Id}}' "substreamedu-$svc" 2>/dev/null || true)
        fi
        if [ -n "$cid" ]; then
            img_id=$(docker inspect --format='{{.Image}}' "$cid" 2>/dev/null || true)
            img_name=$(docker inspect --format='{{.Config.Image}}' "$cid" 2>/dev/null || true)
            if [ -n "$img_id" ] && [ -n "$img_name" ]; then
                rollback_tag="substreamedu-rollback/${svc}:prev"
                if docker tag "$img_id" "$rollback_tag" 2>/dev/null; then
                    ROLLBACK_SNAPSHOTS+=("${svc}|${img_name}|${rollback_tag}")
                fi
            fi
        fi
    done
    if [ ${#ROLLBACK_SNAPSHOTS[@]} -gt 0 ]; then
        echo "🛡️ Snapshotted ${#ROLLBACK_SNAPSHOTS[@]} service image(s) for automatic rollback."
    fi
}

cleanup_rollback_snapshots() {
    local entry rollback_tag
    for entry in "${ROLLBACK_SNAPSHOTS[@]}"; do
        rollback_tag="${entry##*|}"
        docker rmi "$rollback_tag" >/dev/null 2>&1 || true
    done
}

perform_auto_rollback() {
    echo "========================================="
    echo "⏪ Health verification failed — initiating automatic rollback..."
    echo "========================================="

    if [ ${#ROLLBACK_SNAPSHOTS[@]} -eq 0 ]; then
        echo "⚠️ No pre-deploy container snapshots available; cannot automatically restore images."
        return 1
    fi

    if [ -d ".git" ] && [ -n "$PREV_COMMIT" ] && [ "$PREV_COMMIT" != "$NEW_COMMIT" ]; then
        echo "⏪ Reverting repository config/code to ${PREV_COMMIT:0:8}..."
        git reset --hard "$PREV_COMMIT" || true
    fi

    local entry svc rest img_name rollback_tag
    local restored_services=()
    for entry in "${ROLLBACK_SNAPSHOTS[@]}"; do
        svc="${entry%%|*}"
        rest="${entry#*|}"
        img_name="${rest%%|*}"
        rollback_tag="${rest#*|}"
        echo "⏪ Restoring image '${img_name}' for service '${svc}' from '${rollback_tag}'..."
        if docker tag "$rollback_tag" "$img_name" 2>/dev/null; then
            restored_services+=("$svc")
        else
            echo "⚠️ Failed to re-tag rollback image for '${svc}'."
        fi
    done

    if [ ${#restored_services[@]} -gt 0 ]; then
        docker compose up -d --no-build --remove-orphans "${restored_services[@]}" || docker compose up -d --no-build --remove-orphans || true
        docker compose exec -T caddy caddy reload --config /etc/caddy/Caddyfile --adapter caddyfile 2>/dev/null || docker compose restart caddy || true
        echo "⏳ Verifying rolled-back services..."
        if verify_services_health 15; then
            echo "✅ Automatic rollback succeeded — previous release is healthy."
            cleanup_rollback_snapshots
            return 0
        fi
    fi

    echo "❌ Automatic rollback completed with warnings — manual inspection required."
    return 1
}

if [ "${ENABLE_AUTO_ROLLBACK}" = "true" ] && [ ${#SERVICES_TO_BUILD[@]} -gt 0 ]; then
    snapshot_service_images
fi

# Step 2: Attempt Registry Image Pull (Pre-Built Immutable Artifacts)
echo "🐳 Attempting to pull pre-built immutable container images from registry..."
docker compose pull --ignore-pull-failures || true

# Step 3: Fast Incremental Build (Fallback if not pulling from registry)
export DOCKER_BUILDKIT=1
export COMPOSE_DOCKER_CLI_BUILD=1

if [ ${#SERVICES_TO_BUILD[@]} -gt 0 ]; then
    echo "🔨 Building changed services with BuildKit caching: ${SERVICES_TO_BUILD[*]}..."
    for svc in "${SERVICES_TO_BUILD[@]}"; do
        echo "Building $svc..."
        docker compose build "$svc"
    done
else
    echo "⚡ No service code changes detected. Skipping container builds."
fi

# Step 3.5: Pre-Deployment Database Backup (Local + Optional Offsite Upload)
echo "💾 Creating pre-deployment database backup..."
mkdir -p ./backups
BACKUP_TS=$(date -u +%Y%m%d_%H%M%S)
IAM_DUMP="./backups/iam_${BACKUP_TS}.dump"
DICT_DUMP="./backups/dict_${BACKUP_TS}.dump"
MEDIA_DUMP="./backups/media_${BACKUP_TS}.dump"

CREATED_DUMPS=()
dump_database() {
    local db="$1" out="$2"
    if docker compose exec -T postgres pg_dump -U postgres -Fc "$db" > "$out" && [ -s "$out" ]; then
        CREATED_DUMPS+=("$out")
        return 0
    fi
    rm -f "$out"
    echo "❌ Backup of '$db' failed."
    return 1
}

# Only a host with neither a Postgres container nor its data volume has nothing to back up.
PG_CONTAINER=$(docker ps -aq --filter "name=^/substreamedu-postgres$")
PG_VOLUME=$(docker volume ls -q --filter "name=wordstream_pg_v3")
if [ -z "$PG_CONTAINER" ] && [ -z "$PG_VOLUME" ]; then
    echo "ℹ️ No existing database found (first install); skipping backup."
else
    BACKUP_OK=true
    dump_database sse_iam "$IAM_DUMP" || BACKUP_OK=false
    dump_database substreamedu_dictionary "$DICT_DUMP" || BACKUP_OK=false
    dump_database substreamedu_media "$MEDIA_DUMP" || BACKUP_OK=false
    if [ "$BACKUP_OK" != "true" ]; then
        if [ "$BACKUP_ALLOW_MISSING" = "true" ]; then
            echo "⚠️ BACKUP_ALLOW_MISSING=true: continuing without a complete backup."
        else
            echo "❌ Aborting before live containers change. Set BACKUP_ALLOW_MISSING=true to override."
            exit 1
        fi
    fi
fi

upload_offsite_backups() {
    if [ ${#CREATED_DUMPS[@]} -eq 0 ]; then
        echo "⚠️ No non-empty database dumps created (postgres may not be running yet); skipping offsite upload."
        return 0
    fi

    local upload_failed=false
    if [ -n "${BACKUP_S3_URI:-}" ]; then
        if ! command -v aws >/dev/null 2>&1; then
            echo "⚠️ BACKUP_S3_URI is set, but 'aws' CLI is not installed."
            upload_failed=true
        else
            local s3_base="${BACKUP_S3_URI%/}"
            local aws_args=()
            if [ -n "${BACKUP_S3_ENDPOINT_URL:-}" ]; then
                aws_args+=(--endpoint-url "$BACKUP_S3_ENDPOINT_URL")
            fi
            echo "☁️ Uploading ${#CREATED_DUMPS[@]} backup archive(s) to S3-compatible storage (${s3_base})..."
            for dump_file in "${CREATED_DUMPS[@]}"; do
                if ! aws "${aws_args[@]}" s3 cp "$dump_file" "${s3_base}/$(basename "$dump_file")" --only-show-errors; then
                    echo "⚠️ Offsite S3 upload failed for $(basename "$dump_file")."
                    upload_failed=true
                fi
            done
        fi
    elif [ -n "${BACKUP_RCLONE_REMOTE:-}" ]; then
        if ! command -v rclone >/dev/null 2>&1; then
            echo "⚠️ BACKUP_RCLONE_REMOTE is set, but 'rclone' is not installed."
            upload_failed=true
        else
            echo "☁️ Uploading ${#CREATED_DUMPS[@]} backup archive(s) via rclone (${BACKUP_RCLONE_REMOTE})..."
            for dump_file in "${CREATED_DUMPS[@]}"; do
                if ! rclone copy "$dump_file" "$BACKUP_RCLONE_REMOTE"; then
                    echo "⚠️ Offsite rclone upload failed for $(basename "$dump_file")."
                    upload_failed=true
                fi
            done
        fi
    else
        echo "⚠️ Offsite backup not configured (set BACKUP_S3_URI or BACKUP_RCLONE_REMOTE in .env to eliminate single-disk backup SPOF)."
        if [ "${BACKUP_REQUIRE_OFFSITE}" = "true" ]; then
            echo "❌ BACKUP_REQUIRE_OFFSITE=true — aborting deployment before mutating live containers."
            return 1
        fi
        return 0
    fi

    if [ "$upload_failed" = true ]; then
        if [ "${BACKUP_REQUIRE_OFFSITE}" = "true" ]; then
            echo "❌ Offsite backup upload failed and BACKUP_REQUIRE_OFFSITE=true — aborting deployment."
            return 1
        fi
        echo "⚠️ Continuing deployment despite offsite backup warning (local backup retained)."
    else
        echo "✅ Offsite backup upload complete."
    fi
    return 0
}

upload_offsite_backups

# Keep only the latest 15 local dumps
ls -t ./backups/*.dump 2>/dev/null | tail -n +16 | xargs -r rm -f 2>/dev/null || true

# Docker creates a missing bind-mount directory as root, while dictionary-service
# writes there as uid 65532 (distroless nonroot).
mkdir -p ./shared_media
docker run --rm --entrypoint chown -v "$PWD/shared_media:/shared_media" redis:7-alpine -R 65532:65532 /shared_media

# Step 4: Zero-Downtime Rolling Update
echo "🚀 Applying rolling updates to containers..."
docker compose up -d --remove-orphans

echo "🔄 Reloading Caddy configuration (zero-downtime TLS & reverse-proxy reload)..."
docker compose exec -T caddy caddy reload --config /etc/caddy/Caddyfile --adapter caddyfile 2>/dev/null || docker compose restart caddy || true

# Step 5: Enterprise Health Check Verification Loop
CHECK_SERVICES=("postgres" "redis" "iam-service" "dictionary-service" "media-service" "notification-service" "gateway")
FAILED_SERVICES=()

verify_services_health() {
    local max_attempts="${1:-35}"
    local all_ok=true
    FAILED_SERVICES=()

    local svc is_healthy status cid attempt
    for svc in "${CHECK_SERVICES[@]}"; do
        echo -n "Checking health of service '$svc' ... "
        is_healthy=false
        status="unknown"
        cid=""

        for attempt in $(seq 1 "$max_attempts"); do
            cid=$(docker compose ps -q "$svc" 2>/dev/null | head -n 1 || true)
            if [ -z "$cid" ]; then
                cid=$(docker inspect --format='{{.Id}}' "$svc" 2>/dev/null || docker inspect --format='{{.Id}}' "substreamedu-$svc" 2>/dev/null || echo "")
            fi

            if [ -n "$cid" ]; then
                status=$(docker inspect --format='{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "$cid" 2>/dev/null || echo "not_found")
            else
                status="not_found"
            fi

            if [ "$status" = "healthy" ] || [ "$status" = "running" ]; then
                is_healthy=true
                break
            fi
            sleep 2
        done

        if [ "$is_healthy" = true ]; then
            echo "✅ OK ($status)"
        else
            echo "❌ FAILED ($status)"
            FAILED_SERVICES+=("$svc (status: $status)")
            all_ok=false

            if [ -n "$cid" ]; then
                echo "--- Health Status for '$svc' ($cid) ---"
                docker inspect --format='Health Status: {{if .State.Health}}{{.State.Health.Status}}{{else}}None{{end}} | ExitCode: {{.State.ExitCode}} | Error: {{.State.Error}}' "$cid" 2>/dev/null || true
                echo "--- Recent Health Logs ---"
                docker inspect --format='{{range .State.Health.Log}}[{{.Start}}] Exit: {{.ExitCode}} Output: {{.Output}}{{end}}' "$cid" 2>/dev/null || true
                echo "--- Recent Container Logs (tail 40) ---"
                docker logs --tail 40 "$cid" 2>&1 || true
                echo "-------------------------------------------------"
            fi
        fi
    done

    if [ "$all_ok" = true ]; then
        return 0
    fi
    return 1
}

echo "⏳ Verifying service health status..."
ALL_HEALTHY=false
if verify_services_health 35; then
    ALL_HEALTHY=true
fi

# Step 6: Edge End-to-End Verification
echo -n "Testing Public Gateway Edge (https://substreamedu.com/api/health) ... "
if curl -sf --max-time 10 https://substreamedu.com/api/gateway/actuator/health >/dev/null 2>&1 || curl -sf --max-time 10 https://substreamedu.com/api/health >/dev/null 2>&1 || curl -sf --max-time 10 -k https://127.0.0.1/api/health >/dev/null 2>&1; then
    echo "✅ Edge Gateway Online"
else
    echo "⚠️ Edge Gateway check returned non-200 (continuing internal verification)"
fi

if [ "$ALL_HEALTHY" = true ]; then
    cleanup_rollback_snapshots

    # Step 7: Clean Up Dangling Layers & BuildKit Cache (only after healthy rollout so rollback images stay intact)
    echo "🧹 Pruning BuildKit cache (keeping last 2GB)..."
    docker builder prune -f --keep-storage 2GB || true

    echo "🧹 Pruning untagged build cache..."
    docker image prune -f || true

    if [ -n "$NEW_COMMIT" ]; then
        echo "$NEW_COMMIT" > "$STATE_FILE" 2>/dev/null || true
    fi
    echo "========================================="
    echo "🎉 Enterprise Deployment Rollout Successful!"
    echo "========================================="
    exit 0
else
    echo "========================================="
    echo "❌ Deployment Rollout FAILED: Health Verification Error"
    echo "Failed service(s):"
    for failed_svc in "${FAILED_SERVICES[@]}"; do
        echo "   • $failed_svc"
    done
    echo "Inspect logs: docker compose logs --tail=100"
    echo "========================================="

    if [ "${ENABLE_AUTO_ROLLBACK}" = "true" ]; then
        perform_auto_rollback || true
    fi
    exit 1
fi
