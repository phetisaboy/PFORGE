# Strix Capability Inventory and PFORGE Gap Matrix

Evidence reviewed: public `phetisaboy/strix` repository on `main`, its README, public documentation pages, and PFORGE source on `feature/supabase-foundation`. The authenticated Strix Cloud UI remains a separate evidence source and is not considered fully audited until the user supplies screenshots or an authenticated session.

## Strix product layers

| Strix layer | Evidence in public source/docs | PFORGE position |
|---|---|---|
| Autonomous agent runtime | Agent factory, root/child agent coordination, runtime, sessions, hooks and execution modules | Planning-only workflows; no autonomous target execution |
| Agent collaboration | Agent graph, agent detail/transcript, communications and task handoff renderers | Sequential scope, evidence, finding-documentation and coordinator specialist stages; persistent review trace; no parallel agent graph or live tool handoff |
| Human approvals | Approval state, approval history, action approval UI | Engagement stage approvals exist; task approvals now persisted and owner/admin-gated |
| Live tool interface | Browser, HTTP proxy, terminal, sandbox, Python, file editor, web search, notes and reporting renderers | Read-only/reference panels and local simulations; no live target tools |
| Scan modes | Quick, Standard and Deep documented | AI planner modes exist as planning depth only, not equivalent scans |
| Specialized knowledge | Built-in and custom skills, skill categories, auto-selection | Knowledge records exist; skill catalog and retrieval remain gaps |
| LLM configuration | Provider/model selection, effort routing, retries, timeouts, token/cost controls and extra request configuration | Server environment-based provider setup; workspace-level model controls not yet implemented |
| MCP | Local stdio and remote HTTP MCP servers, per-run allow/exclude, allowed tool lists and notes | No MCP connection lifecycle or tool permission UI |
| Run history and viewer | Run list, transcripts, vulnerability detail, coverage, reports and usage | Workspace-scoped append-only specialist review history and activity summaries; full live transcript/run viewer remains a gap |
| Vulnerability validation | Evidence-backed finding and PoC reporting in Strix public product claims | PFORGE findings are explicitly unverified unless evidence says otherwise |
| Reports | Report writer, PDF, SARIF, usage and run summaries | Markdown, print-to-PDF and SARIF; normalized findings now added |
| Cloud source upload | Source archive manifest, SHA-256 approval, include/exclude controls, upload lifecycle | No source archive upload workflow |
| CI/CD | GitHub Actions docs and CI/CD integration claims | PFORGE CI quality/security workflows exist; no user-facing scan-on-PR workflow |
| Cloud dashboards | Team dashboards, continuous monitoring and scan history | Dashboard summaries exist; no continuous scanning or full trend analytics |
| External integrations | GitHub, GitLab, Bitbucket, Slack, Jira, Linear, ServiceNow and provider workflows documented | Setup notes only; real OAuth/webhook/sync lifecycles remain gaps |
| Billing and usage | Cloud billing, pricing, usage reporting and limits | Billing module is not parity-complete |
| Enterprise controls | SSO, compliance reporting, VPC/self-hosted and administration | Not currently implemented; must be separately scoped |

## Strix source areas inspected

- `strix/agents`, `strix/core`, `strix/runtime`: agent construction, coordination, sessions and runtime.
- `strix/config`: configuration models, settings, tool-call arguments and limits.
- `strix/report`: run reports, SARIF, coverage, usage, pricing and report state.
- `strix/interface/viewer/frontend/src/components/live`: agent graph, approvals, transcript, scan prompt and tool renderers.
- `strix/interface/viewer/frontend/src/components/vulnerability`: vulnerability detail, issue sidebar and code-diff presentation.
- `strix/skills` and top-level `skills`: specialized knowledge catalog and reusable skill packages.
- `docs/tools`, `docs/usage`, `docs/advanced`, `docs/integrations`, `docs/cloud`: public product documentation.

## PFORGE foundation progress

| Capability | Current PFORGE foundation | Remaining work |
|---|---|---|
| Workspace identity and authorization | Supabase Auth, workspace membership, RLS and role-aware APIs | Expand automated cross-tenant and role tests |
| Engagements | Workspace-scoped CRUD and legacy import | Dedicated scope/authorization lifecycle and immutable approvals |
| Findings | Normalized schema/API and Pentest Workspace UI; Issues module and report/SARIF exports read normalized findings | Evidence-backed validation, deduplication and richer triage workflow |
| Evidence | Normalized metadata API, private workspace/engagement-scoped bucket, 10 MB MIME allowlist, client SHA-256, signed file access | Malware scanning, retention automation, chain-of-custody verification and cleanup for deleted engagements |
| Task orchestration | Planning-only task board, constrained states, database-enforced transitions, event history and owner/admin approval | Richer dependency graph, concurrency tests and workflow analytics |
| Agent runtime | Multi-stage specialist review of saved engagement records, coordinator synthesis, activity trace and append-only run history | Documentation-analysis orchestration only; no live target execution or tool runtime. Any future execution requires separate safety, authorization and infrastructure review |
| Knowledge and skills | Workspace knowledge records | Versioned catalog, tagging, retrieval and safe prompt injection controls |
| Integrations | Workspace provider registry UI/API, admin controls, requested scopes, event history and trusted connection-state guard | OAuth callbacks, token vault, webhook verification, actual provider sync and revocation |
| Reporting | Markdown, print-to-PDF and SARIF export; normalized findings included | Normalized evidence appendix, snapshot reproducibility, templates, signed reports and delivery history |
| Analytics | Basic dashboard aggregates | Persisted metrics with explicit definitions and time-series views |
| PR review | Review records | Provider app installation, webhook intake, diff context and review lifecycle |
| Attack surface | Workspace inventory records | Authorized provider-backed discovery, provenance and refresh schedules |
| CI/CD | Repository CI and CodeQL workflow | Product-level integration that can schedule approved assessments and annotate PRs |
| Billing | Existing billing module placeholder/workspace | Actual provider integration, entitlements, invoices and usage accounting |
| CTF Arena | Existing challenge area | Preserve all 120 challenges and their progress |

## Required safety and correctness boundaries

- No live scan, exploit, browser action, proxy replay, terminal command or target contact is implied by a plan or task status.
- Authorization is a user attestation unless an independently verifiable approval workflow is added.
- A finding is not "validated" because it was generated by AI or entered by a user.
- Uploaded files must be private, size-limited, type-checked, malware-scanned where supported, and served only through short-lived authorized links.
- Provider tokens must be stored server-side in a dedicated secret store and never in browser storage, module notes or audit payloads.
- External integrations need least-privilege scopes, signature-verified webhooks, replay protection, idempotency and disconnect/revocation support.
- Every workspace query must be tested against cross-workspace access.
- Existing CTF Arena content and progress must remain intact.

## Completion gate

The foundation is not complete until the schema, API, UI, authorization tests, state-transition tests, lint, TypeScript and production build are verified. Cloud-only Strix settings and every interactive control visible in the screenshots must be inventoried separately. Anything unavailable or unsafe to reproduce must be marked as a gap, not faked.


### Workspace task persistence

The specialist review's recommended actions are stored in the existing workspace-scoped `engagement_tasks` system rather than being browser-only tasks. The UI hydrates tasks from the workspace API, deduplicates recommendations against existing task titles, and records allowed state transitions in the database event history. Approval decisions remain owner/admin-controlled; a member can request approval but cannot approve their own task. Interrupted agent runs are detected from the separate append-only run-event timeline and are never automatically replayed.
