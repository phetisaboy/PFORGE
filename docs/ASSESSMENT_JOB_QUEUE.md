# PFORGE Assessment Job Queue

## Supported job types

The authenticated Pentests workspace can submit four bounded offline-processing
requests:

- `document_review`: review documents and source snippets supplied to the workspace.
- `sarif_import`: normalize a supplied SARIF document.
- `report_generation`: generate a report from supplied records.
- `domain_review`: analyze a bounded artifact for one of the eight registered
  domains (web, API, network, cloud, source, dependency, container, infrastructure).

These jobs process supplied artifacts. They do not perform active target scanning,
exploit validation, shell execution, or live cloud/network assessment.

## Approval and execution

The Pentests page displays the selected workspace's recent jobs and event history.
Workspace owners/admins can approve or reject pending requests. A submitter cannot
decide their own request. Approval changes the database state to `queued`;
rejection changes it to `cancelled`.

**Queued does not mean running automatically.** The local worker runs only after
the approved job is explicitly dispatched through the authenticated Next.js route
to the loopback Python service. The Python adapter uses a local SQLite queue and
a single-process worker. This is a development workflow, not a production worker
deployment.

## Request flow

1. The browser calls the Next.js route using the existing authenticated session.
2. The route resolves the verified user and uses a session-bound Supabase client.
3. RLS checks workspace membership and the allowed submitter role.
4. A composite foreign key ensures the engagement belongs to the selected workspace.
5. The database records the submission and its event.
6. An owner/admin who did not submit the request decides approval through the
   database function.
7. The Next.js dispatcher re-reads the approved queued job through the user's
   RLS session and signs the handoff with HMAC-SHA-256.
8. The loopback-only Python service verifies the signature and replay identifier,
   stores the job locally, and the worker processes only the allowlisted offline
   module.
9. The worker sends a signed callback to the fixed local Next.js result route.
   The route verifies the HMAC and calls the service-role-only result RPC.
10. The result RPC stores the terminal state and, for successful findings,
    creates up to 200 `ai_assisted` / `needs_review` findings with linked evidence
    notes. Every projected result remains `validated: false`.

## API

- `GET /api/assessment-jobs?workspaceId=<uuid>`: list up to 100 jobs and up to
  500 related events.
- `POST /api/assessment-jobs`: submit one of the four allowlisted job types.
- `POST /api/assessment-jobs/approval`: approve or reject a pending request.
- `POST /api/assessment-jobs/dispatch`: dispatch an approved queued job to the
  configured loopback service.
- `POST /api/internal/assessment-jobs/result`: accept a bounded, replay-protected
  HMAC callback from the local worker.

Submission accepts only `workspaceId`, `engagementId`, `jobType`,
`inputMetadata`, and `idempotencyKey`. Reusing an idempotency key with identical
request content returns the existing job; reusing it with different content
returns a conflict.

## Database protections

- Workspace and engagement relationships are enforced by foreign keys.
- RLS governs reads and submissions.
- Authenticated clients have no direct update/delete rights on jobs and no write
  rights on event history.
- Approval is performed by a narrowly scoped database function, which checks
  owner/admin role, pending state, and submitter identity.
- Submitted job identity and input metadata are immutable after creation.
- Event history records submissions, approval decisions, state changes, and
  actual result-field changes. Timestamp-only or no-op updates do not create
  fake result events.
- The callback RPC is service-role-only, request-ID replay-protected, and
  idempotently projects findings and evidence in the same database transaction.
- Projected findings are never marked `tool_verified`.

## Remaining production work

The current Python adapter is loopback-only and uses local SQLite. It is not a
production multi-tenant service. Before production use, it needs a separately
reviewed deployment, durable distributed claiming/retries, monitoring, secret
rotation/revocation operations, concurrency and failure testing, and integration
tests against a disposable Supabase-compatible database with multiple workspace
roles. The local adapter must not be exposed publicly or treated as a substitute
for Supabase authorization.

No queued job implies permission to interact with a target. Any future live
integration requires its own explicit authorization, scope, approval, and
non-destructive execution design.
