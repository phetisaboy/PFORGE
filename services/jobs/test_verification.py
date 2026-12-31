import unittest

from services.jobs.verification import verify_control_method

class VerificationAdapterTests(unittest.TestCase):
    def test_all_control_methods_fail_closed_without_integrations(self):
        for method in ("dns_txt", "http_token", "ssh_host_key", "cloud_role", "github_identity"):
            with self.subTest(method=method):
                result = verify_control_method(method, {"typed_proof": "forged"})
                self.assertFalse(result.verified)
                self.assertEqual(result.code, "NOT_SUPPORTED")

    def test_unknown_method_has_stable_code(self):
        result = verify_control_method("made_up", {})
        self.assertFalse(result.verified)
        self.assertEqual(result.code, "VERIFICATION_METHOD_INVALID")

if __name__ == "__main__":
    unittest.main()
