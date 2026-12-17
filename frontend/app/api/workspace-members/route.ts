import { NextRequest, NextResponse } from "next/server";
import { createClient, getVerifiedUser } from "@/lib/supabase/server";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ALLOWED_ROLES = new Set(["admin", "member", "viewer"]);

function errorResponse(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

export async function GET(request: NextRequest) {
  const user = await getVerifiedUser();
  if (!user) return errorResponse("Authentication required.", 401);

  const workspaceId = request.nextUrl.searchParams.get("workspaceId");
  if (!workspaceId || !UUID_PATTERN.test(workspaceId)) {
    return errorResponse("A valid workspaceId is required.", 400);
  }

  const supabase = await createClient();
  const { data: memberships, error: membershipError } = await supabase
    .from("workspace_members")
    .select("workspace_id, user_id, role, created_at")
    .eq("workspace_id", workspaceId)
    .order("created_at", { ascending: true });

  if (membershipError) {
    return errorResponse("Workspace members could not be loaded.", 500);
  }

  const memberIds = (memberships ?? []).map((member) => member.user_id);
  const { data: profiles, error: profileError } = memberIds.length
    ? await supabase.from("profiles").select("id, display_name").in("id", memberIds)
    : { data: [], error: null };

  if (profileError) {
    return errorResponse("Workspace member profiles could not be loaded.", 500);
  }

  const names = new Map((profiles ?? []).map((profile) => [profile.id, profile.display_name]));
  const currentMembership = (memberships ?? []).find((member) => member.user_id === user.id);
  if (!currentMembership) return errorResponse("Workspace not found or not accessible.", 404);

  let auditEntries: Array<{
    id: number;
    actor_user_id: string;
    target_user_id: string;
    previous_role: string;
    new_role: string;
    created_at: string;
  }> = [];

  if (currentMembership.role === "owner" || currentMembership.role === "admin") {
    const { data: auditData, error: auditError } = await supabase
      .from("workspace_member_audit")
      .select("id, actor_user_id, target_user_id, previous_role, new_role, created_at")
      .eq("workspace_id", workspaceId)
      .order("created_at", { ascending: false })
      .limit(50);

    if (auditError) return errorResponse("Workspace role audit history could not be loaded.", 500);
    auditEntries = auditData ?? [];
  }

  return NextResponse.json({
    currentUserId: user.id,
    currentRole: currentMembership?.role ?? null,
    members: (memberships ?? []).map((member) => ({
      userId: member.user_id,
      displayName: names.get(member.user_id) || "Workspace member",
      role: member.role,
      joinedAt: member.created_at,
    })),
    audit: auditEntries.map((entry) => ({
      id: entry.id,
      actor: names.get(entry.actor_user_id) || "Workspace administrator",
      target: names.get(entry.target_user_id) || "Workspace member",
      previousRole: entry.previous_role,
      newRole: entry.new_role,
      createdAt: entry.created_at,
    })),
  }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function PATCH(request: NextRequest) {
  const user = await getVerifiedUser();
  if (!user) return errorResponse("Authentication required.", 401);

  const raw = await request.text();
  if (raw.length > 2_000) return errorResponse("Request is too large.", 413);

  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return errorResponse("Invalid JSON request.", 400);
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return errorResponse("A JSON object is required.", 400);
  }

  const input = body as Record<string, unknown>;
  const workspaceId = input.workspaceId;
  const targetUserId = input.userId;
  const role = input.role;

  if (typeof workspaceId !== "string" || !UUID_PATTERN.test(workspaceId)) {
    return errorResponse("A valid workspaceId is required.", 400);
  }
  if (typeof targetUserId !== "string" || !UUID_PATTERN.test(targetUserId)) {
    return errorResponse("A valid member userId is required.", 400);
  }
  if (typeof role !== "string" || !ALLOWED_ROLES.has(role)) {
    return errorResponse("Choose admin, member or viewer.", 400);
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("change_workspace_member_role", {
    target_workspace_id: workspaceId,
    target_user_id: targetUserId,
    new_role: role,
  });

  if (error) {
    if (error.code === "42501") return errorResponse(error.message, 403);
    if (error.code === "P0002") return errorResponse("Workspace member not found.", 404);
    if (error.code === "22023") return errorResponse("Invalid workspace role.", 400);
    return errorResponse("The workspace role could not be updated.", 500);
  }

  return NextResponse.json({ updated: true, userId: targetUserId, role }, {
    headers: { "Cache-Control": "private, no-store" },
  });
}
