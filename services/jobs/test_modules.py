import unittest
from unittest.mock import patch
from services.jobs.modules import ModuleInputError, execute_module


class OfflineModuleTests(unittest.TestCase):
    def test_document_review_flags_heuristic_without_claiming_validation(self):
        result = execute_module("document_review", {
            "language": "python",
            "source_text": 'api_key = "example-secret-value"\neval(user_input)',
        })
        self.assertGreaterEqual(result["finding_count"], 2)
        self.assertTrue(all(item["validated"] is False for item in result["findings"]))
        self.assertEqual(result["analysis_mode"], "offline_heuristic")

    def test_document_review_rejects_oversized_input(self):
        with self.assertRaises(ModuleInputError):
            execute_module("document_review", {"source_text": "x" * 65537})

    def test_sarif_import_normalizes_unverified_results(self):
        result = execute_module("sarif_import", {"sarif": {
            "version": "2.1.0",
            "runs": [{"tool": {"driver": {"name": "fixture"}},
                      "results": [{"ruleId": "R1", "message": {"text": "Review this"},
                                   "locations": [{"physicalLocation": {
                                       "artifactLocation": {"uri": "src/app.py"},
                                       "region": {"startLine": 7}}}]}]}],
        }})
        self.assertEqual(result["finding_count"], 1)
        self.assertFalse(result["findings"][0]["validated"])
        self.assertEqual(result["findings"][0]["location"]["start_line"], 7)

    def test_sarif_rejects_invalid_version(self):
        with self.assertRaises(ModuleInputError):
            execute_module("sarif_import", {"sarif": {"version": "1.0", "runs": []}})

    def test_report_generation_returns_markdown_and_caveat(self):
        result = execute_module("report_generation", {"title": "Fixture", "findings": [
            {"title": "Example", "severity": "medium", "status": "needs_review"}]})
        self.assertIn("# Fixture", result["markdown"])
        self.assertIn("not independently validated", result["markdown"])

    def test_domain_review_dispatches_to_all_eight_offline_analyzers(self):
        fixtures = {
            "web": {"artifact": {"headers": {}}},
            "api": {"content": '{"openapi":"3.1.0","paths":{}}', "format": "openapi_json"},
            "network": {"content": {"rules": []}},
            "cloud": {"content": {"Statement": []}},
            "source": {"content": "print('safe fixture')"},
            "dependency": {"content": {"dependencies": {"demo": "1.2.3"}}, "format": "package_json"},
            "container": {"content": "FROM scratch"},
            "infrastructure": {"content": "resource = {}"},
        }
        for engine_id, artifact in fixtures.items():
            with self.subTest(engine_id=engine_id):
                result = execute_module("domain_review", {
                    "engine_id": engine_id,
                    "artifact": artifact,
                })
                self.assertEqual(result["engine"], engine_id)
                self.assertEqual(result["analysis_mode"], "offline_artifact_review")
                self.assertFalse(result["validated"])
                self.assertTrue(all(item["validated"] is False for item in result["findings"]))

    def test_domain_review_records_findings_omitted_when_storage_cap_truncates(self):
        original_findings = [{"message": "x" * 1200} for _ in range(100)]
        fixture_result = {
            "engine": "web",
            "analysis_mode": "offline_artifact_review",
            "validated": False,
            "findings": original_findings,
            "finding_count": len(original_findings),
            "limitations": [],
        }
        with patch("services.jobs.modules.analyze_domain", return_value=fixture_result):
            result = execute_module("domain_review", {
                "engine_id": "web",
                "artifact": {"headers": {}},
            })
        self.assertTrue(result["findings_truncated"])
        self.assertGreater(result["findings_omitted"], 0)
        self.assertEqual(result["finding_count"], 100)
        self.assertEqual(
            len(result["findings"]) + result["findings_omitted"],
            result["finding_count"],
        )

    def test_domain_review_rejects_unknown_engine_and_bad_artifact(self):
        with self.assertRaises(ModuleInputError):
            execute_module("domain_review", {"engine_id": "unknown", "artifact": {}})
        with self.assertRaises(ModuleInputError):
            execute_module("domain_review", {"engine_id": "source", "artifact": {"content": 7}})

    def test_unknown_module_is_rejected(self):
        with self.assertRaises(ModuleInputError):
            execute_module("network_scan", {})


if __name__ == "__main__":
    unittest.main()
