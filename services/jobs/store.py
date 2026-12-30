"""SQLite-backed development store for PFORGE jobs and append-only events.

This is a local development adapter, not the production multi-tenant store.
Production persistence must use the existing Supabase workspace model and RLS.
"""
from __future__ import annotations
import json
import re
import sqlite3
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any
from uuid import uuid4
from .lifecycle import State, transition

MAX_ATTEMPTS = 3

def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()

class JobNotFoundError(LookupError):
    pass

class JobStore:
    def __init__(self, database_path: str | Path = "pforge_jobs.sqlite3") -> None:
        self.database_path = str(database_path)
        if self.database_path != ":memory:":
            Path(self.database_path).parent.mkdir(parents=True, exist_ok=True)
        self._initialize()

    def _connect(self) -> sqlite3.Connection:
        connection = sqlite3.connect(self.database_path, timeout=10)
        connection.row_factory = sqlite3.Row
        connection.execute("PRAGMA foreign_keys = ON")
        return connection

    def _initialize(self) -> None:
        with self._connect() as connection:
            connection.executescript("""
                CREATE TABLE IF NOT EXISTS jobs (
                    id TEXT PRIMARY KEY, workspace_id TEXT NOT NULL,
                    engagement_id TEXT NOT NULL, job_type TEXT NOT NULL,
                    state TEXT NOT NULL, attempts INTEGER NOT NULL DEFAULT 0,
                    heartbeat_at TEXT, input_json TEXT NOT NULL,
                    result_json TEXT, error_code TEXT,
                    created_at TEXT NOT NULL, updated_at TEXT NOT NULL
                );
                CREATE INDEX IF NOT EXISTS idx_jobs_workspace_created
                    ON jobs(workspace_id, created_at DESC);
                CREATE TABLE IF NOT EXISTS job_events (
                    id TEXT PRIMARY KEY,
                    job_id TEXT NOT NULL REFERENCES jobs(id) ON DELETE RESTRICT,
                    event_type TEXT NOT NULL, from_state TEXT, to_state TEXT,
                    details_json TEXT NOT NULL, created_at TEXT NOT NULL
                );
                CREATE INDEX IF NOT EXISTS idx_job_events_job_created
                    ON job_events(job_id, created_at);
                CREATE TRIGGER IF NOT EXISTS job_events_no_update
                    BEFORE UPDATE ON job_events
                    BEGIN
                        SELECT RAISE(ABORT, 'job event history is append-only');
                    END;
                CREATE TRIGGER IF NOT EXISTS job_events_no_delete
                    BEFORE DELETE ON job_events
                    BEGIN
                        SELECT RAISE(ABORT, 'job event history is append-only');
                    END;
            """)
            columns = {
                row["name"] for row in connection.execute("PRAGMA table_info(jobs)")
            }
            if "attempts" not in columns:
                connection.execute(
                    "ALTER TABLE jobs ADD COLUMN attempts INTEGER NOT NULL DEFAULT 0"
                )
            if "heartbeat_at" not in columns:
                connection.execute("ALTER TABLE jobs ADD COLUMN heartbeat_at TEXT")

    def create_job(self, *, workspace_id: str, engagement_id: str,
                   job_type: str, input_data: dict[str, Any]) -> dict[str, Any]:
        job_id, now = str(uuid4()), utc_now()
        initial_state = transition(State.DRAFT, State.AWAITING_APPROVAL)
        with self._connect() as connection:
            connection.execute(
                """INSERT INTO jobs
                   (id, workspace_id, engagement_id, job_type, state, input_json,
                    created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
                (job_id, workspace_id, engagement_id, job_type,
                 initial_state.value, json.dumps(input_data), now, now))
            connection.execute(
                """INSERT INTO job_events
                   (id, job_id, event_type, from_state, to_state, details_json, created_at)
                   VALUES (?, ?, ?, ?, ?, ?, ?)""",
                (str(uuid4()), job_id, "job_submitted", State.DRAFT.value,
                 initial_state.value, json.dumps({"message": "Awaiting authorized approval"}), now))
        return self.get_job(job_id)

    def create_dispatched_job(
        self, *, job_id: str, workspace_id: str, engagement_id: str,
        job_type: str, input_data: dict[str, Any],
    ) -> dict[str, Any]:
        """Persist a job only after an upstream trusted approval handoff."""
        now = utc_now()
        with self._connect() as connection:
            existing = connection.execute("SELECT * FROM jobs WHERE id = ?", (job_id,)).fetchone()
            if existing is not None:
                current = self._job_dict(existing)
                if (
                    current["workspace_id"] != workspace_id
                    or current["engagement_id"] != engagement_id
                    or current["job_type"] != job_type
                    or current["input"] != input_data
                ):
                    raise ValueError("A dispatched job ID cannot be reused with different input")
                return current
            connection.execute(
                """INSERT INTO jobs
                   (id, workspace_id, engagement_id, job_type, state, input_json,
                    created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
                (job_id, workspace_id, engagement_id, job_type, State.QUEUED.value,
                 json.dumps(input_data, ensure_ascii=False, separators=(",", ":")), now, now),
            )
            connection.execute(
                """INSERT INTO job_events
                   (id, job_id, event_type, from_state, to_state, details_json, created_at)
                   VALUES (?, ?, ?, ?, ?, ?, ?)""",
                (str(uuid4()), job_id, "approved_job_dispatched", State.AWAITING_APPROVAL.value,
                 State.QUEUED.value, json.dumps({"message": "Trusted upstream approval handoff"}), now),
            )
        return self.get_job(job_id)

    def approve_job_for_test_only(self, job_id: str) -> dict[str, Any]:
        """Test helper; production approval is owned by Supabase, never this store."""
        now = utc_now()
        with self._connect() as connection:
            row = connection.execute("SELECT state FROM jobs WHERE id = ?", (job_id,)).fetchone()
            if row is None:
                raise JobNotFoundError(job_id)
            current = State(row["state"])
            next_state = transition(current, State.QUEUED)
            connection.execute("UPDATE jobs SET state = ?, updated_at = ? WHERE id = ?",
                               (next_state.value, now, job_id))
            connection.execute(
                """INSERT INTO job_events
                   (id, job_id, event_type, from_state, to_state, details_json, created_at)
                   VALUES (?, ?, ?, ?, ?, ?, ?)""",
                (str(uuid4()), job_id, "test_approval", current.value, next_state.value,
                 json.dumps({"test_only": True}), now),
            )
        return self.get_job(job_id)

    def claim_next_job(self, job_type: str | None = None) -> dict[str, Any] | None:
        """Atomically claim one queued job, optionally restricted to one job type."""
        now = utc_now()
        with self._connect() as connection:
            connection.execute("BEGIN IMMEDIATE")
            row = connection.execute(
                """SELECT * FROM jobs
                   WHERE state = ? AND attempts < ?
                     AND (? IS NULL OR job_type = ?)
                   ORDER BY created_at, id LIMIT 1""",
                (State.QUEUED.value, MAX_ATTEMPTS, job_type, job_type),
            ).fetchone()
            if row is None:
                return None
            job_id = row["id"]
            transition(State.QUEUED, State.RUNNING)
            connection.execute(
                """UPDATE jobs
                   SET state = ?, attempts = attempts + 1,
                       heartbeat_at = ?, updated_at = ?
                   WHERE id = ? AND state = ? AND attempts < ?""",
                (State.RUNNING.value, now, now, job_id, State.QUEUED.value, MAX_ATTEMPTS),
            )
            connection.execute(
                """INSERT INTO job_events
                   (id, job_id, event_type, from_state, to_state, details_json, created_at)
                   VALUES (?, ?, ?, ?, ?, ?, ?)""",
                (str(uuid4()), job_id, "worker_claimed", State.QUEUED.value,
                 State.RUNNING.value, json.dumps({"worker": "offline"}), now),
            )
            updated = connection.execute("SELECT * FROM jobs WHERE id = ?", (job_id,)).fetchone()
        return self._job_dict(updated)

    def heartbeat(self, job_id: str) -> bool:
        """Refresh the lease for a currently running job."""
        now = utc_now()
        with self._connect() as connection:
            cursor = connection.execute(
                "UPDATE jobs SET heartbeat_at = ? WHERE id = ? AND state = ?",
                (now, job_id, State.RUNNING.value),
            )
            if cursor.rowcount:
                return True
            exists = connection.execute(
                "SELECT 1 FROM jobs WHERE id = ?", (job_id,)
            ).fetchone()
        if exists is None:
            raise JobNotFoundError(job_id)
        return False

    def reap_stale_jobs(self, now: str, timeout_seconds: float) -> int:
        """Fail running jobs whose last heartbeat (or legacy updated_at) is stale."""
        if timeout_seconds <= 0:
            raise ValueError("timeout_seconds must be positive")
        try:
            cutoff = (
                datetime.fromisoformat(now) - timedelta(seconds=timeout_seconds)
            ).isoformat()
        except (TypeError, ValueError) as exc:
            raise ValueError("now must be an ISO-8601 timestamp") from exc

        reaped = 0
        with self._connect() as connection:
            connection.execute("BEGIN IMMEDIATE")
            rows = connection.execute(
                """SELECT id, state FROM jobs
                   WHERE state = ?
                     AND COALESCE(heartbeat_at, updated_at) < ?
                   ORDER BY created_at, id""",
                (State.RUNNING.value, cutoff),
            ).fetchall()
            for row in rows:
                attempts_row = connection.execute(
                    "SELECT attempts FROM jobs WHERE id = ?", (row["id"],)
                ).fetchone()
                attempts = int(attempts_row["attempts"]) if attempts_row else MAX_ATTEMPTS
                target = State.QUEUED if attempts < MAX_ATTEMPTS else State.FAILED
                transition(State(row["state"]), target)
                error_code = None if target == State.QUEUED else "JOB_TIMEOUT"
                connection.execute(
                    """UPDATE jobs
                       SET state = ?, error_code = ?, heartbeat_at = NULL, updated_at = ?
                       WHERE id = ? AND state = ?""",
                    (target.value, error_code, now, row["id"], State.RUNNING.value),
                )
                connection.execute(
                    """INSERT INTO job_events
                       (id, job_id, event_type, from_state, to_state, details_json, created_at)
                       VALUES (?, ?, ?, ?, ?, ?, ?)""",
                    (str(uuid4()), row["id"], "job_lease_expired",
                     State.RUNNING.value, target.value,
                     json.dumps({"error_code": error_code, "retry": target == State.QUEUED,
                                 "attempts": attempts}), now),
                )
                reaped += 1
        return reaped

    def finish_job(
        self, job_id: str, *, result: dict[str, Any] | None = None,
        error_code: str | None = None, error_class: str | None = None,
    ) -> dict[str, Any]:
        if (result is None) == (error_code is None):
            raise ValueError("Provide exactly one of result or error_code")
        if error_class is not None and (
            not isinstance(error_class, str)
            or not re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]{0,79}", error_class)
        ):
            raise ValueError("error_class must be a class name, not exception text")
        if error_code is None and error_class is not None:
            raise ValueError("error_class is only valid for failed jobs")
        now = utc_now()
        target = State.SUCCEEDED if error_code is None else State.FAILED
        with self._connect() as connection:
            row = connection.execute("SELECT state FROM jobs WHERE id = ?", (job_id,)).fetchone()
            if row is None:
                raise JobNotFoundError(job_id)
            current = State(row["state"])
            transition(current, target)
            connection.execute(
                "UPDATE jobs SET state = ?, result_json = ?, error_code = ?, updated_at = ? WHERE id = ?",
                (target.value, json.dumps(result, ensure_ascii=False) if result is not None else None,
                 error_code, now, job_id),
            )
            connection.execute(
                """INSERT INTO job_events
                   (id, job_id, event_type, from_state, to_state, details_json, created_at)
                   VALUES (?, ?, ?, ?, ?, ?, ?)""",
                (str(uuid4()), job_id, "worker_completed", current.value, target.value,
                 json.dumps(
                     {"error_code": error_code, **(
                         {"exception_class": error_class} if error_class else {}
                     )} if error_code else {"result_recorded": True}
                 ), now),
            )
        return self.get_job(job_id)

    def get_job(self, job_id: str) -> dict[str, Any]:
        with self._connect() as connection:
            row = connection.execute("SELECT * FROM jobs WHERE id = ?", (job_id,)).fetchone()
        if row is None:
            raise JobNotFoundError(job_id)
        return self._job_dict(row)

    def list_jobs(self, workspace_id: str, limit: int = 50) -> list[dict[str, Any]]:
        with self._connect() as connection:
            rows = connection.execute(
                "SELECT * FROM jobs WHERE workspace_id = ? ORDER BY created_at DESC LIMIT ?",
                (workspace_id, limit)).fetchall()
        return [self._job_dict(row) for row in rows]

    def list_events(self, job_id: str) -> list[dict[str, Any]]:
        self.get_job(job_id)
        with self._connect() as connection:
            rows = connection.execute(
                "SELECT * FROM job_events WHERE job_id = ? ORDER BY created_at, id",
                (job_id,)).fetchall()
        return [{
            "id": row["id"], "job_id": row["job_id"],
            "event_type": row["event_type"], "from_state": row["from_state"],
            "to_state": row["to_state"], "details": json.loads(row["details_json"]),
            "created_at": row["created_at"],
        } for row in rows]

    @staticmethod
    def _job_dict(row: sqlite3.Row) -> dict[str, Any]:
        return {
            "id": row["id"], "workspace_id": row["workspace_id"],
            "engagement_id": row["engagement_id"], "job_type": row["job_type"],
            "state": row["state"], "attempts": row["attempts"],
            "heartbeat_at": row["heartbeat_at"], "input": json.loads(row["input_json"]),
            "result": json.loads(row["result_json"]) if row["result_json"] else None,
            "error_code": row["error_code"], "created_at": row["created_at"],
            "updated_at": row["updated_at"],
        }
