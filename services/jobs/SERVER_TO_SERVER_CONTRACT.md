# PFORGE Python Service: Server-to-Server Integration Contract

Status: implemented local-development handoff. This document describes the
current HMAC boundary and its limits; it is not a production deployment claim.

## Current implementation

The Next.js application and Supabase database remain authoritative for user
identity, workspace membership, engagement ownership, job creation and approval.
The browser never receives the service HMAC credential.

After an owner/admin other than the submitter approves a job, the Next.js
`/api/assessment-jobs/dispatch` route re-reads the job through the verified
user's session-bound Supabase client. It accepts only an approved, queued job
with an allowlisted type and sends a signed request to a loopback-only Python
FastAPI service.

The Python service verifies HMAC-SHA-256, key ID, timestamp, request ID,
content type, method, path and exact body digest. It uses a local SQLite replay
store and job store. A local worker processes only bounded offline artifacts.
It does not contact assessment targets, execute submitted source code, or invoke
shell commands.

When configured, the worker sends a signed callback to the fixed local Next.js
`/api/internal/assessment-jobs/result` route. The route verifies the HMAC and
calls the service-role-only `record_assessment_job_result` RPC. The final
projection migration creates at most 200 finding/evidence pairs in the same
transaction as the terminal job result. Projected findings are
`ai_assisted` / `needs_review` and explicitly unvalidated.

## HMAC request contract

The signed canonical request contains:

- protocol version `PFORGE-SERVICE-V1`
- key ID
- HTTP method
- fixed endpoint path
- Unix timestamp
- unique request ID
- exact content type
- SHA-256 digest of the exact raw request body

The signature is HMAC-SHA-256 and is compared in constant time. Requests outside
the five-minute timestamp window, unknown key IDs, malformed signatures, body
changes, unsupported schemas and replayed request IDs are rejected. The Next.js
dispatcher only accepts loopback service URLs. The worker callback is restricted
to the fixed local Next.js callback path and does not follow redirects.

Generate secrets outside the repository and keep them only in server-side
environment configuration. Never put them in browser bundles, local storage,
job metadata, logs, source control, or client-visible environment variables.
The Supabase service-role key is used only by the server-only callback module
to invoke the restricted result RPC.

## Result callback and provenance

The callback accepts only a known job/workspace UUID pair, a terminal state,
bounded object metadata and a matching error-code shape. The database function
requires the `service_role`, checks that the job is approved and awaiting a
terminal result, consumes the request ID, and persists the result atomically.
Migration `202612240007_project_assessment_results_to_findings.sql` replaces
the initial callback function with the transactional finding/evidence
projection. Retries cannot create duplicate projections because a completed
job cannot be finalized again and request IDs are unique.

A service signature proves possession of the service credential, not the
truth of an analysis result. The callback never marks findings
`tool_verified`; human validation remains required.

## Verification status and remaining production work

Repository tests cover HMAC validation, replay protection, request schemas,
worker boundaries, artifact limits and static SQL migration contracts. GitHub
Actions runs Python tests, frontend lint/build/auth smoke tests and CodeQL.
These checks do not replace live integration tests against a disposable
PostgreSQL/Supabase-compatible database with multiple authenticated workspace
roles.

The Python adapter remains a single-process, local SQLite development service.
Before production use, replace it with a separately reviewed deployment and
durable distributed queue, add operational secret rotation/revocation, retry
and monitoring procedures, and test concurrency, crash recovery, rollback and
cross-workspace isolation. Do not expose the local adapter publicly.

## Explicit non-goals

This handoff does not implement live scanning, network probing, target discovery,
exploitation, browser automation, arbitrary URL fetching, shell execution, or
an unrestricted plugin/tool runner. Approval of an offline artifact job does
not authorize target interaction.
