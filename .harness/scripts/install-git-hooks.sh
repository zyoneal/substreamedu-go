#!/usr/bin/env bash
set -euo pipefail

# install-git-hooks.sh
# Installs a fast local .git/hooks/pre-commit hook enforcing harness hygiene and anti-tamper checks.

ROOT_DIR="$(git rev-parse --show-toplevel 2>/dev/null || (cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd))"
HOOKS_DIR="$(git -C "$ROOT_DIR" rev-parse --git-path hooks 2>/dev/null || echo "$ROOT_DIR/.git/hooks")"
case "$HOOKS_DIR" in
  /*) ;;
  *) HOOKS_DIR="$ROOT_DIR/$HOOKS_DIR" ;;
esac
HOOK_PATH="$HOOKS_DIR/pre-commit"
MARKER="# substreamedu-harness-pre-commit"

if [ ! -d "$HOOKS_DIR" ]; then
  echo "❌ Not a git repository (missing hooks directory: $HOOKS_DIR)."
  exit 1
fi

if [ -f "$HOOK_PATH" ] && ! grep -q "$MARKER" "$HOOK_PATH" && [ "${1:-}" != "--force" ]; then
  echo "⚠️  Existing custom pre-commit hook detected at $HOOK_PATH. Re-run with --force to overwrite."
  exit 1
fi

cat > "$HOOK_PATH" <<'EOF'
#!/usr/bin/env bash
# substreamedu-harness-pre-commit
set -euo pipefail

ROOT_DIR="$(git rev-parse --show-toplevel)"
"$ROOT_DIR/.harness/scripts/check-harness-hygiene.sh"
"$ROOT_DIR/.harness/scripts/check-protected-files.sh"
EOF

chmod +x "$HOOK_PATH"
echo "✅ Installed SubStreamEdu harness pre-commit hook at $HOOK_PATH"
