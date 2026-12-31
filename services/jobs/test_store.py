import sqlite3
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

    def test_finish_job_records_only_exception_class_in_event_details(self):
        job = self.store.create_dispatched_job(
            job_id="00000000-0000-4000-8000-000000000090",
            workspace_id=WORKSPACE, engagement_id=ENGAGEMENT,
            job_type="document_review", input_data={})
        self.store.claim_next_job()
        self.store.finish_job(
            job["id"], error_code="MODULE_EXECUTION_FAILED",
            error_class="RuntimeError")
        details = self.store.list_events(job["id"])[-1]["details"]
        self.assertEqual(details, {
            "error_code": "MODULE_EXECUTION_FAILED",
            "exception_class": "RuntimeError",
        })

    def test_error_class_rejects_exception_message_text(self):
        job = self.store.create_dispatched_job(
            job_id="00000000-0000-4000-8000-000000000089",
            workspace_id=WORKSPACE, engagement_id=ENGAGEMENT,
            job_type="document_review", input_data={})
        self.store.claim_next_job()
        with self.assertRaisesRegex(ValueError, "class name"):
            self.store.finish_job(
                job["id"], error_code="MODULE_EXECUTION_FAILED",
                error_class="RuntimeError: sensitive message")

    def test_claim_increments_attempts_and_stamps_heartbeat(self):
        job = self.store.create_dispatched_job(
            job_id="00000000-0000-4000-8000-000000000098",
            workspace_id=WORKSPACE, engagement_id=ENGAGEMENT,
            job_type="document_review", input_data={})
        claimed = self.store.claim_next_job()
        self.assertEqual(claimed["id"], job["id"])
        self.assertEqual(claimed["attempts"], 1)
        self.assertIsNotNone(claimed["heartbeat_at"])

    def test_heartbeat_refreshes_running_job_lease(self):
        job = self.store.create_dispatched_job(
            job_id="00000000-0000-4000-8000-000000000097",
            workspace_id=WORKSPACE, engagement_id=ENGAGEMENT,
            job_type="document_review", input_data={})
        self.store.claim_next_job()
        before = self.store.get_job(job["id"])["heartbeat_at"]
        self.assertTrue(self.store.heartbeat(job["id"]))
        self.assertGreaterEqual(self.store.get_job(job["id"])["heartbeat_at"], before)

    def test_reaper_requeues_twice_then_fails_after_three_attempts(self):
        job = self.store.create_dispatched_job(
            job_id="00000000-0000-4000-8000-000000000096",
            workspace_id=WORKSPACE, engagement_id=ENGAGEMENT,
            job_type="document_review", input_data={})
        for attempt, expected_state in ((1, "queued"), (2, "queued"), (3, "failed")):
            claimed = self.store.claim_next_job()
            self.assertEqual(claimed["attempts"], attempt)
            now = f"2030-01-01T00:0{attempt}:00+00:00"
            with self.store._connect() as connection:
                connection.execute(
                    "UPDATE jobs SET heartbeat_at = ? WHERE id = ?",
                    (f"2030-01-01T00:00:00+00:00", job["id"]))
            self.assertEqual(self.store.reap_stale_jobs(now, 30), 1)
            recovered = self.store.get_job(job["id"])
            self.assertEqual(recovered["state"], expected_state)
            self.assertEqual(recovered["error_code"], "JOB_TIMEOUT" if attempt == 3 else None)
        events = self.store.list_events(job["id"])
        self.assertEqual(sum(event["event_type"] == "job_lease_expired" for event in events), 3)

    def test_claim_does_not_exceed_three_attempts(self):
        job = self.store.create_dispatched_job(
            job_id="00000000-0000-4000-8000-000000000095",
            workspace_id=WORKSPACE, engagement_id=ENGAGEMENT,
            job_type="document_review", input_data={})
        for expected in (1, 2, 3):
            with self.store._connect() as connection:
                connection.execute(
                    "UPDATE jobs SET state = 'queued' WHERE id = ?", (job["id"],))
            claimed = self.store.claim_next_job()
            self.assertEqual(claimed["attempts"], expected)
        with self.store._connect() as connection:
            connection.execute(
                "UPDATE jobs SET state = 'queued' WHERE id = ?", (job["id"],))
        self.assertIsNone(self.store.claim_next_job())

    def test_claim_can_be_limited_to_one_job_type(self):
        sarif = self.store.create_dispatched_job(
            job_id="00000000-0000-4000-8000-000000000094",
            workspace_id=WORKSPACE, engagement_id=ENGAGEMENT,
            job_type="sarif_import", input_data={})
        document = self.store.create_dispatched_job(
            job_id="00000000-0000-4000-8000-000000000093",
            workspace_id=WORKSPACE, engagement_id=ENGAGEMENT,
            job_type="document_review", input_data={})
        claimed = self.store.claim_next_job(job_type="document_review")
        self.assertEqual(claimed["id"], document["id"])
        self.assertEqual(self.store.get_job(sarif["id"])["state"], "queued")

    def test_existing_database_is_upgraded_with_lease_columns(self):
        with tempfile.TemporaryDirectory() as temp:
            database = Path(temp) / "legacy.sqlite3"
            with sqlite3.connect(database) as connection:
                connection.execute("""
                    CREATE TABLE jobs (
                        id TEXT PRIMARY KEY, workspace_id TEXT NOT NULL,
                        engagement_id TEXT NOT NULL, job_type TEXT NOT NULL,
                        state TEXT NOT NULL, input_json TEXT NOT NULL,
                        result_json TEXT, error_code TEXT,
                        created_at TEXT NOT NULL, updated_at TEXT NOT NULL
                    )
                """)
                connection.execute(
                    """INSERT INTO jobs
                       (id, workspace_id, engagement_id, job_type, state,
                        input_json, created_at, updated_at)
                       VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
                    ("legacy-job", WORKSPACE, ENGAGEMENT, "document_review",
                     "queued", "{}", "2026-01-01T00:00:00+00:00",
                     "2026-01-01T00:00:00+00:00"),
                )
            upgraded = JobStore(database)
            with upgraded._connect() as connection:
                columns = {
                    row["name"] for row in connection.execute("PRAGMA table_info(jobs)")
                }
            self.assertIn("attempts", columns)
            self.assertIn("heartbeat_at", columns)
            self.assertEqual(upgraded.get_job("legacy-job")["attempts"], 0)

    def test_unknown_job_raises(self):
        with self.assertRaises(JobNotFoundError):
            self.store.get_job("missing")

if __name__ == "__main__":
    unittest.main()
