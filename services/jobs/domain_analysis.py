"""Bounded offline analyzers for PFORGE's eight assessment domains.

All functions inspect only text/JSON supplied by the caller. They never make
network requests, open paths, execute code, contact assets, or mutate systems.
Results are heuristic review signals and are never marked validated.
"""
from __future__ import annotations

import json
import re
from typing import Any

MAX_CHARS = 256 * 1024
MAX_FINDINGS = 200


class AnalysisInputError(ValueError):
    pass


def _text(value: Any, field: str) -> str:
    if not isinstance(value, str):
        raise AnalysisInputError(f"{field} must be supplied as text")
    if len(value.encode("utf-8")) > MAX_CHARS:
        raise AnalysisInputError(f"{field} exceeds the 256 KiB limit")
    return value


def _json(value: Any, field: str) -> dict[str, Any]:
    if isinstance(value, str):
        value = _text(value, field)
        try:
            value = json.loads(value)
        except json.JSONDecodeError as exc:
            raise AnalysisInputError(f"{field} must contain valid JSON") from exc
    if not isinstance(value, dict):
        raise AnalysisInputError(f"{field} must be a JSON object")
    return value


def _finding(rule: str, severity: str, message: str, evidence: str = "") -> dict[str, Any]:
    return {
        "rule_id": rule,
        "severity": severity,
        "message": message,
        "evidence": evidence[:500],
        "confidence": "heuristic",
        "validated": False,
        "provenance": "pforge_offline_artifact_review",
    }


def _result(engine: str, findings: list[dict[str, Any]], notes: list[str] | None = None) -> dict[str, Any]:
    return {
        "engine": engine,
        "analysis_mode": "offline_artifact_review",
        "finding_count": len(findings),
        "findings": findings[:MAX_FINDINGS],
        "findings_truncated": len(findings) > MAX_FINDINGS,
        "validated": False,
        "limitations": (notes or []) + [
            "Only caller-supplied artifacts were inspected; no target was contacted.",
            "Heuristic results require human verification and are not proof of exploitability.",
        ],
    }


def analyze_web(data: dict[str, Any]) -> dict[str, Any]:
    """Review a supplied header report or server/proxy configuration text."""
    raw = data.get("artifact")
    if not isinstance(raw, dict):
        raw = data if isinstance(data.get("headers"), dict) else {"content": data.get("content", "")}
    content = _text(raw.get("content", ""), "content")
    headers = raw.get("headers")
    findings: list[dict[str, Any]] = []
    if headers is not None:
        if not isinstance(headers, dict):
            raise AnalysisInputError("headers must be an object")
        normalized = {str(k).lower(): str(v) for k, v in headers.items()}
        checks = (
            ("strict-transport-security", "web_missing_hsts", "review", "HSTS is absent from the supplied header set."),
            ("content-security-policy", "web_missing_csp", "review", "Content Security Policy is absent from the supplied header set."),
            ("x-content-type-options", "web_missing_nosniff", "low", "X-Content-Type-Options is absent from the supplied header set."),
            ("referrer-policy", "web_missing_referrer_policy", "low", "Referrer-Policy is absent from the supplied header set."),
            ("x-frame-options", "web_missing_frame_options", "low", "X-Frame-Options is absent; review framing protections alongside CSP frame-ancestors."),
        )
        for name, rule, severity, message in checks:
            if name not in normalized:
                findings.append(_finding(rule, severity, message))
        if "strict-transport-security" in normalized and "max-age=0" in normalized["strict-transport-security"].lower():
            findings.append(_finding("web_hsts_disabled", "review", "The supplied HSTS value sets max-age to zero."))
        csp = normalized.get("content-security-policy", "").lower()
        if csp and ("'unsafe-inline'" in csp or "'unsafe-eval'" in csp or "*" in csp):
            findings.append(_finding("web_csp_weak_directive", "review", "The supplied CSP contains a broad wildcard or unsafe script directive; review its effective policy."))
        cookie = normalized.get("set-cookie", "").lower()
        if cookie and "secure" not in cookie:
            findings.append(_finding("web_cookie_missing_secure", "review", "A supplied Set-Cookie value does not show the Secure attribute."))
        if cookie and "httponly" not in cookie:
            findings.append(_finding("web_cookie_missing_httponly", "review", "A supplied Set-Cookie value does not show the HttpOnly attribute."))
    for pattern, rule, message in (
        (r"(?i)ssl_protocols\s+[^;]*\bTLSv1(?:\.0)?\b", "web_legacy_tls_config", "Configuration text appears to enable a legacy TLS protocol."),
        (r"(?i)server_tokens\s+on\s*;", "web_server_version_disclosure", "Configuration text appears to enable server version tokens."),
    ):
        if re.search(pattern, content):
            findings.append(_finding(rule, "review", message))
    return _result("web", findings)


def analyze_api(data: dict[str, Any]) -> dict[str, Any]:
    """Review supplied OpenAPI JSON/YAML-like text or GraphQL schema text."""
    content = _text(data.get("content", ""), "content")
    findings: list[dict[str, Any]] = []
    if data.get("format", "openapi_json") == "openapi_json":
        document = _json(content, "content")
        if not any(key in document for key in ("openapi", "swagger")):
            findings.append(_finding("api_missing_spec_version", "review", "The supplied document does not declare an OpenAPI or Swagger version."))
        if "security" not in document:
            findings.append(_finding("api_no_global_security_declaration", "review", "No global security declaration is present; inspect operation-level requirements."))
        servers = document.get("servers", [])
        if isinstance(servers, list):
            for server in servers[:50]:
                if isinstance(server, dict) and isinstance(server.get("url"), str) and server["url"].startswith("http://"):
                    findings.append(_finding("api_insecure_server_scheme", "review", "A supplied API server URL uses plain HTTP.", server["url"]))
        paths = document.get("paths", {})
        if isinstance(paths, dict):
            for path, item in list(paths.items())[:200]:
                if isinstance(item, dict):
                    for method, operation in item.items():
                        if isinstance(operation, dict) and method.lower() in {"get", "post", "put", "patch", "delete"}:
                            if "security" not in operation and "security" not in document:
                                findings.append(_finding("api_operation_security_undefined", "review", "An operation has no visible security declaration.", f"{method.upper()} {path}"))
                            if len(findings) >= MAX_FINDINGS:
                                break
    else:
        for line_no, line in enumerate(content.splitlines()[:5000], 1):
            if re.search(r"(?i)\b(password|token|api[_-]?key)\s*:\s*\[?\s*\]", line):
                findings.append(_finding("api_schema_sensitive_input", "review", "Schema text declares a credential-like input; confirm it is handled securely.", f"line {line_no}"))
    return _result("api", findings)


def analyze_network(data: dict[str, Any]) -> dict[str, Any]:
    """Review supplied firewall-rule JSON; no host or port discovery occurs."""
    document = _json(data.get("content", {}), "content")
    rules = document.get("rules", [])
    if not isinstance(rules, list) or len(rules) > 1000:
        raise AnalysisInputError("rules must be an array of at most 1000 entries")
    findings: list[dict[str, Any]] = []
    for index, rule in enumerate(rules):
        if not isinstance(rule, dict):
            continue
        source = str(rule.get("source", rule.get("cidr", ""))).strip()
        action = str(rule.get("action", "")).lower()
        direction = str(rule.get("direction", "")).lower()
        if source in {"0.0.0.0/0", "::/0", "*", "any"} and action in {"allow", "accept", "permit"}:
            findings.append(_finding("network_broad_source_allow", "review", "A supplied firewall rule allows traffic from a broad any-source range.", f"rule index {index}"))
        if direction == "inbound" and action in {"allow", "accept", "permit"} and rule.get("public") is True:
            findings.append(_finding("network_public_inbound_allow", "review", "A supplied rule is marked as public inbound access.", f"rule index {index}"))
    services = document.get("services", [])
    if not isinstance(services, list) or len(services) > 2000:
        raise AnalysisInputError("services must be an array of at most 2000 entries")
    for index, service in enumerate(services):
        if not isinstance(service, dict):
            continue
        name = str(service.get("name", service.get("service", ""))).lower()
        protocol = str(service.get("protocol", "")).lower()
        public = service.get("public") is True or str(service.get("exposure", "")).lower() in {"public", "internet"}
        port = service.get("port")
        if public and (name in {"telnet", "ftp", "rsh", "rlogin"} or protocol in {"telnet", "ftp"}):
            findings.append(_finding("network_public_legacy_service", "high", "A supplied inventory marks a legacy cleartext service as publicly exposed.", f"service index {index}"))
        if public and port in {22, 3389, 5900, 5985, 5986}:
            findings.append(_finding("network_public_management_service", "review", "A supplied inventory marks a remote-management service as publicly exposed.", f"service index {index}; port {port}"))
    return _result("network", findings, ["Firewall and service-inventory semantics vary by platform; confirm interpretation in the source system."])


def analyze_cloud(data: dict[str, Any]) -> dict[str, Any]:
    """Review supplied IAM/policy JSON for broad permission declarations."""
    document = _json(data.get("content", {}), "content")
    findings: list[dict[str, Any]] = []
    statements = document.get("Statement", document.get("statement", []))
    if isinstance(statements, dict):
        statements = [statements]
    if not isinstance(statements, list):
        raise AnalysisInputError("policy Statement must be an object or array")
    for index, statement in enumerate(statements[:500]):
        if not isinstance(statement, dict):
            continue
        effect = str(statement.get("Effect", statement.get("effect", ""))).lower()
        actions = statement.get("Action", statement.get("action", []))
        resources = statement.get("Resource", statement.get("resource", []))
        actions = [actions] if isinstance(actions, str) else actions
        resources = [resources] if isinstance(resources, str) else resources
        if effect == "allow" and isinstance(actions, list) and "*" in actions:
            findings.append(_finding("cloud_wildcard_action_allow", "high", "A supplied IAM statement allows wildcard actions.", f"statement index {index}"))
        if effect == "allow" and isinstance(resources, list) and "*" in resources:
            findings.append(_finding("cloud_wildcard_resource_allow", "review", "A supplied IAM statement applies to wildcard resources.", f"statement index {index}"))
        principal = statement.get("Principal", statement.get("principal"))
        if effect == "allow" and (principal == "*" or principal == {"AWS": "*"} or principal == {"Federated": "*"}):
            findings.append(_finding("cloud_wildcard_principal", "high", "A supplied IAM statement grants access to a wildcard principal.", f"statement index {index}"))
    return _result("cloud", findings)


def analyze_source(data: dict[str, Any]) -> dict[str, Any]:
    """Run bounded, non-executing source-pattern heuristics."""
    content = _text(data.get("content", ""), "content")
    patterns = (
        (r"(?i)(api[_-]?key|secret|password|token)\s*[:=]\s*['\"][^'\"]{8,}['\"]", "source_possible_hardcoded_secret", "review", "A credential-like literal may be embedded in source."),
        (r"\beval\s*\(", "source_dynamic_eval", "review", "Dynamic evaluation is present and needs context review."),
        (r"(?i)verify\s*=\s*False|CERT_NONE", "source_tls_verification_disabled", "review", "A TLS verification disabling pattern is present."),
        (r"(?i)\bshell\s*=\s*True", "source_shell_execution_flag", "review", "A subprocess shell execution flag is present."),
        (r"(?i)\bpickle\.(load|loads)\s*\(", "source_unsafe_deserialization", "review", "Python pickle deserialization appears; verify the input is trusted."),
        (r"(?i)\b(md5|sha1)\s*\(", "source_weak_hash_function", "low", "A legacy hash function appears; verify it is not used for security-sensitive integrity or password storage."),
        (r"(?i)\bexecute\s*\(\s*f['\"]|\bexecute\s*\(\s*['\"].*%s", "source_possible_sql_concatenation", "review", "A SQL execution call may contain dynamically assembled query text."),
    )
    findings = []
    for pattern, rule, severity, message in patterns:
        for match in re.finditer(pattern, content):
            line = content.count("\n", 0, match.start()) + 1
            findings.append(_finding(rule, severity, message, f"line {line}"))
            if len(findings) >= MAX_FINDINGS:
                break
    return _result("source", findings)


def analyze_dependency(data: dict[str, Any]) -> dict[str, Any]:
    """Inventory supplied dependency manifests; does not claim CVE coverage."""
    raw = data.get("content", {})
    if isinstance(raw, str):
        raw = _text(raw, "content")
        if data.get("format") == "package_json":
            raw = _json(raw, "content")
        else:
            packages = []
            for line in raw.splitlines()[:5000]:
                stripped = line.strip()
                if stripped and not stripped.startswith("#") and not stripped.startswith("-"):
                    packages.append(stripped)
            return _result("dependency", [], [f"Parsed {len(packages)} requirement-style entries. Version and vulnerability status are not independently verified."])
    if not isinstance(raw, dict):
        raise AnalysisInputError("content must be a manifest object or text")
    dependencies: dict[str, Any] = {}
    for section in ("dependencies", "devDependencies", "optionalDependencies"):
        values = raw.get(section, {})
        if isinstance(values, dict):
            dependencies.update(values)
    # npm package-lock v2/v3: inventory package records without installing them.
    lock_packages = raw.get("packages")
    if isinstance(lock_packages, dict):
        for package_path, record in list(lock_packages.items())[:5000]:
            if not package_path or not isinstance(record, dict):
                continue
            name = record.get("name") or str(package_path).rsplit("node_modules/", 1)[-1]
            dependencies[str(name)] = record.get("version")
    # CycloneDX SBOM components and SPDX package records.
    components = raw.get("components")
    if isinstance(components, list):
        for record in components[:5000]:
            if isinstance(record, dict):
                dependencies[str(record.get("name", "unnamed-component"))] = record.get("version")
    spdx_packages = raw.get("packages")
    if isinstance(spdx_packages, list):
        for record in spdx_packages[:5000]:
            if isinstance(record, dict):
                dependencies[str(record.get("name", "unnamed-package"))] = record.get("versionInfo")
    findings = []
    for name, version in list(dependencies.items())[:5000]:
        if not isinstance(version, str) or not version.strip():
            findings.append(_finding("dependency_missing_version", "review", "A dependency entry has no usable version declaration.", str(name)))
        elif version.strip() in {"*", "latest"} or version.strip().startswith(("^", "~", ">")):
            findings.append(_finding("dependency_range_not_fully_pinned", "low", "A dependency uses a version range rather than an exact version.", f"{name}: {version}"))
    return _result("dependency", findings, [
        f"Dependency entries inventoried: {len(dependencies)}.",
        "No vulnerability database was queried; no CVE or known-exploited status is asserted.",
    ])


def analyze_container(data: dict[str, Any]) -> dict[str, Any]:
    """Review supplied Dockerfile text or container configuration JSON."""
    content = _text(data.get("content", ""), "content")
    findings = []
    if re.search(r"(?im)^\s*USER\s+root\s*$", content):
        findings.append(_finding("container_explicit_root_user", "review", "The supplied Dockerfile explicitly selects root as its runtime user."))
    if not re.search(r"(?im)^\s*USER\s+[^\s]+", content):
        findings.append(_finding("container_user_not_declared", "review", "No USER instruction was found in the supplied Dockerfile text."))
    if re.search(r"(?im)^\s*ADD\s+", content):
        findings.append(_finding("container_add_instruction", "low", "ADD is present; review whether COPY would be more predictable."))
    if re.search(r"(?i)(?:^|\s)--privileged\b", content) or re.search(r'"Privileged"\s*:\s*true', content):
        findings.append(_finding("container_privileged_mode", "high", "The supplied configuration declares privileged container mode."))
    if re.search(r"(?im)^\s*FROM\s+[^\s]+:latest\b", content):
        findings.append(_finding("container_mutable_latest_tag", "review", "The supplied image reference uses the mutable latest tag."))
    if re.search(r"(?i)(?:password|token|api[_-]?key)\s*=\s*['\"][^'\"]+['\"]", content):
        findings.append(_finding("container_possible_embedded_secret", "high", "A credential-like literal appears in the supplied container configuration."))
    return _result("container", findings)


def analyze_infrastructure(data: dict[str, Any]) -> dict[str, Any]:
    """Review supplied IaC/Kubernetes text for selected risky declarations."""
    content = _text(data.get("content", ""), "content")
    findings = []
    checks = (
        (r"(?im)\bpublicly_accessible\s*=\s*true\b", "iac_publicly_accessible", "review", "A resource is declared publicly accessible."),
        (r"(?im)\bprivileged\s*:\s*true\b", "iac_privileged_workload", "high", "A workload is declared privileged."),
        (r"(?im)\bhostNetwork\s*:\s*true\b", "iac_host_network_enabled", "review", "A workload is declared to use the host network."),
        (r"(?im)\b0\.0\.0\.0/0\b", "iac_any_ipv4_cidr", "review", "A broad IPv4 CIDR appears in the supplied configuration."),
        (r"(?im)\bforce_destroy\s*=\s*true\b", "iac_force_destroy_enabled", "review", "A resource is configured for force destruction."),
        (r"(?im)\bpublic_read_access\s*:\s*true\b", "iac_public_read_access", "high", "A resource declares public read access."),
        (r"(?im)\bautomountServiceAccountToken\s*:\s*true\b", "k8s_service_account_token_mount", "low", "A Kubernetes pod explicitly mounts its service-account token."),
    )
    for pattern, rule, severity, message in checks:
        if re.search(pattern, content):
            findings.append(_finding(rule, severity, message))
    return _result("infrastructure", findings)


ANALYZERS = {
    "web": analyze_web,
    "api": analyze_api,
    "network": analyze_network,
    "cloud": analyze_cloud,
    "source": analyze_source,
    "dependency": analyze_dependency,
    "container": analyze_container,
    "infrastructure": analyze_infrastructure,
}


def analyze_domain(engine_id: str, data: dict[str, Any]) -> dict[str, Any]:
    if not isinstance(data, dict):
        raise AnalysisInputError("analysis input must be an object")
    analyzer = ANALYZERS.get(engine_id)
    if analyzer is None:
        raise AnalysisInputError("unknown assessment engine")
    return analyzer(data)
