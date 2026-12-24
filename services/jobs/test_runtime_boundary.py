"""Runtime boundary tests for the local-only FastAPI adapter."""
import unittest

from services.jobs.api import assert_local_development_environment, is_loopback_client


class RuntimeBoundaryTests(unittest.TestCase):
    def test_local_environment_is_allowed(self):
        assert_local_development_environment({"NODE_ENV": "development"})

    def test_empty_environment_is_allowed_for_local_development(self):
        assert_local_development_environment({})

    def test_node_production_is_rejected(self):
        with self.assertRaisesRegex(RuntimeError, "local-development only"):
            assert_local_development_environment({"NODE_ENV": "production"})

    def test_common_hosted_runtime_markers_are_rejected(self):
        for marker in ("VERCEL", "K_SERVICE", "FLY_APP_NAME", "RAILWAY_ENVIRONMENT", "RENDER"):
            with self.subTest(marker=marker):
                with self.assertRaisesRegex(RuntimeError, "production startup is disabled"):
                    assert_local_development_environment({marker: "1"})


    def test_loopback_ipv4_and_ipv6_are_allowed(self):
        self.assertTrue(is_loopback_client("127.0.0.1"))
        self.assertTrue(is_loopback_client("::1"))

    def test_non_loopback_and_non_ip_peers_are_rejected(self):
        for host in ("192.0.2.10", "10.0.0.4", "localhost", None, ""):
            with self.subTest(host=host):
                self.assertFalse(is_loopback_client(host))


if __name__ == "__main__":
    unittest.main()
