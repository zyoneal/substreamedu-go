#!/bin/bash
# Checks the production settings before a deploy. Prints variable names, never values.
# Usage: ./check-env.sh [file]   (default: .env)
set -uo pipefail

ENV_FILE="${1:-.env}"
if [ ! -f "$ENV_FILE" ]; then
    echo "❌ $ENV_FILE not found. Create it from .env.example, see docs/CD_SETUP_GUIDE.md."
    exit 1
fi

# Reads a value the way docker compose does: the last assignment wins, quotes
# are removed, an unquoted value ends at " #".
value_of() {
    local raw
    raw=$(grep -E "^$1=" "$ENV_FILE" | tail -n 1 | cut -d= -f2- | tr -d '\r')
    case "$raw" in
        \"*) raw="${raw#\"}"; raw="${raw%%\"*}" ;;
        \'*) raw="${raw#\'}"; raw="${raw%%\'*}" ;;
        *) raw="${raw%% #*}"; raw="${raw%"${raw##*[![:space:]]}"}" ;;
    esac
    printf '%s' "$raw"
}

# Values from .env.example, docker-compose.yml and init-db are public.
is_published() {
    case "$1" in
        your_*|changeme*|postgres|substream_pass|substreamedu_secret_internal_key_32_chars) return 0 ;;
    esac
    return 1
}

FAILED=false
fail() {
    echo "❌ $1"
    FAILED=true
}

check_secret() {
    local key="$1" min="$2" value
    value=$(value_of "$key")
    if [ -z "$value" ]; then
        fail "$key is not set."
    elif is_published "$value"; then
        fail "$key still has a value published in the repository."
    elif [ "${#value}" -lt "$min" ]; then
        fail "$key must have at least $min characters."
    fi
}

check_secret SECRET_KEY 32
check_secret INTERNAL_SERVICE_KEY 32
check_secret REDIS_PASSWORD 16
check_secret POSTGRES_PASSWORD 16
check_secret POSTGRES_PASSWORD_APP 16

# These end up in a connection URL and in a command line.
for key in REDIS_PASSWORD POSTGRES_PASSWORD_APP; do
    case "$(value_of "$key")" in
        *[!A-Za-z0-9._~-]*) fail "$key may contain only letters, digits and . _ ~ -" ;;
    esac
done

if [ "$(value_of POSTGRES_USER_APP)" != "substream_app" ]; then
    fail "POSTGRES_USER_APP must be substream_app, the role created by init-db."
fi

for key in GOOGLE_OAUTH_CLIENT_ID GOOGLE_OAUTH_CLIENT_SECRET SPRING_MAIL_USERNAME SPRING_MAIL_PASSWORD \
    DEEPSEEK_API_KEY GROQ_API_KEY GEMINI_API_KEY PIXABAY_API_KEY YOUTUBE_API_KEY SUBDL_API_KEY \
    TELEGRAM_BOT_TOKEN TELEGRAM_BOT_USERNAME; do
    value=$(value_of "$key")
    if [ -z "$value" ] || is_published "$value"; then
        echo "⚠️ $key is not set: the feature that needs it will not work."
    fi
done

if [ "$FAILED" = true ]; then
    echo "Fix $ENV_FILE and run ./check-env.sh again. A new secret: openssl rand -hex 32"
    exit 1
fi
echo "✅ Required settings are in place."
