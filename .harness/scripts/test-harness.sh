#!/usr/bin/env bash
set -euo pipefail

# test-harness.sh
# Deterministic self-test and mutation-check suite for all SubStreamEdu harness scripts.

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
PASS=0
FAIL=0
TMP_ROOT="$(mktemp -d)"

cleanup() {
  rm -rf "$TMP_ROOT"
}
trap cleanup EXIT

assert_exit() {
  local name="$1"
  local expected="$2"
  shift 2
  set +e
  local out
  out=$("$@" 2>&1)
  local actual=$?
  set -e
  if [ "$actual" -eq "$expected" ]; then
    echo "  ✅ $name (exit=$actual)"
    PASS=$((PASS + 1))
  else
    echo "  ❌ $name (expected exit=$expected, got exit=$actual)"
    echo "     Output: $out"
    FAIL=$((FAIL + 1))
  fi
}

run_hook() {
  local payload="$1"
  printf '%s' "$payload" | "$ROOT_DIR/.harness/scripts/devin-pre-exec.sh"
}

echo "=========================================================="
echo "🧪 Running SubStreamEdu Harness Self-Tests & Mutation Checks"
echo "=========================================================="

echo ""
echo "1) PreToolUse Hook (devin-pre-exec.sh):"
assert_exit "Blocks git reset --hard (Devin payload)" 2 run_hook '{"command":"git reset --hard HEAD~1"}'
assert_exit "Blocks git push --force (Claude Code payload)" 2 run_hook '{"tool_input":{"command":"git push origin main --force"}}'
assert_exit "Blocks git commit --no-verify" 2 run_hook '{"command":"git commit -m test --no-verify"}'
assert_exit "Blocks pkill blanket kill" 2 run_hook '{"command":"pkill node"}'
assert_exit "Blocks cat .env secret exfiltration" 2 run_hook '{"command":"cat .env"}'
assert_exit "Blocks grep on .env secrets" 2 run_hook '{"command":"grep JWT_SECRET .env"}'
assert_exit "Blocks dumping secret env var via echo" 2 run_hook '{"command":"echo $DEEPSEEK_API_KEY"}'
assert_exit "Blocks bare printenv dump" 2 run_hook '{"command":"printenv"}'
assert_exit "Blocks python3 -c reading .env secrets" 2 run_hook '{"command":"python3 -c \"print(open(\\\".env\\\").read())\""}'
assert_exit "Blocks node -e reading process.env.JWT_SECRET" 2 run_hook '{"command":"node -e \"console.log(process.env.JWT_SECRET)\""}'
assert_exit "Allows benign python3 -c expression" 0 run_hook '{"command":"python3 -c \"print(1+1)\""}'
assert_exit "Blocks destructive DROP DATABASE SQL" 2 run_hook '{"command":"psql -c \"DROP DATABASE sse_iam;\""}'
assert_exit "Blocks docker volume prune" 2 run_hook '{"command":"docker volume prune -f"}'
assert_exit "Allows reading .env.example template" 0 run_hook '{"command":"cat .env.example"}'
assert_exit "Allows existence check test -f .env" 0 run_hook '{"command":"test -f .env"}'
assert_exit "Blocks rm go.mod" 2 run_hook '{"command":"rm -f substreamedu-iam-service-go/go.mod"}'
assert_exit "Blocks sed -i on .golangci.yml" 2 run_hook '{"command":"sed -i \"\" \"s/errcheck/off/\" .golangci.yml"}'
assert_exit "Blocks redirect into package.json" 2 run_hook '{"command":"echo {} > substreamedu-frontend/package.json"}'
assert_exit "Blocks stdout fd 1> redirect into package.json" 2 run_hook '{"command":"echo {} 1> substreamedu-frontend/package.json"}'
assert_exit "Blocks read-only piped into tee on protected file" 2 run_hook '{"command":"cat /dev/null | tee .harness/protected-files"}'
assert_exit "Blocks chained ls && rm on protected file" 2 run_hook '{"command":"ls && rm -f .golangci.yml"}'
assert_exit "Blocks tampering .harness/protected-files" 2 run_hook '{"command":"truncate -s 0 .harness/protected-files"}'
assert_exit "Allows safe git status" 0 run_hook '{"command":"git status --short"}'
assert_exit "Allows read-only cat go.mod" 0 run_hook '{"command":"cat substreamedu-iam-service-go/go.mod"}'
assert_exit "Allows read-only cat go.mod 2>/dev/null" 0 run_hook '{"command":"cat go.mod 2>/dev/null"}'
assert_exit "Allows bash -n verify.sh 2>/dev/null" 0 run_hook '{"command":"bash -n verify.sh 2>/dev/null"}'
assert_exit "Allows read-only git diff .golangci.yml 2>/dev/null" 0 run_hook '{"command":"git diff .golangci.yml 2>/dev/null"}'
assert_exit "Allows normal go test" 0 run_hook '{"tool_input":{"command":"go test -race ./..."}}'

echo ""
echo "2) Harness Hygiene Gate & Mutation Checks (check-harness-hygiene.sh):"
assert_exit "Passes on real repository" 0 "$ROOT_DIR/.harness/scripts/check-harness-hygiene.sh"

# Build isolated fixture repo for mutation tests
FIXTURE="$TMP_ROOT/hygiene_fixture"
mkdir -p "$FIXTURE/context" "$FIXTURE/.harness/scripts" "$FIXTURE/.devin" "$FIXTURE/.claude"
cp "$ROOT_DIR/AGENTS.md" "$FIXTURE/AGENTS.md"
cp "$ROOT_DIR/CLAUDE.md" "$FIXTURE/CLAUDE.md"
cp "$ROOT_DIR/context/progress_tracker.md" "$FIXTURE/context/progress_tracker.md"
cp "$ROOT_DIR/.devin/hooks.v1.json" "$FIXTURE/.devin/hooks.v1.json"
cp "$ROOT_DIR/.claude/settings.json" "$FIXTURE/.claude/settings.json"
cp "$ROOT_DIR/.harness/e2e-invariants.json" "$FIXTURE/.harness/e2e-invariants.json"
cp "$ROOT_DIR/.harness/scripts/devin-pre-exec.sh" "$FIXTURE/.harness/scripts/devin-pre-exec.sh"

# Mutation A: AGENTS.md exceeds 6 KiB budget
python3 -c "open('$FIXTURE/AGENTS.md','w').write('a'*6500)"
assert_exit "Mutation: fails when AGENTS.md exceeds 6 KiB" 1 env HARNESS_ROOT="$FIXTURE" "$ROOT_DIR/.harness/scripts/check-harness-hygiene.sh"

# Mutation B: progress_tracker.md exceeds line cap
printf '# AGENTS\n' > "$FIXTURE/AGENTS.md"
python3 -c "open('$FIXTURE/context/progress_tracker.md','w').write('line\n'*200)"
assert_exit "Mutation: fails when progress_tracker.md exceeds 180 lines" 1 env HARNESS_ROOT="$FIXTURE" "$ROOT_DIR/.harness/scripts/check-harness-hygiene.sh"

# Mutation B2: progress_tracker.md under line cap (5 lines) but exceeds 8 KiB byte cap
python3 -c "open('$FIXTURE/context/progress_tracker.md','w').write(('a'*2000 + '\n')*5)"
assert_exit "Mutation: fails when progress_tracker.md exceeds 8 KiB even with <= 180 lines" 1 env HARNESS_ROOT="$FIXTURE" "$ROOT_DIR/.harness/scripts/check-harness-hygiene.sh"

# Mutation C: broken local path in AGENTS.md
printf '# Tracker\n' > "$FIXTURE/context/progress_tracker.md"
printf 'See `context/does_not_exist_999.md`\n' > "$FIXTURE/AGENTS.md"
assert_exit "Mutation: fails on broken doc path in AGENTS.md" 1 env HARNESS_ROOT="$FIXTURE" "$ROOT_DIR/.harness/scripts/check-harness-hygiene.sh"

# Mutation D: stale build.gradle reference re-introduced in hook
printf '# AGENTS\n' > "$FIXTURE/AGENTS.md"
printf '#!/usr/bin/env bash\necho build.gradle\n' > "$FIXTURE/.harness/scripts/devin-pre-exec.sh"
assert_exit "Mutation: fails on stale Java/Python pattern in hook" 1 env HARNESS_ROOT="$FIXTURE" "$ROOT_DIR/.harness/scripts/check-harness-hygiene.sh"

# Restore fixture to clean minimal state -> passes
cp "$ROOT_DIR/.harness/scripts/devin-pre-exec.sh" "$FIXTURE/.harness/scripts/devin-pre-exec.sh"
assert_exit "Clean fixture passes hygiene check" 0 env HARNESS_ROOT="$FIXTURE" "$ROOT_DIR/.harness/scripts/check-harness-hygiene.sh"

# Mutation E: skill directory without SKILL.md fails hygiene
mkdir -p "$FIXTURE/.agents/skills/raw-clone-without-skill"
assert_exit "Mutation: fails when .agents/skills/<dir> lacks SKILL.md" 1 env HARNESS_ROOT="$FIXTURE" "$ROOT_DIR/.harness/scripts/check-harness-hygiene.sh"
rm -rf "$FIXTURE/.agents/skills/raw-clone-without-skill"

# Mutation F: workflow referencing nonexistent skill fails hygiene
mkdir -p "$FIXTURE/.agents/workflows"
printf 'Consult `.agents/skills/deleted-skill/SKILL.md`.\n' > "$FIXTURE/.agents/workflows/broken.md"
assert_exit "Mutation: fails when workflow references missing skill" 1 env HARNESS_ROOT="$FIXTURE" "$ROOT_DIR/.harness/scripts/check-harness-hygiene.sh"
rm -f "$FIXTURE/.agents/workflows/broken.md"

# Mutation G: orphan entry in skills-lock.json fails hygiene
printf '{"version":1,"skills":{"ghost-skill":{"source":"x"}}}\n' > "$FIXTURE/skills-lock.json"
assert_exit "Mutation: fails on orphan entry in skills-lock.json" 1 env HARNESS_ROOT="$FIXTURE" "$ROOT_DIR/.harness/scripts/check-harness-hygiene.sh"
rm -f "$FIXTURE/skills-lock.json"

# Mutation H: service GOTCHAS.md exceeding 2 KiB fails hygiene
mkdir -p "$FIXTURE/substreamedu-iam-service-go"
python3 -c "open('$FIXTURE/substreamedu-iam-service-go/GOTCHAS.md','w').write('x'*2200)"
assert_exit "Mutation: fails when service GOTCHAS.md exceeds 2 KiB" 1 env HARNESS_ROOT="$FIXTURE" "$ROOT_DIR/.harness/scripts/check-harness-hygiene.sh"
rm -rf "$FIXTURE/substreamedu-iam-service-go"

echo ""
echo "3) Spec Scope Boundary & Fast-Path (check-spec-scope.sh):"
GIT_FIXTURE="$TMP_ROOT/git_scope"
mkdir -p "$GIT_FIXTURE/context/feature_specs" "$GIT_FIXTURE/src"
(
  cd "$GIT_FIXTURE"
  git init -q -b main
  git config user.email "test@substreamedu.local"
  git config user.name "Harness Test"
  printf 'initial\n' > src/app.txt
  git add . && git commit -q -m "init"
)

# 3a. Fast-path within 250 non-test LOC passes
printf 'small change\n' >> "$GIT_FIXTURE/src/app.txt"
assert_exit "Fast-Path passes for <= 250 non-test LOC" 0 bash -c "cd '$GIT_FIXTURE' && '$ROOT_DIR/.harness/scripts/check-spec-scope.sh'"

# 3a2. Fast-path excludes test files (150 prod + 300 test LOC passes)
python3 -c "open('$GIT_FIXTURE/src/app.txt','a').write('p\n'*140)"
python3 -c "open('$GIT_FIXTURE/src/app_test.go','w').write('// t\n'*160)"
python3 -c "open('$GIT_FIXTURE/src/App.test.tsx','w').write('// t\n'*160)"
assert_exit "Fast-Path excludes test files (141 prod + 320 test LOC passes)" 0 bash -c "cd '$GIT_FIXTURE' && '$ROOT_DIR/.harness/scripts/check-spec-scope.sh'"
rm -f "$GIT_FIXTURE/src/app_test.go" "$GIT_FIXTURE/src/App.test.tsx"

# 3b. Mutation: >250 non-test LOC without spec fails
python3 -c "open('$GIT_FIXTURE/src/app.txt','a').write('x\n'*130)"
assert_exit "Mutation: Fast-Path fails for > 250 non-test LOC without spec" 1 bash -c "cd '$GIT_FIXTURE' && '$ROOT_DIR/.harness/scripts/check-spec-scope.sh'"

# 3c. Adding spec with Allowed files permits src/app.txt
cat > "$GIT_FIXTURE/context/feature_specs/99_test.md" <<'EOF'
# Test Spec
## Allowed files
- `src/app.txt`
EOF
assert_exit "Spec scope passes when modified files match Allowed files" 0 bash -c "cd '$GIT_FIXTURE' && '$ROOT_DIR/.harness/scripts/check-spec-scope.sh'"

# 3d. Mutation: out-of-bounds file fails (including prefix trick src/app.txt.bak)
printf 'rogue\n' > "$GIT_FIXTURE/src/app.txt.bak"
assert_exit "Mutation: rejects out-of-bounds file (no false prefix match)" 1 bash -c "cd '$GIT_FIXTURE' && '$ROOT_DIR/.harness/scripts/check-spec-scope.sh'"

# 3e. Mutation: wildcard suffix (src/*.go) accepts src/ok.go and rejects src/evil.env
rm -f "$GIT_FIXTURE/src/app.txt.bak"
cat > "$GIT_FIXTURE/context/feature_specs/99_test.md" <<'EOF'
# Test Spec
## Allowed files
- `src/app.txt`
- `src/*.go`
EOF
printf 'package main\n' > "$GIT_FIXTURE/src/ok.go"
assert_exit "Spec scope accepts matching suffix wildcard src/*.go" 0 bash -c "cd '$GIT_FIXTURE' && '$ROOT_DIR/.harness/scripts/check-spec-scope.sh'"
printf 'SECRET=1\n' > "$GIT_FIXTURE/src/evil.env"
assert_exit "Mutation: src/*.go rejects non-matching src/evil.env" 1 bash -c "cd '$GIT_FIXTURE' && '$ROOT_DIR/.harness/scripts/check-spec-scope.sh'"

# 3f. Anti-tamper guard catches modifications under trailing-slash directory (.harness/)
TAMPER_FIXTURE="$TMP_ROOT/git_tamper"
mkdir -p "$TAMPER_FIXTURE/.harness/scripts"
cp "$ROOT_DIR/.harness/protected-files" "$TAMPER_FIXTURE/.harness/protected-files"
cp "$ROOT_DIR/.harness/scripts/check-protected-files.sh" "$TAMPER_FIXTURE/.harness/scripts/check-protected-files.sh"
(
  cd "$TAMPER_FIXTURE"
  git init -q -b main
  git config user.email "test@substreamedu.local"
  git config user.name "Harness Test"
  git add . && git commit -q -m "init"
  printf '# tamper\n' >> .harness/scripts/check-protected-files.sh
)
assert_exit "Mutation: check-protected-files.sh catches edits inside .harness/" 1 bash -c "cd '$TAMPER_FIXTURE' && ./.harness/scripts/check-protected-files.sh"

echo ""
echo "4) E2E Smoke Runner & Mutation Check (e2e-smoke.sh):"
python3 - "$ROOT_DIR" <<'EOF'
import http.server, socketserver, threading, subprocess, os, sys

root = sys.argv[1]
state = {"leak_internal": False}

class Handler(http.server.BaseHTTPRequestHandler):
    def log_message(self, format, *args):
        pass
    def _send(self, code, body="", headers=None):
        payload = body.encode("utf-8")
        self.send_response(code)
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "SAMEORIGIN")
        self.send_header("Content-Length", str(len(payload)))
        if headers:
            for k, v in headers.items():
                self.send_header(k, v)
        self.end_headers()
        self.wfile.write(payload)

    def _drain_body(self):
        length = int(self.headers.get("Content-Length", "0") or 0)
        if length > 0:
            self.rfile.read(length)

    def do_GET(self):
        if self.path in ("/", "/videos", "/dictionary", "/learning", "/books"):
            self._send(200, '<html><body><div id="root"></div></body></html>')
        elif self.path == "/gateway/actuator/health":
            self._send(200, '{"status":"UP"}')
        elif self.path in ("/auth/internal/users/1", "/api/internal/health", "/debug/pprof/heap", "/api/debug/vars"):
            self._send(200 if state["leak_internal"] else 403, "blocked")
        else:
            self._send(404, "not found")

    def do_POST(self):
        self._drain_body()
        if self.path == "/api/dictionary/translated":
            self._send(401, '{"error":"unauthorized"}')
        else:
            self._send(404, "not found")

    def do_PATCH(self):
        self._drain_body()
        if self.path == "/api/dictionary/items/1":
            self._send(401, '{"error":"unauthorized"}')
        else:
            self._send(404, "not found")

server = socketserver.TCPServer(("127.0.0.1", 0), Handler)
port = server.server_address[1]
t = threading.Thread(target=server.serve_forever, daemon=True)
t.start()

env = os.environ.copy()
env["BASE_URL"] = f"http://127.0.0.1:{port}"
env["GATEWAY_URL"] = f"http://127.0.0.1:{port}"

r1 = subprocess.run([f"{root}/.harness/scripts/e2e-smoke.sh"], env=env, capture_output=True, text=True)
if r1.returncode != 0:
    print("E2E positive mock failed:", r1.stdout, r1.stderr)
    server.shutdown()
    sys.exit(1)

# Mutation: expose /auth/internal/users/1 with 200 -> smoke MUST fail
state["leak_internal"] = True
r2 = subprocess.run([f"{root}/.harness/scripts/e2e-smoke.sh"], env=env, capture_output=True, text=True)
server.shutdown()
if r2.returncode == 0:
    print("E2E mutation failed: internal endpoint leak was NOT caught!")
    sys.exit(1)
EOF
assert_exit "E2E smoke passes on healthy mock & catches internal-endpoint mutation" 0 true

# ------------------------------------------------------------------
# 5. Design token guard + mutation checks (check-design-tokens.sh)
# ------------------------------------------------------------------
echo "--- [5/5] Design token guard (check-design-tokens.sh) ---"

TOKEN_DIR="$TMP_ROOT/token_repo"
mkdir -p "$TOKEN_DIR/substreamedu-frontend/src/components/Demo"
(
  cd "$TOKEN_DIR"
  git init -q
  git config user.email "test@example.com"
  git config user.name "Test"
  echo "init" > README.md
  git add README.md
  git commit -q -m "init"
)

cat > "$TOKEN_DIR/substreamedu-frontend/src/components/Demo/CleanCard.module.css" <<'EOF'
.card {
  background: var(--color-surface-elevated);
  border: 1px solid var(--color-hairline);
  color: var(--color-ink);
}
EOF
cat > "$TOKEN_DIR/substreamedu-frontend/src/components/Demo/CleanCard.tsx" <<'EOF'
import React from 'react';
export const CleanCard = () => <div className="bg-surface-elevated text-ink">Ready</div>;
EOF
assert_exit "Clean tokenized CSS/TSX passes check-design-tokens.sh" 0 \
  env HARNESS_ROOT="$TOKEN_DIR" BASE_REF=HEAD "$ROOT_DIR/.harness/scripts/check-design-tokens.sh"

# Mutation 1: raw hex in CSS
cat > "$TOKEN_DIR/substreamedu-frontend/src/components/Demo/BadHex.module.css" <<'EOF'
.bad {
  color: #0045e6;
}
EOF
assert_exit "Mutation: raw #hex color in CSS fails check-design-tokens.sh" 1 \
  env HARNESS_ROOT="$TOKEN_DIR" BASE_REF=HEAD "$ROOT_DIR/.harness/scripts/check-design-tokens.sh"
rm -f "$TOKEN_DIR/substreamedu-frontend/src/components/Demo/BadHex.module.css"

# Mutation 2: banned Tailwind purple class in TSX
cat > "$TOKEN_DIR/substreamedu-frontend/src/components/Demo/BadTw.tsx" <<'EOF'
import React from 'react';
export const BadTw = () => <div className="bg-purple-500 text-white">Glow</div>;
EOF
assert_exit "Mutation: banned purple-* Tailwind class fails check-design-tokens.sh" 1 \
  env HARNESS_ROOT="$TOKEN_DIR" BASE_REF=HEAD "$ROOT_DIR/.harness/scripts/check-design-tokens.sh"
rm -f "$TOKEN_DIR/substreamedu-frontend/src/components/Demo/BadTw.tsx"

# Mutation 3: UI emoji in TSX
cat > "$TOKEN_DIR/substreamedu-frontend/src/components/Demo/BadEmoji.tsx" <<'EOF'
import React from 'react';
export const BadEmoji = () => <button>🚀 Launch</button>;
EOF
assert_exit "Mutation: UI emoji in TSX fails check-design-tokens.sh" 1 \
  env HARNESS_ROOT="$TOKEN_DIR" BASE_REF=HEAD "$ROOT_DIR/.harness/scripts/check-design-tokens.sh"
rm -f "$TOKEN_DIR/substreamedu-frontend/src/components/Demo/BadEmoji.tsx"

# ------------------------------------------------------------------
# 6. Per-service Go scoping in verify.sh (VERIFY_DRY_RUN=true)
# ------------------------------------------------------------------
echo ""
echo "6) Per-Service Go Scoping (verify.sh):"
SCOPE_REPO="$TMP_ROOT/verify_scope_repo"
mkdir -p "$SCOPE_REPO/substreamedu-dictionary-service-go" "$SCOPE_REPO/substreamedu-iam-service-go"
(
  cd "$SCOPE_REPO"
  git init -q -b main
  git config user.email "test@example.com"
  git config user.name "Test"
  echo "go 1.26" > go.work
  git add go.work && git commit -q -m "init"
)

# 6a. Touching only dictionary-service selects only dictionary-service (not IAM or FE)
echo "package main" > "$SCOPE_REPO/substreamedu-dictionary-service-go/x.go"
DRY_OUT=$(HARNESS_ROOT="$SCOPE_REPO" BASE_REF=HEAD VERIFY_DRY_RUN=true "$ROOT_DIR/verify.sh")
assert_exit "Single-service edit scopes verify.sh to touched Go service only" 0 \
  bash -c "printf '%s\n' \"\$1\" | grep -qx 'DRY_RUN_GO_SERVICES=substreamedu-dictionary-service-go' && printf '%s\n' \"\$1\" | grep -qx 'DRY_RUN_FE_TOUCHED=false'" _ "$DRY_OUT"

# 6b. Touching shared go.work expands verify.sh to all 5 Go services
echo "// shared" >> "$SCOPE_REPO/go.work"
DRY_OUT_ALL=$(HARNESS_ROOT="$SCOPE_REPO" BASE_REF=HEAD VERIFY_DRY_RUN=true "$ROOT_DIR/verify.sh")
assert_exit "Shared go.work edit expands verify.sh to all 5 Go services" 0 \
  bash -c "printf '%s\n' \"\$1\" | grep -q 'substreamedu-iam-service-go' && printf '%s\n' \"\$1\" | grep -q 'substreamedu-gateway-go'" _ "$DRY_OUT_ALL"

assert_exit "Git state matrix (replay with python3 .harness/scripts/test_verify_scope.py)" 0 \
  python3 "$ROOT_DIR/.harness/scripts/test_verify_scope.py"

echo ""
echo "=========================================================="
echo "Results: ${PASS} passed, ${FAIL} failed"
echo "=========================================================="
[ "$FAIL" -eq 0 ]
