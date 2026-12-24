from pathlib import Path
import unittest


MIGRATION = (
    Path(__file__).resolve().parents[2]
    / "frontend"
    / "supabase"
    / "migrations"
    / "202612240002_assessment_job_approval.sql"
)


class AssessmentJobApprovalContractTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.sql = MIGRATION.read_text(encoding="utf-8").lower()

    def test_approval_requires_authenticated_owner_or_admin(self):
        self.assertIn("actor_id is null", self.sql)
        self.assertIn("array['owner', 'admin']", self.sql)
        self.assertIn("security definer", self.sql)

    def test_decision_is_limited_to_approved_or_rejected(self):
        self.assertIn("('approved', 'rejected')", self.sql)

    def test_job_must_still_be_pending(self):
        self.assertIn("current_job.status <> 'awaiting_approval'", self.sql)
        self.assertIn("current_job.approval_status <> 'pending'", self.sql)
        self.assertIn("for update", self.sql)

    def test_approval_only_queues_record_processing_job(self):
        self.assertIn("then 'queued'", self.sql)
        self.assertIn("else 'cancelled'", self.sql)
        self.assertIn("approval_decided_by = actor_id", self.sql)
        self.assertIn("approval_decided_at = now()", self.sql)

    def test_rpc_is_not_executable_by_anon_or_public(self):
        self.assertIn(
            "revoke all privileges on function "
            "public.decide_assessment_job_approval(uuid, uuid, text)",
            self.sql,
        )
        self.assertIn(
            "to authenticated",
            self.sql,
        )


if __name__ == "__main__":
    unittest.main()
