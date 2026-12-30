"""Single-process worker for approved offline PFORGE jobs only."""
from __future__ import annotations

import argparse
import json
import multiprocessing
import os
import sys
import time
import urllib.error
import urllib.request
from urllib.parse import urlsplit
from uuid import uuid4
from typing import Any, Callable, Callable

from .lifecycle import JOB_TYPES
from .modules import execute_module
from .lab_stub import execute_lab_stub
from .service_auth import sign_request
from .store import JobStore, utc_now, utc_now


RESULT_PATH = "/api/internal/assessment-jobs/result"

MODULE_TIMEOUT_SECONDS = 30.0
HEARTBEAT_INTERVAL_SECONDS = 7.5
STALE_JOB_TIMEOUT_SECONDS = 45.0
HEARTBEAT_INTERVAL_SECONDS = 5.0
JOB_LEASE_TIMEOUT_SECONDS = 45.0


class _ModuleExecutionFailure(Exception):
    def __init__(self, exception_class: str) -> None:
        self.exception_class = exception_class


class _ModuleDeadlineExceeded(Exception):
    pass


class _LeaseLost(Exception):
    pass


def _execute_module_child(connection, job_type: str, input_data: dict[str, Any]) -> None:
    """Execute one offline module in an isolated child process."""
    try:
        if input_data.pop("__pforge_stub__", False):
            validated_scope = input_data.pop("__pforge_scope", None)
            result = execute_lab_stub(job_type, {"validated_scope": validated_scope})
        else:
            result = execute_module(job_type, input_data)
        connection.send(("ok", result))
    except Exception as exc:
        # Only the exception class crosses the process boundary. Never send
        # exception text or the job input into event history.
        connection.send(("error", type(exc).__name__))
    finally:
        connection.close()


def _execute_with_deadline(
    job_type: str, input_data: dict[str, Any],
    heartbeat: Callable[[], bool] | None = None,
) -> dict[str, Any]:
    """Run an offline module with a deadline and refresh its lease while active."""
    context = multiprocessing.get_context("spawn")
    parent, child = context.Pipe(duplex=False)
    process = context.Process(
        target=_execute_module_child, args=(child, job_type, input_data, executor)
    )
    started = False
    try:
        process.start()
        started = True
        child.close()
        deadline = time.monotonic() + MODULE_TIMEOUT_SECONDS
        next_heartbeat = time.monotonic() + HEARTBEAT_INTERVAL_SECONDS
        while time.monotonic() < deadline:
            now = time.monotonic()
            if heartbeat is not None and now >= next_heartbeat:
                if not heartbeat():
                    process.terminate()
                    process.join()
                    raise _LeaseLost()
                next_heartbeat = now + HEARTBEAT_INTERVAL_SECONDS
            remaining = deadline - now
            if parent.poll(min(0.1, max(0.0, remaining))):
                break
            if not process.is_alive():
                raise _ModuleExecutionFailure("ChildProcessError")
        else:
            process.terminate()
            process.join()
            raise _ModuleDeadlineExceeded()

        try:
            status, payload = parent.recv()
        except EOFError as exc:
            raise _ModuleExecutionFailure("ChildProcessError") from exc
        process.join(timeout=1)
        if process.is_alive():
            process.terminate()
            process.join()
        if status == "error":
            raise _ModuleExecutionFailure(str(payload))
        if status != "ok" or not isinstance(payload, dict):
            raise _ModuleExecutionFailure("InvalidModuleResult")
        return payload
    finally:
        parent.close()
        child.close()
        if started and process.is_alive():
            process.terminate()
            process.join()




class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def report_result_to_supabase(job: dict[str, Any]) -> bool:
    """Optionally send a signed result to the fixed local Next.js callback."""
    callback_url = os.getenv("PFORGE_RESULT_CALLBACK_URL", "")
    if not callback_url:
        return False
    parsed = urlsplit(callback_url)
    if (
        parsed.scheme != "http" or parsed.hostname != "127.0.0.1"
        or parsed.port != 3000 or parsed.path != RESULT_PATH
        or parsed.query or parsed.fragment or parsed.username or parsed.password
    ):
        raise ValueError("Result callback must use the fixed local Next.js endpoint")
    key_id = os.getenv("PFORGE_SERVICE_HMAC_KEY_ID", "")
    secret_hex = os.getenv("PFORGE_SERVICE_HMAC_KEY", "")
    if not key_id or len(secret_hex) < 64 or len(secret_hex) % 2:
        raise ValueError("Result callback HMAC key is not configured")
    try:
        secret = bytes.fromhex(secret_hex)
    except ValueError as exc:
        raise ValueError("Result callback HMAC key is invalid") from exc

    payload = {
        "job_id": job["id"],
        "workspace_id": job["workspace_id"],
        "status": job["state"],
        "result_metadata": job["result"] or {},
        "error_code": job["error_code"],
    }
    body = json.dumps(payload, ensure_ascii=False, separators=(",", ":"), allow_nan=False).encode("utf-8")
    timestamp = int(time.time())
    request_id = str(uuid4())
    content_type = "application/json"
    signature = sign_request(
        secret, key_id=key_id, method="POST", path=RESULT_PATH,
        timestamp=timestamp, request_id=request_id, content_type=content_type, body=body,
    )
    request = urllib.request.Request(
        callback_url, data=body, method="POST",
        headers={
            "Content-Type": content_type,
            "X-Pforge-Key-Id": key_id,
            "X-Pforge-Timestamp": str(timestamp),
            "X-Pforge-Request-Id": request_id,
            "X-Pforge-Signature": signature,
        },
    )
    opener = urllib.request.build_opener(_NoRedirect)
    try:
        with opener.open(request, timeout=5) as response:
            return 200 <= response.status < 300
    except (urllib.error.URLError, TimeoutError, OSError):
        return False


def _report_if_configured(job: dict[str, Any]) -> None:
    if not os.getenv("PFORGE_RESULT_CALLBACK_URL"):
        return
    try:
        if not report_result_to_supabase(job):
            print("PFORGE result callback failed; local result remains stored.", file=sys.stderr)
    except ValueError:
        print("PFORGE result callback configuration is invalid; local result remains stored.", file=sys.stderr)


def run_once(
    store: JobStore, job_type: str | None = None, *,
    executor: Callable[[str, dict[str, Any]], dict[str, Any]] = execute_module,
) -> bool:
    # Reap before every claim so expired leases become retryable immediately.
    store.reap_stale_jobs(utc_now(), JOB_LEASE_TIMEOUT_SECONDS)
    job = store.claim_next_job(job_type=job_type)
    if job is None:
        return False
    try:
        result = _execute_with_deadline(
            job["job_type"], job["input"],
            heartbeat=lambda: store.heartbeat(job["id"]),
        )
    except _LeaseLost:
        # Another worker/reaper owns recovery after the lease has been lost.
        return True
    except _LeaseLost:
        # Another worker or the reaper owns the job now. Do not overwrite its state.
        return True
    except _ModuleDeadlineExceeded:
        completed = store.finish_job(
            job["id"], error_code="MODULE_TIMEOUT", error_class="TimeoutError"
        )
    except _ModuleExecutionFailure as exc:
        error_code = (
            "INVALID_MODULE_INPUT"
            if exc.exception_class == "ModuleInputError"
            else "MODULE_EXECUTION_FAILED"
        )
        completed = store.finish_job(
            job["id"], error_code=error_code, error_class=exc.exception_class
        )
    except (OSError, RuntimeError) as exc:
        completed = store.finish_job(
            job["id"], error_code="MODULE_EXECUTION_FAILED",
            error_class=type(exc).__name__,
        )
    else:
        completed = store.finish_job(job["id"], result=result)
    _report_if_configured(completed)
    return True


def run_forever(
    store: JobStore, poll_seconds: float = 1.0, job_type: str | None = None
) -> None:
    while True:
        store.reap_stale_jobs(utc_now(), timeout_seconds=STALE_JOB_TIMEOUT_SECONDS)
        if not run_once(store, job_type=job_type):
            time.sleep(poll_seconds)


def main() -> None:
    parser = argparse.ArgumentParser(description="Run PFORGE's offline approved-job worker.")
    parser.add_argument("--database", default="pforge_jobs.sqlite3")
    parser.add_argument("--once", action="store_true")
    parser.add_argument(
        "--job-type", choices=JOB_TYPES, default=None,
        help="Process only queued jobs of this type (default: all supported types).",
    )
    args = parser.parse_args()
    store = JobStore(args.database)
    if args.once:
        run_once(store, job_type=args.job_type)
    else:
        run_forever(store, job_type=args.job_type)


if __name__ == "__main__":
    main()
