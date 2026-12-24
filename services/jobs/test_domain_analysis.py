import unittest

from services.jobs.domain_analysis import (
    AnalysisInputError, analyze_domain, analyze_web, analyze_api,
    analyze_network, analyze_cloud, analyze_source, analyze_dependency,
    analyze_container, analyze_infrastructure,
)


class DomainAnalysisTests(unittest.TestCase):
    def test_web_flags_missing_headers_from_supplied_report(self):
        result = analyze_web({"artifact": {"headers": {"server": "example"}}})
        self.assertIn("web_missing_csp", {f["rule_id"] for f in result["findings"]})

    def test_api_flags_plain_http_server_from_openapi(self):
        result = analyze_api({"content": '{"openapi":"3.1.0","servers":[{"url":"http://example.invalid"}],"security":[{"bearerAuth":[]}]}', "format": "openapi_json"})
        self.assertIn("api_insecure_server_scheme", {f["rule_id"] for f in result["findings"]})

    def test_network_flags_broad_allow_rule(self):
        result = analyze_network({"content": {"rules": [{"source": "0.0.0.0/0", "action": "allow"}]}})
        self.assertIn("network_broad_source_allow", {f["rule_id"] for f in result["findings"]})

    def test_network_reviews_supplied_service_inventory(self):
        result = analyze_network({"content": {
            "rules": [],
            "services": [
                {"name": "telnet", "port": 23, "public": True},
                {"name": "ssh", "port": 22, "exposure": "internet"},
            ],
        }})
        rules = {item["rule_id"] for item in result["findings"]}
        self.assertIn("network_public_legacy_service", rules)
        self.assertIn("network_public_management_service", rules)

    def test_cloud_flags_wildcard_actions(self):
        result = analyze_cloud({"content": {"Statement": [{"Effect": "Allow", "Action": "*", "Resource": "*"}]}})
        self.assertIn("cloud_wildcard_action_allow", {f["rule_id"] for f in result["findings"]})

    def test_source_flags_tls_verification_pattern(self):
        result = analyze_source({"content": "requests.get(url, verify=False)"})
        self.assertIn("source_tls_verification_disabled", {f["rule_id"] for f in result["findings"]})

    def test_dependency_inventory_does_not_claim_cve_results(self):
        result = analyze_dependency({"content": {"dependencies": {"demo": "^1.2.0"}}, "format": "package_json"})
        self.assertIn("dependency_range_not_fully_pinned", {f["rule_id"] for f in result["findings"]})
        self.assertTrue(any("No vulnerability database" in item for item in result["limitations"]))

    def test_dependency_inventories_npm_lockfile_and_sbom_components(self):
        lock = analyze_dependency({"content": {
            "lockfileVersion": 3,
            "packages": {
                "": {"name": "fixture"},
                "node_modules/demo": {"name": "demo", "version": "1.2.3"},
            },
        }})
        self.assertTrue(any("Dependency entries inventoried: 1" in note for note in lock["limitations"]))
        sbom = analyze_dependency({"content": {
            "bomFormat": "CycloneDX",
            "components": [{"name": "demo-lib", "version": "2.0.0"}],
        }})
        self.assertTrue(any("Dependency entries inventoried: 1" in note for note in sbom["limitations"]))

    def test_container_flags_privileged_mode(self):
        result = analyze_container({"content": 'docker run --privileged image'})
        self.assertIn("container_privileged_mode", {f["rule_id"] for f in result["findings"]})

    def test_infrastructure_flags_public_exposure_declaration(self):
        result = analyze_infrastructure({"content": "publicly_accessible = true"})
        self.assertIn("iac_publicly_accessible", {f["rule_id"] for f in result["findings"]})

    def test_web_flags_weak_csp_and_cookie_attributes(self):
        result = analyze_web({"artifact": {"headers": {
            "content-security-policy": "default-src * 'unsafe-inline'",
            "set-cookie": "session=abc",
        }}})
        rules = {item["rule_id"] for item in result["findings"]}
        self.assertIn("web_csp_weak_directive", rules)
        self.assertIn("web_cookie_missing_secure", rules)
        self.assertIn("web_cookie_missing_httponly", rules)

    def test_cloud_flags_wildcard_principal(self):
        result = analyze_cloud({"content": {"Statement": [{
            "Effect": "Allow", "Principal": "*", "Action": "read", "Resource": "bucket"
        }]}})
        self.assertIn("cloud_wildcard_principal", {item["rule_id"] for item in result["findings"]})

    def test_source_flags_unsafe_deserialization_and_weak_hash(self):
        result = analyze_source({"content": "pickle.loads(blob)\nmd5(value)"})
        rules = {item["rule_id"] for item in result["findings"]}
        self.assertIn("source_unsafe_deserialization", rules)
        self.assertIn("source_weak_hash_function", rules)

    def test_container_flags_mutable_latest_tag(self):
        result = analyze_container({"content": "FROM alpine:latest"})
        self.assertIn("container_mutable_latest_tag", {item["rule_id"] for item in result["findings"]})

    def test_infrastructure_flags_force_destroy(self):
        result = analyze_infrastructure({"content": "force_destroy = true"})
        self.assertIn("iac_force_destroy_enabled", {item["rule_id"] for item in result["findings"]})

    def test_all_results_are_unvalidated(self):
        for engine in ("web", "api", "network", "cloud", "source", "dependency", "container", "infrastructure"):
            data = {"content": "{}" if engine in {"api", "cloud", "network"} else ""}
            if engine == "api":
                data["format"] = "openapi_json"
            result = analyze_domain(engine, data)
            self.assertFalse(result["validated"])
            self.assertTrue(all(item["validated"] is False for item in result["findings"]))

    def test_unknown_engine_rejected(self):
        with self.assertRaises(AnalysisInputError):
            analyze_domain("unknown", {})

    def test_oversized_artifact_rejected(self):
        with self.assertRaises(AnalysisInputError):
            analyze_source({"content": "x" * (256 * 1024 + 1)})

    def test_invalid_json_rejected(self):
        with self.assertRaises(AnalysisInputError):
            analyze_cloud({"content": "not json"})


if __name__ == "__main__":
    unittest.main()
