# PFORGE Job Service (development foundation)

This package adds a local FastAPI registry for non-executing workflow jobs. It currently supports registration and retrieval of document review, SARIF import, and report generation jobs. New jobs are recorded as awaiting_approval; this first slice does not approve, execute, or schedule jobs.

## Run locally

From the repository root:

    py -m venv .venv
    .venv\Scripts\Activate.ps1
    py -m pip install -r services/jobs/requirements.txt
    $env:PFORGE_JOBS_DB = "services/jobs/pforge_jobs.sqlite3"
    py -m uvicorn services.jobs.api:app --host 127.0.0.1 --port 8010

Open the interactive API documentation at http://127.0.0.1:8010/docs.

## API

- GET /health: process health check.
- POST /jobs: register a supported non-executing job; response is awaiting_approval.
- GET /jobs?workspace_id=<uuid>: list jobs for a workspace identifier.
- GET /jobs/{job_id}: retrieve one job.
- GET /jobs/{job_id}/events: retrieve its append-only event history.

Example request body:

    {
      "workspace_id": "00000000-0000-4000-8000-000000000001",
      "engagement_id": "00000000-0000-4000-8000-000000000002",
      "job_type": "sarif_import",
      "input": {"source_label": "local-demo.sarif"}
    }

## Security boundary

This is a local development adapter only. It has no authentication or Supabase RLS integration, so it must remain bound to loopback (127.0.0.1) and must not be exposed to a LAN, public network, or production. The API also rejects requests whose direct ASGI peer address is not a loopback IP. This is defense-in-depth, not a substitute for binding the server to 127.0.0.1; do not place it behind a public reverse proxy. Workspace and engagement UUIDs are identifiers supplied by the caller, not verified authorization. Do not put secrets or sensitive evidence in job input.

Production integration must authenticate the user through the existing Next.js/Supabase session, verify workspace membership and engagement ownership server-side, and persist jobs/events through the existing Supabase workspace model and RLS. This adapter does not perform scans, contact targets, execute commands, approve jobs, or run background workers. Those capabilities are not implied by a job state.


## Security regression tests

The Python test suite includes static migration-contract checks for the database
security invariants: the job-type allowlist, engagement/workspace relationship,
client grants, immutable submitted inputs, owner/admin approval, submitter
self-approval prevention, and workspace-bound event records.

These checks detect accidental removal of important SQL guards, but they are
not a substitute for applying the migrations to a disposable PostgreSQL test
database and exercising RLS with multiple authenticated workspace roles.


## Isolated service-authentication primitives

`service_auth.py` contains a dependency-free HMAC-SHA-256 signing and verification
primitive plus a SQLite replay-ID store. Its tests cover request-field binding,
freshness, malformed signatures, and replay rejection across store reopen.

These primitives are **not wired to FastAPI** and do not authenticate the current
job API. The current API remains loopback-only and unauthenticated. The SQLite
replay store is a local test/development implementation, not a shared multi-instance
production replay database. A valid service signature would still need to be
followed by an authoritative job lookup and workspace/approval validation.


The isolated authentication primitives also expose a keyring verifier that selects
a configured secret by key ID and rejects unknown IDs. This supports testing a
rotation window where both current and previous keys are temporarily configured.
It does not provision, store, rotate, or revoke real secrets; those responsibilities
belong to a reviewed server-side secret-management integration.
