"""PFORGE target registration and authorization-scope primitives.

This module performs local parsing and policy checks only. It never resolves DNS,
connects to targets, probes services, or claims to independently verify ownership.
"""
from __future__ import annotations

import ipaddress
import re
from datetime import datetime, timezone
from dataclasses import asdict, dataclass
from typing import Literal
from urllib.parse import urlsplit


AssetType = Literal["web", "api", "network_host", "cloud_resource", "repository", "lab"]
_SCOPE_ID = re.compile(r"^[a-zA-Z0-9][a-zA-Z0-9._:-]{2,127}$")


class ScopeError(ValueError):
    """Raised when a target or scope record is malformed or out of scope."""


@dataclass(frozen=True)
class RegisteredAsset:
    asset_id: str
    workspace_id: str
    engagement_id: str
    asset_type: AssetType
    canonical_target: str
    display_name: str
    registered_by: str


@dataclass(frozen=True)
class AuthorizationRecord:
    authorization_id: str
    workspace_id: str
    engagement_id: str
    asset_id: str
    authorized_by: str
    approved_by: str
    approval_reference: str
    starts_at: str
    expires_at: str
    status: Literal["approved", "revoked", "expired"]
    allow_subdomains: bool = False
    allowed_ports: tuple[int, ...] = ()
    notes: str = ""


def _nonempty(value: str, label: str, maximum: int = 256) -> str:
    if not isinstance(value, str) or not value.strip() or len(value) > maximum:
        raise ScopeError(f"{label} must be a non-empty string of at most {maximum} characters")
    return value.strip()


def canonicalize_target(asset_type: AssetType, target: str) -> str:
    """Canonicalize a user-supplied identifier without performing network I/O."""
    raw = _nonempty(target, "target", 2048)
    if asset_type in ("web", "api"):
        try:
            parsed = urlsplit(raw)
            port = parsed.port
        except ValueError as exc:
            raise ScopeError("Target URL is malformed") from exc
        if parsed.scheme.lower() != "https" or not parsed.hostname:
            raise ScopeError("Web/API targets must use an explicit HTTPS URL")
        if parsed.username or parsed.password or parsed.query or parsed.fragment:
            raise ScopeError("Target URL cannot contain credentials, query strings, or fragments")
        if parsed.path not in ("", "/"):
            raise ScopeError("Register the origin only; paths are scoped separately")
        host = parsed.hostname.rstrip(".").lower()
        if not host or host == "localhost" or host.endswith(".localhost"):
            raise ScopeError("Localhost is not a registrable assessment target")
        try:
            parsed_address = ipaddress.ip_address(host)
        except ValueError:
            labels = host.split(".")
            if len(labels) < 2 or any(not re.fullmatch(r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?", part) for part in labels):
                raise ScopeError("Target hostname is invalid")
        else:
            if not parsed_address.is_global:
                raise ScopeError("Public web/API targets cannot use private or non-routable IP addresses")
            host = str(parsed_address)
        default_port = 443
        return f"https://{host}" + (f":{port}" if port and port != default_port else "")
    if asset_type == "network_host":
        if "/" in raw:
            raise ScopeError("Register a single IP address, not a network range")
        try:
            address = ipaddress.ip_address(raw)
        except ValueError as exc:
            raise ScopeError("Network host must be a single IPv4 or IPv6 address") from exc
        if not address.is_global:
            raise ScopeError("Public network hosts must use globally routable IP addresses")
        return str(address)
    if asset_type == "lab":
        if "/" in raw:
            raise ScopeError("Lab assets must be a single IP address")
        try:
            address = ipaddress.ip_address(raw)
        except ValueError as exc:
            raise ScopeError("Lab assets must use an explicit private or loopback IP address") from exc
        if address.version == 4:
            allowed = (
                address.is_loopback or address.is_link_local
                or address in ipaddress.ip_network("10.0.0.0/8")
                or address in ipaddress.ip_network("172.16.0.0/12")
                or address in ipaddress.ip_network("192.168.0.0/16")
            )
        else:
            allowed = (
                address.is_loopback or address.is_link_local
                or address in ipaddress.ip_network("fc00::/7")
            )
        if not allowed:
            raise ScopeError("Lab assets must use a private, loopback, or link-local IP address")
        return str(address)
    if asset_type in ("cloud_resource", "repository"):
        if any(ch in raw for ch in ("\n", "\r", "\x00")):
            raise ScopeError("Target identifier contains invalid control characters")
        return raw
    raise ScopeError("Unsupported asset type")


def register_asset(*, asset_id: str, workspace_id: str, engagement_id: str,
                   asset_type: AssetType, target: str, display_name: str,
                   registered_by: str) -> RegisteredAsset:
    for value, label in ((asset_id, "asset_id"), (workspace_id, "workspace_id"),
                         (engagement_id, "engagement_id"), (registered_by, "registered_by")):
        if not _SCOPE_ID.fullmatch(_nonempty(value, label, 128)):
            raise ScopeError(f"{label} has an invalid identifier format")
    return RegisteredAsset(
        asset_id=asset_id, workspace_id=workspace_id, engagement_id=engagement_id,
        asset_type=asset_type, canonical_target=canonicalize_target(asset_type, target),
        display_name=_nonempty(display_name, "display_name", 120),
        registered_by=registered_by,
    )


def validate_authorization(record: AuthorizationRecord, asset: RegisteredAsset,
                           *, now_iso: str) -> None:
    """Check recorded approval metadata and exact asset binding; not proof of ownership."""
    if record.status != "approved":
        raise ScopeError("Authorization is not approved")
    if (record.workspace_id, record.engagement_id, record.asset_id) != (
        asset.workspace_id, asset.engagement_id, asset.asset_id
    ):
        raise ScopeError("Authorization does not bind to this workspace, engagement, and asset")
    if record.authorized_by == record.approved_by:
        raise ScopeError("The requester cannot approve their own target authorization")
    for value, label in ((record.authorization_id, "authorization_id"),
                         (record.authorized_by, "authorized_by"),
                         (record.approved_by, "approved_by"),
                         (record.approval_reference, "approval_reference")):
        _nonempty(value, label, 256)
    _nonempty(record.starts_at, "starts_at", 64)
    _nonempty(record.expires_at, "expires_at", 64)
    _nonempty(now_iso, "now_iso", 64)
    try:
        starts = datetime.fromisoformat(record.starts_at.replace("Z", "+00:00"))
        expires = datetime.fromisoformat(record.expires_at.replace("Z", "+00:00"))
        now = datetime.fromisoformat(now_iso.replace("Z", "+00:00"))
        if any(value.tzinfo is None for value in (starts, expires, now)):
            raise ValueError("timezone required")
        starts, expires, now = (value.astimezone(timezone.utc) for value in (starts, expires, now))
    except ValueError as exc:
        raise ScopeError("Authorization timestamps must be valid timezone-aware ISO-8601 values") from exc
    if not (starts <= now < expires):
        raise ScopeError("Authorization is not currently within its recorded validity window")
    if any(not isinstance(port, int) or isinstance(port, bool) or port < 1 or port > 65535
           for port in record.allowed_ports):
        raise ScopeError("Authorization contains an invalid port")


def target_is_in_scope(asset: RegisteredAsset, candidate: str,
                       authorization: AuthorizationRecord) -> bool:
    """Return whether an exact registered identifier is covered by its approval record."""
    if authorization.status != "approved" or authorization.asset_id != asset.asset_id:
        return False
    try:
        normalized = canonicalize_target(asset.asset_type, candidate)
    except ScopeError:
        return False
    if asset.asset_type in ("web", "api"):
        parsed_candidate = urlsplit(normalized)
        candidate_port = parsed_candidate.port or 443
        if candidate_port not in (authorization.allowed_ports or (443,)):
            return False
    if normalized == asset.canonical_target:
        return True
    if (asset.asset_type in ("web", "api") and authorization.allow_subdomains
            and normalized.startswith("https://")):
        base_parts = urlsplit(asset.canonical_target)
        candidate_parts = urlsplit(normalized)
        return bool(candidate_parts.hostname and base_parts.hostname
                    and candidate_parts.hostname.endswith("." + base_parts.hostname))
    return False


def asset_to_dict(asset: RegisteredAsset) -> dict[str, object]:
    return asdict(asset)
