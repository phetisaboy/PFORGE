import tempfile
import unittest
from pathlib import Path
from services.jobs.store import JobNotFoundError, JobStore

WORKSPACE = "00000000-0000-4000-8000-000000000001"
ENGAGEMENT = "00000000-0000-4000-8000-000000000002"

class JobStoreTests(unittest.TestCase):
    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()
        self.store = JobStore(Path(self.temp_dir.name) / "jobs.sqlite3")

    def tearDown(self):
        self.temp_dir.cleanup()

    def test_create_job_waits_for_approval_and_records_event(self):
        job = self.store.create_job(workspace_id=WORKSPACE, engagement_id=ENGAGEMENT,
                                    job_type="sarif_import",
                                    input_data={"source_label": "sample.sarif"})
        self.assertEqual(job["state"], "awaiting_approval")
        events = self.store.list_events(job["id"])
        self.assertEqual(len(events), 1)
        self.assertEqual(events[0]["event_type"], "job_submitted")

    def test_workspace_listing_filters_by_workspace_identifier(self):
        self.store.create_job(workspace_id=WORKSPACE, engagement_id=ENGAGEMENT,
                              job_type="document_review", input_data={})
        self.assertEqual(len(self.store.list_jobs(WORKSPACE)), 1)
        self.assertEqual(self.store.list_jobs("00000000-0000-4000-8000-000000000099"), [])

    def test_job_event_history_cannot_be_updated_or_deleted(self):
        job = self.store.create_job(workspace_id=WORKSPACE, engagement_id=ENGAGEMENT,
                                    job_type="report_generation", input_data={})
        event_id = self.store.list_events(job["id"])[0]["id"]
        with self.store._connect() as connection:
            with self.assertRaisesRegex(Exception, "append-only"):
                connection.execute(
                    "UPDATE job_events SET event_type = 'rewritten' WHERE id = ?",
                    (event_id,))
        with self.store._connect() as connection:
            with self.assertRaisesRegex(Exception, "append-only"):
                connection.execute("DELETE FROM job_events WHERE id = ?", (event_id,))
        self.assertEqual(self.store.list_events(job["id"])[0]["event_type"], "job_submitted")

    def test_trusted_dispatch_is_idempotent_and_rejects_changed_payload(self):
        job_id = "00000000-0000-4000-8000-000000000099"
        payload = {"source_text": "print('safe')"}
        first = self.store.create_dispatched_job(
            job_id=job_id, workspace_id=WORKSPACE, engagement_id=ENGAGEMENT,
            job_type="document_review", input_data=payload)
        second = self.store.create_dispatched_job(
            job_id=job_id, workspace_id=WORKSPACE, engagement_id=ENGAGEMENT,
            job_type="document_review", input_data=payload)
        self.assertEqual(first["id"], second["id"])
        self.assertEqual(second["state"], "queued")
        with self.assertRaisesRegex(ValueError, "cannot be reused"):
            self.store.create_dispatched_job(
                job_id=job_id, workspace_id=WORKSPACE, engagement_id=ENGAGEMENT,
                job_type="document_review", input_data={"source_text": "changed"})

    def test_unknown_job_raises(self):
        with self.assertRaises(JobNotFoundError):
            self.store.get_job("missing")

if __name__ == "__main__":
    unittest.main()
