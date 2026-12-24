import unittest
from pydantic import ValidationError

from services.jobs.api import JobCreate

WORKSPACE = "00000000-0000-4000-8000-000000000001"
ENGAGEMENT = "00000000-0000-4000-8000-000000000002"


class JobRequestContractTests(unittest.TestCase):
    def test_supported_non_executing_job_types_are_accepted(self):
        for job_type in ("document_review", "sarif_import", "report_generation"):
            with self.subTest(job_type=job_type):
                request = JobCreate(
                    workspace_id=WORKSPACE,
                    engagement_id=ENGAGEMENT,
                    job_type=job_type,
                    input={"label": "local fixture"},
                )
                self.assertEqual(request.job_type, job_type)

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


if __name__ == "__main__":
    unittest.main()
