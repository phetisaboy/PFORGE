import tempfile
import unittest
from pathlib import Path

from services.jobs.store import JobStore
from services.jobs.worker import run_once

WORKSPACE = "00000000-0000-4000-8000-000000000001"
ENGAGEMENT = "00000000-0000-4000-8000-000000000002"


class WorkerTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.store = JobStore(Path(self.temp.name) / "jobs.sqlite3")

    def tearDown(self):
        self.temp.cleanup()

    def test_worker_processes_only_queued_approved_jobs(self):
        self.store.create_job(workspace_id=WORKSPACE, engagement_id=ENGAGEMENT,
                              job_type="report_generation", input_data={"findings": []})
        self.assertFalse(run_once(self.store))
        job = self.store.approve_job_for_test_only(self.store.list_jobs(WORKSPACE)[0]["id"])
        self.assertEqual(job["state"], "queued")
        self.assertTrue(run_once(self.store))
        completed = self.store.get_job(job["id"])
        self.assertEqual(completed["state"], "succeeded")
        self.assertEqual(completed["result"]["finding_count"], 0)

    def test_worker_records_bounded_failure_code(self):
        job = self.store.create_job(workspace_id=WORKSPACE, engagement_id=ENGAGEMENT,
                                    job_type="document_review", input_data={})
        self.store.approve_job_for_test_only(job["id"])
        self.assertTrue(run_once(self.store))
        completed = self.store.get_job(job["id"])
        self.assertEqual(completed["state"], "failed")
        self.assertEqual(completed["error_code"], "INVALID_MODULE_INPUT")


if __name__ == "__main__":
    unittest.main()
