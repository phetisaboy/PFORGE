"""Small, dependency-free HMAC primitives for PFORGE's FastAPI job boundary.

The FastAPI job service uses these helpers to verify signed dispatch requests.
Callers must still authorize the referenced job against the authoritative
Supabase record after signature verification.
"""
from __future__ import annotations

import hashlib
import hmac
import re
import sqlite3
import time
from pathlib import Path
from collections.abc import Mapping

_HEX_SHA256 = re.compile(r"^[0-9a-f]{64}$")
_KEY_ID = re.compile(r"^[A-Za-z0-9._-]{1,64}$")
_REQUEST_ID = re.compile(r"^[A-Za-z0-9._:-]{16,128}$")
_METHOD = re.compile(r"^[A-Z]{1,16}$")


class AuthenticationError(ValueError):
    """Raised when a signed service request is invalid."""


class ReplayError(AuthenticationError):
    """Raised when a request identifier has already been accepted."""


def _validate_fields(
    key_id: str, method: str, path: str, timestamp: int,
    request_id: str, content_type: str, body: bytes,
) -> None:
    if not _KEY_ID.fullmatch(key_id):
        raise AuthenticationError("Invalid key identifier")
    if not isinstance(method, str) or not _METHOD.fullmatch(method):
        raise AuthenticationError("Invalid HTTP method")
    if (
        not path.startswith("/")
        or "?" in path
        or "#" in path
        or "\\" in path
        or any(ord(char) < 33 or ord(char) > 126 for char in path)
    ):
        raise AuthenticationError("Path must be a visible-ASCII origin-form path without query or fragment")
    if not isinstance(timestamp, int) or isinstance(timestamp, bool) or timestamp < 0:
        raise AuthenticationError("Invalid timestamp")
    if not _REQUEST_ID.fullmatch(request_id):
        raise AuthenticationError("Invalid request identifier")
    if not content_type or any(ord(char) < 32 or ord(char) > 126 for char in content_type):
        raise AuthenticationError("Invalid content type")
    if not isinstance(body, bytes):
        raise AuthenticationError("Body must be raw bytes")


def _canonical(
    key_id: str, method: str, path: str, timestamp: int,
    request_id: str, content_type: str, body: bytes,
) -> bytes:
    _validate_fields(key_id, method, path, timestamp, request_id, content_type, body)
    fields = (
        "PFORGE-SERVICE-V1", key_id, method, path, str(timestamp),
        request_id, content_type, hashlib.sha256(body).hexdigest(),
    )
    return "\n".join(fields).encode("utf-8")


def sign_request(
    secret: bytes, *, key_id: str, method: str, path: str, timestamp: int,
    request_id: str, content_type: str, body: bytes,
) -> str:
    """Return a lowercase SHA-256 HMAC hex digest for exact request bytes."""
    if not isinstance(secret, bytes) or len(secret) < 32:
        raise AuthenticationError("HMAC secret must contain at least 32 bytes")
    message = _canonical(key_id, method, path, timestamp, request_id, content_type, body)
    return hmac.new(secret, message, hashlib.sha256).hexdigest()


class ReplayStore:
    """Durable uniqueness store; use a shared database for multi-instance services."""

    def __init__(self, database_path: str | Path) -> None:
        self.database_path = str(database_path)
        if self.database_path == ":memory:":
            raise ValueError("ReplayStore requires a file-backed database")
        Path(self.database_path).parent.mkdir(parents=True, exist_ok=True)
        with self._connect() as connection:
            connection.execute("""
                CREATE TABLE IF NOT EXISTS accepted_service_requests (
                    key_id TEXT NOT NULL,
                    request_id TEXT NOT NULL,
                    accepted_at INTEGER NOT NULL,
                    PRIMARY KEY (key_id, request_id)
                )
            """)

    def _connect(self) -> sqlite3.Connection:
        connection = sqlite3.connect(self.database_path, timeout=10)
        connection.execute("PRAGMA busy_timeout = 10000")
        return connection

    def claim(self, key_id: str, request_id: str, accepted_at: int) -> None:
        try:
            with self._connect() as connection:
                connection.execute(
                    "INSERT INTO accepted_service_requests(key_id, request_id, accepted_at) VALUES (?, ?, ?)",
                    (key_id, request_id, accepted_at),
                )
        except sqlite3.IntegrityError as exc:
            raise ReplayError("Request identifier has already been accepted") from exc


def verify_request(
    secret: bytes, *, key_id: str, method: str, path: str, timestamp: int,
    request_id: str, content_type: str, body: bytes, signature: str,
    replay_store: ReplayStore, now: int | None = None, max_age_seconds: int = 300,
) -> None:
    """Verify signature and freshness, then atomically claim the request ID."""
    _validate_fields(key_id, method, path, timestamp, request_id, content_type, body)
    current_time = int(time.time()) if now is None else now
    if not isinstance(current_time, int) or isinstance(current_time, bool) or current_time < 0:
        raise AuthenticationError("Invalid verification time")
    if not isinstance(max_age_seconds, int) or isinstance(max_age_seconds, bool) or max_age_seconds < 1 or max_age_seconds > 900:
        raise AuthenticationError("Timestamp window must be between 1 and 900 seconds")
    if abs(current_time - timestamp) > max_age_seconds:
        raise AuthenticationError("Request timestamp is outside the accepted window")
    expected = sign_request(
        secret, key_id=key_id, method=method, path=path, timestamp=timestamp,
        request_id=request_id, content_type=content_type, body=body,
    )
    if not isinstance(signature, str) or not _HEX_SHA256.fullmatch(signature):
        raise AuthenticationError("Malformed request signature")
    if not hmac.compare_digest(expected, signature):
        raise AuthenticationError("Request signature does not match")
    replay_store.claim(key_id, request_id, current_time)



def verify_keyring_request(
    keyring: Mapping[str, bytes], *, key_id: str, method: str, path: str,
    timestamp: int, request_id: str, content_type: str, body: bytes,
    signature: str, replay_store: ReplayStore, now: int | None = None,
    max_age_seconds: int = 300,
) -> None:
    """Verify using an explicitly configured key ID, supporting bounded key rotation.

    The caller owns key provisioning and retirement policy. Unknown IDs fail closed.
    """
    if not isinstance(keyring, Mapping):
        raise AuthenticationError("Invalid service keyring")
    secret = keyring.get(key_id)
    if secret is None:
        raise AuthenticationError("Unknown service key identifier")
    verify_request(
        secret, key_id=key_id, method=method, path=path, timestamp=timestamp,
        request_id=request_id, content_type=content_type, body=body,
        signature=signature, replay_store=replay_store, now=now,
        max_age_seconds=max_age_seconds,
    )
