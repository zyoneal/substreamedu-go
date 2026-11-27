#!/usr/bin/env bash
set -euo pipefail

# check-spec-scope.sh
# Enforces that all modified files in the working copy or branch match the
# "Allowed files" declared in the active spec under context/feature_specs/,
# or complies with Fast-Path (<= 100 LOC).

ROOT_DIR="$(git rev-parse --show-toplevel 2>/dev/null || pwd)"
cd "$ROOT_DIR"

BASE_REF="${BASE_REF:-origin/main}"

# 1. Gather all modified and untracked files (expanded via -uall)
MODIFIED_FILES=$(git status --porcelain -uall | sed -E 's/^.. //; s/^.* -> //; s/^"//; s/"$//' || true)

if [ -n "$(git rev-parse --verify "$BASE_REF" 2>/dev/null || true)" ]; then
  BRANCH_FILES=$(git diff --name-only "$BASE_REF"...HEAD 2>/dev/null || true)
  ALL_MODIFIED=$(printf "%s\n%s" "$MODIFIED_FILES" "$BRANCH_FILES" | sort -u | grep -v '^$' || true)
else
  ALL_MODIFIED="$MODIFIED_FILES"
fi

if [ -z "$ALL_MODIFIED" ]; then
  echo "✅ No files modified. Scope check clean."
  exit 0
fi

# 2. Locate active spec(s) in context/feature_specs/ (or legacy docs/specs/)
ACTIVE_SPECS=()

if [ -n "${SPEC_FILE:-}" ]; then
  if [ ! -f "$SPEC_FILE" ]; then
    echo "❌ ERROR: SPEC_FILE=$SPEC_FILE does not exist."
    exit 1
  fi
  ACTIVE_SPECS+=("$SPEC_FILE")
else
  CURRENT_BRANCH=$(git rev-parse --abbrev-ref HEAD 2>/dev/null || echo "unknown")
  SPEC_DIRS=("context/feature_specs" "docs/specs")

  for sdir in "${SPEC_DIRS[@]}"; do
    if [ -d "$sdir" ] && [ ${#ACTIVE_SPECS[@]} -eq 0 ]; then
      TICKET_ID=$(echo "$CURRENT_BRANCH" | grep -oE '[A-Z0-9]+-[0-9]+|[0-9]+' | head -1 || true)
      if [ -n "$TICKET_ID" ]; then
        MATCHED_SPEC=$(find "$sdir" -type f -name "*${TICKET_ID}*.md" 2>/dev/null | sort -V | tail -1 || true)
        [ -n "$MATCHED_SPEC" ] && ACTIVE_SPECS+=("$MATCHED_SPEC")
      fi
    fi
  done

  if [ ${#ACTIVE_SPECS[@]} -eq 0 ]; then
    while IFS= read -r sp; do
      [ -n "$sp" ] && [ -f "$sp" ] && ACTIVE_SPECS+=("$sp")
    done < <(echo "$ALL_MODIFIED" | grep -E '^(context/feature_specs|docs/specs)/.*\.md$' | sort -V || true)
  fi
fi

# 3. Handle Fast-Path if no spec found
if [ ${#ACTIVE_SPECS[@]} -eq 0 ]; then
  echo "ℹ️  No active spec file found in context/feature_specs/. Evaluating under Fast-Path rules (≤ 100 LOC)..."

  if [ -n "$(git rev-parse --verify "$BASE_REF" 2>/dev/null || true)" ]; then
    DIFF_STAT=$(git diff --shortstat "$BASE_REF"...HEAD 2>/dev/null || true)
    WT_STAT=$(git diff --shortstat HEAD 2>/dev/null || true)
    COMBINED_STAT=$(printf "%s\n%s" "$DIFF_STAT" "$WT_STAT")
  else
    COMBINED_STAT=$(git diff --shortstat HEAD 2>/dev/null || true)
  fi

  INSERTIONS=$(printf '%s\n' "$COMBINED_STAT" | awk '{for(i=1;i<=NF;i++) if($i ~ /^insertion/) s+=$(i-1)} END {print s+0}')
  DELETIONS=$(printf '%s\n' "$COMBINED_STAT" | awk '{for(i=1;i<=NF;i++) if($i ~ /^deletion/) s+=$(i-1)} END {print s+0}')
  TOTAL_LOC=$(( ${INSERTIONS:-0} + ${DELETIONS:-0} ))

  if [ "$TOTAL_LOC" -gt 100 ]; then
    echo "❌ ERROR: Fast-Path scope exceeded! Modified $TOTAL_LOC lines (> 100 LOC limit)."
    echo "Tasks touching more than 100 lines MUST have a spec created in context/feature_specs/ (Rule 2 / Ship Task)."
    echo "Use the 'spec-writer' skill to draft an approved specification with an '## Allowed files' boundary."
    exit 1
  fi

  echo "✅ Fast-Path verified: $TOTAL_LOC lines changed (within 100 LOC limit)."
  exit 0
fi

# 4. Spec(s) Found: Parse "Allowed files" section(s)
ALLOWED_PATTERNS=()
for spec in "${ACTIVE_SPECS[@]}"; do
  echo "📄 Found active spec: $spec"
  SPEC_PATTERN_COUNT=0
  IN_ALLOWED_SECTION=false

  while IFS= read -r line || [ -n "$line" ]; do
    if [[ "$line" =~ ^##[[:space:]]+.*[Aa]llowed[[:space:]]+[Ff]iles ]]; then
      IN_ALLOWED_SECTION=true
      continue
    fi

    if [ "$IN_ALLOWED_SECTION" = true ]; then
      if [[ "$line" =~ ^##[[:space:]]+ ]]; then
        break
      fi
      if [[ "$line" =~ \`([^\`]+)\` ]]; then
        ALLOWED_PATTERNS+=("${BASH_REMATCH[1]}")
        SPEC_PATTERN_COUNT=$((SPEC_PATTERN_COUNT + 1))
      fi
    fi
  done < "$spec"

  if [ "$SPEC_PATTERN_COUNT" -eq 0 ]; then
    echo "❌ ERROR: Active spec $spec has no patterns listed under '## Allowed files'!"
    echo "Please define explicit file boundaries in the spec."
    exit 1
  fi

  ALLOWED_PATTERNS+=("$spec")
done

# Always permit specs, ADRs, and scout reports
ALLOWED_PATTERNS+=("context/feature_specs/*" "docs/specs/*" "docs/adr/*" "docs/scout/*")

# 5. Check each modified file against allowed patterns (strict glob & directory matching)
OUT_OF_BOUNDS=()

while IFS= read -r bad_file; do
  [ -n "$bad_file" ] && OUT_OF_BOUNDS+=("$bad_file")
done < <(python3 - "$ALL_MODIFIED" "${ALLOWED_PATTERNS[@]}" <<'EOF'
import re
import sys

files = [f for f in sys.argv[1].splitlines() if f.strip()]
patterns = sys.argv[2:]

def glob_to_regex(pat: str) -> re.Pattern:
    # Directory prefix ending with / matches anything inside that directory
    if pat.endswith("/"):
        return re.compile("^" + re.escape(pat) + ".*$")
    # Convert glob to regex: ** crosses '/', * does not cross '/'
    i, n = 0, len(pat)
    res = ["^"]
    while i < n:
        if pat[i:i+2] == "**":
            if i + 2 < n and pat[i+2] == "/":
                res.append("(?:.*/)?")
                i += 3
            else:
                res.append(".*")
                i += 2
        elif pat[i] == "*":
            res.append("[^/]*")
            i += 1
        elif pat[i] == "?":
            res.append("[^/]")
            i += 1
        else:
            res.append(re.escape(pat[i]))
            i += 1
    res.append("$")
    return re.compile("".join(res))

compiled = [glob_to_regex(p) for p in patterns]

for f in files:
    if not any(rx.match(f) for rx in compiled):
        print(f)
EOF
)

if [ ${#OUT_OF_BOUNDS[@]} -gt 0 ]; then
  echo "❌ ERROR: Spec boundary violation! (Zero Cross-Boundary Contamination)"
  echo "The following modified files are NOT permitted by active spec(s): ${ACTIVE_SPECS[*]}"
  for f in "${OUT_OF_BOUNDS[@]}"; do
    echo "  - $f"
  done
  echo ""
  echo "If these changes are genuinely necessary, update '## Allowed files' in the spec first with justification."
  exit 1
fi

echo "✅ All modified file(s) strictly match Allowed files in: ${ACTIVE_SPECS[*]}."
exit 0
