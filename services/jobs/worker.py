"""Single-process worker for approved offline PFORGE jobs only."""
from __future__ import annotations

import argparse
import time
from typing import Any

from .modules import ModuleInputError, execute_module
from .store import JobStore


def run_once(store: JobStore) -> bool:
    job = store.claim_next_job()
    if job is None:
        return False
    try:
        result = execute_module(job["job_type"], job["input"])
        store.finish_job(job["id"], result=result)
    except ModuleInputError:
        store.finish_job(job["id"], error_code="INVALID_MODULE_INPUT")
    except Exception:
        # Do not leak source material or internal exception text into job records.
        store.finish_job(job["id"], error_code="MODULE_EXECUTION_FAILED")
    return True


def run_forever(store: JobStore, poll_seconds: float = 1.0) -> None:
    while True:
        if not run_once(store):
            time.sleep(poll_seconds)


def main() -> None:
    parser = argparse.ArgumentParser(description="Run PFORGE's offline approved-job worker.")
    parser.add_argument("--database", default="pforge_jobs.sqlite3")
    parser.add_argument("--once", action="store_true")
    args = parser.parse_args()
    store = JobStore(args.database)
    if args.once:
        run_once(store)
    else:
        run_forever(store)


if __name__ == "__main__":
    main()
