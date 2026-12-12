#!/usr/bin/env bash
set -euo pipefail

# check-design-tokens.sh
# Diff-scoped anti-drift guard for SubStreamEdu's Dual-Surface Design System.
# Inspects added/untracked lines in substreamedu-frontend/src/components/**/*.{css,tsx}
# (excluding tests) and blocks:
#   1. Raw #hex color literals (must use var(--color-*) or Tailwind semantic tokens)
#   2. Banned AI-tell Tailwind palette classes (indigo/purple/violet/fuchsia/pink/cyan)
#      or arbitrary hex utilities (bg-[#...], text-[#...], border-[#...])
#   3. UI emojis inside TSX components (must use lucide-react SVG icons)

ROOT_DIR="${HARNESS_ROOT:-$(git rev-parse --show-toplevel 2>/dev/null || pwd)}"
cd "$ROOT_DIR"

BASE_REF="${BASE_REF:-origin/main}"

python3 - "$ROOT_DIR" "$BASE_REF" <<'EOF'
import os
import re
import subprocess
import sys

root = sys.argv[1]
base_ref = sys.argv[2]

def run_git(args):
    p = subprocess.run(["git"] + args, cwd=root, capture_output=True, text=True)
    return p.returncode, p.stdout

def is_target_file(path: str) -> bool:
    if not path.startswith("substreamedu-frontend/src/components/"):
        return False
    if not (path.endswith(".css") or path.endswith(".tsx")):
        return False
    if ".test." in os.path.basename(path) or ".spec." in os.path.basename(path):
        return False
    return True

# Regexes for violations
HEX_COLOR_RE = re.compile(
    r'(?:[:\s,(]|-\[)#[0-9a-fA-F]{3}(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{5})?\b'
)
BANNED_TW_RE = re.compile(
    r'\b(?:bg|text|border|from|to|via|ring|fill|stroke)-(?:indigo|purple|violet|fuchsia|pink|cyan)-[0-9]{2,3}\b'
    r'|(?:bg|text|border|from|to|via|ring|fill|stroke)-\[#'
)
EMOJI_RE = re.compile(
    "["
    "\U0001F300-\U0001F5FF"
    "\U0001F600-\U0001F64F"
    "\U0001F680-\U0001F6FF"
    "\U0001F900-\U0001F9FF"
    "\U0001FA70-\U0001FAFF"
    "\u2700-\u27BF"
    "]"
)
OUTLINE_NONE_RE = re.compile(r'\boutline\s*:\s*(?:none|0)\b', re.IGNORECASE)
OOPS_ERROR_RE = re.compile(r'\b(?:oops!|something went wrong|an unknown error occurred)\b', re.IGNORECASE)

def check_line(filepath: str, lineno: int, line: str, violations: list):
    stripped = line.strip()
    if not stripped or stripped.startswith("//") or stripped.startswith("/*") or stripped.startswith("*"):
        return
    # Ignore URLs/SVG fragment identifiers (href="#...", url(#...))
    sanitized = re.sub(r'(?:href|xlinkHref|src|url)\s*=\s*["\']#[^"\']*["\']', '', line)
    sanitized = re.sub(r'url\(#[^)]*\)', '', sanitized)
    sanitized = re.sub(r'data:image/[^"\')\s]+', '', sanitized)

    if HEX_COLOR_RE.search(sanitized):
        violations.append(f"{filepath}:{lineno} — raw hex color literal (use semantic var(--color-*) or Tailwind token): {stripped[:100]}")

    if filepath.endswith(".css"):
        if OUTLINE_NONE_RE.search(line):
            violations.append(f"{filepath}:{lineno} — focus outline removed (use :focus-visible with var(--color-focus-ring)): {stripped[:100]}")

    if filepath.endswith(".tsx"):
        if BANNED_TW_RE.search(line):
            violations.append(f"{filepath}:{lineno} — banned AI palette or arbitrary hex utility: {stripped[:100]}")
        if EMOJI_RE.search(line):
            violations.append(f"{filepath}:{lineno} — UI emoji detected in TSX (use lucide-react icons): {stripped[:100]}")
        if OOPS_ERROR_RE.search(line):
            violations.append(f"{filepath}:{lineno} — vague error copy detected (use specific cause + recovery action): {stripped[:100]}")

violations = []

# 1. Gather changed/untracked files
rc, porcelain = run_git(["status", "--porcelain", "-uall"])
untracked = []
for raw in porcelain.splitlines():
    if not raw.strip():
        continue
    status = raw[:2]
    fp = raw[3:].strip().strip('"')
    if " -> " in fp:
        fp = fp.split(" -> ", 1)[1].strip('"')
    if status == "??" and is_target_file(fp):
        untracked.append(fp)

# 2. Check diff added lines against BASE_REF (or HEAD if BASE_REF missing)
rc_ref, _ = run_git(["rev-parse", "--verify", base_ref])
diff_target = base_ref if rc_ref == 0 else "HEAD"
rc_diff, diff_out = run_git(["diff", "-U0", diff_target, "--", "substreamedu-frontend/src/components"])

cur_file = None
cur_line = 0
for raw in diff_out.splitlines():
    if raw.startswith("+++ b/"):
        cur_file = raw[6:].strip()
        continue
    if raw.startswith("@@ "):
        m = re.search(r'\+(\d+)', raw)
        cur_line = int(m.group(1)) if m else 1
        continue
    if raw.startswith("+") and not raw.startswith("+++"):
        if cur_file and is_target_file(cur_file):
            check_line(cur_file, cur_line, raw[1:], violations)
        cur_line += 1

# 3. Check newly created untracked target files in full
for fp in sorted(set(untracked)):
    full_path = os.path.join(root, fp)
    if not os.path.isfile(full_path):
        continue
    with open(full_path, encoding="utf-8", errors="replace") as f:
        for idx, line in enumerate(f, start=1):
            check_line(fp, idx, line.rstrip("\n"), violations)

if violations:
    print(f"❌ ERROR: Design Token Guard Failed ({len(violations)} violation(s)):")
    for v in violations[:25]:
        print(f"  - {v}")
    if len(violations) > 25:
        print(f"  ... and {len(violations) - 25} more.")
    print("")
    print("Use semantic tokens from src/styles/tokens.css (var(--color-*)) or Tailwind tokens (bg-canvas, text-ink, border-hairline).")
    sys.exit(1)

print("✅ Design token guard passed (0 new raw hex literals, 0 banned AI classes, 0 UI emojis).")
EOF
