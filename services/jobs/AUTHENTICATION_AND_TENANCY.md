# PFORGE Job Service: Authentication and Workspace Isolation Contract

Status: design contract for the next integration milestone. This document does not claim that the Python service is authenticated or production-ready.

## Current boundary

The FastAPI service in this directory is a local SQLite development adapter. It accepts caller-supplied workspace and engagement UUIDs, has no user authentication, does not consult Supabase, and must not be exposed to a network or used as a production API. Its three accepted job types are limited to `document_review`, `sarif_import`, and `report_generation`. Jobs remain awaiting approval. No worker runs and no target is contacted.

The Next.js application already verifies browser sessions with Supabase `auth.getClaims()` and uses the user's session-bound Supabase client. Workspace authorization is enforced by the existing database RLS policies and role-checking functions. The Python service must not create a parallel tenant or role system.

## Required production request path

1. A signed-in user sends a request to a Next.js server route using the existing browser session.
2. The route verifies the user with the existing `getVerifiedUser()` helper. Never trust a user ID supplied in JSON, headers, or query parameters.
3. The route uses its session-bound Supabase client to verify that the requested engagement belongs to the requested workspace and that the user has the role required to submit the selected job.
4. The route creates the job in `public.assessment_jobs` using the user's authenticated Supabase context. RLS remains authoritative. The database sets `created_by` from the verified identity and checks the composite engagement/workspace relationship.
5. Owner/admin approval is performed only through `public.decide_assessment_job_approval`. The database checks workspace role, pending state, and prevents the submitter from approving their own request.
6. Only after a separate, reviewed execution design exists may an approved job be handed to a worker. Approval alone is not execution authorization and does not start a worker in the current implementation.

## Python service integration decision

Preferred first integration: keep identity-sensitive job creation and approval in Next.js/Supabase. The Python service should initially receive only a server-created job identifier and retrieve permitted job data through a narrowly scoped, authenticated server-to-server interface. Do not forward browser cookies to Python. Do not accept a caller-provided `workspace_id` as proof of membership.

If direct user-to-Python access is later required, implement all of the following before enabling it:

- Verify Supabase access tokens cryptographically against the project's published JWKS, with issuer, audience, expiry, not-before, and subject checks. Support only explicitly configured signing algorithms; do not silently fall back to unverified JWT decoding.
- Resolve the authenticated subject to workspace membership using the existing Supabase database policies/functions. A valid JWT alone does not prove workspace membership.
- Use the user's JWT with a publishable/anon key for RLS-governed queries wherever possible. Never expose or embed a service-role key in the browser, mobile client, logs, job payloads, or repository.
- If a privileged server-side credential is ever unavoidable, isolate it to a narrowly scoped server-only component, minimize privileges, and independently re-check the user's identity, workspace membership, role, and engagement relationship for every operation. Never let it bypass authorization merely because a request reached the Python service.
- Derive actor identity from verified claims. Ignore or reject caller-supplied actor IDs.
- Apply request-size limits, strict schemas, rate limits, private no-store responses, and structured security audit events.
- Test missing, malformed, expired, wrong-issuer, wrong-audience, and wrong-signature tokens; revoked or removed workspace membership; viewer/member/admin/owner permissions; cross-workspace job and engagement IDs; and approval by the original submitter.
- Keep the local SQLite adapter isolated from production configuration. Startup must fail closed if someone attempts to run it in a production environment.

## Workspace isolation invariants

- A job's workspace is authoritative and immutable after creation.
- The engagement must belong to that same workspace, enforced by the existing composite foreign key.
- Every read, event lookup, approval, and future result write must be scoped to the job and workspace and checked against the authenticated actor's membership.
- UUID unpredictability is not authorization.
- Do not return different-workspace records, including through event endpoints; use a consistent not-found response where disclosure would reveal record existence.
- Do not use a service-role client as a shortcut around RLS.
- Approval and execution are separate states. The current approved transition only queues the record; there is no worker.

## Explicit non-goals

This contract does not add live scanning, target discovery, network requests to user-supplied hosts, exploit validation, browser automation, or arbitrary command execution. It also does not claim that the current SQLite adapter is secure for multi-user deployment.
