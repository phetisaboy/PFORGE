import unittest
from pathlib import Path


class AssessmentResultProjectionMigrationTests(unittest.TestCase):
    def test_result_projection_creates_review_findings_and_evidence(self):
        migration = Path(__file__).resolve().parents[2] / "frontend" / "supabase" / "migrations" / "202612240007_project_assessment_results_to_findings.sql"
        sql = migration.read_text(encoding="utf-8").lower()
        self.assertIn("insert into public.engagement_findings", sql)
        self.assertIn("insert into public.engagement_evidence", sql)
        self.assertIn("'ai_assisted'", sql)
        self.assertIn("'needs_review'", sql)
        self.assertIn("'validated', false", sql)
        self.assertNotIn("'tool_verified'", sql)

    def test_projection_is_service_role_only_and_bounded(self):
        migration = Path(__file__).resolve().parents[2] / "frontend" / "supabase" / "migrations" / "202612240007_project_assessment_results_to_findings.sql"
        sql = migration.read_text(encoding="utf-8").lower()
        self.assertIn("to service_role", sql)
        self.assertIn("ordinal <= 200", sql)
        self.assertIn("pg_column_size(supplied_result_metadata) > 65536", sql)


if __name__ == "__main__":
    unittest.main()
