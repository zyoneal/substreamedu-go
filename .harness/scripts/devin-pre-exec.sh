#!/usr/bin/env bash
# devin-pre-exec.sh
# Cross-client PreToolUse hook (Devin CLI "exec" & Claude Code "Bash").
# Blocks destructive git commands, mass process killing, and shell tampering of protected tooling.
# Exits with 2 to block the command, or 0 to allow.

set -uo pipefail

INPUT=$(cat)

# Extract command string robustly (supports both {"command": "..."} and {"tool_input": {"command": "..."}})
CMD=$(printf '%s' "$INPUT" | python3 -c '
import json, sys
try:
    data = json.load(sys.stdin)
except Exception:
    sys.exit(0)
cmd = ""
if isinstance(data, dict):
    if isinstance(data.get("tool_input"), dict):
        cmd = data["tool_input"].get("command") or ""
    if not cmd:
        cmd = data.get("command") or ""
sys.stdout.write(str(cmd))
' 2>/dev/null || true)

if [ -z "$CMD" ]; then
  CMD=$(printf '%s' "$INPUT" | grep -oE '"command"[[:space:]]*:[[:space:]]*"[^"]+"' | head -1 | sed -E 's/"command"[[:space:]]*:[[:space:]]*"//; s/"$//' || true)
fi

if [ -z "$CMD" ]; then
  exit 0
fi

block() {
  local reason="$1"
  local msg
  msg=$(printf '{"decision": "block", "reason": "%s"}' "$reason")
  # Emit to both stdout (Devin CLI JSON protocol) and stderr (Claude Code exit-2 feedback)
  printf '%s\n' "$msg"
  printf '%s\n' "$msg" >&2
  exit 2
}

# 1. Block destructive git commands
if printf '%s\n' "$CMD" | grep -qE 'git[[:space:]]+(reset[[:space:]]+--hard|clean[[:space:]]+-[a-zA-Z]*f|checkout[[:space:]]+--[[:space:]]+\.|checkout[[:space:]]+\.[[:space:]]*$|push[[:space:]]+.*(--force|--force-with-lease|-f([[:space:]]|$))|(commit|push)[[:space:]]+.*--no-verify)'; then
  block "Destructive git command blocked by harness policy (Rule 8: Never tear down unlanded work, no --no-verify, no force push)."
fi

# 2. Block blanket process kills
if printf '%s\n' "$CMD" | grep -qE '(^|[;&|[:space:]])(pkill|killall)([[:space:]]|$)'; then
  block "Blanket process termination (pkill/killall) blocked. Target only specific PIDs started by this session."
fi

# 2.5 Block secret exfiltration (.env / secret env vars) & destructive DB/volume operations
# Allow .env.example (template with placeholders) and pure existence checks (ls/test/stat)
CMD_NO_EXAMPLE=$(printf '%s' "$CMD" | sed -E 's/\.env\.example//g')
if printf '%s\n' "$CMD_NO_EXAMPLE" | grep -qE '(^|[[:space:]/"'\''])\.env(\.before-migration[^[:space:]]*|\.local|\.prod)?($|[[:space:]"'\'';&|])'; then
  if ! printf '%s\n' "$CMD_NO_EXAMPLE" | grep -qE '^[[:space:]]*(ls|stat|test|\[)[[:space:]]' \
     || printf '%s\n' "$CMD_NO_EXAMPLE" | grep -qE '[|;&`]|>>?|\$\('; then
    block "Direct shell access to .env secret files is blocked (Credentials & Blast Radius Policy). Refer to env vars by name only."
  fi
fi

if printf '%s\n' "$CMD" | grep -qE '(^|[;&|[:space:]])(printenv|env)([[:space:]]*$|[[:space:]]*\|)|echo[[:space:]]+.*\$\{?(DEEPSEEK_API_KEY|GEMINI_API_KEY|GROQ_API_KEY|JWT_SECRET|INTERNAL_SERVICE_KEY|TELEGRAM_BOT_TOKEN|SUBDL_API_KEY|YOUTUBE_API_KEY|REDIS_PASSWORD|POSTGRES_PASSWORD)\}?'; then
  block "Dumping runtime environment secrets via shell is blocked (Credentials & Blast Radius Policy)."
fi

# Block inline interpreter secret exfiltration (python3 -c / node -e / perl -e / ruby -e reading .env or secret env vars)
if printf '%s\n' "$CMD_NO_EXAMPLE" | grep -qE '(^|[;&|[:space:]])(python3?|node|perl|ruby)[[:space:]]+-[a-zA-Z]*[ce][[:space:]]'; then
  if printf '%s\n' "$CMD_NO_EXAMPLE" | grep -qE '(\.env(\b|['"'"'"])|os\.environ|process\.env\b|DEEPSEEK_API_KEY|GEMINI_API_KEY|GROQ_API_KEY|JWT_SECRET|INTERNAL_SERVICE_KEY|TELEGRAM_BOT_TOKEN|SUBDL_API_KEY|YOUTUBE_API_KEY|REDIS_PASSWORD|POSTGRES_PASSWORD)'; then
    block "Inline interpreter access to .env or runtime secrets is blocked (Credentials & Blast Radius Policy)."
  fi
fi

if printf '%s\n' "$CMD" | grep -qiE '\b(DROP[[:space:]]+(DATABASE|SCHEMA|TABLE)|TRUNCATE[[:space:]]+TABLE)\b|docker[[:space:]]+volume[[:space:]]+(rm|prune)'; then
  block "Destructive database/volume command blocked (Blast Radius Policy). Use ./local.sh backup/restore explicitly as a human."
fi

# 3. Block shell tampering with protected tooling/harness configs
PROTECTED_REGEX='(\.golangci\.yml|go\.work(\.sum)?|go\.(mod|sum)|package(-lock)?\.json|tsconfig\.json|\.eslintrc\.json|\.harness/|\.devin/hooks\.v1\.json|\.claude/settings\.json|\.github/workflows/ci\.yml|(^|[[:space:]/])verify\.sh([[:space:]]|$)|(^|[[:space:]/])Makefile([[:space:]]|$))'

if [ "${ALLOW_PROTECTED_CHANGES:-false}" != "true" ]; then
  if printf '%s\n' "$CMD" | grep -qE "$PROTECTED_REGEX"; then
    # Strip benign /dev/null and fd-duplication redirections (e.g. 2>/dev/null, >/dev/null, 2>&1)
    SAN_CMD=$(printf '%s' "$CMD" | sed -E 's/[0-9&]?>>?[[:space:]]*\/dev\/null//g; s/[0-9]+>&[0-9]+//g')

    # Allow ONLY single-line pure read-only commands with zero pipes, chaining, subshells, or file redirection
    LINE_COUNT=$(printf '%s\n' "$SAN_CMD" | wc -l | tr -d '[:space:]')
    if [ "$LINE_COUNT" -eq 1 ] \
       && printf '%s\n' "$SAN_CMD" | grep -qE '^[[:space:]]*(cat|grep|egrep|fgrep|rg|head|tail|less|wc|ls|stat|file|bash[[:space:]]+-n|git[[:space:]]+(status|diff|log|show|blame))([[:space:]]|$)' \
       && ! printf '%s\n' "$SAN_CMD" | grep -qE '([|;&`]|>>?|\$\()'; then
      exit 0
    fi

    # Block mutating commands, write interpreters, or any file redirection (>, >>, 1>, &>, etc.)
    if printf '%s\n' "$SAN_CMD" | grep -qE '((^|[;&|[:space:]])(rm|mv|cp|truncate|tee|chmod|sed[[:space:]]+-i|perl[[:space:]]+-i|dd|install)([[:space:]]|$)|([0-9&]?>>?[[:space:]]*[^&]))'; then
      block "Shell tampering with protected tooling/harness configuration is blocked (Anti-Tamper Guard). Set ALLOW_PROTECTED_CHANGES=true for explicit chore tasks."
    fi
  fi
fi

exit 0
