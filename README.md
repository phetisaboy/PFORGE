# PFORGE

<p align="center">
  <strong>AI SECURITY WORKSPACE</strong><br/>
  <em>Plan. Review. Document. Improve.</em>
</p>

PFORGE is an AI-assisted security workspace for organizing authorized security assessment engagements, review records, evidence, findings and reports.

## Current implementation

The active application is a Next.js App Router application using TypeScript, React, Tailwind CSS and Supabase Auth/Postgres. The current implementation is being developed on the `feature/strix-parity-foundation` branch.

| Area | Current capability |
|---|---|
| Identity | Supabase email/password auth, confirmation flow, password recovery/update, profile display name, optional Google/GitHub OAuth configuration |
| Workspaces | Personal workspace provisioning, workspace creation and switching |
| Permissions | Workspace membership, owner/admin/member/viewer roles, server-checked role changes and role-change audit history |
| Engagements | Workspace-scoped engagement records with CRUD APIs and RLS |
| AI review | DeepSeek-backed scope, evidence, finding-documentation and report specialist stages with activity trace and workspace-scoped run history; Quick, Standard and Deep planning depth |
| Evidence and findings | Workspace-scoped finding/evidence records, private evidence file storage, SHA-256 digests and explicit unverified provenance |
| History | Workspace-scoped Past Runs view |
| Reporting | Markdown export, printable browser-to-PDF output and SARIF 2.1.0 export |
| Audit | Owner/admin-only metadata audit trail for engagement, inventory, membership, findings and evidence changes |
| Inventory | Workspace-scoped records for repositories, domains, perimeter, assets, supply chain, containers, knowledge, onboarding and PR review notes; integrations use a separate registry foundation |
| Quality | ESLint, production build, authentication/workspace smoke tests and CodeQL workflow |

## Responsible-use boundary

The AI planning and specialist review endpoints are available only to authenticated workspace editors. Specialist stages analyze saved engagement records and supplied documentation; they do not scan, probe, exploit, or otherwise interact with submitted targets. A completed review is not a completed penetration test. A user's authorization confirmation is an attestation; PFORGE does not independently verify legal authority. Plans, reports and findings must not be represented as proof that a live assessment was performed.

The product must not be used against systems without explicit authorization. Any future live assessment engine requires a separate, isolated execution architecture, strong scope enforcement, approval gates, auditability and security review before it is enabled.

## Technology

- Next.js 16 App Router and TypeScript
- React 19
- Tailwind CSS
- Supabase Auth, Postgres, Row Level Security and SSR client
- DeepSeek API for planning and specialist record-review stages
- GitHub Actions, ESLint, production build and CodeQL

## Local development

Requirements: Node.js 22 or compatible current LTS, npm, and a dedicated PFORGE Supabase project.

1. Change into `frontend`.
2. Install dependencies with `npm install`.
3. Copy `.env.example` to `.env.local`.
4. Set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_SITE_URL`, and the server-side `DEEPSEEK_API_KEY`.
5. Apply the database migrations in the order listed in [frontend/SUPABASE_SETUP.md](frontend/SUPABASE_SETUP.md).
6. Run `npm run dev`.

Before opening a production deployment, run:

```bash
npm run lint
npm run build
node scripts/auth-workspace-smoke.mjs
```

## Supabase setup

See [frontend/SUPABASE_SETUP.md](frontend/SUPABASE_SETUP.md) for environment setup, the ordered SQL migration list, auth URL configuration, OAuth setup and live verification requirements.

Never place Supabase service-role keys, OAuth client secrets or AI provider keys in browser code or commit them to the repository.

## Development status

PFORGE is under active development. Passing CI confirms the checks executed by GitHub Actions; it does not prove live Supabase signup, email delivery, OAuth, multi-user tenant isolation, or third-party integration setup. Those require live tests with separate accounts and configured provider credentials.

Features such as real-time live assessment execution, external API key management, webhook delivery, automated repository PR review, email invitations and billing require additional implementation and provider setup. Application-level per-user AI rate limits and usage metering are also not implemented yet; configure provider spend controls and add quotas before production. These capabilities are not implied by the current planning and record-management features.

## License

See the repository license file for the applicable terms.
