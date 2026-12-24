# PFORGE Supabase setup

This project is intentionally configured for a NEW Supabase project. Do not reuse the Campus Meet project.

## 1. Install the SDKs

From the `frontend` directory:

```powershell
npm.cmd install @supabase/supabase-js @supabase/ssr
```

This updates `package.json` and `package-lock.json` together.

## 2. Create the project and configure local environment

1. Create a dedicated Supabase project for PFORGE.
2. In Project Settings -> API, copy the Project URL and publishable key.
3. Copy `.env.example` to `.env.local`.
4. Fill in `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, and `NEXT_PUBLIC_SITE_URL`.
5. Never expose a secret/service_role key in browser code or commit it.

## 3. Apply the database migrations

Open the SQL Editor in the new PFORGE Supabase project and run these migrations in order:

1. `supabase/migrations/202612160001_initial_workspace.sql`
2. `supabase/migrations/202612160002_harden_workspace_privileges.sql`
3. `supabase/migrations/202612160003_workspace_engagements.sql`
4. `supabase/migrations/202612170001_workspace_module_records.sql`
5. `supabase/migrations/202612170002_workspace_creation.sql`
6. `supabase/migrations/202612170003_workspace_integrations.sql`
7. `supabase/migrations/202612170004_workspace_onboarding.sql`
8. `supabase/migrations/202612170005_module_record_legacy_import.sql`
9. `supabase/migrations/202612170006_workspace_member_management.sql`
10. `supabase/migrations/202612170007_workspace_audit_logs.sql`
11. `supabase/migrations/202612190001_engagement_findings_evidence.sql`
12. `supabase/migrations/202612190002_engagement_task_orchestration.sql`
13. `supabase/migrations/202612190003_secure_task_transitions.sql`
14. `supabase/migrations/202612190004_private_evidence_storage.sql`
15. `supabase/migrations/202612190005_workspace_integration_registry.sql`
16. `supabase/migrations/202612190006_guard_task_state.sql`
17. `supabase/migrations/202612190007_guard_finding_provenance.sql`
18. `supabase/migrations/202612190008_harden_evidence_and_integrations.sql`
19. `supabase/migrations/202612190009_grant_module_legacy_import.sql`
20. `supabase/migrations/202612190010_align_evidence_delete_permissions.sql`
21. `supabase/migrations/202612190011_guard_integration_sync.sql`
22. `supabase/migrations/202612190012_engagement_agent_run_history.sql`
23. `supabase/migrations/202612190013_engagement_agent_run_events.sql`
24. `supabase/migrations/202612190014_assessment_review_events.sql`
25. `supabase/migrations/202612200001_assessment_review_engine_version_check.sql`
26. `supabase/migrations/202612240001_assessment_job_foundation.sql`
27. `supabase/migrations/202612240002_assessment_job_approval.sql`
28. `supabase/migrations/202612240003_prevent_assessment_job_self_approval.sql`
29. `supabase/migrations/202612240004_assessment_job_event_accuracy.sql`
30. `supabase/migrations/202612240005_assessment_job_result_callback.sql`
31. `supabase/migrations/202612240006_domain_review_job_type.sql`
32. `supabase/migrations/202612240007_project_assessment_results_to_findings.sql`

They create profiles, workspaces, workspace memberships, a new-user trigger, baseline RLS policies, restricted client privileges, workspace-scoped engagement records, workspace-scoped module inventory records, integration setup notes, shared onboarding checklist progress, idempotent legacy-record import identifiers, workspace member profile visibility, and audited role management, a metadata-only audit trail for engagement, module inventory, and membership changes, and normalized finding and evidence metadata tables with workspace isolation and audit events. The new evidence table stores references and metadata only; it does not upload or store file bytes. The planning-task migrations add queued/planning/approval/pause/completion states, event history and a database-enforced state-transition function; approvals are owner/admin-only at the database boundary. The workflow is explicitly planning-only and does not execute agents or interact with targets. The private evidence bucket is workspace/engagement-scoped, limited to 10 MB and an explicit MIME allowlist; members can read files in their workspace, editors can upload, evidence creators can remove their own files and workspace owners/admins can remove any workspace evidence, matching the evidence-record deletion policy. The integration registry migration adds workspace-scoped provider connection records and an admin-readable event history; it deliberately stores no provider credentials, blocks manual connected/healthy states and reserves those updates for a trusted service-role callback. The final task guard migration enforces allowed initial states and prevents direct or unapproved state changes at the database trigger boundary. The finding provenance guard reserves `tool_verified` finding records for trusted server-side services. The evidence and integration hardening migration aligns object deletion with evidence-row permissions and allows safe label/scope edits on connected integration records without permitting client-controlled connection-health fields. The module legacy-import grant migration gives the idempotent import endpoint the column-level INSERT permission it needs for its stable deduplication key. The evidence deletion alignment migration permits a record creator to remove their own evidence metadata and file while preserving owner/admin removal authority. The integration sync guard migration prevents authenticated clients from enabling automatic synchronization or manufacturing trusted provider state; only the service role may activate sync. The agent run history migration adds an append-only, workspace-scoped table for specialist review outputs; it is schema-only until a server route and UI are wired to it, and it does not prove live testing occurred. The agent run history migration adds append-only, workspace-scoped records for specialist documentation reviews; members can read run history, editors can create runs, and clients cannot update or delete historical runs. The agent run events migration adds an append-only timeline for run and specialist-stage start/completion/failure events. The assessment review events migration adds a metadata-only append-only audit stream for static source-review and SARIF-import previews; it stores only workspace, actor, event type, bounded input/result counts and engine version, never source text, scanner output, secrets or target details. Workspace owners/admins can read these events and editors can append them; authenticated clients receive no update/delete privileges. A run with a start event but no terminal event can be identified as interrupted; events are metadata only and do not represent target interaction. The assessment-job migrations add workspace-scoped job records and append-only events, owner/admin approval with submitter self-approval prevention, immutable request metadata, a service-role-only signed result callback, the offline `domain_review` job type, and an idempotent result projection into `engagement_findings` and `engagement_evidence`. Projected findings are always `ai_assisted` and `needs_review`, with `validated: false`; this callback does not establish tool verification or authorize target interaction. Apply the job-service migrations only when configuring the local development service and its server-only HMAC/service-role environment. New signups receive a personal workspace. Membership writes are intentionally not exposed to ordinary clients. Workspace owners can assign admin, member, and viewer roles; admins can assign member and viewer roles. The owner role cannot be changed through the member-management workflow, and each role change is written to `workspace_member_audit`. Engagement records are visible only to workspace members; owners and admins can delete them, while owners, admins, and members can create or update them. The JSON record is capped at 256 KiB.

## 4. Configure email authentication

In Authentication -> URL Configuration:
- Set the Site URL to your local URL during development.
- Add `http://localhost:3000/auth/callback` to Redirect URLs.
- Add `http://localhost:3000/auth/callback?next=/update-password` for password recovery.
- Add the equivalent production callback URLs after deployment.
- Set `NEXT_PUBLIC_SITE_URL` to the exact local or deployed origin used to generate email links.

Enable email confirmation. Do not disable it for production.


## 4.1 Configure optional Google and GitHub sign-in

The login page offers Google and GitHub OAuth buttons. Each provider must be configured before its button can complete sign-in:

1. In Supabase, open Authentication -> Sign In / Providers.
2. Enable Google and/or GitHub and enter the provider credentials from the corresponding developer console.
3. In each provider's OAuth application settings, use the Supabase callback URL shown in that provider's Supabase configuration panel (it is not the PFORGE `/auth/callback` URL).
4. In Supabase Authentication -> URL Configuration, keep `http://localhost:3000/auth/callback` in the allowed Redirect URLs.
5. Configure the production callback and site URLs when deployment is authorized.

If a provider is not configured, its button returns a clear sign-in error; email/password sign-in remains available. Never commit OAuth client secrets.

## 5. Workspace API foundation

The authenticated API currently exposes:

- `GET /api/workspaces` — lists workspaces visible to the signed-in user through RLS.
- `POST /api/workspaces` — creates a workspace and assigns the signed-in user as owner through a restricted database function.
- `GET /api/engagements?workspaceId=<uuid>` — lists up to 100 records in a workspace.
- `POST /api/engagements` — creates a record in a workspace where the user has an editor role.
- `PATCH /api/engagements` — updates an accessible record.
- `DELETE /api/engagements?id=<uuid>` — deletes a record where the user is an owner or admin.
- `GET /api/module-records?workspaceId=<uuid>&moduleKey=<key>` — lists authorized inventory records for a supported module.
- `POST /api/module-records` — creates a validated inventory record in a workspace where the user has an editor role.
- `PATCH /api/module-records` — updates an inventory record where the user has an editor role.
- `DELETE /api/module-records?id=<uuid>` — deletes a module record where the user is an owner or admin.
- `GET /api/audit-logs?workspaceId=<uuid>` — lists the latest 100 metadata-only audit events for workspace owners and admins.
- `GET /api/engagement-findings?workspaceId=<uuid>&engagementId=<uuid>` — lists workspace-scoped findings.
- `POST /api/engagement-findings` — creates a finding from validated user-supplied or AI-assisted records.
- `PATCH /api/engagement-findings` — updates supported finding fields; status and severity values are validated.
- `DELETE /api/engagement-findings?id=<uuid>&workspaceId=<uuid>` — deletes a finding where workspace RLS permits it (owner/admin).
- `GET /api/engagement-evidence?workspaceId=<uuid>&engagementId=<uuid>&findingId=<uuid>` — lists evidence metadata for an engagement or finding.
- `POST /api/engagement-evidence` — creates evidence metadata, source references and optional SHA-256 digests; this endpoint does not accept file bytes.
- `PATCH /api/engagement-evidence` — updates supported evidence metadata and finding association.
- `DELETE /api/engagement-evidence?id=<uuid>&workspaceId=<uuid>` — deletes an evidence record where workspace RLS permits it (creator or owner/admin).
- `GET /api/engagement-tasks?workspaceId=<uuid>&engagementId=<uuid>` — lists planning-only tasks and their event history.
- `POST /api/engagement-tasks` — creates a scoped planning task, optionally awaiting owner/admin approval.
- `PATCH /api/engagement-tasks` — validates task state transitions; only workspace owners/admins can approve or reject.
- `GET /api/pentest-agent/orchestrate?workspaceId=<uuid>&engagementId=<uuid>` — reads the latest workspace-scoped specialist review runs.
- `POST /api/pentest-agent/orchestrate` — runs specialist reviews over the saved engagement record, consolidates documentation findings and stores an append-only run result; it does not interact with targets.
- `DELETE /api/engagement-tasks?id=<uuid>&workspaceId=<uuid>` — deletes a task where workspace RLS permits it (owner/admin); historical task events are retained.
- `GET /api/assessment-jobs?workspaceId=<uuid>` — lists up to 100 workspace-scoped jobs and their bounded event history.
- `POST /api/assessment-jobs` — submits an allowlisted offline-processing job for approval.
- `POST /api/assessment-jobs/approval` — lets an eligible owner/admin other than the submitter approve or reject a pending job.
- `POST /api/assessment-jobs/dispatch` — verifies an approved queued job through the signed-in user's RLS session and sends a signed handoff only to the configured loopback Python service.
- `POST /api/internal/assessment-jobs/result` — accepts bounded, replay-protected HMAC callbacks from the local service and persists unverified result metadata through a service-role-only database function.

The Pentest Workspace now loads, creates, updates, and deletes engagement records through these endpoints. The AI action queue creates workspace-scoped planning tasks through `POST /api/engagement-tasks`, restores them through `GET /api/engagement-tasks`, and persists state transitions through `PATCH /api/engagement-tasks`. Browser storage remains a local resilience cache; the workspace database is the source of truth when the task API is available. Task approvals remain owner/admin-controlled, and completed tasks are terminal records. Its AI planner supports Quick, Standard, and Deep documentation modes. The agent review endpoint now coordinates separate scope, evidence, finding-documentation, and report-writing specialist stages, then stores the consolidated run in workspace-scoped history. These are multi-stage reviews of saved records only; they remain non-executing and explicitly prohibit target interaction. The Past Runs view reads workspace-scoped engagement history. Reports can be exported as Markdown, printable PDF via the browser print dialog, and SARIF 2.1.0; generated exports label findings as user-supplied and unverified. It also offers an explicit import action for older browser-local pentest records. Legacy imports carry a stable local identifier so retrying an interrupted import does not create duplicate cloud records. The browser backup is cleared only after all imports and a subsequent cloud reload succeed.

The Dashboard and AI Workspace use a shared client hook to read workspace-scoped engagement records. The module inventory views use the authenticated module-records API for repositories, domains, perimeter assets, asset inventory, supply-chain components, containers, knowledge entries, integration setup notes, onboarding checklist progress, and PR review records. If older module records exist in browser storage, each inventory module offers an explicit import action; imports use a stable legacy identifier and preserve the browser backup until the cloud reload confirms success. Module inventory falls back to clearly labelled browser-only storage if the database migration has not been applied or cloud access is unavailable. The module inventory includes a workspace selector when the account belongs to multiple workspaces. The Settings page includes workspace creation and switching, and `/workspace/members` provides a workspace member roster with owner/admin role management; the active selection is stored in browser local storage and reused by the engagement and inventory views. Chat history and UI preferences remain browser-local and are not part of the engagement database migration. Onboarding checklist progress is stored as workspace module records after migration 7 is applied. Workspace member management requires migration 9; it displays member names shared within the selected workspace and records role changes in an admin-readable audit table with a recent-change history in the Members screen. Email invitations are not enabled yet. `/workspace/audit` provides an owner/admin-only view of metadata-only engagement, inventory, membership, finding and evidence change events after migration 11 is applied.

These endpoints use the signed-in user's Supabase session and database RLS; they do not use a service-role key. Live multi-user isolation tests remain outstanding.

## 6. Verify locally

```powershell
npm.cmd run lint
npm.cmd run build
```

Then test signup, email confirmation, sign-in, sign-out, password recovery, password update, and profile display-name changes using a test account. The account page reads and updates only the signed-in user's `profiles` row through RLS; the email address remains managed by Supabase Auth.

## Important implementation boundary

The SSR clients and root Next.js 16 `proxy.ts` refresh and verify Supabase claims. This is the first identity foundation, not a declaration that every existing PFORGE page and API is already access-controlled. Before production use, every private page, Route Handler, Server Action, and data query must independently enforce verified identity and workspace membership. Do not store tenant data in localStorage as a substitute for server-side authorization.

## 7. Automated CI checks

GitHub Actions runs on pushes to `main` and `feature/**` branches and on pull requests targeting `main`. It installs dependencies with `npm install --no-audit --no-fund`, runs ESLint, builds the production app, then starts the built app and checks:

- Login and signup pages remain publicly reachable.
- An unauthenticated request to `/dashboard` redirects to `/login`.
- Unauthenticated requests to the workspace and engagement APIs return HTTP 401.
- Core security response headers are present.
- Dashboard, Reports, Past Runs, Members, Audit Logs, Settings, CTF Arena, Modules, Pentests and Account pages redirect unauthenticated visitors to login.
- Pentest planning, agent orchestration, workspace member, audit log, and workspace APIs reject unauthenticated requests; AI endpoints additionally require owner/admin/member access to the supplied workspace.

The CI job uses placeholder public Supabase environment values and does not connect to the real PFORGE database or use credentials. CodeQL also runs JavaScript/TypeScript static analysis on pushes, pull requests, and a weekly schedule. These automated checks verify static code patterns and unauthenticated boundaries only. They do **not** prove email delivery, signup confirmation, authenticated login, OAuth provider setup, password recovery, profile updates, workspace creation against the live database, module-record persistence against the live database, or cross-workspace RLS isolation. Application-level per-user AI rate limits and usage metering are also not implemented; set provider spend limits and add request quotas before production. Those live identity and isolation checks still require separate test accounts in the PFORGE Supabase project before production deployment.
