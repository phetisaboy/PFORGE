"""Pure, offline validation for the server-resolved job scope.

This module never performs DNS, socket, HTTP, SSH, or other network activity.
The caller must load asset and authorization rows by asset_id before calling it.
"""
from __future__ import annotations

import ipaddress
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Any

@dataclass(frozen=True)
class ScopeRefusal(ValueError):
    code: str

    def __str__(self) -> str:
        return self.code

@dataclass(frozen=True)
class ValidatedScope:
    asset_id: str
    asset_type: str
    host: str
    allowed_ports: tuple[int, ...]
    starts_at: str | None
    ends_at: str | None
    max_requests: int
    requests_per_second: float

def _instant(value: Any) -> datetime:
    if not isinstance(value, str):
        raise ScopeRefusal("WINDOW_INVALID")
    try:
        parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError as exc:
        raise ScopeRefusal("WINDOW_INVALID") from exc
    if parsed.tzinfo is None:
        raise ScopeRefusal("WINDOW_INVALID")
    return parsed.astimezone(timezone.utc)

def build_validated_scope(
    *, asset: dict[str, Any], authorization: dict[str, Any] | None,
    request_scope: dict[str, Any], now: datetime,
    max_requests_cap: int, requests_per_second_cap: float,
) -> ValidatedScope:
    """Build scope only from a DB asset row and server-side authorization row.

    request_scope is limited to asset_id, optional window, and tighter limits.
    Host, type, ports, and authorization facts are never accepted from it.
    """
    if not isinstance(asset, dict) or not isinstance(request_scope, dict):
        raise ScopeRefusal("OUT_OF_SCOPE_ASSET_TYPE")
    if request_scope.get("asset_id") != asset.get("id"):
        raise ScopeRefusal("OUT_OF_SCOPE_ASSET_TYPE")
    asset_type = asset.get("asset_type")
    host = asset.get("identifier")
    if asset_type not in {"domain", "network_host", "repository", "cloud_account", "lab"}:
        raise ScopeRefusal("OUT_OF_SCOPE_ASSET_TYPE")
    if not isinstance(host, str) or not host or len(host) > 2048:
        raise ScopeRefusal("OUT_OF_SCOPE_ASSET_TYPE")

    if asset_type == "lab":
        try:
            address = ipaddress.ip_address(host)
        except ValueError as exc:
            raise ScopeRefusal("OUT_OF_SCOPE_ASSET_TYPE") from exc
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
            raise ScopeRefusal("OUT_OF_SCOPE_ASSET_TYPE")
    elif asset_type == "network_host":
        try:
            address = ipaddress.ip_address(host)
        except ValueError as exc:
            raise ScopeRefusal("OUT_OF_SCOPE_ASSET_TYPE") from exc
        if not address.is_global:
            raise ScopeRefusal("OUT_OF_SCOPE_ASSET_TYPE")
    elif asset_type == "domain":
        try:
            ipaddress.ip_address(host)
        except ValueError:
            labels = host.rstrip(".").split(".")
            if len(labels) < 2 or any(
                not label or len(label) > 63
                or not label[0].isalnum() or not label[-1].isalnum()
                or any(not (char.isalnum() or char == "-") for char in label)
                for label in labels
            ):
                raise ScopeRefusal("OUT_OF_SCOPE_ASSET_TYPE")
        else:
            raise ScopeRefusal("OUT_OF_SCOPE_ASSET_TYPE")
    else:
        try:
            address = ipaddress.ip_address(host)
        except ValueError:
            address = None
        if address is not None and not address.is_global:
            raise ScopeRefusal("OUT_OF_SCOPE_ASSET_TYPE")

    ports_raw = asset.get("allowed_ports") or []
    if not isinstance(ports_raw, list) or any(
        not isinstance(port, int) or isinstance(port, bool) or not 1 <= port <= 65535
        for port in ports_raw
    ):
        raise ScopeRefusal("PORT_NOT_ALLOWED")
    if asset_type != "network_host" and ports_raw:
        raise ScopeRefusal("PORT_NOT_ALLOWED")
    ports = tuple(sorted(set(ports_raw)))

    if asset_type != "lab":
        if not isinstance(authorization, dict):
            raise ScopeRefusal("AUTHORIZATION_REQUIRED")
        if authorization.get("asset_id") != asset.get("id"):
            raise ScopeRefusal("AUTHORIZATION_ASSET_MISMATCH")
        if asset.get("workspace_id") is not None and authorization.get("workspace_id") != asset.get("workspace_id"):
            raise ScopeRefusal("AUTHORIZATION_ASSET_MISMATCH")
        if authorization.get("revoked_at") is not None:
            raise ScopeRefusal("AUTHORIZATION_REVOKED")
        if authorization.get("method") == "signed_letter" or authorization.get("authorized_by_letter") is True:
            raise ScopeRefusal("AUTHORIZATION_REQUIRES_MANUAL_REVIEW")
        if authorization.get("method") not in {
            "dns_txt", "http_token", "ssh_host_key", "cloud_role", "github_identity"
        }:
            raise ScopeRefusal("AUTHORIZATION_UNVERIFIED")
        verified_at = authorization.get("verified_at")
        if not isinstance(verified_at, str) or not verified_at or not authorization.get("verified_by"):
            raise ScopeRefusal("AUTHORIZATION_UNVERIFIED")
        if _instant(verified_at) > now.astimezone(timezone.utc):
            raise ScopeRefusal("AUTHORIZATION_UNVERIFIED")
        if authorization.get("expires_at") is None:
            raise ScopeRefusal("AUTHORIZATION_EXPIRED")
        if _instant(authorization["expires_at"]) <= now.astimezone(timezone.utc):
            raise ScopeRefusal("AUTHORIZATION_EXPIRED")

    window = request_scope.get("window")
    if window is not None and not isinstance(window, dict):
        raise ScopeRefusal("WINDOW_INVALID")
    starts_at = window.get("starts_at") if window else None
    ends_at = window.get("ends_at") if window else None
    if starts_at is not None and _instant(starts_at) > now.astimezone(timezone.utc):
        raise ScopeRefusal("WINDOW_NOT_OPEN")
    if ends_at is not None and _instant(ends_at) <= now.astimezone(timezone.utc):
        raise ScopeRefusal("WINDOW_CLOSED")
    if starts_at is not None and ends_at is not None and _instant(starts_at) >= _instant(ends_at):
        raise ScopeRefusal("WINDOW_INVALID")

    def bounded(name: str, cap: int | float) -> int | float:
        supplied = request_scope.get(name)
        if supplied is None:
            return cap
        if isinstance(supplied, bool) or not isinstance(supplied, (int, float)) or supplied <= 0:
            raise ScopeRefusal("THROTTLE_INVALID")
        if name == "max_requests" and (not isinstance(supplied, int) or isinstance(supplied, bool)):
            raise ScopeRefusal("THROTTLE_INVALID")
        return min(supplied, cap)

    max_requests = int(bounded("max_requests", max_requests_cap))
    requests_per_second = float(bounded("requests_per_second", requests_per_second_cap))
    return ValidatedScope(
        asset_id=str(asset["id"]), asset_type=asset_type, host=host,
        allowed_ports=ports, starts_at=starts_at, ends_at=ends_at,
        max_requests=max_requests, requests_per_second=requests_per_second,
    )
