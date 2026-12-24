# PFORGE assessment job foundation

## Status

The first Supabase persistence migration is present on `feature/pforge-job-service`.
It adds a workspace-scoped job record and database-generated event history.
It does not connect the local FastAPI adapter to Supabase and does not execute
assessment tools.

## Data model

- `assessment_jobs`: one record per submitted job, tied to an existing
  workspace and engagement using the composite engagement/workspace key.
- `assessment_job_events`: database-generated history for submission and
  later approval/status/result changes.
- Job types are deliberately limited to `document_review`, `sarif_import`,
  and `report_generation`.
- New jobs begin in `awaiting_approval` with approval `pending`.
- An optional idempotency key is unique within a workspace.
- Input and result metadata are bounded JSON objects. They are not secret
  storage and must not contain credentials or access tokens.

## Authorization

RLS allows workspace members to read jobs and events. Workspace editors
(owner, admin, member) can submit jobs. Inserts must be authored by the
authenticated user and must start in the approval-pending state.

Authenticated clients receive no update or delete privileges on jobs and no
write privileges on events. The database trigger records events. A separate
approval migration adds `decide_assessment_job_approval`, a row-locking RPC
restricted to authenticated workspace owners/admins. It accepts only
`approved` or `rejected`, records the deciding user and timestamp, and moves
approved jobs to `queued` or rejected jobs to `cancelled`. Queueing is only a
persisted state change; no worker consumes the queue yet.

## Apply order

Apply this migration after the existing workspace, engagement, and task
orchestration migrations in the PFORGE Supabase project. It is forward-only
and does not rewrite existing engagement, finding, evidence, task, or CTF
Arena data.

## Current limitations

- The FastAPI SQLite adapter remains a local development adapter.
- It does not authenticate users or enforce Supabase workspace membership.
- The Supabase migration is not yet wired into the FastAPI service.
- There is no approval endpoint, worker, scanner, target contact, or live
  assessment execution.
- Do not expose the local adapter publicly or connect it to production data.

## Next engineering gate

Next implement immutable state-transition enforcement, idempotent queue
handoff, and workspace-scoped API access for the service. Only approved,
explicitly supported non-executing jobs may be considered for a worker until
the execution architecture receives a separate security review.
