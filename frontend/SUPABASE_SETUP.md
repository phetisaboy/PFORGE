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

## 3. Apply the database migration

Open the SQL Editor in the new PFORGE Supabase project and run:

Run these migrations in order in the SQL Editor:

1. `supabase/migrations/202612160001_initial_workspace.sql`
2. `supabase/migrations/202612160002_harden_workspace_privileges.sql`
3. `supabase/migrations/202612160003_workspace_engagements.sql`

They create profiles, workspaces, workspace memberships, a new-user trigger, baseline RLS policies, restricted client privileges, and workspace-scoped engagement records. New signups receive a personal workspace. Membership writes are intentionally not exposed to ordinary clients. Engagement records are visible only to workspace members; owners and admins can delete them, while owners, admins, and members can create or update them. The JSON record is capped at 256 KiB.

## 4. Configure email authentication

In Authentication -> URL Configuration:
- Set the Site URL to your local URL during development.
- Add `http://localhost:3000/auth/callback` to Redirect URLs.
- Add the production callback URL after deployment.

Enable email confirmation. Do not disable it for production.

## 5. Verify locally

```powershell
npm.cmd run lint
npm.cmd run build
```

Then test signup, email confirmation, sign-in, and sign-out using a test account.

## Important implementation boundary

The SSR clients and root Next.js 16 `proxy.ts` refresh and verify Supabase claims. This is the first identity foundation, not a declaration that every existing PFORGE page and API is already access-controlled. Before production use, every private page, Route Handler, Server Action, and data query must independently enforce verified identity and workspace membership. Do not store tenant data in localStorage as a substitute for server-side authorization.
