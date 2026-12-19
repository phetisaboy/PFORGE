# Strix Parity Foundation

> Status: foundation audit in progress. This document separates implemented behavior from UI labels and planned work. It is not a claim of full Strix Cloud parity.

## Scope and evidence

- Reference repository: `phetisaboy/strix`, branch `main`.
- Product repository: `phetisaboy/probeforge`, branch `feature/supabase-foundation` at audit start.
- Working branch: `feature/strix-parity-foundation`.
- Strix Cloud's authenticated interface is not represented by the public Strix source repository. UI controls, account settings, and cloud-only workflows must be verified from user-provided screenshots or an authenticated user session.
- The public Strix repository and documentation are evidence for the open-source engine and documented product capabilities; they must not be treated as proof of every cloud-only control.

## Existing PFORGE foundation verified in source

| Area | Verified current behavior | Parity status |
|---|---|---|
| Identity and sessions | Supabase Auth, server-verified user helper, OAuth configuration | Foundation present; live provider verification remains separate |
| Workspaces and roles | Workspace provisioning, membership roles, server-side role checks, RLS | Foundation present |
| Engagements | Workspace-scoped CRUD and legacy import handling | Foundation present |
| AI assessment | DeepSeek-backed specialist stages for scope, evidence, finding documentation and report coordination; workspace-scoped run history | Multi-agent record analysis only; not live scanning or exploit validation |
| Agent workflow | Intake, scope, evidence and finding-documentation specialist stages, coordinator synthesis, task recommendations, activity trace and persisted review history | Partial; sequential specialist analysis of saved records, not a live agent graph or target execution runtime |
| Findings and issues | Finding records can be read from engagement data and filtered | Partial; no complete finding lifecycle or validation engine |
| Evidence | Normalized evidence metadata/API, private workspace-scoped object bucket, SHA-256 hashing and short-lived signed access | Partial; malware scanning, retention automation and full chain-of-custody remain gaps |
| Reports | Markdown, print-to-PDF, SARIF export | Partial; report templates and delivery workflows need parity review |
| PR reviews | Workspace record management for review notes | Partial; automated provider-backed PR review not verified |
| Repositories and domains | Workspace-scoped inventory records | Partial; discovery and continuous monitoring not verified |
| Perimeter and asset discovery | Inventory and review records | Partial; no live discovery engine verified |
| Supply chain and containers | Component and container inventory records | Partial; no dependency or image scanning engine verified |
| Knowledge | Reference and notes records | Partial; no retrieval/indexing lifecycle verified |
| Integrations | Workspace-scoped provider registry, admin-only management, event history and trusted-state guard | Partial; provider OAuth callbacks, token vault, webhooks and sync jobs remain gaps |
| Analytics | Dashboard summaries | Partial; complete scan/usage analytics not verified |
| Audit history | Workspace audit metadata plus task and integration event histories | Foundation present; expand coverage for future provider and report actions |
| CTF Arena | Existing challenge experience | Preserve; do not remove or replace |

## Product capability workstreams

### 1. Platform foundation
- Consistent workspace and project context across every module.
- Shared permission checks, server-side validation, audit events and error handling.
- Typed records with ownership, timestamps, status transitions and provenance.
- Search, filtering, pagination, empty states and loading/error states.
- Exportable data with clear source and generated-content labels.

### 2. Engagement and agent workspace
- Engagement lifecycle and reusable scope/authorization records.
- Explicit separation between planning, record analysis, simulated workflows and any future live execution.
- Agent/task state model with pause, resume, approval, cancellation and failure states (implemented as planning-only task records with database-enforced transitions).
- Human approval gates and immutable event history for consequential actions.
- Clear indication of which outputs are AI-generated and which evidence was user-supplied.

### 3. Findings and evidence
- Finding lifecycle: draft, needs-review, confirmed, accepted-risk, false-positive, resolved and reopened.
- Severity, confidence, affected asset, source, evidence references and remediation status.
- Evidence metadata, private file references, uploader, timestamps, hashes and workspace-scoped access controls.
- No claim that a finding is validated unless the validation evidence is actually present.

### 4. Attack-surface inventory
- Typed repositories, domains, endpoints/assets, components and container images.
- Ownership, environment, scope status, tags, source and last-verified timestamp.
- Discovery provenance and explicit human verification.
- Inventory records must not be presented as the result of an automated scan.

### 5. Provider integrations
- Provider connection registry, requested scopes, last-sync metadata, sync-error fields and disconnect lifecycle (registry foundation implemented; OAuth and sync not wired).
- Credentials held only in server-side secret storage; never in module notes or browser storage.
- Webhook signature verification, replay protection, idempotency and delivery history.
- Integration actions must be permission-checked and auditable.

### 6. Reporting and analytics
- Reproducible reports linked to an engagement and a point-in-time data snapshot.
- Export formats, report history and access controls.
- Analytics derived from persisted records with documented definitions.
- Distinguish actual scan metrics from planning, inventory and user-entered data.

### 7. Administration and configuration
- Workspace preferences, provider configuration, notification settings and access management.
- Every visible control must have a defined persisted effect, validation rule and permission boundary.
- No decorative or inert toggles.

## Implementation rules

1. Do not replace existing modules with generic placeholders or remove CTF Arena or its challenges.
2. Reuse the existing Supabase workspace model and Row Level Security; do not introduce a second tenant model.
3. Keep server secrets out of client components, local storage, logs and exported reports.
4. Do not label record CRUD as scanning, discovery, automated PR review, or agent execution.
5. Preserve existing data and provide forward-only migrations. Never rewrite or delete user data as part of a feature rollout.
6. Add audit coverage for consequential mutations and provider actions.
7. Add tests for authorization, cross-workspace isolation, validation, state transitions and failure paths.
8. Keep the current planning-only safety boundary until a separately reviewed execution architecture exists.
9. Do not merge to `main`, deploy, or alter unrelated branches as part of this work.

## Definition of foundation complete

- Every known Strix capability is inventoried with its source of evidence and a PFORGE status.
- Every existing PFORGE module has a typed data contract, permission model and honest capability description.
- Shared workspace, audit, evidence, findings, task-state and integration foundations are implemented and tested.
- Every control shown in the authenticated Strix Cloud screenshots is mapped to a real PFORGE behavior or explicitly marked out of scope.
- Lint, TypeScript and production build pass on the working branch.
- Remaining cloud-only features and external provider requirements are listed without being represented as complete.
