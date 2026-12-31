"""Static regression checks for the workspace credit billing contract."""
from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[2]
MIGRATION = ROOT / "frontend" / "supabase" / "migrations" / "202612310001_credits_ledger_billing.sql"


class CreditsLedgerBillingContractTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.sql = MIGRATION.read_text(encoding="utf-8").lower()

    def test_ledger_is_append_only_and_balance_is_not_stored(self):
        table = self.sql.split(");", 1)[0]
        self.assertIn("create table if not exists public.credits_ledger", table)
        self.assertNotIn("balance", table)
        self.assertIn("before update or delete on public.credits_ledger", self.sql)
        self.assertIn("the credits ledger is append-only", self.sql)

    def test_each_job_movement_and_signup_grant_is_unique(self):
        self.assertIn("credits_ledger_one_debit_per_job", self.sql)
        self.assertIn("where kind = 'debit'", self.sql)
        self.assertIn("credits_ledger_one_refund_per_job", self.sql)
        self.assertIn("where kind = 'refund'", self.sql)
        self.assertIn("credits_ledger_one_signup_grant_per_workspace", self.sql)
        self.assertIn("where kind = 'signup_grant'", self.sql)

    def test_job_costs_match_the_billing_schedule(self):
        for fragment in (
            "when 'report_generation' then 0",
            "when 'document_review' then 1",
            "when 'sarif_import' then 1",
            "when 'domain_review' then 3",
        ):
            self.assertIn(fragment, self.sql)

    def test_approval_debits_inside_the_transaction_and_checks_balance(self):
        approval = self.sql.split("create or replace function public.decide_assessment_job_approval", 1)[1]
        self.assertIn("for update", approval)
        self.assertIn("available_credits < job_cost", approval)
        self.assertIn("insert into public.credits_ledger", approval)
        self.assertLess(approval.index("insert into public.credits_ledger"), approval.index("update public.assessment_jobs"))

    def test_failed_job_refunds_the_recorded_debit(self):
        callback = self.sql.split("create or replace function public.record_assessment_job_result", 1)[1]
        self.assertIn("terminal_status = 'failed'", callback)
        self.assertIn("kind = 'debit'", callback)
        self.assertIn("kind, credits, note", callback)
        self.assertIn("'refund'", callback)

    def test_signup_grant_requires_verified_email_and_is_five_credits(self):
        self.assertIn("email_confirmed_at is not null", self.sql)
        self.assertIn("'signup_grant', 5", self.sql)
        self.assertIn("after insert or update of email_confirmed_at on auth.users", self.sql)
        self.assertIn("after insert on public.workspaces", self.sql)

    def test_admin_grant_is_service_role_only(self):
        admin = self.sql.split("create or replace function public.admin_grant_credits", 1)[1]
        self.assertIn("auth.role()", admin)
        self.assertIn("is distinct from 'service_role'", admin)
        self.assertIn("to service_role", admin)
        self.assertNotIn("to authenticated", admin)
        self.assertNotIn("create or replace function public.admin_grant_credits", admin.split("$$;", 1)[1])


if __name__ == "__main__":
    unittest.main()
