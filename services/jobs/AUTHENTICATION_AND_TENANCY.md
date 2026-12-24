# PFORGE Job Service: Authentication and Workspace Isolation

Status: authenticated Next.js/Supabase job authorization with a signed,
loopback-only Python development adapter. The Python process itself does not
authenticate human users and is not production-ready.

## Current boundary

The Next.js application verifies browser sessions with the existing
`getVerifiedUser()` helper and uses the user's session-bound Supabase client
for workspace-scoped job reads, submissions, approvals and dispatch eligibility.
Supabase RLS and database functions remain authoritative for workspace
membership, role checks, engagement ownership and approval.

The dispatch route re-reads the approved job through that session-bound client.
It signs a narrowly scoped job envelope with HMAC-SHA-256 and sends it only to
a configured loopback Python service. The Python service verifies the HMAC,
timestamp, key ID, request digest and replay ID. It does not accept browser
cookies or a user-supplied actor ID as proof of authorization.

The Python service uses local SQLite and a single-process worker for bounded
offline jobs only. It does not independently query Supabase or enforce human
workspace membership. Its trust comes from the authenticated Next.js dispatch
boundary and the shared server-only HMAC secret. Never expose this local
adapter publicly.

## Request and approval path

1. A signed-in user submits a job through the Next.js route.
2. The route verifies the user and uses the session-bound Supabase client.
3. RLS checks workspace membership and the allowed submitter role; a composite
   foreign key ensures the engagement belongs to the selected workspace.
4. The database sets the submitter identity from the authenticated session and
   creates the job in `awaiting_approval`.
5. A workspace owner/admin other than the submitter approves or rejects the job
   through the restricted database function.
6. The dispatch route verifies that the job is approved, queued and allowlisted
   before sending the signed handoff to the loopback service.
7. The local worker processes only the supported offline module and can return
   a signed callback to the fixed Next.js result route.
8. The callback verifies the HMAC and uses a server-only Supabase service-role
   client solely to invoke the restricted result RPC. The RPC checks the
   approved job/workspace pair and persists the terminal result and any
   unverified finding/evidence projection atomically.

## Workspace isolation invariants

- A job's workspace and engagement are bound by a composite foreign key.
- Job identity and input metadata are immutable after creation.
- Authenticated clients cannot directly update/delete jobs or write event rows.
- Approval is owner/admin-only and the submitter cannot approve their own job.
- Dispatch re-reads the job through the user's RLS session; browser-supplied
  workspace IDs do not establish authorization.
- The result callback is HMAC-authenticated and service-role-only at the
  database function boundary. The callback must match the job and workspace.
- Projected findings remain `ai_assisted`, `needs_review` and
  `validated: false`; the callback cannot assign `tool_verified`.
- UUID unpredictability is not authorization, and a service signature does not
  prove that a finding is correct.
- Approval of an offline artifact job does not authorize target interaction.

## Secret handling

Generate the HMAC secret outside the repository and configure it only in
server-side environment variables for the Next.js app and local Python service.
The Supabase service-role key is read only by the server-only callback module.
Never expose either credential through `NEXT_PUBLIC_*`, browser bundles,
local storage, job metadata, logs, or source control. Missing or malformed
configuration fails closed.

## Verification and remaining production work

Tests cover signature validation, replay protection, strict request schemas,
bounded inputs, local worker behavior and static SQL migration contracts.
GitHub Actions runs frontend lint/build/authentication smoke tests, Python
service tests and CodeQL. These checks do not prove live Supabase RLS behavior,
database transaction semantics, or multi-user isolation.

Before production use, replace the local SQLite adapter with a separately
reviewed deployment, add durable distributed job claiming/retries, monitoring,
secret rotation/revocation operations, and test against a disposable
PostgreSQL/Supabase-compatible database using multiple authenticated workspace
roles. Test cross-workspace IDs, membership changes, concurrent callbacks,
crash recovery and rollback behavior.

## Explicit non-goals

The current service does not implement live scanning, target discovery,
network requests to user-supplied hosts, exploit validation, browser automation,
arbitrary command execution or post-exploitation. No job approval or HMAC
signature expands that capability boundary.
