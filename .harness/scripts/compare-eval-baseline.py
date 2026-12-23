#!/usr/bin/env python3
"""Compare an LLM eval_report.json against a checked-in baseline.json.

Exits 0 when all metrics are within configured tolerances; exits 1 with a
Markdown regression table when any quality, schema, latency, token, or
fallback regression is detected.
"""

from __future__ import annotations

import argparse
import datetime
import json
import sys
from pathlib import Path
from typing import Any


def compare_reports(report: dict[str, Any], baseline: dict[str, Any]) -> tuple[list[str], str]:
    tolerances = baseline.get("tolerances", {})
    pass_drop_max = float(tolerances.get("pass_rate_drop_max", 0.05))
    schema_drop_max = float(tolerances.get("schema_valid_drop_max", 0.0))
    lat_reg_pct = float(tolerances.get("latency_p95_regression_pct", 25.0))
    tok_reg_pct = float(tolerances.get("avg_tokens_regression_pct", 30.0))
    default_max_fb = float(tolerances.get("max_fallback_rate", 0.1))

    base_flows: dict[str, dict[str, Any]] = baseline.get("flows", {})
    report_flows = {f["flow"]: f for f in report.get("flows", [])}

    regressions: list[str] = []
    rows: list[str] = []

    for flow_name, base in base_flows.items():
        cur = report_flows.get(flow_name)
        if not cur or cur.get("total", 0) == 0:
            regressions.append(f"flow_{flow_name}_missing: no cases executed in report")
            rows.append(f"| `{flow_name}` | 0 | N/A | N/A | N/A | N/A | FAIL (missing) |")
            continue

        flow_issues: list[str] = []

        cur_pass = float(cur.get("pass_rate", 0.0))
        base_pass = float(base.get("pass_rate", 0.0))
        if cur_pass + 1e-9 < base_pass - pass_drop_max:
            msg = f"{flow_name}.pass_rate: {cur_pass:.2%} < baseline {base_pass:.2%} (tol -{pass_drop_max:.0%})"
            regressions.append(msg)
            flow_issues.append("pass_rate")

        cur_schema = float(cur.get("schema_valid_rate", 0.0))
        base_schema = float(base.get("schema_valid_rate", 1.0))
        if cur_schema + 1e-9 < base_schema - schema_drop_max:
            msg = f"{flow_name}.schema_valid_rate: {cur_schema:.2%} < baseline {base_schema:.2%}"
            regressions.append(msg)
            flow_issues.append("schema")

        cur_p95 = float(cur.get("latency_p95_ms", 0))
        base_p95 = float(base.get("latency_p95_ms", 0))
        if base_p95 > 0 and cur_p95 > base_p95 * (1.0 + lat_reg_pct / 100.0):
            msg = f"{flow_name}.latency_p95_ms: {cur_p95:.0f}ms > baseline {base_p95:.0f}ms (+{lat_reg_pct:.0f}%)"
            regressions.append(msg)
            flow_issues.append("latency")

        cur_tok = float(cur.get("avg_tokens", 0.0))
        base_tok = float(base.get("avg_tokens", 0.0))
        if base_tok > 0 and cur_tok > base_tok * (1.0 + tok_reg_pct / 100.0):
            msg = f"{flow_name}.avg_tokens: {cur_tok:.0f} > baseline {base_tok:.0f} (+{tok_reg_pct:.0f}%)"
            regressions.append(msg)
            flow_issues.append("tokens")

        cur_fb = float(cur.get("fallback_rate", 0.0))
        max_fb = float(base.get("max_fallback_rate", default_max_fb))
        if cur_fb > max_fb + 1e-9:
            msg = f"{flow_name}.fallback_rate: {cur_fb:.2%} > max {max_fb:.2%}"
            regressions.append(msg)
            flow_issues.append("fallback")

        status = "PASS" if not flow_issues else f"FAIL ({', '.join(flow_issues)})"
        rows.append(
            f"| `{flow_name}` | {cur['passed']}/{cur['total']} ({cur_pass:.0%}) "
            f"| {cur_schema:.0%} | {cur_p95:.0f}ms | {cur_tok:.0f} | {cur_fb:.0%} | {status} |"
        )

    prev_passing = set(baseline.get("passing_cases", []))
    if prev_passing:
        cur_results = {r["id"]: r for r in report.get("results", [])}
        for case_id in sorted(prev_passing):
            res = cur_results.get(case_id)
            if res is not None and not res.get("passed", False):
                tags = ",".join(res.get("failure_tags") or []) or "unknown"
                regressions.append(f"case_{case_id}_regression: previously passing case now fails ({tags})")

    provider = report.get("provider") or "default (DeepSeek -> Gemini -> Groq)"
    verdict = "PASS" if not regressions else f"BLOCKED ({len(regressions)} regression(s))"
    md_lines = [
        f"### AI Eval Gate: {verdict}",
        f"- **Mode**: `{report.get('mode', 'unknown')}` | **Provider**: `{provider}` | **Total**: `{report.get('passed_cases', 0)}/{report.get('total_cases', 0)}`",
        "",
        "| Flow | Pass Rate | Schema Valid | P95 Latency | Avg Tokens | Fallback Rate | Status |",
        "|---|---:|---:|---:|---:|---:|---|",
        *rows,
    ]
    if regressions:
        md_lines.extend(["", "**Regressions detected:**"])
        for reg in regressions:
            md_lines.append(f"- `{reg}`")

    return regressions, "\n".join(md_lines) + "\n"


def update_baseline_from_report(report: dict[str, Any], baseline: dict[str, Any]) -> dict[str, Any]:
    updated = json.loads(json.dumps(baseline))
    updated["updated_at"] = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    flows = updated.setdefault("flows", {})
    for f in report.get("flows", []):
        name = f["flow"]
        prev = flows.get(name, {})
        flows[name] = {
            "pass_rate": round(float(f.get("pass_rate", 0.0)), 4),
            "schema_valid_rate": round(float(f.get("schema_valid_rate", 0.0)), 4),
            "latency_p95_ms": max(1000, int(f.get("latency_p95_ms", 0))),
            "avg_tokens": round(float(f.get("avg_tokens", prev.get("avg_tokens", 0.0))), 1),
            "max_fallback_rate": float(prev.get("max_fallback_rate", 0.1)),
        }
    updated["passing_cases"] = sorted(
        r["id"] for r in report.get("results", []) if r.get("passed", False)
    )
    return updated


def run_self_test() -> int:
    baseline = {
        "tolerances": {
            "pass_rate_drop_max": 0.05,
            "schema_valid_drop_max": 0.0,
            "latency_p95_regression_pct": 25.0,
            "avg_tokens_regression_pct": 30.0,
            "max_fallback_rate": 0.1,
        },
        "flows": {
            "translation": {
                "pass_rate": 0.9,
                "schema_valid_rate": 1.0,
                "latency_p95_ms": 2000,
                "avg_tokens": 500,
                "max_fallback_rate": 0.1,
            }
        },
        "passing_cases": ["tr-1"],
    }

    good_report = {
        "mode": "live",
        "total_cases": 10,
        "passed_cases": 9,
        "flows": [
            {
                "flow": "translation",
                "total": 10,
                "passed": 9,
                "pass_rate": 0.9,
                "schema_valid_rate": 1.0,
                "latency_p95_ms": 2200,
                "avg_tokens": 550,
                "fallback_rate": 0.0,
            }
        ],
        "results": [{"id": "tr-1", "passed": True}],
    }
    regs, _ = compare_reports(good_report, baseline)
    assert not regs, f"expected no regressions, got {regs}"

    bad_report = {
        "mode": "live",
        "total_cases": 10,
        "passed_cases": 6,
        "flows": [
            {
                "flow": "translation",
                "total": 10,
                "passed": 6,
                "pass_rate": 0.6,
                "schema_valid_rate": 0.9,
                "latency_p95_ms": 4000,
                "avg_tokens": 900,
                "fallback_rate": 0.3,
            }
        ],
        "results": [{"id": "tr-1", "passed": False, "failure_tags": ["idiom_literal_translation"]}],
    }
    regs, md = compare_reports(bad_report, baseline)
    assert len(regs) == 6, f"expected 6 regressions, got {len(regs)}: {regs}"
    assert "case_tr-1_regression" in md
    print("compare-eval-baseline.py self-test PASSED")
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Compare LLM eval report against baseline.json")
    parser.add_argument("--report", type=Path, help="Path to eval_report.json")
    parser.add_argument("--baseline", type=Path, help="Path to baseline.json")
    parser.add_argument("--markdown-out", type=Path, help="Optional path to write Markdown summary")
    parser.add_argument("--update-baseline", action="store_true", help="Overwrite baseline.json from report")
    parser.add_argument("--self-test", action="store_true", help="Run built-in unit self-test")
    args = parser.parse_args()

    if args.self_test:
        return run_self_test()

    if not args.report or not args.baseline:
        parser.error("--report and --baseline are required unless --self-test is set")

    report = json.loads(args.report.read_text(encoding="utf-8"))
    baseline = json.loads(args.baseline.read_text(encoding="utf-8"))

    if args.update_baseline:
        updated = update_baseline_from_report(report, baseline)
        args.baseline.write_text(json.dumps(updated, indent=2) + "\n", encoding="utf-8")
        print(f"Updated baseline at {args.baseline}")
        return 0

    regressions, markdown = compare_reports(report, baseline)
    print(markdown)
    if args.markdown_out:
        args.markdown_out.write_text(markdown, encoding="utf-8")

    return 1 if regressions else 0


if __name__ == "__main__":
    sys.exit(main())
