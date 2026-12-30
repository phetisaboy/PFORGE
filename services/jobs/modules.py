"""Offline assessment modules for explicitly supplied artifacts.

No network access, subprocesses, filesystem path reads, or target interaction.
"""
from __future__ import annotations

import json
import re
from typing import Any

from .domain_analysis import AnalysisInputError, analyze_domain
from .advanced_analysis import AdvancedAnalysisError, analyze_python_source, match_osv_advisories
from .artifact_imports import ArtifactImportError, import_cloud_inventory, import_nmap_xml, review_certificate_metadata

MAX_ARTIFACT_CHARS = 64 * 1024
MAX_FINDINGS = 500
SECRET_PATTERNS = (
    ("possible_hardcoded_secret", re.compile(r"(?i)(api[_-]?key|secret|password|token)\s*[:=]\s*['\"][^'\"]{8,}['\"]")),
    ("dynamic_code_execution", re.compile(r"\b(eval|exec)\s*\(")),
    ("shell_execution_flag", re.compile(r"(?i)shell\s*=\s*True")),
    ("disabled_tls_verification", re.compile(r"(?i)(verify\s*=\s*False|CERT_NONE)")),
)


class ModuleInputError(ValueError):
    pass


def _bounded_text(value: Any, field: str) -> str:
    if not isinstance(value, str):
        raise ModuleInputError(f"{field} must be text")
    if len(value) > MAX_ARTIFACT_CHARS:
        raise ModuleInputError(f"{field} exceeds the 64 KiB processing limit")
    return value


def document_review(data: dict[str, Any]) -> dict[str, Any]:
    source = _bounded_text(data.get("source_text"), "source_text")
    language = data.get("language", "unknown")
    if not isinstance(language, str) or len(language) > 40:
        raise ModuleInputError("language must be a short text label")
    findings = []
    if language.lower() in {"python", "py"}:
        try:
            ast_result = analyze_python_source(source)
            findings.extend(ast_result.get("findings", []))
        except AdvancedAnalysisError as exc:
            raise ModuleInputError(str(exc)) from exc
    for rule_id, pattern in SECRET_PATTERNS:
        for match in pattern.finditer(source):
            line = source.count("\n", 0, match.start()) + 1
            findings.append({
                "rule_id": rule_id,
                "severity": "review",
                "message": "Potentially risky source pattern requires manual review.",
                "line": line,
                "confidence": "heuristic",
                "validated": False,
            })
            if len(findings) >= MAX_FINDINGS:
                break
        if len(findings) >= MAX_FINDINGS:
            break
    return {
        "module": "document_review",
        "language": language,
        "analysis_mode": "offline_heuristic",
        "findings": findings,
        "finding_count": len(findings),
        "limitations": [
            "Heuristic source review only; not a compiler, full static analyzer, or proof of exploitability.",
            "No code is executed and no target is contacted.",
            "Every result requires human verification.",
        ],
    }


def sarif_import(data: dict[str, Any]) -> dict[str, Any]:
    raw = data.get("sarif")
    if isinstance(raw, str):
        raw = _bounded_text(raw, "sarif")
        try:
            document = json.loads(raw)
        except json.JSONDecodeError as exc:
            raise ModuleInputError("SARIF input is not valid JSON") from exc
    else:
        document = raw
    if not isinstance(document, dict) or document.get("version") not in {"2.1.0", "2.0.0"}:
        raise ModuleInputError("A SARIF 2.0.0 or 2.1.0 object is required")
    runs = document.get("runs")
    if not isinstance(runs, list) or len(runs) > 20:
        raise ModuleInputError("SARIF runs must be an array containing at most 20 entries")
    normalized = []
    for run in runs:
        if not isinstance(run, dict):
            raise ModuleInputError("Each SARIF run must be an object")
        tool = run.get("tool", {}).get("driver", {}) if isinstance(run.get("tool"), dict) else {}
        tool_name = tool.get("name", "unknown") if isinstance(tool, dict) else "unknown"
        results = run.get("results", [])
        if not isinstance(results, list):
            raise ModuleInputError("SARIF results must be an array")
        for item in results[:MAX_FINDINGS - len(normalized)]:
            if not isinstance(item, dict):
                continue
            locations = item.get("locations", [])
            physical = {}
            if locations and isinstance(locations[0], dict):
                physical_location = locations[0].get("physicalLocation", {})
                if isinstance(physical_location, dict):
                    artifact = physical_location.get("artifactLocation", {})
                    region = physical_location.get("region", {})
                    physical = {
                        "uri": artifact.get("uri") if isinstance(artifact, dict) else None,
                        "start_line": region.get("startLine") if isinstance(region, dict) else None,
                    }
            normalized.append({
                "tool": str(tool_name)[:100],
                "rule_id": str(item.get("ruleId", "unspecified"))[:200],
                "level": str(item.get("level", "warning"))[:30],
                "message": str(item.get("message", {}).get("text", ""))[:1000]
                    if isinstance(item.get("message"), dict) else "",
                "location": physical,
                "validated": False,
                "provenance": "imported_unverified",
            })
        if len(normalized) >= MAX_FINDINGS:
            break
    return {
        "module": "sarif_import",
        "sarif_version": document["version"],
        "findings": normalized,
        "finding_count": len(normalized),
        "limitations": ["Imported SARIF is unverified evidence; import does not validate findings."],
    }


def report_generation(data: dict[str, Any]) -> dict[str, Any]:
    title = data.get("title", "PFORGE Assessment Report")
    findings = data.get("findings", [])
    if not isinstance(title, str) or len(title) > 160:
        raise ModuleInputError("title must be text of at most 160 characters")
    if not isinstance(findings, list) or len(findings) > MAX_FINDINGS:
        raise ModuleInputError("findings must be an array containing at most 500 items")
    rows = []
    for item in findings:
        if not isinstance(item, dict):
            raise ModuleInputError("each finding must be an object")
        rows.append({
            "title": str(item.get("title", "Untitled finding"))[:200],
            "severity": str(item.get("severity", "unclassified"))[:30],
            "status": str(item.get("status", "needs_review"))[:30],
            "description": str(item.get("description", ""))[:2000],
            "validated": bool(item.get("validated", False)),
        })
    lines = [f"# {title}", "", f"Findings recorded: {len(rows)}", "",
             "| Finding | Severity | Status |", "|---|---|---|"]
    for row in rows:
        safe_title = row["title"].replace("|", "\\|").replace("\n", " ")
        lines.append(f"| {safe_title} | {row['severity']} | {row['status']} |")
    lines.extend(["", "## Review note", "",
                  "This report contains supplied records. PFORGE has not independently validated these findings.",
                  ""])
    return {"module": "report_generation", "finding_count": len(rows), "markdown": "\n".join(lines)}


def domain_review(data: dict[str, Any]) -> dict[str, Any]:
    """Run one bounded offline analyzer against a caller-supplied artifact."""
    engine_id = data.get("engine_id")
    artifact = data.get("artifact")
    if not isinstance(engine_id, str) or not isinstance(artifact, dict):
        raise ModuleInputError("domain_review requires engine_id and an artifact object")
    try:
        artifact_format = artifact.get("format")
        if engine_id == "web" and isinstance(artifact.get("certificate_metadata"), dict):
            result = analyze_domain("web", artifact)
            certificate = review_certificate_metadata(artifact["certificate_metadata"])
            result["findings"].extend(certificate["findings"])
            result["finding_count"] += certificate["finding_count"]
            result["limitations"].extend(certificate["limitations"])
        elif engine_id == "network" and artifact_format == "nmap_xml":
            imported = import_nmap_xml(artifact.get("content", ""))
            result = analyze_domain("network", {"content": {"rules": [], "services": imported["services"]}})
            result["inventory_import"] = {
                "format": imported["format"],
                "host_count": imported["host_count"],
                "service_count": imported["service_count"],
                "limitations": imported["limitations"],
            }
        elif engine_id == "cloud" and artifact_format in {"aws_config", "azure_resource_graph", "gcp_cloud_asset_inventory"}:
            provider = {"aws_config": "aws", "azure_resource_graph": "azure", "gcp_cloud_asset_inventory": "gcp"}[artifact_format]
            result = import_cloud_inventory(provider, artifact.get("content", {}))
            result["engine"] = "cloud"
            result["analysis_mode"] = "offline_inventory_import"
            result["finding_count"] = 0
            result["findings"] = []
        elif engine_id == "dependency" and isinstance(artifact.get("osv_advisories"), list):
            result = match_osv_advisories(artifact.get("packages", []), artifact["osv_advisories"])
        else:
            result = analyze_domain(engine_id, artifact)
    except (AnalysisInputError, AdvancedAnalysisError, ArtifactImportError) as exc:
        raise ModuleInputError(str(exc)) from exc
    result["module"] = "domain_review"
    result["engine_id"] = engine_id
    original_count = result["finding_count"]
    # Supabase result_metadata is capped at 64 KiB; keep headroom for JSONB
    # overhead and callback envelope fields.
    while len(json.dumps(result, ensure_ascii=False, separators=(",", ":")).encode("utf-8")) > 60 * 1024:
        if not result["findings"]:
            raise ModuleInputError("domain review result exceeds the storage limit")
        result["findings"].pop()
        result["findings_truncated"] = True
        result["findings_omitted"] = original_count - len(result["findings"])
    result["finding_count"] = original_count
    return result


def execute_scope_stub(validated_scope: dict[str, Any]) -> dict[str, Any]:
    """Deterministic offline module used to exercise scope-to-worker handoff.

    It deliberately has no network, socket, subprocess, or target interaction.
    """
    if not isinstance(validated_scope, dict):
        raise ModuleInputError("validated scope is required")
    required = {"asset_id", "asset_type", "host", "allowed_ports",
                "max_requests", "requests_per_second", "window"}
    if not required.issubset(validated_scope):
        raise ModuleInputError("validated scope record is incomplete")
    return {
        "module": "offline_scope_stub",
        "status": "completed",
        "asset_id": validated_scope["asset_id"],
        "asset_type": validated_scope["asset_type"],
        "fixed_result": True,
        "network_requests": 0,
    }


def execute_module(job_type: str, input_data: dict[str, Any]) -> dict[str, Any]:
    if not isinstance(input_data, dict):
        raise ModuleInputError("job input must be an object")
    modules = {
        "document_review": document_review,
        "sarif_import": sarif_import,
        "report_generation": report_generation,
        "domain_review": domain_review,
    }
    module = modules.get(job_type)
    if module is None:
        raise ModuleInputError("Unsupported offline assessment module")
    return module(input_data)
