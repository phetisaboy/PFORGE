"""Static regression checks for the assessment-job SQL security contract.

These checks verify critical guards remain present in migrations. They do not
replace running migrations against a disposable Supabase/Postgres test DB.
"""
from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[2]
MIGRATIONS = ROOT / "frontend" / "supabase" / "migrations"


def migration(name: str) -> str:
    return (MIGRATIONS / name).read_text(encoding="utf-8").lower()


class AssessmentJobMigrationContractTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.foundation = migration("202612240001_assessment_job_foundation.sql")
        cls.approval = migration("202612240002_assessment_job_approval.sql")
        cls.self_approval = migration("202612240003_prevent_assessment_job_self_approval.sql")
        cls.accuracy = migration("202612240004_assessment_job_event_accuracy.sql")

    def test_job_types_are_allowlisted(self):
        for allowed in ("document_review", "sarif_import", "report_generation"):
            self.assertIn(allowed, self.foundation)
        self.assertNotIn("network_scan", self.foundation)
        self.assertNotIn("exploit_validation", self.foundation)

    def test_engagement_must_belong_to_same_workspace(self):
        self.assertIn("foreign key (engagement_id, workspace_id)", self.foundation)
        self.assertIn("references public.engagements(id, workspace_id)", self.foundation)

    def test_clients_cannot_update_or_delete_jobs_or_write_events(self):
        self.assertIn("revoke all privileges on table public.assessment_jobs, public.assessment_job_events", self.foundation)
        self.assertIn("grant select on table public.assessment_jobs, public.assessment_job_events to authenticated", self.foundation)
        self.assertIn("grant insert (", self.foundation)

    def test_submission_identity_and_input_are_immutable(self):
        for field in (
            "old.workspace_id", "old.engagement_id", "old.created_by",
            "old.job_type", "old.idempotency_key", "old.input_metadata",
            "old.created_at",
        ):
            self.assertIn(field, self.accuracy)
        self.assertIn("before update on public.assessment_jobs", self.accuracy)

    def test_approval_is_owner_admin_only_and_queues_without_execution(self):
        self.assertIn("array['owner', 'admin']", self.approval)
        self.assertIn("status = 'queued'", self.approval)
        self.assertIn("status = 'cancelled'", self.approval)
        self.assertNotIn("perform public.", self.approval)
        self.assertNotIn("http", self.approval)

    def test_submitter_cannot_approve_own_job(self):
        self.assertIn("current_job.created_by = actor_id", self.self_approval)
        self.assertIn("using errcode = '42501'", self.self_approval)

    def test_event_logger_ignores_non_event_updates(self):
        self.assertIn("old.result_metadata is distinct from new.result_metadata", self.accuracy)
        self.assertIn("old.error_code is distinct from new.error_code", self.accuracy)
        self.assertIn("return new;", self.accuracy)

    def test_event_records_are_workspace_bound_to_the_job(self):
        self.assertIn("foreign key (job_id, workspace_id)", self.foundation)
        self.assertIn("references public.assessment_jobs(id, workspace_id)", self.foundation)


if __name__ == "__main__":
    unittest.main()
