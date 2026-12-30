"""SSH host-key challenge verification adapter.

This offline branch performs no socket operations. A fingerprint supplied by
a member is continuity metadata, not proof of control.
"""
from . import VerificationResult

def verify(context: dict) -> VerificationResult:
    return VerificationResult(False, "NOT_SUPPORTED")
