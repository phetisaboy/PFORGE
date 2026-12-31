"""Deterministic offline executor for validating the authorized lab pipeline.

This module accepts only a server-produced validated_scope record. It has no
network, socket, subprocess, or target-interaction code by design.
"""
from __future__ import annotations

from typing import Any


def execute_lab_stub(job_type: str, input_data: dict[str, Any]) -> dict[str, Any]:
    """Return a fixed result without constructing or sending any request."""
    if not isinstance(input_data, dict):
        raise ValueError("input_data must be an object")
    scope = input_data.get("validated_scope")
    if not isinstance(scope, dict):
        raise ValueError("validated_scope is required")
    asset_id = scope.get("asset_id")
    host = scope.get("host")
    ports = scope.get("allowed_ports")
    if not isinstance(asset_id, str) or not isinstance(host, str):
        raise ValueError("validated_scope is malformed")
    if not isinstance(ports, list):
        raise ValueError("validated_scope allowed_ports must be an array")
    return {
        "module": "offline_lab_stub",
        "job_type": job_type,
        "status": "completed",
        "asset_id": asset_id,
        "host": host,
        "allowed_ports": ports,
        "requests_made": 0,
        "result": "fixed_offline_fixture",
    }
