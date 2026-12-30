import unittest
from datetime import datetime, timezone

from services.jobs.scope_policy import ScopeRefusal, build_validated_scope

NOW = datetime(2026, 12, 30, 12, 0, tzinfo=timezone.utc)

class ScopePolicyTests(unittest.TestCase):
    def test_lab_scope_uses_only_database_identifier_and_preserves_limits(self):
        asset = {
            "id": "asset-lab-1", "asset_type": "lab",
            "identifier": "127.0.0.1", "allowed_ports": [],
        }
        scope = build_validated_scope(
            asset=asset, authorization=None,
            request_scope={
                "asset_id": "asset-lab-1",
                "window": {"starts_at": "2026-12-30T11:00:00Z", "ends_at": "2026-12-30T13:00:00Z"},
                "max_requests": 999, "requests_per_second": 99,
                "host": "203.0.113.9", "allowed_ports": [1, 2],
                "asset_type": "domain", "authorization": {"verified_at": "forged"},
            },
            now=NOW, max_requests_cap=100, requests_per_second_cap=5,
        )
        self.assertEqual(scope.host, "127.0.0.1")
        self.assertEqual(scope.allowed_ports, ())
        self.assertEqual(scope.max_requests, 100)
        self.assertEqual(scope.requests_per_second, 5)

    def test_lab_cannot_register_public_or_arbitrary_hostnames(self):
        for host in ("203.0.113.10", "example.com", "localhost"):
            with self.subTest(host=host), self.assertRaises(ScopeRefusal) as caught:
                build_validated_scope(
                    asset={"id": "asset-lab-1", "asset_type": "lab", "identifier": host, "allowed_ports": []},
                    authorization=None, request_scope={"asset_id": "asset-lab-1"},
                    now=NOW, max_requests_cap=100, requests_per_second_cap=5,
                )
            self.assertEqual(caught.exception.code, "OUT_OF_SCOPE_ASSET_TYPE")

    def test_max_requests_must_be_a_positive_integer(self):
        for value in (0.5, 1.5, True):
            with self.subTest(value=value), self.assertRaises(ScopeRefusal) as caught:
                build_validated_scope(
                    asset={"id": "asset-lab-1", "asset_type": "lab", "identifier": "127.0.0.1", "allowed_ports": []},
                    authorization=None, request_scope={"asset_id": "asset-lab-1", "max_requests": value},
                    now=NOW, max_requests_cap=100, requests_per_second_cap=5,
                )
            self.assertEqual(caught.exception.code, "THROTTLE_INVALID")

    def test_non_lab_requires_server_verified_authorization(self):
        with self.assertRaises(ScopeRefusal) as caught:
            build_validated_scope(
                asset={"id": "asset-2", "asset_type": "domain", "identifier": "example.com", "allowed_ports": []},
                authorization={"asset_id": "asset-2", "method": "dns_txt", "verified_at": None, "expires_at": "2027-01-01T00:00:00Z"},
                request_scope={"asset_id": "asset-2"}, now=NOW,
                max_requests_cap=100, requests_per_second_cap=5,
            )
        self.assertEqual(caught.exception.code, "AUTHORIZATION_UNVERIFIED")

    def test_expired_window_refused(self):
        with self.assertRaises(ScopeRefusal) as caught:
            build_validated_scope(
                asset={"id": "asset-lab-1", "asset_type": "lab", "identifier": "127.0.0.1", "allowed_ports": []},
                authorization=None,
                request_scope={"asset_id": "asset-lab-1", "window": {"ends_at": "2026-12-30T11:59:00Z"}},
                now=NOW, max_requests_cap=100, requests_per_second_cap=5,
            )
        self.assertEqual(caught.exception.code, "WINDOW_CLOSED")

if __name__ == "__main__":
    unittest.main()
