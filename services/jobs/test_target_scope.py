import unittest

from services.jobs.target_scope import (
    AuthorizationRecord, ScopeError, canonicalize_target, register_asset,
    target_is_in_scope, validate_authorization,
)


class TargetScopeTests(unittest.TestCase):
    def setUp(self):
        self.asset = register_asset(
            asset_id="asset-001", workspace_id="workspace-01",
            engagement_id="engagement-01", asset_type="web",
            target="https://Example.COM/", display_name="Example production",
            registered_by="user-001",
        )
        self.approval = AuthorizationRecord(
            authorization_id="auth-001", workspace_id="workspace-01",
            engagement_id="engagement-01", asset_id="asset-001",
            authorized_by="user-001", approved_by="admin-001",
            approval_reference="ticket-123", starts_at="2026-01-01T00:00:00Z",
            expires_at="2027-01-01T00:00:00Z", status="approved",
            allow_subdomains=True, allowed_ports=(443,),
        )

    def test_canonicalizes_https_origin(self):
        self.assertEqual(self.asset.canonical_target, "https://example.com")

    def test_rejects_http_and_url_paths(self):
        with self.assertRaises(ScopeError):
            canonicalize_target("web", "http://example.com")
        with self.assertRaises(ScopeError):
            canonicalize_target("web", "https://example.com/admin")

    def test_rejects_url_credentials_and_query(self):
        for value in ("https://user:pass@example.com", "https://example.com/?x=1"):
            with self.subTest(value=value), self.assertRaises(ScopeError):
                canonicalize_target("web", value)

    def test_rejects_network_ranges(self):
        with self.assertRaises(ScopeError):
            canonicalize_target("network_host", "192.0.2.0/24")

    def test_requires_separate_approver(self):
        bad = AuthorizationRecord(**{
            **self.approval.__dict__, "approved_by": "user-001"
        })
        with self.assertRaises(ScopeError):
            validate_authorization(bad, self.asset, now_iso="2026-12-24T00:00:00Z")

    def test_validates_approval_binding_and_time(self):
        validate_authorization(self.approval, self.asset, now_iso="2026-12-24T00:00:00Z")
        with self.assertRaises(ScopeError):
            validate_authorization(self.approval, self.asset, now_iso="2027-02-01T00:00:00Z")

    def test_exact_and_approved_subdomain_scope(self):
        self.assertTrue(target_is_in_scope(self.asset, "https://example.com", self.approval))
        self.assertTrue(target_is_in_scope(self.asset, "https://app.example.com", self.approval))
        self.assertFalse(target_is_in_scope(self.asset, "https://evil-example.com", self.approval))
        self.assertFalse(target_is_in_scope(self.asset, "https://other.com", self.approval))

    def test_subdomain_must_use_approved_port(self):
        self.assertFalse(target_is_in_scope(self.asset, "https://app.example.com:8443", self.approval))

    def test_lab_assets_accept_only_explicit_private_ip_literals(self):
        lab = register_asset(
            asset_id="asset-lab-001", workspace_id="workspace-01",
            engagement_id="engagement-01", asset_type="lab",
            target="127.0.0.1", display_name="Local Juice Shop",
            registered_by="user-001",
        )
        self.assertEqual(lab.canonical_target, "127.0.0.1")
        for target in ("203.0.113.10", "example.com", "localhost", "8.8.8.8"):
            with self.subTest(target=target), self.assertRaises(ScopeError):
                canonicalize_target("lab", target)

    def test_timezone_offsets_are_compared_as_instants(self):
        validate_authorization(self.approval, self.asset, now_iso="2026-12-24T01:00:00+01:00")

    def test_scope_does_not_accept_unapproved_status(self):
        revoked = AuthorizationRecord(**{
            **self.approval.__dict__, "status": "revoked"
        })
        self.assertFalse(target_is_in_scope(self.asset, "https://example.com", revoked))


if __name__ == "__main__":
    unittest.main()
