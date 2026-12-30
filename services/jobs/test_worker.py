import json
import os
import tempfile
import time
import unittest
from unittest.mock import patch
from pathlib import Path

from services.jobs.store import JobStore
from services.jobs.lab_stub import execute_lab_stub
from services.jobs.worker import (
    _ModuleExecutionFailure, report_result_to_supabase, run_once,
)
from services.jobs.service_auth import ReplayStore, verify_request

WORKSPACE = "00000000-0000-4000-8000-000000000001"
ENGAGEMENT = "00000000-0000-4000-8000-000000000002"



def _slow_executor(job_type, input_data):
    time.sleep(0.25)
    return {"module": "slow_test_executor", "status": "completed"}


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

    def test_worker_executes_domain_review_job_offline(self):
        job = self.store.create_job(
            workspace_id=WORKSPACE,
            engagement_id=ENGAGEMENT,
            job_type="domain_review",
            input_data={
                "engine_id": "web",
                "artifact": {"headers": {"content-security-policy": "default-src *"}},
            },
        )
        self.store.approve_job_for_test_only(job["id"])
        self.assertTrue(run_once(self.store))
        completed = self.store.get_job(job["id"])
        self.assertEqual(completed["state"], "succeeded")
        self.assertEqual(completed["result"]["engine"], "web")
        self.assertFalse(completed["result"]["validated"])
        self.assertIn(
            "web_missing_hsts",
            {item["rule_id"] for item in completed["result"]["findings"]},
        )

    def test_worker_runs_offline_scope_stub_with_server_validated_scope(self):
        scope = {
            "asset_id": "asset-lab-1", "asset_type": "lab",
            "host": "127.0.0.1", "allowed_ports": [],
            "window": {}, "max_requests": 100, "requests_per_second": 2,
        }
        job = self.store.create_dispatched_job(
            job_id="00000000-0000-4000-8000-000000000087",
            workspace_id=WORKSPACE, engagement_id=ENGAGEMENT,
            job_type="domain_review",
            input_data={"__pforge_stub__": True, "__pforge_scope": scope},
        )
        self.assertTrue(run_once(self.store))
        completed = self.store.get_job(job["id"])
        self.assertEqual(completed["state"], "succeeded")
        self.assertEqual(completed["result"], {
            "module": "offline_lab_stub", "job_type": "domain_review",
            "status": "completed", "asset_id": "asset-lab-1",
            "host": "127.0.0.1", "allowed_ports": [],
            "requests_made": 0, "result": "fixed_offline_fixture",
        })

    def test_scope_stub_never_constructs_a_request_or_socket(self):
        import socket
        with patch("urllib.request.Request") as request_constructor, \\
             patch("urllib.request.urlopen") as urlopen, \\
             patch("socket.create_connection") as create_connection, \\
             patch("socket.socket") as socket_constructor:
            result = execute_lab_stub("domain_review", {"validated_scope": {
                "asset_id": "asset-lab-1", "asset_type": "lab",
                "host": "127.0.0.1", "allowed_ports": [],
                "window": {}, "max_requests": 100, "requests_per_second": 2,
            }})
        self.assertEqual(result["requests_made"], 0)
        request_constructor.assert_not_called()
        urlopen.assert_not_called()
        create_connection.assert_not_called()
        socket_constructor.assert_not_called()

    def test_worker_refreshes_lease_during_module_execution(self):
        job = self.store.create_dispatched_job(
            job_id="00000000-0000-4000-8000-000000000086",
            workspace_id=WORKSPACE, engagement_id=ENGAGEMENT,
            job_type="report_generation", input_data={"findings": []})
        with patch("services.jobs.worker.HEARTBEAT_INTERVAL_SECONDS", 0), \\
             patch.object(self.store, "heartbeat", wraps=self.store.heartbeat) as heartbeat:
            self.assertTrue(run_once(self.store))
        self.assertGreaterEqual(heartbeat.call_count, 1)
        self.assertEqual(self.store.get_job(job["id"])["state"], "succeeded")

    def test_worker_can_process_only_the_requested_job_type(self):
        sarif = self.store.create_dispatched_job(
            job_id="00000000-0000-4000-8000-000000000092",
            workspace_id=WORKSPACE, engagement_id=ENGAGEMENT,
            job_type="sarif_import", input_data={"sarif": {"runs": []}})
        document = self.store.create_dispatched_job(
            job_id="00000000-0000-4000-8000-000000000091",
            workspace_id=WORKSPACE, engagement_id=ENGAGEMENT,
            job_type="report_generation", input_data={"findings": []})
        self.assertTrue(run_once(self.store, job_type="report_generation"))
        self.assertEqual(self.store.get_job(document["id"])["state"], "succeeded")
        self.assertEqual(self.store.get_job(sarif["id"])["state"], "queued")

    def test_result_callback_is_signed_and_uses_fixed_local_endpoint(self):
        secret = "a" * 64
        captured = {}

        class Response:
            status = 202
            def __enter__(self): return self
            def __exit__(self, *args): return False

        class Opener:
            def open(self, request, timeout):
                captured["request"] = request
                captured["timeout"] = timeout
                return Response()

        with tempfile.TemporaryDirectory() as temp:
            env = {
                "PFORGE_RESULT_CALLBACK_URL": "http://127.0.0.1:3000/api/internal/assessment-jobs/result",
                "PFORGE_SERVICE_HMAC_KEY_ID": "local-dev",
                "PFORGE_SERVICE_HMAC_KEY": secret,
            }
            job = {
                "id": "00000000-0000-4000-8000-000000000099",
                "workspace_id": WORKSPACE,
                "state": "succeeded",
                "result": {"finding_count": 0},
                "error_code": None,
            }
            with patch.dict(os.environ, env, clear=False), patch(
                "services.jobs.worker.urllib.request.build_opener", return_value=Opener()
            ):
                self.assertTrue(report_result_to_supabase(job))
            request = captured["request"]
            body = request.data
            verify_request(
                bytes.fromhex(secret),
                key_id=request.get_header("X-pforge-key-id"),
                method="POST",
                path="/api/internal/assessment-jobs/result",
                timestamp=int(request.get_header("X-pforge-timestamp")),
                request_id=request.get_header("X-pforge-request-id"),
                content_type=request.get_header("Content-type"),
                body=body,
                signature=request.get_header("X-pforge-signature"),
                replay_store=ReplayStore(Path(temp) / "replay.sqlite3"),
            )
            self.assertEqual(json.loads(body)["job_id"], job["id"])
            self.assertEqual(captured["timeout"], 5)

    def test_result_callback_rejects_non_loopback_url(self):
        with patch.dict(os.environ, {
            "PFORGE_RESULT_CALLBACK_URL": "http://example.com/api/internal/assessment-jobs/result",
            "PFORGE_SERVICE_HMAC_KEY_ID": "local-dev",
            "PFORGE_SERVICE_HMAC_KEY": "a" * 64,
        }, clear=False):
            with self.assertRaisesRegex(ValueError, "fixed local Next.js endpoint"):
                report_result_to_supabase({
                    "id": "job", "workspace_id": WORKSPACE, "state": "succeeded",
                    "result": {}, "error_code": None,
                })

    def test_worker_records_exception_class_without_message_or_input(self):
        job = self.store.create_job(
            workspace_id=WORKSPACE, engagement_id=ENGAGEMENT,
            job_type="document_review", input_data={"private_input": "do not store this"})
        self.store.approve_job_for_test_only(job["id"])
        self.assertTrue(run_once(self.store))
        events = self.store.list_events(job["id"])
        details = events[-1]["details"]
        self.assertEqual(details["exception_class"], "ModuleInputError")
        self.assertNotIn("message", details)
        self.assertNotIn("private_input", json.dumps(details))

    def test_worker_times_out_module_and_records_timeout_class(self):
        job = self.store.create_job(
            workspace_id=WORKSPACE, engagement_id=ENGAGEMENT,
            job_type="report_generation", input_data={"findings": []})
        self.store.approve_job_for_test_only(job["id"])
        with patch("services.jobs.worker.MODULE_TIMEOUT_SECONDS", 0.001):
            self.assertTrue(run_once(self.store))
        completed = self.store.get_job(job["id"])
        self.assertEqual(completed["error_code"], "MODULE_TIMEOUT")
        details = self.store.list_events(job["id"])[-1]["details"]
        self.assertEqual(details["exception_class"], "TimeoutError")

    def test_worker_maps_unexpected_exception_class_to_execution_failed(self):
        job = self.store.create_dispatched_job(
            job_id="00000000-0000-4000-8000-000000000088",
            workspace_id=WORKSPACE, engagement_id=ENGAGEMENT,
            job_type="document_review", input_data={"fixture": True})
        with patch(
            "services.jobs.worker._execute_with_deadline",
            side_effect=_ModuleExecutionFailure("RuntimeError"),
        ):
            self.assertTrue(run_once(self.store))
        completed = self.store.get_job(job["id"])
        self.assertEqual(completed["error_code"], "MODULE_EXECUTION_FAILED")
        details = self.store.list_events(job["id"])[-1]["details"]
        self.assertEqual(details["exception_class"], "RuntimeError")

    def test_worker_records_bounded_failure_code(self):
        job = self.store.create_job(workspace_id=WORKSPACE, engagement_id=ENGAGEMENT,
                                    job_type="document_review", input_data={})
        self.store.approve_job_for_test_only(job["id"])
        self.assertTrue(run_once(self.store))
        completed = self.store.get_job(job["id"])
        self.assertEqual(completed["state"], "failed")
        self.assertEqual(completed["error_code"], "INVALID_MODULE_INPUT")



    def test_offline_lab_stub_pipeline_uses_validated_scope_and_constructs_no_request(self):
        scope = {
            "asset_id": "00000000-0000-4000-8000-000000000123",
            "asset_type": "lab",
            "host": "127.0.0.1",
            "allowed_ports": [8080],
            "starts_at": None,
            "ends_at": None,
            "max_requests": 20,
            "requests_per_second": 2.0,
        }
        with patch("urllib.request.Request") as request_constructor:
            direct = execute_lab_stub("domain_review", {"validated_scope": scope})
            request_constructor.assert_not_called()
        self.assertEqual(direct["requests_made"], 0)
        self.assertEqual(direct["asset_id"], scope["asset_id"])

        job = self.store.create_dispatched_job(
            job_id="00000000-0000-4000-8000-000000000121",
            workspace_id=WORKSPACE, engagement_id=ENGAGEMENT,
            job_type="domain_review", input_data={"validated_scope": scope})
        self.assertTrue(run_once(self.store, executor=execute_lab_stub))
        completed = self.store.get_job(job["id"])
        self.assertEqual(completed["state"], "succeeded")
        self.assertEqual(completed["result"]["result"], "fixed_offline_fixture")
        self.assertEqual(completed["result"]["requests_made"], 0)
        self.assertEqual(completed["result"]["host"], "127.0.0.1")

    def test_worker_heartbeats_while_child_process_is_running(self):
        job = self.store.create_dispatched_job(
            job_id="00000000-0000-4000-8000-000000000122",
            workspace_id=WORKSPACE, engagement_id=ENGAGEMENT,
            job_type="domain_review", input_data={})
        with patch("services.jobs.worker.HEARTBEAT_INTERVAL_SECONDS", 0.02), patch.object(
            self.store, "heartbeat", wraps=self.store.heartbeat
        ) as heartbeat:
            self.assertTrue(run_once(self.store, executor=_slow_executor))
        self.assertGreaterEqual(heartbeat.call_count, 1)
        self.assertEqual(self.store.get_job(job["id"])["state"], "succeeded")

if __name__ == "__main__":
    unittest.main()
