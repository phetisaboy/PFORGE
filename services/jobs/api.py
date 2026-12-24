"""Local development API for PFORGE's non-executing job registry.

Authentication and Supabase RLS integration are intentionally not faked here.
Do not expose this development adapter to a network or production environment.
"""
from __future__ import annotations
import ipaddress
import json
import os
import time
from pathlib import Path
from typing import Any, Literal
from uuid import UUID
from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field
from .service_auth import AuthenticationError, ReplayStore, verify_keyring_request
from .store import JobNotFoundError, JobStore
from .engines import list_engines

class JobCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    workspace_id: UUID
    engagement_id: UUID
    job_type: Literal["document_review", "sarif_import", "report_generation", "domain_review"]
    input: dict[str, Any] = Field(default_factory=dict)

class DispatchEnvelope(BaseModel):
    model_config = ConfigDict(extra="forbid")
    job_id: UUID
    workspace_id: UUID
    engagement_id: UUID
    job_type: Literal["document_review", "sarif_import", "report_generation", "domain_review"]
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
    description=("Loopback-only development service for approved offline artifact-processing jobs. "
                 "No target activity, network scanning, or command execution is supported."),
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


def _service_keyring() -> dict[str, bytes]:
    raw = os.getenv("PFORGE_SERVICE_HMAC_KEYS", "")
    if not raw:
        raise HTTPException(status_code=503, detail="Service authentication is not configured")
    try:
        parsed = json.loads(raw)
        if not isinstance(parsed, dict) or not parsed:
            raise ValueError("empty keyring")
        keyring = {key: bytes.fromhex(value) for key, value in parsed.items()
                    if isinstance(key, str) and isinstance(value, str)}
        if len(keyring) != len(parsed) or any(len(secret) < 32 for secret in keyring.values()):
            raise ValueError("invalid key material")
        return keyring
    except (ValueError, TypeError, json.JSONDecodeError) as exc:
        raise HTTPException(status_code=503, detail="Service authentication configuration is invalid") from exc


@app.post("/internal/dispatch", status_code=202)
async def dispatch_approved_job(request: Request) -> dict[str, Any]:
    """Accept only signed handoffs from the authenticated Next.js approval boundary."""
    raw_body = await request.body()
    if len(raw_body) > 72 * 1024:
        raise HTTPException(status_code=413, detail="Dispatch envelope is too large")
    key_id = request.headers.get("x-pforge-key-id", "")
    timestamp_text = request.headers.get("x-pforge-timestamp", "")
    request_id = request.headers.get("x-pforge-request-id", "")
    signature = request.headers.get("x-pforge-signature", "")
    content_type = request.headers.get("content-type", "")
    try:
        timestamp = int(timestamp_text)
        replay_path = os.getenv("PFORGE_REPLAY_DB", "pforge_replay.sqlite3")
        verify_keyring_request(
            _service_keyring(), key_id=key_id, method="POST", path="/internal/dispatch",
            timestamp=timestamp, request_id=request_id, content_type=content_type,
            body=raw_body, signature=signature,
            replay_store=ReplayStore(Path(replay_path)),
            max_age_seconds=300,
        )
    except (ValueError, AuthenticationError) as exc:
        raise HTTPException(status_code=401, detail="Invalid or replayed service request") from exc

    try:
        payload = DispatchEnvelope.model_validate_json(raw_body)
        input_size = serialized_input_size(payload.input)
    except (ValueError, TypeError) as exc:
        raise HTTPException(status_code=422, detail="Invalid dispatch envelope") from exc
    if input_size > MAX_INPUT_BYTES:
        raise HTTPException(status_code=413, detail="Job input exceeds 64 KiB")
    try:
        job = store.create_dispatched_job(
            job_id=str(payload.job_id), workspace_id=str(payload.workspace_id),
            engagement_id=str(payload.engagement_id), job_type=payload.job_type,
            input_data=payload.input,
        )
    except ValueError as exc:
        raise HTTPException(status_code=409, detail="Job ID conflicts with an existing dispatch") from exc
    return {"accepted": True, "job_id": job["id"], "state": job["state"]}


@app.get("/engines")
def get_assessment_engines() -> list[dict[str, object]]:
    """Expose the eight registered artifact-review engine contracts."""
    return list_engines()
