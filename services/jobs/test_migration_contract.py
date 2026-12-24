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
        cls.result_callback = migration("202612240005_assessment_job_result_callback.sql")

    def test_job_types_are_allowlisted(self):
        for allowed in ("document_review", "sarif_import", "report_generation"):
            self.assertIn(allowed, self.foundation)
        self.assertNotIn("network_scan", self.foundation)
        self.assertNotIn("exploit_validation", self.foundation)

    def test_domain_review_extension_is_forward_only_and_allowlisted(self):
        extension = migration("202612240006_domain_review_job_type.sql")
        self.assertIn("drop constraint if exists assessment_jobs_job_type_check", extension)
        self.assertIn("'domain_review'", extension)
        self.assertIn("'document_review'", extension)
        self.assertIn("'sarif_import'", extension)
        self.assertIn("'report_generation'", extension)
        self.assertNotIn("network_scan", extension)
        self.assertNotIn("exploit_validation", extension)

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
        self.assertIn("then 'queued'", self.approval)
        self.assertIn("else 'cancelled'", self.approval)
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


    def test_result_callback_is_service_role_only_and_replay_protected(self):
        self.assertIn("auth.role()", self.result_callback)
        self.assertIn("is distinct from 'service_role'", self.result_callback)
        self.assertIn("grant execute on function public.record_assessment_job_result", self.result_callback)
        self.assertIn("to service_role", self.result_callback)
        self.assertIn("primary key (key_id, request_id)", self.result_callback)
        self.assertIn("status in ('queued', 'running')", self.result_callback)
        self.assertIn("approval_status = 'approved'", self.result_callback)
        self.assertIn("from public, anon, authenticated", self.result_callback)

    def test_workspace_rls_policies_are_enabled_and_role_scoped(self):
        self.assertIn("alter table public.assessment_jobs enable row level security", self.foundation)
        self.assertIn("alter table public.assessment_job_events enable row level security", self.foundation)
        self.assertIn("public.is_workspace_member(workspace_id)", self.foundation)
        self.assertIn("public.has_workspace_role(workspace_id, array['owner', 'admin', 'member'])", self.foundation)

    def test_approval_locks_job_and_requires_pending_state(self):
        for sql in (self.approval, self.self_approval):
            self.assertIn("for update", sql)
            self.assertIn("current_job.status <> 'awaiting_approval'", sql)
            self.assertIn("current_job.approval_status <> 'pending'", sql)

    def test_approval_decision_function_is_not_publicly_executable(self):
        self.assertIn("revoke all privileges on function public.decide_assessment_job_approval", self.self_approval)
        self.assertIn("from public, anon", self.self_approval)
        self.assertIn("to authenticated", self.self_approval)

    def test_event_logger_only_records_actual_result_changes(self):
        self.assertIn("old.result_metadata is distinct from new.result_metadata", self.accuracy)
        self.assertIn("old.error_code is distinct from new.error_code", self.accuracy)
        self.assertIn("-- updated_at or other non-event fields changed;", self.accuracy)


if __name__ == "__main__":
    unittest.main()
