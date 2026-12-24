"""AST-backed Python source review and offline OSV advisory matching.

Inputs are supplied artifacts only. This module never executes inspected code,
installs packages, or contacts advisory services. OSV data must be imported from
a separately verified advisory export.
"""
from __future__ import annotations

import ast
from typing import Any

MAX_SOURCE_CHARS = 64 * 1024
MAX_ADVISORIES = 20_000
MAX_PACKAGES = 5_000


class AdvancedAnalysisError(ValueError):
    pass


def analyze_python_source(source: str) -> dict[str, Any]:
    if not isinstance(source, str) or len(source.encode("utf-8")) > MAX_SOURCE_CHARS:
        raise AdvancedAnalysisError("Python source must be text within 64 KiB")
    try:
        tree = ast.parse(source)
    except SyntaxError as exc:
        return {
            "engine": "source",
            "analysis_mode": "python_ast",
            "parse_error": {"line": exc.lineno, "message": "Python syntax could not be parsed"},
            "findings": [],
            "validated": False,
        }

    findings: list[dict[str, Any]] = []

    def add(rule: str, node: ast.AST, message: str, severity: str = "review") -> None:
        findings.append({
            "rule_id": rule, "severity": severity, "message": message,
            "line": getattr(node, "lineno", None), "confidence": "heuristic",
            "validated": False, "provenance": "pforge_python_ast",
        })

    for node in ast.walk(tree):
        if isinstance(node, ast.Call):
            name = node.func.id if isinstance(node.func, ast.Name) else (
                node.func.attr if isinstance(node.func, ast.Attribute) else ""
            )
            if name in {"eval", "exec"}:
                add("python_dynamic_execution", node, "Dynamic code evaluation call requires review.")
            if name in {"pickle_load", "loads"} and isinstance(node.func, ast.Attribute):
                if isinstance(node.func.value, ast.Name) and node.func.value.id == "pickle":
                    add("python_unsafe_deserialization", node, "pickle deserialization requires trusted-input review.")
            if name == "Popen" or name == "run" or name == "call":
                if isinstance(node.func, ast.Attribute) and isinstance(node.func.value, ast.Name) and node.func.value.id == "subprocess":
                    if any(k.arg == "shell" and isinstance(k.value, ast.Constant) and k.value.value is True for k in node.keywords):
                        add("python_subprocess_shell_true", node, "Subprocess call enables shell mode.")
            if name in {"execute", "executemany"} and node.args:
                query = node.args[0]
                if isinstance(query, (ast.JoinedStr, ast.BinOp)):
                    add("python_dynamic_sql_query", node, "SQL query argument is dynamically assembled; verify parameterization.")
            if name in {"get", "post", "put", "delete", "request"}:
                if isinstance(node.func, ast.Attribute) and isinstance(node.func.value, ast.Name) and node.func.value.id == "requests":
                    if any(k.arg == "verify" and isinstance(k.value, ast.Constant) and k.value.value is False for k in node.keywords):
                        add("python_tls_verification_disabled", node, "HTTP request disables TLS certificate verification.")
        if isinstance(node, ast.Assign):
            targets = [t.id.lower() for t in node.targets if isinstance(t, ast.Name)]
            if any(any(word in t for word in ("password", "secret", "token", "api_key")) for t in targets):
                if isinstance(node.value, ast.Constant) and isinstance(node.value.value, str) and len(node.value.value) >= 8:
                    add("python_possible_hardcoded_secret", node, "Credential-like variable is assigned a string literal.")
        if isinstance(node, ast.FunctionDef):
            if not ast.get_docstring(node):
                add("python_missing_docstring", node, "Public or internal function has no docstring.", "low")

    return {
        "engine": "source", "analysis_mode": "python_ast",
        "finding_count": len(findings), "findings": findings[:200],
        "findings_truncated": len(findings) > 200, "validated": False,
        "limitations": ["Python AST rules are not a complete SAST engine.", "No source code was executed."],
    }


def match_osv_advisories(packages: list[dict[str, Any]], advisories: list[dict[str, Any]]) -> dict[str, Any]:
    if not isinstance(packages, list) or len(packages) > MAX_PACKAGES:
        raise AdvancedAnalysisError("packages must contain at most 5000 entries")
    if not isinstance(advisories, list) or len(advisories) > MAX_ADVISORIES:
        raise AdvancedAnalysisError("advisories must contain at most 20000 entries")
    index: dict[tuple[str, str], list[dict[str, Any]]] = {}
    for advisory in advisories:
        if not isinstance(advisory, dict) or not isinstance(advisory.get("id"), str):
            continue
        for affected in advisory.get("affected", []):
            if not isinstance(affected, dict):
                continue
            pkg = affected.get("package", {})
            if not isinstance(pkg, dict):
                continue
            key = (str(pkg.get("ecosystem", "")).lower(), str(pkg.get("name", "")).lower())
            index.setdefault(key, []).append(advisory)

    findings = []
    for package in packages:
        if not isinstance(package, dict):
            continue
        ecosystem = str(package.get("ecosystem", "")).lower()
        name = str(package.get("name", "")).lower()
        version = str(package.get("version", ""))
        if not ecosystem or not name or not version:
            continue
        for advisory in index.get((ecosystem, name), []):
            affected_version = False
            for affected in advisory.get("affected", []):
                pkg = affected.get("package", {}) if isinstance(affected, dict) else {}
                if not isinstance(pkg, dict) or str(pkg.get("ecosystem", "")).lower() != ecosystem or str(pkg.get("name", "")).lower() != name:
                    continue
                for item in affected.get("versions", []):
                    if item == version:
                        affected_version = True
                for rng in affected.get("ranges", []):
                    if not isinstance(rng, dict):
                        continue
                    events = rng.get("events", [])
                    introduced = None
                    for event in events:
                        if "introduced" in event:
                            introduced = event["introduced"]
                        if "fixed" in event and introduced is not None:
                            if introduced in {"0", version} or version == introduced:
                                affected_version = True
                            introduced = None
            if affected_version:
                findings.append({
                    "rule_id": str(advisory["id"]), "severity": "review",
                    "message": f"{ecosystem}/{name}@{version} matches an affected version in the imported OSV record.",
                    "package": {"ecosystem": ecosystem, "name": name, "version": version},
                    "aliases": advisory.get("aliases", [])[:20],
                    "confidence": "advisory_match", "validated": False,
                    "provenance": "user_supplied_osv_export",
                })
    return {
        "engine": "dependency", "analysis_mode": "offline_osv_match",
        "finding_count": len(findings), "findings": findings[:500],
        "findings_truncated": len(findings) > 500, "validated": False,
        "advisory_records_loaded": len(advisories),
        "limitations": ["Matches only exact versions listed in OSV versions; range semantics require full OSV evaluation.", "Advisory export freshness and authenticity must be verified by the operator."],
    }
