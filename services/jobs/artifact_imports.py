"""Bounded importers for caller-supplied inventory and certificate evidence.

These parsers never contact assets, resolve hosts, or run scanners. They only
normalize exports captured by an authorized operator in the source platform.
"""
from __future__ import annotations

import json
from datetime import datetime, timezone
import xml.etree.ElementTree as ET
from typing import Any

MAX_INPUT_BYTES = 256 * 1024
MAX_RECORDS = 5000


class ArtifactImportError(ValueError):
    pass


def _bounded_text(value: Any, field: str) -> str:
    if not isinstance(value, str):
        raise ArtifactImportError(f"{field} must be text")
    if len(value.encode("utf-8")) > MAX_INPUT_BYTES:
        raise ArtifactImportError(f"{field} exceeds the 256 KiB import limit")
    return value


def import_nmap_xml(source: str) -> dict[str, Any]:
    """Normalize an existing Nmap XML export; does not perform Nmap activity."""
    source = _bounded_text(source, "nmap_xml")
    try:
        root = ET.fromstring(source)
    except ET.ParseError as exc:
        raise ArtifactImportError("Nmap XML export is malformed") from exc
    if root.tag != "nmaprun":
        raise ArtifactImportError("Expected an Nmap XML nmaprun document")
    services: list[dict[str, Any]] = []
    hosts: list[dict[str, Any]] = []
    for host in root.findall("host")[:MAX_RECORDS]:
        addresses = [
            node.attrib.get("addr", "") for node in host.findall("address")
            if node.attrib.get("addr")
        ]
        hosts.append({"addresses": addresses, "status": (host.find("status").attrib.get("state") if host.find("status") is not None else "unknown")})
        for port in host.findall("./ports/port"):
            state = port.find("state")
            if state is None or state.attrib.get("state") != "open":
                continue
            service = port.find("service")
            services.append({
                "host": addresses[0] if addresses else None,
                "protocol": port.attrib.get("protocol", ""),
                "port": int(port.attrib.get("portid", "0")),
                "name": service.attrib.get("name", "") if service is not None else "",
                "product": service.attrib.get("product", "") if service is not None else "",
                "version": service.attrib.get("version", "") if service is not None else "",
                "public": False,
                "source": "imported_nmap_xml",
            })
            if len(services) >= MAX_RECORDS:
                break
        if len(services) >= MAX_RECORDS:
            break
    return {
        "format": "nmap_xml_inventory",
        "hosts": hosts,
        "services": services,
        "host_count": len(hosts),
        "service_count": len(services),
        "validated": False,
        "limitations": [
            "Imported scan output is historical caller-supplied inventory, not a new scan.",
            "Public exposure is not inferred from address strings; correlate with authoritative network controls.",
            "Service banners and versions are unverified and may be inaccurate.",
        ],
    }


def import_cloud_inventory(provider: str, source: Any) -> dict[str, Any]:
    """Normalize common AWS Config, Azure Resource Graph, or GCP CAI exports."""
    if isinstance(source, str):
        raw = _bounded_text(source, "cloud_inventory")
        try:
            source = json.loads(raw)
        except json.JSONDecodeError as exc:
            raise ArtifactImportError("Cloud inventory export must be valid JSON") from exc
    if not isinstance(source, dict):
        raise ArtifactImportError("Cloud inventory export must be a JSON object")

    provider = provider.lower()
    records: Any
    if provider == "aws":
        records = source.get("configurationItems", source.get("ConfigurationItems", []))
    elif provider == "azure":
        records = source.get("data", source.get("value", []))
    elif provider == "gcp":
        records = source.get("assets", [])
    else:
        raise ArtifactImportError("provider must be aws, azure, or gcp")
    if not isinstance(records, list) or len(records) > MAX_RECORDS:
        raise ArtifactImportError("Cloud inventory must contain at most 5000 records")

    normalized = []
    for item in records:
        if not isinstance(item, dict):
            continue
        if provider == "aws":
            normalized.append({
                "provider": "aws",
                "resource_type": item.get("resourceType") or item.get("resource_type"),
                "resource_id": item.get("resourceId") or item.get("resource_id"),
                "region": item.get("awsRegion") or item.get("region"),
                "account_id": item.get("awsAccountId"),
                "configuration": item.get("configuration"),
            })
        elif provider == "azure":
            normalized.append({
                "provider": "azure",
                "resource_type": item.get("type"),
                "resource_id": item.get("id"),
                "name": item.get("name"),
                "location": item.get("location"),
                "subscription_id": item.get("subscriptionId"),
            })
        else:
            normalized.append({
                "provider": "gcp",
                "resource_type": item.get("assetType"),
                "resource_id": item.get("name"),
                "project": item.get("project"),
                "ancestors": item.get("ancestors", [])[:20] if isinstance(item.get("ancestors", []), list) else [],
            })
    return {
        "format": f"{provider}_cloud_asset_inventory",
        "provider": provider,
        "resources": normalized,
        "resource_count": len(normalized),
        "validated": False,
        "limitations": [
            "Inventory export was supplied by the caller; no cloud account was contacted.",
            "This importer does not evaluate provider-specific IAM, network, encryption, or public-access controls.",
            "Confirm export completeness, account identity, and collection timestamp in the source platform.",
        ],
    }


def review_certificate_metadata(metadata: Any) -> dict[str, Any]:
    """Review caller-supplied TLS certificate metadata; no TLS handshake occurs."""
    if not isinstance(metadata, dict):
        raise ArtifactImportError("certificate_metadata must be an object")
    findings: list[dict[str, Any]] = []
    not_after = metadata.get("not_after")
    if not_after is not None:
        if not isinstance(not_after, str):
            raise ArtifactImportError("certificate not_after must be an ISO-8601 string")
        try:
            expiry = datetime.fromisoformat(not_after.replace("Z", "+00:00"))
            if expiry.tzinfo is None:
                expiry = expiry.replace(tzinfo=timezone.utc)
        except ValueError as exc:
            raise ArtifactImportError("certificate not_after must be valid ISO-8601") from exc
        now = datetime.now(timezone.utc)
        if expiry <= now:
            findings.append({
                "rule_id": "web_certificate_expired", "severity": "high",
                "message": "Supplied certificate metadata indicates that the certificate has expired.",
                "confidence": "metadata_review", "validated": False,
                "provenance": "user_supplied_certificate_metadata",
            })
        elif (expiry - now).days <= 30:
            findings.append({
                "rule_id": "web_certificate_expiring_soon", "severity": "review",
                "message": "Supplied certificate metadata indicates expiry within 30 days.",
                "confidence": "metadata_review", "validated": False,
                "provenance": "user_supplied_certificate_metadata",
            })
    sans = metadata.get("subject_alt_names")
    if sans is not None and (not isinstance(sans, list) or len(sans) > 500):
        raise ArtifactImportError("subject_alt_names must be an array of at most 500 entries")
    if sans == []:
        findings.append({
            "rule_id": "web_certificate_no_san", "severity": "review",
            "message": "Supplied certificate metadata contains no Subject Alternative Names.",
            "confidence": "metadata_review", "validated": False,
            "provenance": "user_supplied_certificate_metadata",
        })
    algorithm = metadata.get("signature_algorithm")
    if isinstance(algorithm, str) and any(token in algorithm.lower() for token in ("md5", "sha1")):
        findings.append({
            "rule_id": "web_certificate_weak_signature_algorithm", "severity": "review",
            "message": "Supplied certificate metadata names a legacy signature algorithm.",
            "confidence": "metadata_review", "validated": False,
            "provenance": "user_supplied_certificate_metadata",
        })
    return {
        "format": "certificate_metadata",
        "findings": findings,
        "finding_count": len(findings),
        "validated": False,
        "limitations": [
            "Metadata was supplied by the caller; PFORGE did not retrieve or cryptographically validate the certificate.",
            "Hostname matching, chain building, revocation, and live TLS negotiation are not performed.",
        ],
    }
