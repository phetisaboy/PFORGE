"""DNS TXT challenge verification adapter.

No DNS observation backend is configured in this branch. Typed values are
requests only and cannot mark an asset verified.
"""
from . import VerificationResult

def verify(context: dict) -> VerificationResult:
    return VerificationResult(False, "NOT_SUPPORTED")
