#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT_DIR"

COMPOSE_FILES=(-f docker-compose.yml -f docker-compose.local.yml)
DATABASES=(sse_iam substreamedu_dictionary substreamedu_media)

usage() {
    cat <<'EOF'
SubStreamEdu Local Runner (Mac / Docker / Colima)

Usage:
  ./local.sh [up] [--build] [--monitoring]   Start full local stack (default)
  ./local.sh down                            Stop containers (keeps DB data)
  ./local.sh restart                         Restart all running containers
  ./local.sh status                          Show container status
  ./local.sh logs [service]                  Follow logs (all or one service)
  ./local.sh diag                            Runtime observability snapshot (health, DB/Redis, recent errors)
  ./local.sh smoke                           Run full-stack HTTP & security E2E invariants (.harness/e2e-invariants.json)
  ./local.sh e2e                             Run headless Chromium Browser E2E smoke (desktop + mobile UI checks)
  ./local.sh backup                          Dump all 3 Postgres DBs to backups/local-<ts>/
  ./local.sh restore [backup_dir]            Restore Postgres DBs (default: backups/latest-vps-migration)
EOF
}

ensure_docker() {
    if docker info >/dev/null 2>&1; then
        return 0
    fi

    if command -v colima >/dev/null 2>&1; then
        echo "🐳 Docker daemon is not running. Starting Colima..."
        colima start --cpu 4 --memory 6 --disk 40 --dns 1.1.1.1 --dns 8.8.8.8
    elif [ -d "/Applications/Docker.app" ]; then
        echo "🐳 Starting Docker Desktop..."
        open -a Docker
        for _ in $(seq 1 60); do
            docker info >/dev/null 2>&1 && break
            sleep 2
        done
    fi

    if ! docker info >/dev/null 2>&1; then
        echo "❌ Docker is still unavailable. Please start Colima or Docker Desktop."
        exit 1
    fi
}

wait_healthy() {
    local svc=$1
    local attempts=${2:-60}
    printf "  %-22s " "$svc"
    for _ in $(seq 1 "$attempts"); do
        local cid
        cid=$(docker compose "${COMPOSE_FILES[@]}" ps -q "$svc" 2>/dev/null | head -n 1 || true)
        if [ -n "$cid" ]; then
            local status
            status=$(docker inspect --format='{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "$cid" 2>/dev/null || echo "starting")
            if [ "$status" = "healthy" ] || [ "$status" = "running" ]; then
                echo "✅ $status"
                return 0
            fi
        fi
        sleep 2
    done
    echo "❌ timeout"
    return 1
}

cmd_up() {
    local build_flag=""
    local profile_args=()
    for arg in "$@"; do
        case "$arg" in
            --build) build_flag="--build" ;;
            --monitoring) profile_args+=(--profile monitoring) ;;
            -h|--help) usage; exit 0 ;;
            *) echo "Unknown option: $arg"; usage; exit 1 ;;
        esac
    done

    if [ ! -f .env ]; then
        echo "❌ .env not found! Copy .env.example to .env first."
        exit 1
    fi

    ensure_docker
    mkdir -p shared_media logs/caddy

    export DOCKER_BUILDKIT=1
    export COMPOSE_DOCKER_CLI_BUILD=1
    export COMPOSE_PARALLEL_LIMIT=2

    echo "🚀 Starting SubStreamEdu locally..."
    if [ -n "$build_flag" ]; then
        for svc in iam-service dictionary-service media-service notification-service gateway frontend; do
            echo "🔨 Building $svc..."
            docker compose "${COMPOSE_FILES[@]}" build "$svc"
        done
        docker compose "${COMPOSE_FILES[@]}" ${profile_args[@]+"${profile_args[@]}"} up -d --remove-orphans
    else
        docker compose "${COMPOSE_FILES[@]}" ${profile_args[@]+"${profile_args[@]}"} up -d --remove-orphans
    fi

    echo "⏳ Waiting for services..."
    local services=(postgres redis kafka iam-service dictionary-service media-service notification-service gateway frontend caddy)
    for svc in "${services[@]}"; do
        wait_healthy "$svc" 60
    done

    echo ""
    echo "✅ SubStreamEdu is running locally!"
    echo "   App (primary):  http://localhost"
    echo "   App (port 3000): http://localhost:3000"
    echo "   Gateway health: http://localhost:8088/gateway/actuator/health"
    echo "   PostgreSQL:     localhost:5432 (user: postgres)"
    if [ ${#profile_args[@]} -gt 0 ]; then
        echo "   Grafana:        http://localhost:3001"
        echo "   Prometheus:     http://localhost:9090"
        echo "   Jaeger:         http://localhost:16686"
    fi
    echo ""
    echo "   Stop: ./local.sh down | Logs: ./local.sh logs | Backup: ./local.sh backup"
}

cmd_backup() {
    ensure_docker
    local stamp
    stamp=$(date +%Y%m%d_%H%M%S)
    local out_dir="backups/local-${stamp}"
    mkdir -p "$out_dir"

    echo "💾 Backing up local databases to $out_dir..."
    for db in "${DATABASES[@]}"; do
        docker compose "${COMPOSE_FILES[@]}" exec -T postgres pg_dump -U postgres -Fc "$db" > "${out_dir}/${db}.dump"
    done
    docker compose "${COMPOSE_FILES[@]}" exec -T postgres pg_dumpall -U postgres --globals-only > "${out_dir}/globals.sql"
    ls -lh "$out_dir"
    echo "✅ Backup complete: $out_dir"
}

cmd_restore() {
    ensure_docker
    local src_dir="${1:-backups/latest-vps-migration}"
    if [ ! -d "$src_dir" ]; then
        echo "❌ Backup directory not found: $src_dir"
        exit 1
    fi

    echo "📥 Restoring databases from $src_dir..."
    docker compose "${COMPOSE_FILES[@]}" up -d postgres
    wait_healthy postgres 40

    # Stop app services during restore so active connections don't block DROP/CREATE
    docker compose "${COMPOSE_FILES[@]}" stop iam-service dictionary-service media-service notification-service gateway 2>/dev/null || true

    # Ensure application role exists
    docker compose "${COMPOSE_FILES[@]}" exec -T postgres psql -v ON_ERROR_STOP=1 -U postgres -d postgres -c \
        "DO \$\$ BEGIN IF NOT EXISTS (SELECT FROM pg_catalog.pg_user WHERE usename = 'substream_app') THEN CREATE USER substream_app WITH PASSWORD 'substream_pass'; END IF; END \$\$;"

    for db in "${DATABASES[@]}"; do
        local dump_file="${src_dir}/${db}.dump"
        if [ ! -f "$dump_file" ]; then
            echo "⚠️  Skipping $db (missing $dump_file)"
            continue
        fi

        echo "  Restoring $db..."
        docker compose "${COMPOSE_FILES[@]}" exec -T postgres psql -v ON_ERROR_STOP=1 -U postgres -d postgres -c \
            "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '${db}' AND pid <> pg_backend_pid();" >/dev/null
        docker compose "${COMPOSE_FILES[@]}" exec -T postgres psql -v ON_ERROR_STOP=1 -U postgres -d postgres -c "DROP DATABASE IF EXISTS \"${db}\";"
        docker compose "${COMPOSE_FILES[@]}" exec -T postgres psql -v ON_ERROR_STOP=1 -U postgres -d postgres -c "CREATE DATABASE \"${db}\" OWNER postgres;"

        docker compose "${COMPOSE_FILES[@]}" exec -T postgres pg_restore -U postgres -d "$db" --no-owner --role=postgres < "$dump_file" || true

        # Grant full privileges to substream_app so all Go services can read/write cleanly
        docker compose "${COMPOSE_FILES[@]}" exec -T postgres psql -v ON_ERROR_STOP=1 -U postgres -d "$db" <<-EOSQL
            GRANT ALL PRIVILEGES ON DATABASE "${db}" TO substream_app;
            GRANT ALL ON SCHEMA public TO substream_app;
            GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO substream_app;
            GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA public TO substream_app;
            ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO substream_app;
            ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT, UPDATE ON SEQUENCES TO substream_app;
EOSQL
    done

    echo "📊 Row counts after restore:"
    for db in "${DATABASES[@]}"; do
        echo "  [$db]"
        docker compose "${COMPOSE_FILES[@]}" exec -T postgres psql -U postgres -d "$db" -Atc \
            "SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename;" | while read -r tbl; do
            cnt=$(docker compose "${COMPOSE_FILES[@]}" exec -T postgres psql -U postgres -d "$db" -Atc "SELECT count(*) FROM public.\"${tbl}\";" < /dev/null)
            echo "    $tbl=$cnt"
        done
    done
    echo "✅ Restore complete. Start services with: ./local.sh"
}

cmd_diag() {
    ensure_docker
    echo "=========================================================="
    echo "🩺 SubStreamEdu Runtime Diagnostics Snapshot"
    echo "=========================================================="

    echo ""
    echo "📦 [1/4] Container Status:"
    docker compose "${COMPOSE_FILES[@]}" ps --format "table {{.Name}}\t{{.Status}}\t{{.Ports}}" 2>/dev/null || docker compose "${COMPOSE_FILES[@]}" ps

    echo ""
    echo "🌐 [2/4] Edge & Gateway HTTP Probes:"
    for probe in \
        "Edge SPA (http://localhost/)|http://localhost/" \
        "Gateway Health (http://127.0.0.1:8088/gateway/actuator/health)|http://127.0.0.1:8088/gateway/actuator/health"; do
        label="${probe%%|*}"
        url="${probe##*|}"
        code=$(curl -sS -m 4 -o /dev/null -w "%{http_code}" "$url" 2>/dev/null) || code="DOWN"
        printf "  %-58s -> %s\n" "$label" "$code"
    done

    echo ""
    echo "🗄️  [3/4] Datastore Health (PostgreSQL & Redis):"
    if docker compose "${COMPOSE_FILES[@]}" exec -T postgres pg_isready -U postgres >/dev/null 2>&1; then
        echo "  PostgreSQL: ✅ ready"
    else
        echo "  PostgreSQL: ❌ unreachable"
    fi
    REDIS_PASS=""
    if [ -f .env ]; then
        REDIS_PASS=$(grep -E '^REDIS_PASSWORD=' .env | head -n 1 | cut -d= -f2- | tr -d '\r"' || true)
    fi
    REDIS_PASS="${REDIS_PASS:-changeme_redis_pass_32_chars_min}"
    if docker compose "${COMPOSE_FILES[@]}" exec -T -e REDISCLI_AUTH="$REDIS_PASS" redis redis-cli ping 2>/dev/null | grep -q PONG; then
        echo "  Redis:      ✅ PONG"
    else
        echo "  Redis:      ❌ unreachable"
    fi

    echo ""
    echo "🚨 [4/4] Recent Error / Panic Digest (last 10m, max 25 lines):"
    RAW_ERRS=$(docker compose "${COMPOSE_FILES[@]}" logs --since 10m --no-color gateway iam-service dictionary-service media-service notification-service caddy 2>/dev/null \
        | grep -iE '(error|panic|fatal|status=5[0-9]{2}| 50[0-4] )' || true)
    OTEL_TIMEOUT_COUNT=$(printf '%s\n' "$RAW_ERRS" | grep -c 'traces export: exporter export timeout' || true)
    ERR_LOGS=$(printf '%s\n' "$RAW_ERRS" | grep -v 'traces export: exporter export timeout' | tail -n 25 || true)
    if [ -n "$ERR_LOGS" ]; then
        printf "%s\n" "$ERR_LOGS"
    else
        echo "  ✅ No application ERROR/PANIC/5xx entries in the last 10 minutes."
    fi
    if [ "${OTEL_TIMEOUT_COUNT:-0}" -gt 0 ]; then
        echo "  ℹ️  Suppressed ${OTEL_TIMEOUT_COUNT} expected OTel Jaeger-off export timeout line(s) (start with --monitoring to enable Jaeger)."
    fi
}

cmd_smoke() {
    "$ROOT_DIR/.harness/scripts/e2e-smoke.sh" "$@"
}

cmd_e2e() {
    node "$ROOT_DIR/.harness/e2e/browser-smoke.mjs" "$@"
}

CMD="${1:-up}"
shift || true

case "$CMD" in
    up|start)
        cmd_up "$@"
        ;;
    down|stop)
        ensure_docker
        docker compose "${COMPOSE_FILES[@]}" --profile monitoring down
        ;;
    restart)
        ensure_docker
        docker compose "${COMPOSE_FILES[@]}" restart "$@"
        ;;
    status|ps)
        ensure_docker
        docker compose "${COMPOSE_FILES[@]}" ps
        ;;
    logs)
        ensure_docker
        docker compose "${COMPOSE_FILES[@]}" logs -f --tail=100 "$@"
        ;;
    diag|diagnostics)
        cmd_diag
        ;;
    smoke)
        cmd_smoke "$@"
        ;;
    e2e)
        cmd_e2e "$@"
        ;;
    backup)
        cmd_backup
        ;;
    restore)
        cmd_restore "$@"
        ;;
    -h|--help|help)
        usage
        ;;
    *)
        echo "Unknown command: $CMD"
        usage
        exit 1
        ;;
esac
