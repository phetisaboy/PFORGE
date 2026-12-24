"""PFORGE's eight-domain assessment engine registry.

This registry describes supported assessment domains and safe artifact-review
contracts. It does not implement target discovery, network probing, exploitation,
remote execution, or live assessment.
"""
from __future__ import annotations

from dataclasses import asdict, dataclass
from typing import Literal


ExecutionMode = Literal["offline_artifact_review", "inventory_only"]


@dataclass(frozen=True)
class EngineDefinition:
    engine_id: str
    display_name: str
    domain: str
    accepted_artifacts: tuple[str, ...]
    execution_mode: ExecutionMode
    capabilities: tuple[str, ...]
    exclusions: tuple[str, ...]
    live_execution_enabled: bool = False


ENGINES: tuple[EngineDefinition, ...] = (
    EngineDefinition(
        "web", "Web Assessment Engine", "web_application",
        ("http_security_headers_report", "web_server_config", "proxy_config"),
        "offline_artifact_review",
        ("review supplied security-header reports", "review supplied server and proxy configuration"),
        ("no URL fetching", "no crawling", "no HTTP requests", "no exploitation"),
    ),
    EngineDefinition(
        "api", "API Assessment Engine", "api",
        ("openapi_json", "openapi_yaml_text", "graphql_schema_text"),
        "offline_artifact_review",
        ("validate supplied API schema structure", "review documented authentication and transport declarations"),
        ("no endpoint calls", "no fuzzing", "no authentication bypass testing"),
    ),
    EngineDefinition(
        "network", "Network Assessment Engine", "network",
        ("network_diagram_text", "firewall_rule_export", "service_inventory"),
        "offline_artifact_review",
        ("review supplied network diagrams and firewall rule exports", "normalize supplied service inventory"),
        ("no host discovery", "no port scanning", "no packet transmission"),
    ),
    EngineDefinition(
        "cloud", "Cloud Assessment Engine", "cloud",
        ("cloud_posture_export", "iam_policy_json", "cloud_config_json"),
        "offline_artifact_review",
        ("review supplied cloud configuration and IAM policy documents"),
        ("no cloud account connection", "no cloud API calls", "no permission changes"),
    ),
    EngineDefinition(
        "source", "Source Code Analysis Engine", "source_code",
        ("source_text", "source_archive_manifest", "sarif"),
        "offline_artifact_review",
        ("review supplied source text with bounded static heuristics", "normalize supplied SARIF"),
        ("no code execution", "no repository cloning", "no build scripts"),
    ),
    EngineDefinition(
        "dependency", "Dependency Analysis Engine", "dependencies",
        ("package_lock_json", "requirements_text", "sbom_cyclonedx_json", "sbom_spdx_json"),
        "inventory_only",
        ("parse supplied dependency manifests", "normalize package inventory and declared versions"),
        ("no package installation", "no registry requests", "no vulnerability-feed claims without a configured dataset"),
    ),
    EngineDefinition(
        "container", "Container Assessment Engine", "container",
        ("dockerfile_text", "container_config_json", "image_sbom_json"),
        "offline_artifact_review",
        ("review supplied Dockerfile and container configuration", "normalize supplied image SBOM"),
        ("no image pulls", "no container execution", "no daemon access"),
    ),
    EngineDefinition(
        "infrastructure", "Infrastructure Assessment Engine", "infrastructure_as_code",
        ("terraform_text", "terraform_plan_json", "kubernetes_manifest_text"),
        "offline_artifact_review",
        ("review supplied infrastructure configuration and plan documents"),
        ("no infrastructure deployment", "no cloud changes", "no remote state access"),
    ),
)


def list_engines() -> list[dict[str, object]]:
    """Return JSON-compatible immutable engine metadata."""
    return [asdict(engine) for engine in ENGINES]


def get_engine(engine_id: str) -> EngineDefinition:
    for engine in ENGINES:
        if engine.engine_id == engine_id:
            return engine
    raise KeyError(engine_id)


def validate_artifact(engine_id: str, artifact_type: str, content: str) -> None:
    """Validate an explicitly supplied artifact without opening or executing it."""
    engine = get_engine(engine_id)
    if artifact_type not in engine.accepted_artifacts:
        raise ValueError("Artifact type is not accepted by this assessment engine")
    if not isinstance(content, str):
        raise ValueError("Artifact content must be supplied as text")
    if len(content.encode("utf-8")) > 256 * 1024:
        raise ValueError("Artifact exceeds the 256 KiB intake limit")
