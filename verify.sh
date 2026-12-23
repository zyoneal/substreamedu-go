#!/usr/bin/env bash
set -euo pipefail

# verify.sh: Definition of Done (DoD) Verification Pipeline for SubStreamEdu
# Executes harness hygiene, anti-tamper, spec boundary, Go lint/tests, Frontend lint/tests,
# and optional full-stack E2E smoke invariants (E2E=true).

ROOT_DIR="${HARNESS_ROOT:-$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)}"
cd "$ROOT_DIR"

QUIET="${QUIET:-false}"
VERIFY_LOG_DIR=""
if [ "$QUIET" = "true" ]; then
  VERIFY_LOG_DIR=$(mktemp -d)
  trap 'rm -rf "$VERIFY_LOG_DIR"' EXIT
fi

run_step() {
  local label="$1"
  shift
  if [ "$QUIET" != "true" ]; then
    "$@"
    return $?
  fi
  local log_file="$VERIFY_LOG_DIR/step.log"
  if "$@" >"$log_file" 2>&1; then
    echo "  ✅ $label"
    return 0
  else
    local rc=$?
    echo "  ❌ $label (exit=$rc)"
    tail -n 120 "$log_file"
    return "$rc"
  fi
}

echo "=========================================================="
echo "🚀 SubStreamEdu: Running Definition of Done Verification"
echo "=========================================================="

if [ "${VERIFY_DRY_RUN:-false}" != "true" ]; then
  # 1. Harness Hygiene & Anti-Entropy Check
  echo "🔍 [1/5] Checking harness hygiene, context budgets & script syntax..."
  "$ROOT_DIR/.harness/scripts/check-harness-hygiene.sh"

  # 2. Anti-Tamper Check
  echo "🔍 [2/5] Checking protected tooling and config files..."
  "$ROOT_DIR/.harness/scripts/check-protected-files.sh"

  # 3. Spec Scope Boundary Check
  echo "🔍 [3/5] Validating git diff against active spec scope..."
  "$ROOT_DIR/.harness/scripts/check-spec-scope.sh"
fi

# Detect which tiers and Go services were touched
ALL_GO_SERVICES=(
  "substreamedu-iam-service-go"
  "substreamedu-dictionary-service-go"
  "substreamedu-media-service-go"
  "substreamedu-notification-service-go"
  "substreamedu-gateway-go"
)
GO_SERVICES=()
GO_TOUCHED=false
FE_TOUCHED=false
BASE_REF="${BASE_REF:-origin/main}"

# Keep both sides of moves and all three local states. A porcelain " -> "
# separator is ambiguous in filenames. Never narrow checks on incomplete data.
collect_changes() {
  local base_commit
  base_commit=$(git merge-base "$BASE_REF" HEAD) || return 1
  git -c core.quotePath=false diff --no-renames --name-only "$base_commit" HEAD -- || return 1
  git -c core.quotePath=false diff --no-renames --name-only --cached -- || return 1
  git -c core.quotePath=false diff --no-renames --name-only -- || return 1
  git -c core.quotePath=false ls-files --others --exclude-standard
}

if ! ALL_MODS=$(collect_changes | LC_ALL=C sort -u); then
  echo "⚠️  Cannot determine changes against $BASE_REF. Running full verification." >&2
  FULL_VERIFY=true
  ALL_MODS=""
elif grep -q '^"' <<< "$ALL_MODS"; then
  # Git C-quotes control characters. Line-based ESLint selection is unsafe here.
  echo "⚠️  Quoted Git paths detected. Running full verification." >&2
  FULL_VERIFY=true
fi

# If no files modified, or full run forced via FULL_VERIFY=true, check all services & frontend
if [ -z "$ALL_MODS" ] || [ "${FULL_VERIFY:-false}" = "true" ]; then
  GO_TOUCHED=true
  FE_TOUCHED=true
  GO_SERVICES=("${ALL_GO_SERVICES[@]}")
else
  # Shared Go workspace/linter config requires checking all Go services
  if grep -qE '^(\.golangci\.yml|go\.work(\.sum)?$)' <<< "$ALL_MODS"; then
    GO_TOUCHED=true
    GO_SERVICES=("${ALL_GO_SERVICES[@]}")
  else
    for svc in "${ALL_GO_SERVICES[@]}"; do
      if grep -qE "^${svc}/" <<< "$ALL_MODS"; then
        GO_TOUCHED=true
        GO_SERVICES+=("$svc")
      fi
    done
  fi

  if grep -qE '^substreamedu-frontend/' <<< "$ALL_MODS"; then
    FE_TOUCHED=true
  fi

  # If harness, context, or CI touched, run all Go services + Frontend to ensure zero regression
  if grep -qE '^(context/|\.harness/|verify\.sh|AGENTS\.md|\.claude/|\.github/workflows/ci\.yml)' <<< "$ALL_MODS"; then
    GO_TOUCHED=true
    FE_TOUCHED=true
    GO_SERVICES=("${ALL_GO_SERVICES[@]}")
  fi
fi

if [ "${VERIFY_DRY_RUN:-false}" = "true" ]; then
  echo "DRY_RUN_GO_TOUCHED=${GO_TOUCHED}"
  echo "DRY_RUN_GO_SERVICES=${GO_SERVICES[*]:-}"
  echo "DRY_RUN_FE_TOUCHED=${FE_TOUCHED}"
  exit 0
fi

# 4. Go Microservices Verification
if [ "$GO_TOUCHED" = true ]; then
  echo "🔍 [4/5] Verifying Go Microservices (${GO_SERVICES[*]}) — diff-scoped lint & unit tests..."

  if command -v golangci-lint &> /dev/null; then
    for dir in "${GO_SERVICES[@]}"; do
      if [ -d "$dir" ]; then
        if [ "${FULL_VERIFY:-false}" != "true" ] && [ -n "$(git rev-parse --verify "$BASE_REF" 2>/dev/null || true)" ]; then
          run_step "golangci-lint ($dir)" bash -c 'cd "$1" && golangci-lint run --config=../.golangci.yml --new-from-rev="$2" ./...' _ "$dir" "$BASE_REF"
        else
          run_step "golangci-lint ($dir)" bash -c 'cd "$1" && golangci-lint run --config=../.golangci.yml ./...' _ "$dir"
        fi
      fi
    done
  else
    echo "⚠️  golangci-lint not installed locally, running go vet..."
    run_step "make vet" make vet
  fi

  for dir in "${GO_SERVICES[@]}"; do
    if [ -d "$dir" ]; then
      [ "$QUIET" != "true" ] && echo "  👉 Testing $dir..."
      run_step "go test -race ($dir)" bash -c 'cd "$1" && go test -race -count=1 ./...' _ "$dir"
    fi
  done
else
  echo "⏩ [4/5] No Go service files modified. Skipping Go suite."
fi

# 5. Frontend Verification
if [ "$FE_TOUCHED" = true ]; then
  echo "🔍 [5/5] Verifying Frontend Client (design tokens, tsc, diff-scoped lint, tests)..."
  if [ -x "$ROOT_DIR/.harness/scripts/check-design-tokens.sh" ]; then
    "$ROOT_DIR/.harness/scripts/check-design-tokens.sh"
  fi
  if [ -d "substreamedu-frontend" ]; then
    CHANGED_FE_LINT_FILES=""
    if [ "${FULL_VERIFY:-false}" != "true" ] && [ -n "$ALL_MODS" ]; then
      CHANGED_FE_LINT_FILES=$(echo "$ALL_MODS" | grep -E '^substreamedu-frontend/src/.*\.(js|jsx|ts|tsx)$' | sed 's|^substreamedu-frontend/||' || true)
    fi

    (
      cd substreamedu-frontend
      [ "$QUIET" != "true" ] && echo "  👉 Running TypeScript type check..."
      run_step "tsc --noEmit" npx tsc --noEmit
      [ "$QUIET" != "true" ] && echo "  👉 Running linter..."
      if [ -n "$CHANGED_FE_LINT_FILES" ]; then
        EXISTING_FE_FILES=()
        while IFS= read -r fe_file; do
          [ -n "$fe_file" ] && [ -f "$fe_file" ] && EXISTING_FE_FILES+=("$fe_file")
        done <<< "$CHANGED_FE_LINT_FILES"
        if [ ${#EXISTING_FE_FILES[@]} -gt 0 ]; then
          run_step "eslint (changed files)" npx eslint "${EXISTING_FE_FILES[@]}"
        else
          echo "  ⏩ All changed frontend lint targets were deleted; skipping eslint."
        fi
      elif [ "${FULL_VERIFY:-false}" = "true" ] || [ -z "$ALL_MODS" ]; then
        run_step "npm run lint" npm run lint
      else
        echo "  ⏩ No frontend JS/TS files modified; skipping full-tree eslint."
      fi
      [ "$QUIET" != "true" ] && echo "  👉 Running unit tests..."
      run_step "frontend unit tests" npm test -- --watchAll=false
    )
  fi
else
  echo "⏩ [5/5] No Frontend files modified. Skipping Frontend suite."
fi

# Optional Full-Stack E2E Smoke Invariants (E2E=true ./verify.sh)
if [ "${E2E:-false}" = "true" ]; then
  echo "🔍 [E2E] Running full-stack HTTP & security smoke invariants..."
  "$ROOT_DIR/.harness/scripts/e2e-smoke.sh"
fi

# Optional Headless Chromium Browser E2E (E2E_BROWSER=true ./verify.sh)
if [ "${E2E_BROWSER:-false}" = "true" ]; then
  echo "🔍 [E2E-Browser] Running headless Chromium UI smoke suite..."
  node "$ROOT_DIR/.harness/e2e/browser-smoke.mjs"
fi

HEAD_SHA=$(git rev-parse HEAD 2>/dev/null || echo "unknown")
DIRTY_FLAG=""
if [ -n "$(git status --porcelain 2>/dev/null || true)" ]; then
  DIRTY_FLAG=" (dirty working tree)"
fi

echo ""
echo "=========================================================="
echo "✅ ALL CHECKS PASSED: State satisfies Definition of Done."
echo "📌 Verified HEAD SHA: ${HEAD_SHA}${DIRTY_FLAG}"
echo "=========================================================="
exit 0
