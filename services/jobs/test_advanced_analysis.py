import unittest

from services.jobs.advanced_analysis import analyze_python_source, match_osv_advisories
from services.jobs.modules import document_review, domain_review


class AdvancedAnalysisTests(unittest.TestCase):
    def test_python_ast_detects_structural_calls(self):
        result = analyze_python_source(
            "import requests\nrequests.get(url, verify=False)\n"
            "def run():\n    eval(user_input)\n"
            "    subprocess.run(cmd, shell=True)\n"
        )
        rules = {item["rule_id"] for item in result["findings"]}
        self.assertIn("python_tls_verification_disabled", rules)
        self.assertIn("python_dynamic_execution", rules)
        self.assertIn("python_subprocess_shell_true", rules)

    def test_document_review_uses_ast_for_python(self):
        result = document_review({"language": "python", "source_text": "def f():\n    eval(x)\n"})
        self.assertTrue(any(x["rule_id"] == "python_dynamic_execution" for x in result["findings"]))

    def test_osv_exact_version_match(self):
        advisory = {
            "id": "GHSA-test-1234",
            "aliases": ["CVE-2099-1234"],
            "affected": [{
                "package": {"ecosystem": "PyPI", "name": "demo"},
                "versions": ["1.0.0"],
            }],
        }
        result = match_osv_advisories(
            [{"ecosystem": "PyPI", "name": "demo", "version": "1.0.0"}],
            [advisory],
        )
        self.assertEqual(result["finding_count"], 1)
        self.assertEqual(result["findings"][0]["rule_id"], "GHSA-test-1234")

    def test_osv_nonmatching_version_is_not_flagged(self):
        advisory = {
            "id": "GHSA-test-1234",
            "affected": [{
                "package": {"ecosystem": "PyPI", "name": "demo"},
                "versions": ["1.0.0"],
            }],
        }
        result = match_osv_advisories(
            [{"ecosystem": "PyPI", "name": "demo", "version": "1.0.1"}],
            [advisory],
        )
        self.assertEqual(result["finding_count"], 0)

    def test_dependency_domain_review_accepts_osv_export(self):
        result = domain_review({
            "engine_id": "dependency",
            "artifact": {
                "packages": [{"ecosystem": "npm", "name": "left-pad", "version": "1.0.0"}],
                "osv_advisories": [],
            },
        })
        self.assertEqual(result["analysis_mode"], "offline_osv_match")


if __name__ == "__main__":
    unittest.main()
