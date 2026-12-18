# PFORGE Supabase authentication setup

1. Use a dedicated PFORGE Supabase project, not Campus Meet.
2. Configure `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, and `NEXT_PUBLIC_SITE_URL` in local and deployment environments. Never expose a service-role key.
3. Run migrations `202612160001_initial_workspace.sql` and `202612160002_harden_workspace_privileges.sql` in order in the PFORGE Supabase SQL editor.
4. In Authentication -> URL Configuration, set the site URL and allow local and production `/auth/callback` URLs.
5. Enable email confirmation. Configure Google/GitHub providers in Supabase only if those options are required.
6. Run `npm install`, `npm run lint`, and `npm run build`; test signup, confirmation, login, profile edits, password recovery/update, and logout using a test account.

The account menu links to Profile & security, Settings, and Sign out. Profile changes are scoped to the verified user's profile row and protected by RLS. Existing Settings preferences remain intact. The Next.js proxy verifies Supabase claims and redirects unauthenticated visitors from protected routes to `/login`.
