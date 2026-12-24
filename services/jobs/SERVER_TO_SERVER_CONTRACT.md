# PFORGE Python Service: Server-to-Server Integration Contract

Status: design-only. This document defines the minimum trust boundary for a future integration. It does not add an authenticated endpoint, credential, worker, or production deployment.

## Current implementation

The Python FastAPI application is an unauthenticated, loopback-only SQLite development adapter. It accepts caller-provided workspace and engagement identifiers, stores only the three allowlisted non-executing job types, and leaves every new job awaiting approval. It is not connected to Supabase and must not be used as the production service.

The Next.js routes and Supabase database remain the authority for user identity, workspace membership, engagement ownership, job creation, and approval.

## First integration shape

Use a one-way, server-to-server handoff after Next.js has created and authorized a job:

1. The browser authenticates to Next.js using the existing Supabase session.
2. Next.js verifies the session and the user's workspace role, then creates the job through the session-bound Supabase client.
3. An owner/admin approval is recorded through the database approval function. The submitter cannot approve their own request.
4. A separately reviewed server-side dispatcher may send the approved job identifier to the Python service. The browser never calls this interface and never receives its credential.
5. The Python service retrieves the authoritative job record through a narrowly scoped server-side interface. It must not trust workspace IDs, engagement IDs, actor IDs, job types, or approval states copied from the handoff body.
6. Results, if later supported, are submitted against the same immutable job identifier and validated by Next.js/Supabase before persistence.

Approval is not permission to perform arbitrary target activity. The current allowlist remains document_review, sarif_import, and report_generation, with no target contact or command execution.

## Request authentication requirements

Before implementing any network-facing service endpoint, a security review must choose and document one authentication mechanism. For a shared-secret HMAC design, all of the following are mandatory:

- Use a high-entropy secret generated outside the repository and stored only in server-side secret storage. Never place it in browser bundles, local storage, job metadata, logs, source control, or client-visible environment variables.
- Use HMAC-SHA-256 over a precisely specified canonical request representation. Define the method, path, timestamp, unique request identifier, content type, and exact raw body bytes as signed fields. Do not sign an ambiguously re-serialized JSON object.
- Compare signatures in constant time. Reject malformed encodings and unknown key identifiers.
- Enforce a short timestamp acceptance window and maintain a shared, durable replay/idempotency record for request identifiers. A process-local cache is insufficient when multiple instances exist.
- Bind each request to one permitted operation and one immutable job ID. Never allow the caller to choose an arbitrary workspace, actor, permission, callback URL, or destination.
- Enforce strict request schemas, a small body limit, content-type validation, rate limits, and private no-store responses.
- Support key rotation with an explicit active key ID and bounded overlap. Revocation must take effect without redeploying client code.
- Fail closed when authentication configuration is missing, invalid, expired, or inconsistent. Do not fall back to unauthenticated access or forwarded browser cookies.
- Do not trust X-Forwarded-* headers for caller identity. If a trusted proxy is ever introduced, its exact trust configuration must be separately reviewed.
- Keep secrets out of exception text, traces, audit summaries, and returned errors.

A signed request proves possession of a service credential, not user authorization. The receiver must still load the job from the authoritative store and independently verify its status, job type, immutable identity, and workspace/engagement relationship.

## Result callback requirements

No result callback is implemented. Before adding one:

- Accept only a known job ID and a result schema appropriate to that job type.
- Verify the job is in the exact state required for result submission and that the result has not already been committed.
- Enforce a strict result-size limit and reject unknown fields, non-finite numbers, malformed encodings, and unsupported artifact references.
- Treat imported SARIF, document contents, filenames, URLs, and model-generated text as untrusted data. Do not interpret them as instructions or execute them.
- Persist the result and its audit event atomically, with idempotency and a durable correlation ID.
- Derive all workspace and engagement relationships from the stored job, never from callback-supplied identifiers.
- Preserve provenance: distinguish imported, user-supplied, AI-assisted, and independently verified data. A service signature does not make a finding verified.
- Ensure callback retries cannot duplicate findings, evidence, events, or state transitions.

## Required verification before network integration

- Valid signature and key ID accepted.
- Missing, malformed, altered, expired, and unknown-key signatures rejected.
- Replayed request IDs rejected across service instances.
- Wrong method, path, content type, body, job ID, and operation rejected.
- Pending, rejected, cancelled, failed, and already-completed jobs cannot be treated as approved work.
- Cross-workspace and mismatched engagement records cannot be read or written.
- Credential rotation and revocation tested.
- Oversized payloads, malformed JSON, non-finite numbers, and unknown fields rejected.
- Logs and error responses contain no credential material.
- Failure of the authoritative database or authorization check fails closed.

Static contract tests alone are not proof of authentication or tenant isolation. The implementation must be tested against a disposable PostgreSQL/Supabase-compatible environment with multiple authenticated workspace roles before it is described as production-ready.

## Explicit non-goals

This contract does not authorize or implement live scanning, network probing, target discovery, exploitation, browser automation, arbitrary URL fetching, shell execution, or an unrestricted plugin/tool runner. Those are not part of this service handoff milestone.
