"""Local development API for PFORGE's non-executing job registry.

Authentication and Supabase RLS integration are intentionally not faked here.
Do not expose this development adapter to a network or production environment.
"""
from __future__ import annotations
import ipaddress
import json
import os
from typing import Any, Literal
from uuid import UUID
from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field
from .store import JobNotFoundError, JobStore

class JobCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    workspace_id: UUID
    engagement_id: UUID
    job_type: Literal["document_review", "sarif_import", "report_generation"]
    input: dict[str, Any] = Field(default_factory=dict)

class JobResponse(BaseModel):
    model_config = ConfigDict(extra="allow")
    id: str
    workspace_id: str
    engagement_id: str
    job_type: str
    state: str
    input: dict[str, Any]
    result: dict[str, Any] | None = None
    error_code: str | None = None
    created_at: str
    updated_at: str

app = FastAPI(
    title="PFORGE Job Service", version="0.1.0",
    description=("Local development API for registering non-executing document and report jobs. "
                 "Jobs remain awaiting approval; no target activity or worker execution is performed."),
)
store = JobStore(os.getenv("PFORGE_JOBS_DB", "pforge_jobs.sqlite3"))
MAX_INPUT_BYTES = 64 * 1024


def serialized_input_size(input_data: dict[str, Any]) -> int:
    """Return the UTF-8 JSON payload size, not Python's repr() size."""
    try:
        encoded = json.dumps(
            input_data, ensure_ascii=False, separators=(",", ":"), allow_nan=False
        ).encode("utf-8")
    except (TypeError, ValueError, UnicodeEncodeError) as exc:
        raise ValueError("Job input must contain valid JSON values") from exc
    return len(encoded)

def is_loopback_client(host: str | None) -> bool:
    """Return whether an ASGI peer address is a loopback IP literal."""
    if not host:
        return False
    try:
        return ipaddress.ip_address(host).is_loopback
    except ValueError:
        return False


def assert_local_development_environment(environ: dict[str, str] | None = None) -> None:
    """Refuse to start the SQLite adapter in recognizable production runtimes."""
    values = os.environ if environ is None else environ
    production_markers = (
        values.get("NODE_ENV", "").lower() == "production",
        values.get("VERCEL") == "1",
        bool(values.get("K_SERVICE")),
        bool(values.get("FLY_APP_NAME")),
        bool(values.get("RAILWAY_ENVIRONMENT")),
        bool(values.get("RENDER")),
    )
    if any(production_markers):
        raise RuntimeError(
            "The SQLite PFORGE job adapter is local-development only; "
            "production startup is disabled."
        )

@app.middleware("http")
async def restrict_local_development_access(request: Request, call_next):
    """Keep the unauthenticated SQLite adapter inaccessible to remote peers."""
    peer = request.client.host if request.client else None
    if not is_loopback_client(peer):
        return JSONResponse(
            status_code=403,
            content={"detail": "Local development service accepts loopback clients only"},
        )
    return await call_next(request)


@app.on_event("startup")
def enforce_local_only_runtime() -> None:
    assert_local_development_environment()

@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok", "service": "pforge-job-service"}

@app.post("/jobs", response_model=JobResponse, status_code=201)
def create_job(payload: JobCreate) -> dict[str, Any]:
    try:
        input_size = serialized_input_size(payload.input)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    if input_size > MAX_INPUT_BYTES:
        raise HTTPException(status_code=413, detail="Job input exceeds 64 KiB")
    return store.create_job(
        workspace_id=str(payload.workspace_id),
        engagement_id=str(payload.engagement_id),
        job_type=payload.job_type, input_data=payload.input)

@app.get("/jobs", response_model=list[JobResponse])
def list_jobs(workspace_id: UUID, limit: int = Query(default=50, ge=1, le=100)) -> list[dict[str, Any]]:
    return store.list_jobs(str(workspace_id), limit)

@app.get("/jobs/{job_id}", response_model=JobResponse)
def get_job(job_id: UUID) -> dict[str, Any]:
    try:
        return store.get_job(str(job_id))
    except JobNotFoundError as exc:
        raise HTTPException(status_code=404, detail="Job not found") from exc

@app.get("/jobs/{job_id}/events")
def get_job_events(job_id: UUID) -> list[dict[str, Any]]:
    try:
        return store.list_events(str(job_id))
    except JobNotFoundError as exc:
        raise HTTPException(status_code=404, detail="Job not found") from exc
