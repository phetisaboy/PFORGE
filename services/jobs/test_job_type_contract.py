"""Cross-language contract test for assessment job types."""
from pathlib import Path
import re
import unittest

from services.jobs.lifecycle import JOB_TYPES


ROOT = Path(__file__).resolve().parents[2]
FRONTEND_TYPES = ROOT / "frontend" / "lib" / "assessment-job-types.ts"
DATABASE_CONSTRAINT = (
    ROOT / "frontend" / "supabase" / "migrations"
    / "202612240006_domain_review_job_type.sql"
)


class JobTypeContractTests(unittest.TestCase):
    def test_python_types_match_frontend_and_database_allowlists(self) -> None:
        ts_source = FRONTEND_TYPES.read_text(encoding="utf-8")
        ts_match = re.search(
            r"JOB_TYPES\s*=\s*\[(.*?)\]\s*as const",
            ts_source,
            re.DOTALL,
        )
        self.assertIsNotNone(ts_match, "Frontend JOB_TYPES declaration was not found")
        ts_types = tuple(re.findall(r'"([a-z_]+)"', ts_match.group(1)))

        sql_source = DATABASE_CONSTRAINT.read_text(encoding="utf-8")
        sql_match = re.search(
            r"check\s*\(\s*job_type\s+in\s*\((.*?)\)\s*\)",
            sql_source,
            re.IGNORECASE | re.DOTALL,
        )
        self.assertIsNotNone(sql_match, "Database job_type check constraint was not found")
        db_types = tuple(re.findall(r"'([a-z_]+)'", sql_match.group(1)))

        self.assertEqual(tuple(JOB_TYPES), ts_types)
        self.assertEqual(tuple(JOB_TYPES), db_types)


if __name__ == "__main__":
    unittest.main()
