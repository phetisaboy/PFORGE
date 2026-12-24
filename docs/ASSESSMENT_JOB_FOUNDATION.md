# PFORGE assessment job foundation

## Status

The assessment-job workflow is implemented as a bounded development foundation on
`feature/pforge-job-service`. It includes workspace-scoped Supabase job records,
database-enforced approval, a Next.js authenticated dispatcher, a loopback-only
FastAPI/SQLite adapter, an offline worker, and a signed result callback.

This is not a production worker deployment. The Python service is local-development
only and does not contact assessment targets, execute submitted code, or invoke shell
commands.

## Data model

- `assessment_jobs`: one record per submitted job, tied to an existing workspace
  and engagement using the composite engagement/workspace key.
- `assessment_job_events`: database-generated append-only history.
- Supported job types: `document_review`, `sarif_import`,
  `report_generation`, and `domain_review`.
- New jobs begin in `awaiting_approval` with approval `pending`.
- An optional idempotency key is unique within a workspace.
- Input and result metadata are bounded JSON objects. They are not secret storage
  and must not contain credentials or access tokens.

## Authorization and dispatch

RLS allows workspace members to read jobs and events. Workspace editors
(owner, admin, member) can submit jobs. Inserts must be authored by the
authenticated user and must start in the approval-pending state.

Authenticated clients receive no direct update or delete privileges on jobs and no
write privileges on events. The database approval function is restricted to
workspace owners/admins, checks the pending state, records the deciding user and
timestamp, and prevents the submitter from approving their own request.

The Next.js dispatch route verifies the signed-in user and reads the selected job
through the user's session-bound Supabase client. It dispatches only an approved,
queued, allowlisted job to a configured loopback URL, signing the exact request
with HMAC-SHA-256. The browser never receives the service credential.

The Python adapter verifies the HMAC request, timestamp, key ID, body digest and
replay identifier. Its SQLite store and worker process only bounded, supplied
artifacts. The worker's result callback is restricted to the fixed local Next.js
callback URL and is also HMAC-signed. The Next.js callback verifies the signature
and invokes a service-role-only database function.

## Result persistence

The result callback is replay-protected and accepts only terminal states and
bounded JSON metadata. Migration
`202612240007_project_assessment_results_to_findings.sql` replaces the initial
callback function with an atomic result projection. Successful job findings are
copied into `engagement_findings` as `ai_assisted` / `needs_review`, with
`validated: false`, and linked evidence notes are created. The projection never
sets `tool_verified`. The database migration contract is covered by static tests;
live Supabase integration has not been performed.

## Apply order

Apply the workspace, engagement, task, findings/evidence, and assessment-review
migrations first. Then apply the assessment-job migrations in timestamp order:

1. `202612240001_assessment_job_foundation.sql`
2. `202612240002_assessment_job_approval.sql`
3. `202612240003_prevent_assessment_job_self_approval.sql`
4. `202612240004_assessment_job_event_accuracy.sql`
5. `202612240005_assessment_job_result_callback.sql`
6. `202612240006_domain_review_job_type.sql`
7. `202612240007_project_assessment_results_to_findings.sql`

The full ordered list is maintained in `frontend/SUPABASE_SETUP.md`. These
migrations are prepared in the repository only; they have not been applied to
the user's Supabase project.

## Current limitations

- The FastAPI service uses a local SQLite store and is not a production,
  horizontally scaled, multi-tenant service.
- The Python service does not independently authenticate human users or query
  Supabase. Next.js/Supabase remains authoritative for user identity, workspace
  membership, engagement ownership and approval.
- The local worker handles offline artifact jobs only. It does not scan targets,
  make external network requests, execute submitted code, or run shell commands.
- Cloud and network reviews consume operator-supplied exports, not live provider
  or network integrations.
- Static SQL contract tests do not replace disposable-database integration tests,
  multi-user RLS tests, concurrency tests or operational rollback verification.
- Do not expose the local adapter publicly or connect it to production data.

## Next engineering gate

Before production use, replace the local SQLite adapter with a separately reviewed
service deployment, add durable distributed claiming/retries and operational
monitoring, test the full migration sequence against a disposable Supabase-compatible
database with multiple workspace roles, and complete a production security review.
Any future live integration must have its own explicit authorization, scope,
approval and non-destructive execution design.
