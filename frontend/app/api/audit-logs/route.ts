import { NextRequest, NextResponse } from "next/server";
import { createClient, getVerifiedUser } from "@/lib/supabase/server";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function GET(request: NextRequest) {
  const user = await getVerifiedUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

  const workspaceId = request.nextUrl.searchParams.get("workspaceId");
  if (!workspaceId || !UUID_PATTERN.test(workspaceId)) {
    return NextResponse.json({ error: "A valid workspaceId is required." }, { status: 400 });
  }

  const supabase = await createClient();
  const { data: membership, error: membershipError } = await supabase
    .from("workspace_members")
    .select("role")
    .eq("workspace_id", workspaceId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (membershipError) {
    return NextResponse.json({ error: "Workspace permissions could not be checked." }, { status: 500 });
  }
  if (!membership || !["owner", "admin"].includes(membership.role)) {
    return NextResponse.json({ error: "Workspace owner or admin role required." }, { status: 403 });
  }

  const { data, error } = await supabase
    .from("workspace_audit_logs")
    .select("id, actor_user_id, action, entity_type, entity_id, summary, created_at")
    .eq("workspace_id", workspaceId)
    .order("created_at", { ascending: false })
    .limit(100);

  if (error) {
    return NextResponse.json({ error: "Workspace audit history could not be loaded. Apply the latest audit migration first." }, { status: 500 });
  }

  const { data: reviewEvents, error: reviewEventsError } = await supabase
    .from("assessment_review_events")
    .select("id, actor_user_id, event_type, input_count, result_count, engine_version, created_at")
    .eq("workspace_id", workspaceId)
    .order("created_at", { ascending: false })
    .limit(100);

  if (reviewEventsError) {
    return NextResponse.json({ error: "Assessment review audit history could not be loaded. Apply migration 202612190014 first." }, { status: 503 });
  }

  const auditEntries = [
    ...(data ?? []).map((entry) => ({
      id: String(entry.id),
      actor_user_id: entry.actor_user_id,
      action: entry.action,
      entity_type: entry.entity_type,
      entity_id: entry.entity_id,
      summary: entry.summary,
      created_at: entry.created_at,
    })),
    ...(reviewEvents ?? []).map((entry) => ({
      id: entry.id,
      actor_user_id: entry.actor_user_id,
      action: entry.event_type,
      entity_type: "assessment_review",
      entity_id: entry.id,
      summary: `Recorded ${entry.input_count} input(s) and ${entry.result_count} result(s) · ${entry.engine_version}`,
      created_at: entry.created_at,
    })),
  ].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)).slice(0, 100);

  const actorIds = Array.from(new Set(auditEntries.map((entry) => entry.actor_user_id).filter((id): id is string => typeof id === "string")));
  const { data: profiles, error: profilesError } = actorIds.length
    ? await supabase.from("profiles").select("id, display_name").in("id", actorIds)
    : { data: [], error: null };

  if (profilesError) {
    return NextResponse.json({ error: "Audit actor profiles could not be loaded." }, { status: 500 });
  }

  const names = new Map((profiles ?? []).map((profile) => [profile.id, profile.display_name]));
  return NextResponse.json({
    logs: auditEntries.map((entry) => ({
      id: entry.id,
      actor: entry.actor_user_id ? names.get(entry.actor_user_id) || "Workspace user" : "System or unavailable user",
      action: entry.action,
      entityType: entry.entity_type,
      entityId: entry.entity_id,
      summary: entry.summary,
      createdAt: entry.created_at,
    })),
  }, { headers: { "Cache-Control": "private, no-store" } });
}
