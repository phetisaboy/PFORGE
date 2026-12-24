import unittest

from services.jobs.artifact_imports import ArtifactImportError, import_cloud_inventory, import_nmap_xml
from services.jobs.modules import execute_module, ModuleInputError


class ArtifactImportTests(unittest.TestCase):
    def test_nmap_xml_imports_existing_inventory_without_claiming_validation(self):
        xml = """<?xml version="1.0"?>
<nmaprun>
  <host><status state="up"/><address addr="192.0.2.10" addrtype="ipv4"/>
    <ports><port protocol="tcp" portid="443"><state state="open"/>
      <service name="https" product="Example" version="1.0"/>
    </port><port protocol="tcp" portid="25"><state state="closed"/></port></ports>
  </host>
</nmaprun>"""
        result = import_nmap_xml(xml)
        self.assertEqual(result["host_count"], 1)
        self.assertEqual(result["service_count"], 1)
        self.assertFalse(result["validated"])
        self.assertFalse(result["services"][0]["public"])
        self.assertEqual(result["services"][0]["port"], 443)

    def test_network_domain_review_accepts_nmap_xml_export(self):
        result = execute_module("domain_review", {
            "engine_id": "network",
            "artifact": {"format": "nmap_xml", "content": """<nmaprun><host>
              <status state="up"/><address addr="192.0.2.4"/>
              <ports><port protocol="tcp" portid="23"><state state="open"/>
              <service name="telnet"/></port></ports></host></nmaprun>"""},
        })
        self.assertEqual(result["inventory_import"]["service_count"], 1)
        self.assertIn("network_public_legacy_service", {f["rule_id"] for f in result["findings"]} if result["findings"] else set())
        self.assertFalse(result["validated"])

    def test_cloud_inventory_imports_aws_azure_and_gcp_shapes(self):
        fixtures = {
            "aws": {"configurationItems": [{"resourceType": "AWS::S3::Bucket", "resourceId": "bucket-1", "awsRegion": "eu-west-1"}]},
            "azure": {"data": [{"id": "/subscriptions/s/resourceGroups/r/providers/Microsoft.Storage/storageAccounts/a", "type": "Microsoft.Storage/storageAccounts", "location": "westeurope"}]},
            "gcp": {"assets": [{"name": "//storage.googleapis.com/bucket-a", "assetType": "storage.googleapis.com/Bucket"}]},
        }
        for provider, fixture in fixtures.items():
            with self.subTest(provider=provider):
                result = import_cloud_inventory(provider, fixture)
                self.assertEqual(result["resource_count"], 1)
                self.assertFalse(result["validated"])

    def test_cloud_domain_review_dispatches_provider_export(self):
        result = execute_module("domain_review", {
            "engine_id": "cloud",
            "artifact": {"format": "aws_config", "content": {
                "configurationItems": [{"resourceType": "AWS::EC2::Instance", "resourceId": "i-123"}]
            }},
        })
        self.assertEqual(result["provider"], "aws")
        self.assertEqual(result["resource_count"], 1)
        self.assertEqual(result["findings"], [])

    def test_rejects_malformed_and_oversized_exports(self):
        with self.assertRaises(ArtifactImportError):
            import_nmap_xml("<not-nmap/>")
        with self.assertRaises(ArtifactImportError):
            import_cloud_inventory("aws", "x" * (256 * 1024 + 1))
        with self.assertRaises(ModuleInputError):
            execute_module("domain_review", {"engine_id": "network", "artifact": {
                "format": "nmap_xml", "content": "<broken>"
            }})


if __name__ == "__main__":
    unittest.main()
