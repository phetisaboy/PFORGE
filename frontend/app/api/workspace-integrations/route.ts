import { NextRequest, NextResponse } from "next/server";
import { createClient, getVerifiedUser } from "@/lib/supabase/server";
import { cleanRecordText, isPlainRecord, isUuid } from "@/lib/security-records";

const PROVIDERS = ["github", "gitlab", "bitbucket", "slack", "jira", "linear", "servicenow", "mcp"] as const;
const PRIVATE_HEADERS = { "Cache-Control": "private, no-store" };

function fail(message: string, status: number) {
  return NextResponse.json({ error: message }, { status, headers: PRIVATE_HEADERS });
}

function providerValue(value: unknown): value is typeof PROVIDERS[number] {
  return typeof value === "string" && (PROVIDERS as readonly string[]).includes(value);
}

export async function GET(request: NextRequest) {
  if (!(await getVerifiedUser())) return fail("Authentication required.", 401);
  const workspaceId = request.nextUrl.searchParams.get("workspaceId");
  if (!isUuid(workspaceId)) return fail("A valid workspaceId is required.", 400);

  const supabase = await createClient();
  const [integrations, events] = await Promise.all([
    supabase.from("workspace_integrations")
      .select("id, workspace_id, provider, connection_label, external_account_label, connection_status, scopes, sync_enabled, last_sync_at, last_error, created_by, updated_by, created_at, updated_at")
      .eq("workspace_id", workspaceId)
      .order("updated_at", { ascending: false })
      .limit(100),
    supabase.from("workspace_integration_events")
      .select("id, workspace_id, integration_id, actor_user_id, event_type, summary, created_at")
      .eq("workspace_id", workspaceId)
      .order("created_at", { ascending: false })
      .limit(100),
  ]);

  if (integrations.error) return fail("Integrations could not be loaded.", integrations.error.code === "42501" ? 403 : 500);
  if (events.error) return fail("Integration history could not be loaded.", events.error.code === "42501" ? 403 : 500);
  return NextResponse.json({ integrations: integrations.data ?? [], events: events.data ?? [] }, { headers: PRIVATE_HEADERS });
}

export async function POST(request: NextRequest) {
  const user = await getVerifiedUser();
  if (!user) return fail("Authentication required.", 401);
  const raw = await request.text();
  if (raw.length > 8000) return fail("Request is too large.", 413);

  let body: unknown;
  try { body = JSON.parse(raw); } catch { return fail("Invalid JSON request.", 400); }
  if (!isPlainRecord(body)) return fail("A JSON object is required.", 400);

  const workspaceId = body.workspaceId;
  const provider = body.provider;
  const label = cleanRecordText(body.connectionLabel, 120);
  const requestedScopes = body.scopes === undefined ? [] : body.scopes;
  if (!Array.isArray(requestedScopes) || requestedScopes.length > 40 || requestedScopes.some((scope) => typeof scope !== "string" || !scope.trim() || scope.length > 120)) {
    return fail("Requested scopes must be an array of at most 40 short labels.", 400);
  }
  if (!isUuid(workspaceId)) return fail("A valid workspaceId is required.", 400);
  if (!providerValue(provider)) return fail("Unsupported integration provider.", 400);
  if (!label) return fail("A connection label is required.", 400);

  const supabase = await createClient();
  const { data, error } = await supabase.from("workspace_integrations")
    .insert({
      workspace_id: workspaceId,
      provider,
      connection_label: label,
      scopes: requestedScopes.map((scope) => (scope as string).trim()),
      created_by: user.id,
      updated_by: user.id,
    })
    .select("id, workspace_id, provider, connection_label, connection_status, scopes, sync_enabled, created_at, updated_at")
    .single();

  if (error) return fail("Integration connection record could not be created.", error.code === "42501" ? 403 : error.code === "23505" ? 409 : 500);
  return NextResponse.json({ integration: data }, { status: 201, headers: PRIVATE_HEADERS });
}

export async function PATCH(request: NextRequest) {
  const user = await getVerifiedUser();
  if (!user) return fail("Authentication required.", 401);
  const raw = await request.text();
  if (raw.length > 8000) return fail("Request is too large.", 413);

  let body: unknown;
  try { body = JSON.parse(raw); } catch { return fail("Invalid JSON request.", 400); }
  if (!isPlainRecord(body) || !isUuid(body.id) || !isUuid(body.workspaceId)) {
    return fail("A JSON object with valid integration id and workspaceId is required.", 400);
  }

  const updates: Record<string, unknown> = { updated_by: user.id };
  if (body.connectionLabel !== undefined) {
    const label = cleanRecordText(body.connectionLabel, 120);
    if (!label) return fail("A valid connection label is required.", 400);
    updates.connection_label = label;
  }
  if (body.scopes !== undefined) {
    if (!Array.isArray(body.scopes) || body.scopes.length > 40 || body.scopes.some((scope) => typeof scope !== "string" || !scope.trim() || scope.length > 120)) {
      return fail("Requested scopes must be an array of at most 40 short labels.", 400);
    }
    updates.scopes = body.scopes.map((scope) => (scope as string).trim());
  }
  if (body.connectionStatus !== undefined) {
    if (!["pending", "disconnected"].includes(String(body.connectionStatus))) {
      return fail("Only pending or disconnected states can be selected manually. Connected/error states require a trusted provider callback.", 409);
    }
    updates.connection_status = body.connectionStatus;
    if (body.connectionStatus === "disconnected") updates.sync_enabled = false;
  }
  if (body.syncEnabled !== undefined) {
    if (typeof body.syncEnabled !== "boolean") return fail("syncEnabled must be a boolean.", 400);
    if (body.syncEnabled) return fail("Sync cannot be enabled until a trusted provider connection is established.", 409);
    updates.sync_enabled = false;
  }
  if (Object.keys(updates).length === 1) return fail("No supported integration updates were supplied.", 400);

  const supabase = await createClient();
  const { data, error } = await supabase.from("workspace_integrations")
    .update(updates)
    .eq("id", body.id)
    .eq("workspace_id", body.workspaceId)
    .select("id, workspace_id, provider, connection_label, external_account_label, connection_status, scopes, sync_enabled, last_sync_at, last_error, created_at, updated_at")
    .maybeSingle();

  if (error) return fail("Integration record could not be updated.", error.code === "42501" ? 403 : 500);
  if (!data) return fail("Integration not found or not accessible.", 404);
  return NextResponse.json({ integration: data }, { headers: PRIVATE_HEADERS });
}

export async function DELETE(request: NextRequest) {
  if (!(await getVerifiedUser())) return fail("Authentication required.", 401);
  const id = request.nextUrl.searchParams.get("id");
  const workspaceId = request.nextUrl.searchParams.get("workspaceId");
  if (!isUuid(id) || !isUuid(workspaceId)) return fail("Valid integration id and workspaceId are required.", 400);

  const supabase = await createClient();
  const { data, error } = await supabase.from("workspace_integrations")
    .delete()
    .eq("id", id)
    .eq("workspace_id", workspaceId)
    .select("id")
    .maybeSingle();

  if (error) return fail("Integration could not be deleted.", error.code === "42501" ? 403 : 500);
  if (!data) return fail("Integration not found or not accessible. Workspace owners may delete connections.", 404);
  return NextResponse.json({ deleted: true, id: data.id }, { headers: PRIVATE_HEADERS });
}
