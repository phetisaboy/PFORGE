import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import services.jobs.service_auth as service_auth

from services.jobs.service_auth import (
    AuthenticationError, ReplayError, ReplayStore, sign_request, verify_keyring_request, verify_request,
)

SECRET = b"test-only-secret-material-at-least-32-bytes"
BASE = {
    "key_id": "local-test-v1",
    "method": "POST",
    "path": "/internal/jobs/claim",
    "timestamp": 1_800_000_000,
    "request_id": "request-id-00000001",
    "content_type": "application/json",
    "body": b'{"job_id":"00000000-0000-4000-8000-000000000001"}',
}


class ServiceAuthTests(unittest.TestCase):
    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()
        self.store = ReplayStore(Path(self.temp_dir.name) / "replay.sqlite3")
        self.signature = sign_request(SECRET, **BASE)

    def tearDown(self):
        self.temp_dir.cleanup()

    def verify(self, **changes):
        values = {**BASE, **changes}
        signature = changes.pop("signature", self.signature)
        values.pop("signature", None)
        verify_request(
            SECRET, **values, signature=signature,
            replay_store=self.store, now=BASE["timestamp"],
        )

    def test_module_docstring_matches_fastapi_integration(self):
        self.assertIn("FastAPI job service", service_auth.__doc__)
        self.assertNotIn("not wired to FastAPI", service_auth.__doc__)

    def test_valid_signature_is_accepted_once(self):
        self.verify()
        with self.assertRaises(ReplayError):
            self.verify()

    def test_signature_binds_method_path_timestamp_id_content_type_and_body(self):
        for field, value in (
            ("method", "PUT"), ("path", "/internal/other"),
            ("timestamp", BASE["timestamp"] + 1),
            ("request_id", "request-id-00000002"),
            ("content_type", "application/octet-stream"),
            ("body", b'{"job_id":"different"}'),
        ):
            with self.subTest(field=field):
                store = ReplayStore(Path(self.temp_dir.name) / f"{field}.sqlite3")
                with self.assertRaises(AuthenticationError):
                    verify_request(
                        SECRET, **{**BASE, field: value}, signature=self.signature,
                        replay_store=store, now=BASE["timestamp"],
                    )

    def test_expired_request_is_rejected(self):
        with self.assertRaisesRegex(AuthenticationError, "timestamp"):
            verify_request(
                SECRET, **BASE, signature=self.signature, replay_store=self.store,
                now=BASE["timestamp"] + 301,
            )

    def test_malformed_signature_is_rejected(self):
        with self.assertRaisesRegex(AuthenticationError, "Malformed"):
            self.verify(signature="not-a-signature")

    def test_short_secret_is_rejected(self):
        with self.assertRaises(AuthenticationError):
            sign_request(b"short", **BASE)

    def test_invalid_path_and_request_id_are_rejected(self):
        for field, value in (("path", "/jobs?admin=true"), ("request_id", "tiny")):
            with self.subTest(field=field):
                with self.assertRaises(AuthenticationError):
                    sign_request(SECRET, **{**BASE, field: value})

    def test_path_cannot_inject_canonical_fields(self):
        for path in ("/jobs\nattacker-field", "/jobs\r\nheader: value", "/jobs with-space", "/jobs\\path"):
            with self.subTest(path=path):
                with self.assertRaises(AuthenticationError):
                    sign_request(SECRET, **{**BASE, "path": path})

    def test_http_method_must_be_uppercase_ascii_token(self):
        for method in ("post", "POSTÉ", "GET/ADMIN", ""):
            with self.subTest(method=method):
                with self.assertRaises(AuthenticationError):
                    sign_request(SECRET, **{**BASE, "method": method})

    def test_boolean_timestamp_is_rejected(self):
        with self.assertRaises(AuthenticationError):
            sign_request(SECRET, **{**BASE, "timestamp": True})

    def test_verify_rejects_non_integer_timestamp_without_type_error(self):
        with self.assertRaises(AuthenticationError):
            verify_request(
                SECRET, **{**BASE, "timestamp": "not-an-integer"},
                signature=self.signature, replay_store=self.store,
                now=BASE["timestamp"],
            )

    def test_content_type_rejects_control_characters(self):
        for content_type in ("application/json\t", "application/json\x00"):
            with self.subTest(content_type=content_type):
                with self.assertRaises(AuthenticationError):
                    sign_request(SECRET, **{**BASE, "content_type": content_type})

    def test_memory_replay_store_is_rejected(self):
        with self.assertRaises(ValueError):
            ReplayStore(":memory:")

    def test_keyring_accepts_configured_rotation_key(self):
        old_secret = b"previous-test-secret-material-at-least-32-bytes"
        old_request = {**BASE, "key_id": "previous-v1", "request_id": "request-id-00000002"}
        old_signature = sign_request(old_secret, **old_request)
        verify_keyring_request(
            {"local-test-v1": SECRET, "previous-v1": old_secret},
            **old_request, signature=old_signature, replay_store=self.store,
            now=BASE["timestamp"],
        )

    def test_keyring_rejects_unknown_key_id(self):
        with self.assertRaisesRegex(AuthenticationError, "Unknown"):
            verify_keyring_request(
                {"local-test-v1": SECRET}, **{**BASE, "key_id": "retired-v0"},
                signature=self.signature, replay_store=self.store,
                now=BASE["timestamp"],
            )

    def test_concurrent_replay_claims_allow_exactly_one_request(self):
        shared_store = ReplayStore(Path(self.temp_dir.name) / "concurrent.sqlite3")

        def claim():
            try:
                verify_request(
                    SECRET, **BASE, signature=self.signature,
                    replay_store=shared_store, now=BASE["timestamp"],
                )
                return "accepted"
            except ReplayError:
                return "replay"

        with ThreadPoolExecutor(max_workers=8) as executor:
            outcomes = list(executor.map(lambda _: claim(), range(8)))
        self.assertEqual(outcomes.count("accepted"), 1)
        self.assertEqual(outcomes.count("replay"), 7)

    def test_replay_claim_survives_store_reopen(self):
        self.verify()
        reopened = ReplayStore(Path(self.temp_dir.name) / "replay.sqlite3")
        with self.assertRaises(ReplayError):
            verify_request(
                SECRET, **BASE, signature=self.signature,
                replay_store=reopened, now=BASE["timestamp"],
            )


if __name__ == "__main__":
    unittest.main()
