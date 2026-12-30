"""Server-observed asset verification adapters.

These adapters deliberately fail closed until a real trusted observation
integration is configured. Caller-supplied identifiers are never proof.
"""
from dataclasses import dataclass
from typing import Callable

@dataclass(frozen=True)
class VerificationResult:
    verified: bool
    code: str

def _not_supported(_context: dict) -> VerificationResult:
    return VerificationResult(False, "NOT_SUPPORTED")

from . import dns_txt, http_token, ssh_host_key, cloud_role, github_identity

VERIFIERS: dict[str, Callable[[dict], VerificationResult]] = {
    "dns_txt": dns_txt.verify,
    "http_token": http_token.verify,
    "ssh_host_key": ssh_host_key.verify,
    "cloud_role": cloud_role.verify,
    "github_identity": github_identity.verify,
}

def verify_control_method(method: str, context: dict) -> VerificationResult:
    verifier = VERIFIERS.get(method)
    if verifier is None:
        return VerificationResult(False, "VERIFICATION_METHOD_INVALID")
    return verifier(context)
