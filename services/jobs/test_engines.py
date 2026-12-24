import unittest

from services.jobs.engines import ENGINES, get_engine, list_engines, validate_artifact


class EngineRegistryTests(unittest.TestCase):
    def test_all_eight_domains_are_registered(self):
        self.assertEqual(len(ENGINES), 8)
        self.assertEqual(len({engine.engine_id for engine in ENGINES}), 8)

    def test_every_engine_is_explicitly_non_live(self):
        for engine in ENGINES:
            self.assertFalse(engine.live_execution_enabled)
            self.assertIn(engine.execution_mode, {"offline_artifact_review", "inventory_only"})
            self.assertTrue(engine.exclusions)

    def test_expected_engine_families_exist(self):
        names = {engine.display_name for engine in ENGINES}
        self.assertEqual(names, {
            "Web Assessment Engine", "API Assessment Engine",
            "Network Assessment Engine", "Cloud Assessment Engine",
            "Source Code Analysis Engine", "Dependency Analysis Engine",
            "Container Assessment Engine", "Infrastructure Assessment Engine",
        })

    def test_artifact_contract_accepts_declared_type(self):
        validate_artifact("api", "openapi_json", '{"openapi":"3.1.0"}')

    def test_artifact_contract_rejects_wrong_type(self):
        with self.assertRaises(ValueError):
            validate_artifact("network", "openapi_json", "{}")

    def test_artifact_contract_is_bounded(self):
        with self.assertRaises(ValueError):
            validate_artifact("source", "source_text", "x" * (256 * 1024 + 1))

    def test_unknown_engine_is_rejected(self):
        with self.assertRaises(KeyError):
            get_engine("unknown")

    def test_catalog_is_json_compatible(self):
        catalog = list_engines()
        self.assertEqual(len(catalog), 8)
        self.assertTrue(all(item["live_execution_enabled"] is False for item in catalog))


if __name__ == "__main__":
    unittest.main()
