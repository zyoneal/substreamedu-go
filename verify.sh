#!/usr/bin/env bash
set -euo pipefail

# verify.sh: Definition of Done (DoD) Verification Pipeline for SubStreamEdu
# Executes harness hygiene, anti-tamper, spec boundary, Go lint/tests, Frontend lint/tests,
# and optional full-stack E2E smoke invariants (E2E=true).

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT_DIR"

echo "=========================================================="
echo "🚀 SubStreamEdu: Running Definition of Done Verification"
echo "=========================================================="

# 1. Harness Hygiene & Anti-Entropy Check
echo "🔍 [1/5] Checking harness hygiene, context budgets & script syntax..."
"$ROOT_DIR/.harness/scripts/check-harness-hygiene.sh"

# 2. Anti-Tamper Check
echo "🔍 [2/5] Checking protected tooling and config files..."
"$ROOT_DIR/.harness/scripts/check-protected-files.sh"

# 3. Spec Scope Boundary Check
echo "🔍 [3/5] Validating git diff against active spec scope..."
"$ROOT_DIR/.harness/scripts/check-spec-scope.sh"

# Detect which tiers were touched
GO_TOUCHED=false
FE_TOUCHED=false
BASE_REF="${BASE_REF:-origin/main}"

MODIFIED=$(git status --porcelain -uall | sed -E 's/^.. //; s/^.* -> //; s/^"//; s/"$//' || true)
if [ -n "$(git rev-parse --verify "$BASE_REF" 2>/dev/null || true)" ]; then
  BRANCH_MODS=$(git diff --name-only "$BASE_REF"...HEAD 2>/dev/null || true)
  ALL_MODS=$(printf "%s\n%s" "$MODIFIED" "$BRANCH_MODS" | sort -u | grep -v '^$' || true)
else
  ALL_MODS="$MODIFIED"
fi

# If no files modified, or full run forced via FULL_VERIFY=true, check both
if [ -z "$ALL_MODS" ] || [ "${FULL_VERIFY:-false}" = "true" ]; then
  GO_TOUCHED=true
  FE_TOUCHED=true
else
  if echo "$ALL_MODS" | grep -qE '^(substreamedu-.*-go|\.golangci|go\.)'; then
    GO_TOUCHED=true
  fi
  if echo "$ALL_MODS" | grep -qE '^substreamedu-frontend'; then
    FE_TOUCHED=true
  fi
  # If harness or specs touched, run both to ensure zero regression
  if echo "$ALL_MODS" | grep -qE '^(context/|\.harness/|verify\.sh|AGENTS\.md|\.claude/|\.github/workflows/ci\.yml)'; then
    GO_TOUCHED=true
    FE_TOUCHED=true
  fi
fi

# 4. Go Microservices Verification
if [ "$GO_TOUCHED" = true ]; then
  echo "🔍 [4/5] Verifying Go Microservices (diff-scoped lint & unit tests)..."
  GO_SERVICES=(
    "substreamedu-iam-service-go"
    "substreamedu-dictionary-service-go"
    "substreamedu-media-service-go"
    "substreamedu-notification-service-go"
    "substreamedu-gateway-go"
  )

  if command -v golangci-lint &> /dev/null; then
    for dir in "${GO_SERVICES[@]}"; do
      if [ -d "$dir" ]; then
        if [ "${FULL_VERIFY:-false}" != "true" ] && [ -n "$(git rev-parse --verify "$BASE_REF" 2>/dev/null || true)" ]; then
          (cd "$dir" && golangci-lint run --config=../.golangci.yml --new-from-rev="$BASE_REF" ./...)
        else
          (cd "$dir" && golangci-lint run --config=../.golangci.yml ./...)
        fi
      fi
    done
  else
    echo "⚠️  golangci-lint not installed locally, running go vet..."
    make vet
  fi

  for dir in "${GO_SERVICES[@]}"; do
    if [ -d "$dir" ]; then
      echo "  👉 Testing $dir..."
      (cd "$dir" && go test -race -count=1 ./...)
    fi
  done
else
  echo "⏩ [4/5] No Go service files modified. Skipping Go suite."
fi

# 5. Frontend Verification
if [ "$FE_TOUCHED" = true ]; then
  echo "🔍 [5/5] Verifying Frontend Client (tsc, diff-scoped lint, tests)..."
  if [ -d "substreamedu-frontend" ]; then
    CHANGED_FE_LINT_FILES=""
    if [ "${FULL_VERIFY:-false}" != "true" ] && [ -n "$ALL_MODS" ]; then
      CHANGED_FE_LINT_FILES=$(echo "$ALL_MODS" | grep -E '^substreamedu-frontend/src/.*\.(js|jsx|ts|tsx)$' | sed 's|^substreamedu-frontend/||' || true)
    fi

    (
      cd substreamedu-frontend
      echo "  👉 Running TypeScript type check..."
      npx tsc --noEmit
      echo "  👉 Running linter..."
      if [ -n "$CHANGED_FE_LINT_FILES" ]; then
        EXISTING_FE_FILES=()
        while IFS= read -r fe_file; do
          [ -n "$fe_file" ] && [ -f "$fe_file" ] && EXISTING_FE_FILES+=("$fe_file")
        done <<< "$CHANGED_FE_LINT_FILES"
        if [ ${#EXISTING_FE_FILES[@]} -gt 0 ]; then
          npx eslint "${EXISTING_FE_FILES[@]}"
        else
          echo "  ⏩ All changed frontend lint targets were deleted; skipping eslint."
        fi
      elif [ "${FULL_VERIFY:-false}" = "true" ] || [ -z "$ALL_MODS" ]; then
        npm run lint
      else
        echo "  ⏩ No frontend JS/TS files modified; skipping full-tree eslint."
      fi
      echo "  👉 Running unit tests..."
      npm test -- --watchAll=false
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
