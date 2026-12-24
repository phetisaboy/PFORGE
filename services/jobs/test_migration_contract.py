from pathlib import Path
import re
import unittest


MIGRATION = (
    Path(__file__).resolve().parents[2]
    / "frontend"
    / "supabase"
    / "migrations"
    / "202612240001_assessment_job_foundation.sql"
)


class AssessmentJobMigrationContractTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.sql = MIGRATION.read_text(encoding="utf-8").lower()

    def test_jobs_are_workspace_and_engagement_scoped(self):
        self.assertIn("references public.workspaces(id)", self.sql)
        self.assertRegex(
            self.sql,
            r"foreign key\s*\(engagement_id, workspace_id\)\s*"
            r"references public.engagements\(id, workspace_id\)",
        )

    def test_only_non_executing_job_types_are_allowed(self):
        self.assertIn(
            "('document_review', 'sarif_import', 'report_generation')",
            self.sql,
        )
        self.assertIn("status = 'awaiting_approval'", self.sql)
        self.assertIn("approval_status = 'pending'", self.sql)

    def test_authenticated_clients_cannot_update_or_delete_jobs(self):
        self.assertIn(
            "revoke all privileges on table public.assessment_jobs, "
            "public.assessment_job_events",
            self.sql,
        )
        self.assertRegex(
            self.sql,
            r"grant insert\s*\(\s*workspace_id, engagement_id, created_by, "
            r"job_type, idempotency_key, input_metadata\s*\)",
        )
        self.assertNotRegex(
            self.sql,
            r"grant\s+(update|delete|insert\s+on\s+table)\s+"
            r"public\.assessment_jobs",
        )

    def test_event_rows_are_written_by_a_database_trigger(self):
        self.assertIn("create table if not exists public.assessment_job_events", self.sql)
        self.assertIn("security definer", self.sql)
        self.assertIn("create trigger assessment_job_event_log", self.sql)
        self.assertIn("after insert or update on public.assessment_jobs", self.sql)

    def test_idempotency_is_scoped_to_workspace(self):
        self.assertIn(
            "on public.assessment_jobs(workspace_id, idempotency_key)",
            self.sql,
        )


if __name__ == "__main__":
    unittest.main()
