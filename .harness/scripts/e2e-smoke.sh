#!/usr/bin/env bash
set -euo pipefail

# e2e-smoke.sh
# Deterministic full-stack E2E smoke & security invariants runner.
# Reads machine-readable checks from .harness/e2e-invariants.json and validates
# them against a running SubStreamEdu stack (default: http://localhost).

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
MANIFEST="${E2E_MANIFEST:-$ROOT_DIR/.harness/e2e-invariants.json}"
BASE_URL="${BASE_URL:-http://localhost}"
GATEWAY_URL="${GATEWAY_URL:-http://127.0.0.1:8088}"
TIMEOUT_SEC="${E2E_TIMEOUT:-8}"

if [ ! -f "$MANIFEST" ]; then
  echo "❌ ERROR: E2E invariants manifest not found: $MANIFEST"
  exit 1
fi

python3 - "$MANIFEST" "$BASE_URL" "$GATEWAY_URL" "$TIMEOUT_SEC" <<'EOF'
import json
import sys
import urllib.error
import urllib.request

manifest_path, base_url, gateway_url, timeout_s = sys.argv[1], sys.argv[2].rstrip("/"), sys.argv[3].rstrip("/"), float(sys.argv[4])

with open(manifest_path, encoding="utf-8") as f:
    manifest = json.load(f)

checks = manifest.get("invariants", [])
if not checks:
    print("❌ ERROR: No invariants defined in manifest.")
    sys.exit(1)

print(f"🔎 Running {len(checks)} E2E invariants against {base_url} (gateway: {gateway_url})...")

failures = []
passed = 0

for inv in checks:
    inv_id = inv["id"]
    desc = inv["description"]
    target = inv.get("target", "edge")
    method = inv.get("method", "GET").upper()
    path = inv["path"]
    expected_statuses = inv["expected_status"]
    if isinstance(expected_statuses, int):
        expected_statuses = [expected_statuses]
    body_contains = inv.get("body_contains")
    header_contains = inv.get("headers", {})
    payload = inv.get("body")

    root = gateway_url if target == "gateway" else base_url
    url = f"{root}{path}"

    data = None
    headers = {"User-Agent": "SubStreamEdu-E2E-Smoke/1.0"}
    if payload is not None:
        data = json.dumps(payload).encode("utf-8")
        headers["Content-Type"] = "application/json"

    req = urllib.request.Request(url, data=data, headers=headers, method=method)

    status = None
    resp_body = ""
    resp_headers = {}
    err_detail = None

    try:
        with urllib.request.urlopen(req, timeout=timeout_s) as resp:
            status = resp.getcode()
            resp_body = resp.read().decode("utf-8", errors="replace")
            resp_headers = {k.lower(): v for k, v in resp.headers.items()}
    except urllib.error.HTTPError as e:
        status = e.code
        resp_body = e.read().decode("utf-8", errors="replace")
        resp_headers = {k.lower(): v for k, v in e.headers.items()}
    except Exception as e:
        err_detail = str(e)

    ok = True
    reasons = []
    if err_detail is not None:
        ok = False
        reasons.append(f"connection error: {err_detail}")
    else:
        if status not in expected_statuses:
            ok = False
            reasons.append(f"status {status} not in {expected_statuses}")
        if body_contains and body_contains not in resp_body:
            ok = False
            reasons.append(f"body missing '{body_contains}'")
        for hk, hv in header_contains.items():
            actual = resp_headers.get(hk.lower(), "")
            if hv.lower() not in actual.lower():
                ok = False
                reasons.append(f"header '{hk}' expected '{hv}', got '{actual}'")

    if ok:
        passed += 1
        print(f"  ✅ [{inv_id}] {desc} ({method} {path} -> {status})")
    else:
        reason_str = "; ".join(reasons)
        failures.append(f"[{inv_id}] {desc} ({url}): {reason_str}")
        print(f"  ❌ [{inv_id}] {desc} ({method} {path}) — {reason_str}")

print("")
if failures:
    print(f"❌ E2E Smoke Failed: {passed}/{len(checks)} passed, {len(failures)} failed.")
    print("Tip: ensure the local stack is running via './local.sh up' and inspect './local.sh diag'.")
    sys.exit(1)

print(f"✅ E2E Smoke Passed: {passed}/{len(checks)} invariants verified.")
EOF
