"""Connected GitHub identity verification adapter.

A connected GitHub identity integration is not configured in this branch.
"""
from . import VerificationResult

def verify(context: dict) -> VerificationResult:
    return VerificationResult(False, "NOT_SUPPORTED")
