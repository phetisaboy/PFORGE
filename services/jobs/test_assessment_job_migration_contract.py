"""Static regression checks for the Supabase assessment-job security contract.

These checks catch accidental removal of critical SQL safeguards in CI.
They do not replace execution against a disposable Supabase/Postgres test project.
"""
from pathlib import Path
import unittest


ROOT = Path(__file__).resolve().parents[2]
MIGRATIONS = ROOT / "frontend" / "supabase" / "migrations"


def migration(name: str) -> str:
    return (MIGRATIONS / name).read_text(encoding="utf-8").lower()


class AssessmentJobMigrationContractTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.foundation = migration("202612240001_assessment_job_foundation.sql")
        cls.approval = migration("202612240003_prevent_assessment_job_self_approval.sql")
        cls.accuracy = migration("202612240004_assessment_job_event_accuracy.sql")

    def test_job_types_are_allowlisted_and_execution_is_not_client_writable(self) -> None:
        self.assertIn("check (job_type in ('document_review', 'sarif_import', 'report_generation'))", self.foundation)
        self.assertIn("alter table public.assessment_jobs enable row level security", self.foundation)
        self.assertIn("grant insert (", self.foundation)
        self.assertIn("from anon, authenticated", self.foundation)
        self.assertIn("no client update/delete privileges on jobs", self.foundation)

    def test_submission_requires_verified_actor_and_editor_role(self) -> None:
        policy_start = self.foundation.index('create policy "workspace editors can submit assessment jobs"')
        policy_end = self.foundation.index(");", policy_start)
        policy = self.foundation[policy_start:policy_end]
        self.assertIn("created_by = (select auth.uid())", policy)
        self.assertIn("status = 'awaiting_approval'", policy)
        self.assertIn("approval_status = 'pending'", policy)
        self.assertIn("array['owner', 'admin', 'member']", policy)

    def test_engagement_must_belong_to_the_same_workspace(self) -> None:
        self.assertIn("foreign key (engagement_id, workspace_id)", self.foundation)
        self.assertIn("references public.engagements(id, workspace_id)", self.foundation)

    def test_approval_is_role_gated_and_submitter_cannot_self_approve(self) -> None:
        self.assertIn("array['owner', 'admin']", self.approval)
        self.assertIn("current_job.created_by = actor_id", self.approval)
        self.assertIn("a job submitter cannot approve or reject their own request", self.approval)
        self.assertIn("for update", self.approval)
        self.assertIn("approval_decided_by = actor_id", self.approval)

    def test_submitted_job_identity_and_input_are_immutable(self) -> None:
        for field in (
            "old.workspace_id",
            "old.engagement_id",
            "old.created_by",
            "old.job_type",
            "old.idempotency_key",
            "old.input_metadata",
            "old.created_at",
        ):
            with self.subTest(field=field):
                self.assertIn(f"{field} is distinct from new.", self.accuracy)

    def test_event_history_only_records_real_state_or_result_changes(self) -> None:
        self.assertIn("old.approval_status is distinct from new.approval_status", self.accuracy)
        self.assertIn("old.status is distinct from new.status", self.accuracy)
        self.assertIn("old.result_metadata is distinct from new.result_metadata", self.accuracy)
        self.assertIn("return new;", self.accuracy)
        self.assertIn("assessment_job_events", self.accuracy)


if __name__ == "__main__":
    unittest.main()
