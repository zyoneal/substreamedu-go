#!/usr/bin/env bash
set -euo pipefail

# check-harness-hygiene.sh
# Anti-entropy gate: enforces context budget, progress tracker size, valid links,
# valid shell/JSON syntax, and alignment between PreToolUse hooks and repo stack.

ROOT_DIR="${HARNESS_ROOT:-$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)}"
MAX_AGENTS_BYTES="${MAX_AGENTS_BYTES:-6144}"
MAX_TRACKER_LINES="${MAX_TRACKER_LINES:-180}"
MAX_TRACKER_BYTES="${MAX_TRACKER_BYTES:-8192}"
MAX_GOTCHAS_BYTES="${MAX_GOTCHAS_BYTES:-2048}"

ERRORS=()

fail() {
  ERRORS+=("$1")
}

# 1. AGENTS.md size budget (directory map, not an encyclopedia)
AGENTS_FILE="$ROOT_DIR/AGENTS.md"
if [ ! -f "$AGENTS_FILE" ]; then
  fail "Missing AGENTS.md at $AGENTS_FILE"
else
  AGENTS_BYTES=$(wc -c < "$AGENTS_FILE" | tr -d '[:space:]')
  if [ "$AGENTS_BYTES" -gt "$MAX_AGENTS_BYTES" ]; then
    fail "AGENTS.md is ${AGENTS_BYTES} bytes (exceeds ${MAX_AGENTS_BYTES} bytes / 6 KiB budget). Keep AGENTS.md as a concise map."
  fi
fi

# 2. CLAUDE.md pointer integrity
CLAUDE_FILE="$ROOT_DIR/CLAUDE.md"
if [ ! -f "$CLAUDE_FILE" ] || ! grep -q '@AGENTS\.md' "$CLAUDE_FILE"; then
  fail "CLAUDE.md must exist and reference @AGENTS.md as the single source of truth."
fi

# 3. context/progress_tracker.md line & byte caps (anti-entropy rotation guard)
TRACKER_FILE="$ROOT_DIR/context/progress_tracker.md"
TRACKER_LINES=0
TRACKER_BYTES=0
if [ ! -f "$TRACKER_FILE" ]; then
  fail "Missing context/progress_tracker.md"
else
  TRACKER_LINES=$(wc -l < "$TRACKER_FILE" | tr -d '[:space:]')
  TRACKER_BYTES=$(wc -c < "$TRACKER_FILE" | tr -d '[:space:]')
  if [ "$TRACKER_LINES" -gt "$MAX_TRACKER_LINES" ]; then
    fail "context/progress_tracker.md has ${TRACKER_LINES} lines (exceeds ${MAX_TRACKER_LINES}-line cap). Archive older ADRs to context/archive/progress_tracker_history.md."
  fi
  if [ "$TRACKER_BYTES" -gt "$MAX_TRACKER_BYTES" ]; then
    fail "context/progress_tracker.md is ${TRACKER_BYTES} bytes (exceeds ${MAX_TRACKER_BYTES}-byte / 8 KiB cap). Keep summaries concise and archive older ADRs to context/archive/progress_tracker_history.md."
  fi
fi

# 3.5 Service-level GOTCHAS.md byte cap (keep conditional instructions concise)
while IFS= read -r gotcha_file; do
  [ -n "$gotcha_file" ] || continue
  GOTCHA_BYTES=$(wc -c < "$gotcha_file" | tr -d '[:space:]')
  if [ "$GOTCHA_BYTES" -gt "$MAX_GOTCHAS_BYTES" ]; then
    fail "${gotcha_file#$ROOT_DIR/} is ${GOTCHA_BYTES} bytes (exceeds ${MAX_GOTCHAS_BYTES}-byte / 2 KiB cap). Keep service gotchas concise."
  fi
done < <(find "$ROOT_DIR" -maxdepth 2 -name 'GOTCHAS.md' -not -path "$ROOT_DIR/.git/*" 2>/dev/null || true)

# 4. Verify local repository paths referenced in AGENTS.md exist
if [ -f "$AGENTS_FILE" ]; then
  MISSING_PATHS=$(python3 - "$ROOT_DIR" "$AGENTS_FILE" <<'EOF'
import os, re, sys

root = os.path.abspath(sys.argv[1])
agents = sys.argv[2]
text = open(agents, encoding="utf-8").read()

# Match backticked or markdown-linked local repo paths under known prefixes
candidates = set()
for m in re.finditer(r'`((?:context/|\.harness/|\.agents/|\.claude/|\.autopilot/|substreamedu-[a-z-]+/GOTCHAS\.md|verify\.sh|local\.sh|CONTEXT\.md|AGENTS\.md)[A-Za-z0-9_./-]*)`', text):
    p = m.group(1).rstrip('/')
    if '*' in p:
        continue
    candidates.add(p)

for m in re.finditer(r'\]\(file://[^)]*?/substreamedu-go/([^)#]+)\)', text):
    p = m.group(1).rstrip('/')
    if '*' in p:
        continue
    candidates.add(p)

missing = []
for rel in sorted(candidates):
    full = os.path.join(root, rel)
    if not os.path.exists(full):
        missing.append(rel)

for m in missing:
    print(m)
EOF
)
  if [ -n "$MISSING_PATHS" ]; then
    while IFS= read -r mp; do
      [ -n "$mp" ] && fail "Broken path referenced in AGENTS.md: $mp"
    done <<< "$MISSING_PATHS"
  fi
fi

# 5. Shell & JS syntax check on harness & runner scripts
for sh_file in "$ROOT_DIR/verify.sh" "$ROOT_DIR/local.sh" "$ROOT_DIR"/.harness/scripts/*.sh; do
  if [ -f "$sh_file" ]; then
    if ! bash -n "$sh_file" 2>/dev/null; then
      fail "Shell syntax error in ${sh_file#$ROOT_DIR/}"
    fi
  fi
done
if [ -f "$ROOT_DIR/.harness/e2e/browser-smoke.mjs" ] && command -v node >/dev/null 2>&1; then
  if ! node --check "$ROOT_DIR/.harness/e2e/browser-smoke.mjs" 2>/dev/null; then
    fail "JavaScript syntax error in .harness/e2e/browser-smoke.mjs"
  fi
fi

# 6. JSON validity check on harness config & E2E invariants
for json_file in "$ROOT_DIR/.devin/hooks.v1.json" "$ROOT_DIR/.claude/settings.json" "$ROOT_DIR/.harness/e2e-invariants.json"; do
  if [ -f "$json_file" ]; then
    if ! python3 -m json.tool "$json_file" >/dev/null 2>&1; then
      fail "Invalid JSON in ${json_file#$ROOT_DIR/}"
    fi
  fi
done

# 7. Ensure PreToolUse hook does not contain stale Java/Python patterns
HOOK_FILE="$ROOT_DIR/.harness/scripts/devin-pre-exec.sh"
if [ -f "$HOOK_FILE" ]; then
  if grep -qE 'build\.gradle|pom\.xml|pyproject\.toml|checkstyle\.xml|ruff\.toml' "$HOOK_FILE"; then
    fail "Stale non-stack filenames found in .harness/scripts/devin-pre-exec.sh"
  fi
fi

# 8. L3 Skills, Workflows & Lockfile Hygiene (prevents dead clones & dangling workflows)
if [ -d "$ROOT_DIR/.agents" ]; then
  while IFS= read -r ds; do
    [ -n "$ds" ] && fail "macOS junk file inside .agents/: ${ds#$ROOT_DIR/}"
  done < <(find "$ROOT_DIR/.agents" -name '.DS_Store' 2>/dev/null || true)
fi

if [ -d "$ROOT_DIR/.agents/skills" ]; then
  for skill_dir in "$ROOT_DIR"/.agents/skills/*/; do
    [ -d "$skill_dir" ] || continue
    if [ ! -f "${skill_dir}SKILL.md" ]; then
      fail "Skill directory missing SKILL.md (dead/raw repo clone?): ${skill_dir#$ROOT_DIR/}"
    fi
  done
fi

if [ -d "$ROOT_DIR/.agents/workflows" ]; then
  WF_ERRORS=$(python3 - "$ROOT_DIR" <<'EOF'
import os, re, sys

root = os.path.abspath(sys.argv[1])
wf_dir = os.path.join(root, ".agents", "workflows")
for fn in sorted(os.listdir(wf_dir)):
    if not fn.endswith(".md"):
        continue
    fp = os.path.join(wf_dir, fn)
    txt = open(fp, encoding="utf-8", errors="replace").read()
    for m in re.finditer(r'\.agents/skills/[A-Za-z0-9_./-]+', txt):
        rel = m.group(0).rstrip(".,);:\x60'\"")
        if "*" in rel:
            continue
        if not os.path.exists(os.path.join(root, rel)):
            print(f"Workflow .agents/workflows/{fn} references missing path: {rel}")
EOF
)
  if [ -n "$WF_ERRORS" ]; then
    while IFS= read -r wfe; do
      [ -n "$wfe" ] && fail "$wfe"
    done <<< "$WF_ERRORS"
  fi
fi

if [ -f "$ROOT_DIR/skills-lock.json" ] && [ -d "$ROOT_DIR/.agents/skills" ]; then
  LOCK_ERRORS=$(python3 - "$ROOT_DIR" <<'EOF'
import json, os, sys

root = os.path.abspath(sys.argv[1])
lock_path = os.path.join(root, "skills-lock.json")
try:
    data = json.load(open(lock_path, encoding="utf-8"))
except Exception as e:
    print(f"Invalid JSON in skills-lock.json: {e}")
    sys.exit(0)
for name in sorted(data.get("skills", {}).keys()):
    if not os.path.isdir(os.path.join(root, ".agents", "skills", name)):
        print(f"Orphan entry in skills-lock.json (not installed in .agents/skills/): {name}")
EOF
)
  if [ -n "$LOCK_ERRORS" ]; then
    while IFS= read -r le; do
      [ -n "$le" ] && fail "$le"
    done <<< "$LOCK_ERRORS"
  fi
fi

if [ ${#ERRORS[@]} -gt 0 ]; then
  echo "❌ ERROR: Harness Hygiene Gate Failed (${#ERRORS[@]} issue(s)):"
  for e in "${ERRORS[@]}"; do
    echo "  - $e"
  done
  exit 1
fi

echo "✅ Harness hygiene check passed (AGENTS.md: ${AGENTS_BYTES}B/${MAX_AGENTS_BYTES}B, progress_tracker: ${TRACKER_LINES}/${MAX_TRACKER_LINES} lines, ${TRACKER_BYTES}B/${MAX_TRACKER_BYTES}B, links & syntax clean)."
exit 0
