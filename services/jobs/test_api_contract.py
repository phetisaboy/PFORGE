import unittest
from pydantic import ValidationError

from services.jobs.api import DispatchEnvelope, JobCreate, MAX_INPUT_BYTES, serialized_input_size

WORKSPACE = "00000000-0000-4000-8000-000000000001"
ENGAGEMENT = "00000000-0000-4000-8000-000000000002"


class JobRequestContractTests(unittest.TestCase):
    def test_supported_non_executing_job_types_are_accepted(self):
        for job_type in ("document_review", "sarif_import", "report_generation", "domain_review"):
            with self.subTest(job_type=job_type):
                request = JobCreate(
                    workspace_id=WORKSPACE,
                    engagement_id=ENGAGEMENT,
                    job_type=job_type,
                    input={"label": "local fixture"},
                )
                self.assertEqual(request.job_type, job_type)

    def test_domain_review_is_accepted_by_signed_dispatch_contract(self):
        request = DispatchEnvelope(
            job_id="00000000-0000-4000-8000-000000000003",
            workspace_id=WORKSPACE,
            engagement_id=ENGAGEMENT,
            job_type="domain_review",
            input={"engine_id": "web", "artifact": {"headers": {}}},
        )
        self.assertEqual(request.job_type, "domain_review")

    def test_unknown_job_type_is_rejected(self):
        with self.assertRaises(ValidationError):
            JobCreate(
                workspace_id=WORKSPACE,
                engagement_id=ENGAGEMENT,
                job_type="network_scan",
                input={},
            )

    def test_unrecognized_top_level_fields_are_rejected(self):
        with self.assertRaises(ValidationError):
            JobCreate(
                workspace_id=WORKSPACE,
                engagement_id=ENGAGEMENT,
                job_type="document_review",
                input={},
                callback_url="https://example.invalid/callback",
            )

    def test_invalid_workspace_identifier_is_rejected(self):
        with self.assertRaises(ValidationError):
            JobCreate(
                workspace_id="not-a-uuid",
                engagement_id=ENGAGEMENT,
                job_type="document_review",
                input={},
            )

    def test_input_size_uses_compact_utf8_json_bytes(self):
        self.assertEqual(serialized_input_size({"label": "café"}), len('{"label":"café"}'.encode("utf-8")))

    def test_input_size_rejects_non_finite_numbers(self):
        with self.assertRaises(ValueError):
            serialized_input_size({"score": float("nan")})

    def test_input_limit_constant_is_64_kib(self):
        self.assertEqual(MAX_INPUT_BYTES, 64 * 1024)


if __name__ == "__main__":
    unittest.main()
