import unittest
from pydantic import ValidationError

from services.jobs.api import app, DispatchEnvelope, MAX_INPUT_BYTES, serialized_input_size

WORKSPACE = "00000000-0000-4000-8000-000000000001"
ENGAGEMENT = "00000000-0000-4000-8000-000000000002"
ASSET = "00000000-0000-4000-8000-000000000003"


class JobRequestContractTests(unittest.TestCase):
    def test_local_job_creation_endpoint_is_not_registered(self):
        self.assertFalse(any(
            route.path == "/jobs" and "POST" in getattr(route, "methods", set())
            for route in app.routes
        ))

    def test_signed_dispatch_contract_accepts_server_validated_scope(self):
        request = DispatchEnvelope(
            job_id="00000000-0000-4000-8000-000000000004",
            workspace_id=WORKSPACE,
            engagement_id=ENGAGEMENT,
            job_type="domain_review",
            input={
                "scope": {"asset_id": ASSET},
                "__pforge_scope": {
                    "asset_id": ASSET,
                    "asset_type": "lab",
                    "host": "127.0.0.1",
                    "allowed_ports": [],
                    "window": {},
                    "max_requests": 100,
                    "requests_per_second": 2,
                },
            },
        )
        self.assertEqual(request.job_type, "domain_review")
        self.assertEqual(request.input["scope"]["asset_id"], ASSET)

    def test_unknown_job_type_is_rejected(self):
        with self.assertRaises(ValidationError):
            DispatchEnvelope(
                job_id="00000000-0000-4000-8000-000000000004",
                workspace_id=WORKSPACE,
                engagement_id=ENGAGEMENT,
                job_type="network_scan",
                input={},
            )

    def test_input_size_uses_compact_utf8_json_bytes(self):
        self.assertEqual(
            serialized_input_size({"label": "café"}),
            len('{"label":"café"}'.encode("utf-8")),
        )

    def test_input_size_rejects_non_finite_numbers(self):
        with self.assertRaises(ValueError):
            serialized_input_size({"score": float("nan")})

    def test_input_limit_constant_is_64_kib(self):
        self.assertEqual(MAX_INPUT_BYTES, 64 * 1024)


if __name__ == "__main__":
    unittest.main()

