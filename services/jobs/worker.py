"""Single-process worker for approved offline PFORGE jobs only."""
from __future__ import annotations

import argparse
import json
import os
import sys
import time
import urllib.error
import urllib.request
from urllib.parse import urlsplit
from uuid import uuid4
from typing import Any

from .lifecycle import JOB_TYPES
from .modules import ModuleInputError, execute_module
from .service_auth import sign_request
from .store import JobStore


RESULT_PATH = "/api/internal/assessment-jobs/result"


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


def run_once(store: JobStore, job_type: str | None = None) -> bool:
    job = store.claim_next_job(job_type=job_type)
    if job is None:
        return False
    try:
        result = execute_module(job["job_type"], job["input"])
        completed = store.finish_job(job["id"], result=result)
    except ModuleInputError:
        completed = store.finish_job(job["id"], error_code="INVALID_MODULE_INPUT")
    except Exception:
        # Do not leak source material or internal exception text into job records.
        completed = store.finish_job(job["id"], error_code="MODULE_EXECUTION_FAILED")
    _report_if_configured(completed)
    return True


def run_forever(
    store: JobStore, poll_seconds: float = 1.0, job_type: str | None = None
) -> None:
    while True:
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
