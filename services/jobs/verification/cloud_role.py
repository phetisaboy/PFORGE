"""Read-only cloud-role verification adapter.

A connected provider integration is not configured in this branch.
"""
from . import VerificationResult

def verify(context: dict) -> VerificationResult:
    return VerificationResult(False, "NOT_SUPPORTED")
