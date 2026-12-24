import { spawn } from "node:child_process";

const port = process.env.PFORGE_SMOKE_PORT || "3100";
const origin = `http://127.0.0.1:${port}`;
const env = {
  ...process.env,
  NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL || "https://ci-placeholder.supabase.co",
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || "sb_publishable_ci_placeholder",
  NEXT_PUBLIC_SITE_URL: origin,
  PORT: port,
};

const command = process.platform === "win32" ? "npm.cmd" : "npm";
const server = spawn(command, ["run", "start", "--", "--hostname", "127.0.0.1", "--port", port], {
  cwd: process.cwd(),
  env,
  stdio: "inherit",
  shell: process.platform === "win32",
});

const checks = [];

async function waitForServer() {
  const deadline = Date.now() + 45_000;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`${origin}/login`, { redirect: "manual" });
      if (response.status === 200) return;
    } catch {
      // The server may still be starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 750));
  }
  throw new Error("Next.js server did not become ready within 45 seconds.");
}

async function check(name, request, expectedStatus, verify = () => {}) {
  const response = await request;
  if (response.status !== expectedStatus) {
    throw new Error(`${name}: expected HTTP ${expectedStatus}, received ${response.status}.`);
  }
  await verify(response);
  checks.push(name);
}

try {
  await waitForServer();

  await check(
    "Login page is publicly reachable",
    fetch(`${origin}/login`, { redirect: "manual" }),
    200,
  );

  await check(
    "Signup page is publicly reachable",
    fetch(`${origin}/signup`, { redirect: "manual" }),
    200,
  );

  await check(
    "Unauthenticated dashboard access redirects to login",
    fetch(`${origin}/dashboard`, { redirect: "manual" }),
    307,
    (response) => {
      const location = response.headers.get("location") || "";
      const redirectedPath = new URL(location, origin).pathname;
      if (redirectedPath !== "/login") {
        throw new Error(`Protected dashboard redirected to unexpected location: ${location}`);
      }
    },
  );

  await check(
    "Unauthenticated reports page redirects to login",
    fetch(`${origin}/reports`, { redirect: "manual" }),
    307,
    (response) => {
      const location = response.headers.get("location") || "";
      if (new URL(location, origin).pathname !== "/login") {
        throw new Error(`Protected reports page redirected to unexpected location: ${location}`);
      }
    },
  );

  for (const path of [
    "/workspace/history",
    "/workspace/members",
    "/workspace/audit",
    "/settings",
    "/settings/members",
    "/settings/audit",
    "/ctf-arena",
    "/modules",
    "/pentests",
    "/account",
  ]) {
    await check(
      `Unauthenticated ${path} access redirects to login`,
      fetch(`${origin}${path}`, { redirect: "manual" }),
      307,
      (response) => {
        const location = response.headers.get("location") || "";
        if (new URL(location, origin).pathname !== "/login") {
          throw new Error(`Protected page ${path} redirected to unexpected location: ${location}`);
        }
      },
    );
  }

  await check(
    "Pentest planning API rejects unauthenticated requests",
    fetch(`${origin}/api/pentest-agent`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({}),
      redirect: "manual",
    }),
    401,
  );

  await check(
    "Agent orchestration API rejects unauthenticated requests",
    fetch(`${origin}/api/pentest-agent/orchestrate`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({}),
      redirect: "manual",
    }),
    401,
  );

  await check(
    "Agent run history API rejects unauthenticated requests",
    fetch(`${origin}/api/pentest-agent/orchestrate?workspaceId=00000000-0000-4000-8000-000000000000&engagementId=00000000-0000-4000-8000-000000000000`, {
      redirect: "manual",
    }),
    401,
  );

  await check(
    "Static source review API rejects unauthenticated requests",
    fetch(`${origin}/api/pentest-agent/source-review`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({}),
      redirect: "manual",
    }),
    401,
  );

  await check(
    "SARIF import API rejects unauthenticated requests",
    fetch(`${origin}/api/pentest-agent/sarif-import`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({}),
      redirect: "manual",
    }),
    401,
  );

  await check(
    "Workspace API rejects unauthenticated requests",
    fetch(`${origin}/api/workspaces`, { redirect: "manual" }),
    401,
  );

  await check(
    "Engagement read API rejects unauthenticated requests",
    fetch(`${origin}/api/engagements?workspaceId=not-a-uuid`, { redirect: "manual" }),
    401,
  );

  await check(
    "Engagement create API rejects unauthenticated requests",
    fetch(`${origin}/api/engagements`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({}),
      redirect: "manual",
    }),
    401,
  );

  await check(
    "Module inventory API rejects unauthenticated reads",
    fetch(`${origin}/api/module-records?workspaceId=00000000-0000-4000-8000-000000000000&moduleKey=repositories`, {
      redirect: "manual",
    }),
    401,
  );

  await check(
    "Module inventory API rejects unauthenticated writes",
    fetch(`${origin}/api/module-records`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({}),
      redirect: "manual",
    }),
    401,
  );

  await check(
    "Module inventory API rejects unauthenticated updates",
    fetch(`${origin}/api/module-records`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({}),
      redirect: "manual",
    }),
    401,
  );


  await check(
    "Finding API rejects unauthenticated reads",
    fetch(`${origin}/api/engagement-findings?workspaceId=00000000-0000-4000-8000-000000000000`, {
      redirect: "manual",
    }),
    401,
  );

  await check(
    "Finding API rejects unauthenticated writes",
    fetch(`${origin}/api/engagement-findings`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({}),
      redirect: "manual",
    }),
    401,
  );

  await check(
    "Finding API rejects unauthenticated updates",
    fetch(`${origin}/api/engagement-findings`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({}),
      redirect: "manual",
    }),
    401,
  );

  await check(
    "Finding API rejects unauthenticated deletes",
    fetch(`${origin}/api/engagement-findings?id=00000000-0000-4000-8000-000000000000&workspaceId=00000000-0000-4000-8000-000000000000`, {
      method: "DELETE",
      redirect: "manual",
    }),
    401,
  );

  await check(
    "Evidence API rejects unauthenticated reads",
    fetch(`${origin}/api/engagement-evidence?workspaceId=00000000-0000-4000-8000-000000000000`, {
      redirect: "manual",
    }),
    401,
  );

  await check(
    "Evidence API rejects unauthenticated writes",
    fetch(`${origin}/api/engagement-evidence`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({}),
      redirect: "manual",
    }),
    401,
  );

  await check(
    "Evidence API rejects unauthenticated updates",
    fetch(`${origin}/api/engagement-evidence`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({}),
      redirect: "manual",
    }),
    401,
  );

  await check(
    "Evidence API rejects unauthenticated deletes",
    fetch(`${origin}/api/engagement-evidence?id=00000000-0000-4000-8000-000000000000&workspaceId=00000000-0000-4000-8000-000000000000`, {
      method: "DELETE",
      redirect: "manual",
    }),
    401,
  );

  await check(
    "Planning task API rejects unauthenticated reads",
    fetch(`${origin}/api/engagement-tasks?workspaceId=00000000-0000-4000-8000-000000000000`, {
      redirect: "manual",
    }),
    401,
  );

  await check(
    "Planning task API rejects unauthenticated writes",
    fetch(`${origin}/api/engagement-tasks`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({}),
      redirect: "manual",
    }),
    401,
  );

  await check(
    "Planning task API rejects unauthenticated updates",
    fetch(`${origin}/api/engagement-tasks`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({}),
      redirect: "manual",
    }),
    401,
  );

  await check(
    "Planning task API rejects unauthenticated deletes",
    fetch(`${origin}/api/engagement-tasks?id=00000000-0000-4000-8000-000000000000&workspaceId=00000000-0000-4000-8000-000000000000`, {
      method: "DELETE",
      redirect: "manual",
    }),
    401,
  );

  await check(
    "Workspace integration API rejects unauthenticated reads",
    fetch(`${origin}/api/workspace-integrations?workspaceId=00000000-0000-4000-8000-000000000000`, {
      redirect: "manual",
    }),
    401,
  );

  await check(
    "Workspace integration API rejects unauthenticated writes",
    fetch(`${origin}/api/workspace-integrations`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({}),
      redirect: "manual",
    }),
    401,
  );

  await check(
    "Workspace integration API rejects unauthenticated updates",
    fetch(`${origin}/api/workspace-integrations`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({}),
      redirect: "manual",
    }),
    401,
  );

  await check(
    "Workspace integration API rejects unauthenticated deletes",
    fetch(`${origin}/api/workspace-integrations?id=00000000-0000-4000-8000-000000000000&workspaceId=00000000-0000-4000-8000-000000000000`, {
      method: "DELETE",
      redirect: "manual",
    }),
    401,
  );

  await check(
    "Workspace audit API rejects unauthenticated reads",
    fetch(`${origin}/api/audit-logs?workspaceId=00000000-0000-4000-8000-000000000000`, {
      redirect: "manual",
    }),
    401,
  );

  await check(
    "Workspace member API rejects unauthenticated reads",
    fetch(`${origin}/api/workspace-members?workspaceId=00000000-0000-4000-8000-000000000000`, {
      redirect: "manual",
    }),
    401,
  );

  await check(
    "Workspace member API rejects unauthenticated role changes",
    fetch(`${origin}/api/workspace-members`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({}),
      redirect: "manual",
    }),
    401,
  );


  await check(
    "Workspace creation API rejects unauthenticated requests",
    fetch(`${origin}/api/workspaces`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Unauthorized workspace" }),
      redirect: "manual",
    }),
    401,
  );

  await check(
    "Security response headers are present",
    fetch(`${origin}/login`, { redirect: "manual" }),
    200,
    (response) => {
      const expected = [
        ["x-content-type-options", "nosniff"],
        ["x-frame-options", "DENY"],
        ["referrer-policy", "strict-origin-when-cross-origin"],
      ];
      for (const [header, value] of expected) {
        if (response.headers.get(header) !== value) {
          throw new Error(`Expected ${header}: ${value}`);
        }
      }
    },
  );

  console.log(`\nPFORGE auth/workspace smoke tests passed: ${checks.length}/${checks.length}`);
  for (const name of checks) console.log(`  PASS  ${name}`);
} catch (error) {
  console.error("\nPFORGE auth/workspace smoke tests failed:", error);
  process.exitCode = 1;
} finally {
  server.kill("SIGTERM");
}
