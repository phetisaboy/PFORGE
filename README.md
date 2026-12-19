<p align="center">
  <img width="100%" alt="PFORGE Security Workspace Banner" src="https://github.com/user-attachments/assets/b09d3c91-abcf-44e5-81a8-9c3fae1c2244" />
</p>

<div align="center">

# PFORGE

### The AI-assisted security workspace for structured assessment work.

**Plan with context. Organize evidence. Review findings. Deliver clearer security reports.**

<p>
  <a href="https://github.com/phetisaboy/probeforge/actions/workflows/ci.yml"><img src="https://github.com/phetisaboy/probeforge/actions/workflows/ci.yml/badge.svg?branch=main" alt="PFORGE CI"></a>
  <a href="https://github.com/phetisaboy/probeforge/actions/workflows/codeql.yml"><img src="https://github.com/phetisaboy/probeforge/actions/workflows/codeql.yml/badge.svg?branch=main" alt="CodeQL"></a>
  <img src="https://img.shields.io/badge/Next.js-16-black?logo=next.js" alt="Next.js 16">
  <img src="https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white" alt="TypeScript">
  <img src="https://img.shields.io/badge/Supabase-powered-3ECF8E?logo=supabase&logoColor=white" alt="Supabase">
</p>

<p>
  <a href="https://github.com/phetisaboy/probeforge">GitHub</a> ·
  <a href="https://github.com/phetisaboy/probeforge/issues">Report an issue</a> ·
  <a href="https://github.com/phetisaboy/probeforge/pulls">Contribute</a>
</p>

</div>

---

## PFORGE Overview

PFORGE is an AI-assisted security workspace for teams and individuals managing authorized security assessments. It brings workspace management, engagement records, scope notes, evidence, findings, review tasks, activity history and reporting together in one application.

The goal is to make security work easier to track, explain and improve — from the first engagement record to the final report.

> **Current capability:** PFORGE's AI workflow reviews saved engagement records and documentation supplied by the user. It does not currently run live penetration tests, scan targets, or execute exploits.

## What PFORGE helps you do

- **Manage security engagements** — organize assessment records inside dedicated workspaces.
- **Keep teams and access organized** — manage workspace membership and role-based permissions.
- **Review with AI assistance** — use specialist review stages to examine scope, evidence and finding documentation.
- **Track evidence and findings** — keep records workspace-scoped, with private evidence storage and provenance context.
- **Coordinate follow-up work** — turn recommendations into workspace tasks with controlled state transitions and approvals.
- **Build useful reports** — prepare Markdown, printable PDF and SARIF exports.
- **Maintain an audit trail** — review saved run history and relevant workspace activity.

## Core workspace

| Area | What it provides |
|---|---|
| **Dashboard** | A workspace-level view of assessment activity and records |
| **AI Workspace** | AI-assisted planning and documentation review |
| **Pentests** | Engagement organization and assessment records |
| **Issues & Findings** | Structured finding records and triage context |
| **Evidence** | Private evidence files, metadata and digest information |
| **Task Board** | Follow-up recommendations, task states and approvals |
| **Repositories & Domains** | Workspace inventory records |
| **Attack Surface & Assets** | Inventory foundations for perimeter and asset records |
| **Supply Chain & Containers** | Workspace security record areas |
| **Integrations** | Provider registry and connection-state foundation |
| **Reports & Past Runs** | Exportable reports and saved review history |
| **CTF Arena** | A dedicated challenge and learning area |

Some areas are still evolving. A module or navigation item does not necessarily mean that a third-party provider is connected or that every workflow is complete.

## AI-assisted review workflow

PFORGE organizes its documentation review into specialist stages. Each stage contributes a focused perspective before the coordinator assembles the overall review.

```text
      Saved engagement and supplied documents
                       |
                       v
                Scope reviewer
                       |
                       v
               Evidence reviewer
                       |
                       v
        Finding documentation reviewer
                       |
                       v
          Coordinator and report writer
                       |
                       v
          Saved review, trace and history
                       |
                       v
             Human review and decisions
```

### Review capabilities

- Specialist review for scope, evidence and finding documentation.
- Coordinator synthesis and report drafting.
- Quick, Standard and Deep planning-depth options.
- Activity trace with stage-level outcomes.
- Workspace-scoped run history, including partial and failed outcomes.
- Human-controlled task approval and follow-up.

AI output is advisory. Reviewers remain responsible for checking its accuracy, context and conclusions.

## Evidence, findings and reporting

PFORGE provides a structured place to record security observations and supporting material.

- Workspace-scoped finding and evidence records.
- Private evidence-file storage with authorized access.
- SHA-256 file digests.
- Explicit provenance context so unverified records are not presented as confirmed.
- Markdown report export.
- Browser print-to-PDF output.
- SARIF 2.1.0 export.

An AI-generated finding is not automatically a validated vulnerability. Validation requires appropriate evidence and human review.

## Technology

| Layer | Technology |
|---|---|
| Web application | Next.js 16 App Router |
| UI | React 19, TypeScript and Tailwind CSS |
| Authentication | Supabase Auth |
| Database | Supabase Postgres and Row Level Security |
| AI review | DeepSeek API through server-side routes |
| Quality and security | ESLint, production build, GitHub Actions and CodeQL |

## Quick start

### Requirements

- Node.js 22 or a compatible current LTS release
- npm
- A dedicated Supabase project
- A DeepSeek API key for AI-assisted review

### 1. Clone the repository

```bash
git clone https://github.com/phetisaboy/probeforge.git
cd probeforge/frontend
```

### 2. Install dependencies

```bash
npm install
```

### 3. Configure environment variables

Copy the example file:

```bash
cp .env.example .env.local
```

Set the required values in `.env.local`:

```env
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
NEXT_PUBLIC_SITE_URL=
DEEPSEEK_API_KEY=
```

Keep private credentials server-side. Never expose service-role keys, OAuth secrets or AI provider keys through browser code or `NEXT_PUBLIC_*` variables.

### 4. Apply database migrations

Follow the migration order and configuration guidance in [frontend/SUPABASE_SETUP.md](frontend/SUPABASE_SETUP.md).

### 5. Start the development server

```bash
npm run dev
```

Open the local address printed by Next.js.

### Run quality checks

From the `frontend` directory:

```bash
npm run lint
npm run build
node scripts/auth-workspace-smoke.mjs
```

The smoke test requires the relevant environment and services to be configured. Passing automated checks does not replace live verification of authentication, email delivery, OAuth, tenant isolation or external provider setup.

## Responsible use

PFORGE is intended for lawful, authorized security work.

- Use it only with systems, records and information you are permitted to assess.
- An authorization confirmation is a user attestation; PFORGE does not independently verify legal authority.
- The current AI review workflow analyzes saved records and supplied documentation. It does not contact targets or perform live scanning or exploitation.
- Plans, reports and findings must not be represented as proof that a live penetration test was performed.
- Any future assessment execution capability requires separate isolated infrastructure, strict scope controls, human approval gates, audit logging and security review.

## Project status

PFORGE is under active development. The current repository contains working workspace, engagement, evidence, finding, task, review-history and reporting foundations alongside modules that still need implementation or provider configuration.

Areas requiring further work include:

- A separately designed and isolated live assessment runtime.
- Complete third-party OAuth, webhook, synchronization and revocation lifecycles.
- User-facing CI/CD assessment workflows.
- Billing, entitlements and usage accounting.
- Application-level AI quotas and workspace usage controls.
- Further cross-workspace authorization, evidence lifecycle and integration security testing.

Do not assume that a planned capability or placeholder is already operational.

## Documentation

- [Supabase setup and database migrations](frontend/SUPABASE_SETUP.md)
- [Strix capability comparison and PFORGE gaps](docs/STRIX_CAPABILITY_MATRIX.md)
- [Strix-inspired foundation notes](docs/STRIX_PARITY_FOUNDATION.md)

## Contributing

Issues, suggestions and improvements are welcome. Please open an issue to discuss a substantial change before submitting a pull request.

- [Open an issue](https://github.com/phetisaboy/probeforge/issues)
- [Browse pull requests](https://github.com/phetisaboy/probeforge/pulls)

## License

See [LICENSE](LICENSE) for the applicable license terms.
