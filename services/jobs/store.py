"""SQLite-backed development store for PFORGE jobs and append-only events.

This is a local development adapter, not the production multi-tenant store.
Production persistence must use the existing Supabase workspace model and RLS.
"""
from __future__ import annotations
import json
import sqlite3
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from uuid import uuid4
from .lifecycle import State, transition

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
                    state TEXT NOT NULL, input_json TEXT NOT NULL,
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
            "state": row["state"], "input": json.loads(row["input_json"]),
            "result": json.loads(row["result_json"]) if row["result_json"] else None,
            "error_code": row["error_code"], "created_at": row["created_at"],
            "updated_at": row["updated_at"],
        }
