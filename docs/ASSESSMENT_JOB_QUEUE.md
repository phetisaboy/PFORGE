# PFORGE Assessment Job Queue

## Current supported job types

The authenticated Pentests workspace can submit three record-processing requests:

- `document_review`: request review of documents supplied to the workspace.
- `sarif_import`: request ingestion of a supplied SARIF document.
- `report_generation`: request a report from records already saved in PFORGE.

The Pentests page displays the selected workspace's recent jobs and event history. Workspace owners/admins can approve or reject pending requests. A submitter cannot decide their own request. Approval changes the state to `queued`; rejection changes it to `cancelled`.

**Queued does not mean running.** No production worker, scanner, target connector, or result callback is connected by this foundation.

## Request flow

1. The browser calls the Next.js route using the existing authenticated session.
2. The route resolves the verified user and uses a session-bound Supabase client.
3. RLS checks workspace membership and the allowed submitter role.
4. A composite foreign key ensures the engagement belongs to the selected workspace.
5. The database records the submission and its event.
6. An owner/admin who did not submit the request decides approval through the database function.
7. Approval queues the request but does not execute it.

## API

- `GET /api/assessment-jobs?workspaceId=<uuid>`: list up to 100 jobs and up to 500 related events.
- `POST /api/assessment-jobs`: submit one of the three allowlisted job types.
- `POST /api/assessment-jobs/approval`: approve or reject a pending request.

Submission accepts only `workspaceId`, `engagementId`, `jobType`, `inputMetadata`, and `idempotencyKey`. Reusing an idempotency key with identical request content returns the existing job; reusing it with different content returns a conflict.

## Database protections

- Workspace and engagement relationships are enforced by foreign keys.
- RLS governs reads and submissions.
- Authenticated clients have no direct update/delete rights on jobs and no write rights on event history.
- Approval is performed by a narrowly scoped database function, which checks owner/admin role, pending state, and submitter identity.
- Submitted job identity and input metadata are immutable after creation.
- Event history records submissions, approval decisions, state changes, and actual result-field changes. Timestamp-only or no-op updates do not create fake result events.

## Remaining integration work

A production worker must not trust browser-supplied workspace IDs or actor identity. It needs a separately reviewed server-to-server authentication design, least-privilege database access, idempotent claiming, bounded payload handling, durable retries, cancellation semantics, and result provenance. Any future worker must preserve workspace isolation and must not infer authorization to interact with a target from a queued job.

The local SQLite FastAPI adapter remains loopback-only and unauthenticated. It is not a production worker or a substitute for Supabase authorization.
