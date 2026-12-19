# PFORGE

<p align="center">
  <strong>PFORGE — AI SECURITY WORKSPACE</strong><br/>
  <em>Organize assessments. Review evidence. Turn security work into clear, actionable records.</em>
</p>

<p align="center">
  <a href="https://github.com/phetisaboy/probeforge">Repository</a>
  ·
  <a href="https://github.com/phetisaboy/probeforge/issues">Issues</a>
  ·
  <a href="https://github.com/phetisaboy/probeforge/pulls">Pull requests</a>
</p>

---

PFORGE is a workspace for managing authorized security-assessment work. It brings engagement records, scope notes, evidence, findings, AI-assisted documentation review, tasks, and reporting into one place.

The project is under active development. Its AI workflow currently reviews saved engagement information and supplied documentation; it is **not** an autonomous penetration-testing engine and does not interact with assessment targets.

## At a glance

| | |
|---|---|
| **Application** | Next.js App Router, React and TypeScript |
| **Styling** | Tailwind CSS |
| **Identity and data** | Supabase Auth, Postgres and Row Level Security |
| **AI provider** | DeepSeek API, called from server-side routes |
| **Quality checks** | ESLint, production build, auth/workspace smoke tests and CodeQL |
| **Status** | Active development — not production-certified |

## What’s in the workspace

### Engagement management
- Workspace creation, membership and switching.
- Engagement records scoped to the active workspace.
- Role-aware access for owners, admins, members and viewers.
- Server-side authorization checks and row-level database policies.

### AI-assisted review
- Specialist review stages for scope, evidence and finding documentation.
- Coordinator synthesis and report drafting.
- Quick, Standard and Deep planning-depth options.
- Activity trace, saved run history and partial/failure status visibility.

**Important:** these stages analyze saved records and supplied documents. They do not scan, probe, exploit, or otherwise contact a target.

### Evidence and findings
- Workspace-scoped evidence and finding records.
- Private evidence-file storage and authorized file access.
- SHA-256 file digests and explicit provenance status.
- Findings are not treated as verified merely because AI or a user recorded them.

### Tasks and collaboration
- Recommendations can be saved to the workspace task system.
- Task state transitions are enforced by the server and database.
- Approval decisions are restricted to authorized workspace roles.
- Run events and audit metadata support traceability.

### Reporting and visibility
- Markdown report export.
- Browser print-to-PDF output.
- SARIF 2.1.0 export.
- Past Runs, workspace inventory and audit history.

### Additional modules
The application also includes workspace areas for repositories, domains, perimeter, asset discovery, supply chain, containers, knowledge, integrations, PR review records, and the CTF Arena.

Some modules are foundations or placeholders rather than complete provider integrations. See the development notes below before relying on any integration or automation.

## How the AI review workflow works

```text
Saved engagement + supplied documentation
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
       Review trace + saved run history
                    |
                    v
       Human review and task decisions
```

The workflow is designed to make review work easier to organize and explain. Its output is advisory and must be checked by a qualified human.

## Responsible use and security boundaries

PFORGE is intended for lawful, authorized security work.

- Only use it in connection with systems and information you are authorized to assess.
- An authorization confirmation is a user attestation; PFORGE does not independently establish legal authority.
- AI-generated plans, reports and findings are not proof that a live penetration test occurred.
- The current AI review workflow has no live target-scanning or exploitation capability.
- Any future execution capability must be separately designed, isolated, scope-restricted, approval-gated, logged and security-reviewed.
- Never commit secrets, service-role keys, OAuth credentials or AI provider keys. Keep private credentials in server-side environment configuration.

## Technology stack

- **Next.js 16** — App Router
- **React 19** and **TypeScript**
- **Tailwind CSS**
- **Supabase** — Auth, Postgres, Row Level Security and server-side session support
- **DeepSeek API** — server-side AI review stages
- **GitHub Actions** — CI checks and CodeQL analysis

## Run locally

### Prerequisites

- Node.js 22 or a compatible current LTS release
- npm
- A dedicated Supabase project for development

### Setup

1. Clone the repository and enter the frontend directory:

   ```bash
   git clone https://github.com/phetisaboy/probeforge.git
   cd probeforge/frontend
   ```

2. Install dependencies:

   ```bash
   npm install
   ```

3. Create your local environment file:

   ```bash
   cp .env.example .env.local
   ```

4. Configure the required values in `.env.local`:

   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
   - `NEXT_PUBLIC_SITE_URL`
   - `DEEPSEEK_API_KEY`

   Keep server-only credentials out of browser code and source control.

5. Apply the database migrations in the documented order. See [Supabase setup](frontend/SUPABASE_SETUP.md).

6. Start the development server:

   ```bash
   npm run dev
   ```

Open the local URL printed by Next.js.

### Quality checks

Run these commands from the `frontend` directory:

```bash
npm run lint
npm run build
node scripts/auth-workspace-smoke.mjs
```

The smoke test requires the relevant local environment and services to be configured. GitHub Actions also runs the repository's configured CI and CodeQL checks.

## Configuration and database notes

See [`frontend/SUPABASE_SETUP.md`](frontend/SUPABASE_SETUP.md) for environment variables, migration order, authentication URLs, OAuth configuration and live verification guidance.

Do not use production credentials for local development. Do not expose Supabase service-role keys or AI provider keys through `NEXT_PUBLIC_*` variables.

## Development status

PFORGE is actively being built. Passing automated checks means the configured checks passed; it does **not** establish that every production integration or multi-user scenario has been verified.

The following areas still require implementation, configuration or live verification:

- Live assessment execution and any associated isolated runtime.
- Full external-provider OAuth, webhook, synchronization and revocation lifecycles.
- User-facing CI/CD assessment workflows.
- Complete billing, entitlements and usage metering.
- Application-level AI quotas and per-workspace usage controls.
- Additional cross-workspace authorization, evidence lifecycle and integration security testing.

Do not interpret a visible module, navigation item or placeholder page as proof that its external service is connected.

## Project documentation

- [Supabase setup and migrations](frontend/SUPABASE_SETUP.md)
- [Strix capability comparison and implementation gaps](docs/STRIX_CAPABILITY_MATRIX.md)
- [Strix-inspired foundation notes](docs/STRIX_PARITY_FOUNDATION.md)

## License

See the repository's [LICENSE](LICENSE) file for the applicable terms.
