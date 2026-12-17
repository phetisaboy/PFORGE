import { NextRequest, NextResponse } from "next/server";
import { createClient, getVerifiedUser } from "@/lib/supabase/server";

const MAX_BODY_LENGTH = 12_000;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MODULE_KEYS = new Set([
  "pr-reviews", "integrations", "repositories", "domains", "perimeter", "onboarding",
  "asset-discovery", "supply-chain", "containers", "knowledge", "support",
]);

function errorResponse(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

function validId(value: unknown): value is string {
  return typeof value === "string" && UUID_PATTERN.test(value);
}

function validModuleKey(value: unknown): value is string {
  return typeof value === "string" && MODULE_KEYS.has(value);
}

export async function GET(request: NextRequest) {
  const user = await getVerifiedUser();
  if (!user) return errorResponse("Authentication required.", 401);

  const workspaceId = request.nextUrl.searchParams.get("workspaceId");
  const moduleKey = request.nextUrl.searchParams.get("moduleKey");
  if (!validId(workspaceId)) return errorResponse("A valid workspaceId is required.", 400);
  if (!validModuleKey(moduleKey)) return errorResponse("A valid moduleKey is required.", 400);

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("module_records")
    .select("id, workspace_id, created_by, module_key, title, detail, status, created_at")
    .eq("workspace_id", workspaceId)
    .eq("module_key", moduleKey)
    .order("created_at", { ascending: false })
    .limit(250);

  if (error) return errorResponse("Module records could not be loaded.", 500);

  return NextResponse.json({ records: data ?? [] }, {
    headers: { "Cache-Control": "private, no-store" },
  });
}

export async function POST(request: NextRequest) {
  const user = await getVerifiedUser();
  if (!user) return errorResponse("Authentication required.", 401);

  const raw = await request.text();
  if (raw.length > MAX_BODY_LENGTH) return errorResponse("Request is too large.", 413);

  let body: unknown;
  try { body = JSON.parse(raw); } catch { return errorResponse("Invalid JSON request.", 400); }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return errorResponse("A JSON object is required.", 400);
  }

  const input = body as Record<string, unknown>;
  const workspaceId = input.workspaceId;
  const moduleKey = input.moduleKey;
  const title = typeof input.title === "string" ? input.title.trim() : "";
  const detail = typeof input.detail === "string" ? input.detail : "";
  const status = typeof input.status === "string" ? input.status.trim() : "";
  const legacyLocalId = input.legacyLocalId;
  if (legacyLocalId !== undefined && (typeof legacyLocalId !== "string" || !legacyLocalId.trim() || legacyLocalId.length > 120)) {
    return errorResponse("A valid legacyLocalId is required when supplied.", 400);
  }

  if (!validId(workspaceId)) return errorResponse("A valid workspaceId is required.", 400);
  if (!validModuleKey(moduleKey)) return errorResponse("A valid moduleKey is required.", 400);
  if (!title || title.length > 180) return errorResponse("Title must be between 1 and 180 characters.", 400);
  if (detail.length > 4000) return errorResponse("Details must be 4,000 characters or fewer.", 400);
  if (!status || status.length > 80) return errorResponse("A valid status is required.", 400);

  const supabase = await createClient();
  const recordInput = {
    workspace_id: workspaceId,
    created_by: user.id,
    module_key: moduleKey,
    title,
    detail,
    status,
    ...(typeof legacyLocalId === "string" ? { legacy_local_id: legacyLocalId.trim() } : {}),
  };
  let { data, error } = await supabase
    .from("module_records")
    .insert(recordInput)
    .select("id, workspace_id, created_by, module_key, title, detail, status, created_at")
    .maybeSingle();
  let alreadyImported = false;

  if (error?.code === "23505" && typeof legacyLocalId === "string") {
    const existing = await supabase
      .from("module_records")
      .select("id, workspace_id, created_by, module_key, title, detail, status, created_at")
      .eq("workspace_id", workspaceId)
      .eq("module_key", moduleKey)
      .eq("legacy_local_id", legacyLocalId.trim())
      .maybeSingle();
    data = existing.data;
    error = existing.error;
    alreadyImported = !!data && !error;
  }

  if (error) {
    if (error.code === "42501") return errorResponse("You do not have permission to add records to this workspace.", 403);
    return errorResponse("The module record could not be saved.", 500);
  }
  if (!data) return errorResponse("The module record could not be saved.", 500);

  return NextResponse.json({ record: data }, {
    status: alreadyImported ? 200 : 201,
    headers: { "Cache-Control": "private, no-store" },
  });
}

export async function DELETE(request: NextRequest) {
  const user = await getVerifiedUser();
  if (!user) return errorResponse("Authentication required.", 401);

  const id = request.nextUrl.searchParams.get("id");
  if (!validId(id)) return errorResponse("A valid record id is required.", 400);

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("module_records")
    .delete()
    .eq("id", id)
    .select("id")
    .maybeSingle();

  if (error) {
    if (error.code === "42501") return errorResponse("Only workspace owners and admins can delete module records.", 403);
    return errorResponse("The module record could not be deleted.", 500);
  }
  if (!data) return errorResponse("Record not found or not accessible.", 404);

  return NextResponse.json({ deleted: true, id: data.id }, {
    headers: { "Cache-Control": "private, no-store" },
  });
}


export async function PATCH(request: NextRequest) {
  const user = await getVerifiedUser();
  if (!user) return errorResponse("Authentication required.", 401);

  const raw = await request.text();
  if (raw.length > MAX_BODY_LENGTH) return errorResponse("Request is too large.", 413);

  let body: unknown;
  try { body = JSON.parse(raw); } catch { return errorResponse("Invalid JSON request.", 400); }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return errorResponse("A JSON object is required.", 400);
  }

  const input = body as Record<string, unknown>;
  if (!validId(input.id)) return errorResponse("A valid record id is required.", 400);

  const updates: { title?: string; detail?: string; status?: string } = {};
  if (input.title !== undefined) {
    if (typeof input.title !== "string" || !input.title.trim() || input.title.trim().length > 180) {
      return errorResponse("Title must be between 1 and 180 characters.", 400);
    }
    updates.title = input.title.trim();
  }
  if (input.detail !== undefined) {
    if (typeof input.detail !== "string" || input.detail.length > 4000) {
      return errorResponse("Details must be 4,000 characters or fewer.", 400);
    }
    updates.detail = input.detail;
  }
  if (input.status !== undefined) {
    if (typeof input.status !== "string" || !input.status.trim() || input.status.trim().length > 80) {
      return errorResponse("A valid status is required.", 400);
    }
    updates.status = input.status.trim();
  }
  if (!Object.keys(updates).length) return errorResponse("No supported fields were supplied.", 400);

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("module_records")
    .update(updates)
    .eq("id", input.id)
    .select("id, workspace_id, created_by, module_key, title, detail, status, created_at")
    .maybeSingle();

  if (error) {
    if (error.code === "42501") return errorResponse("You do not have permission to update this workspace record.", 403);
    return errorResponse("The module record could not be updated.", 500);
  }
  if (!data) return errorResponse("Record not found or not accessible.", 404);

  return NextResponse.json({ record: data }, {
    headers: { "Cache-Control": "private, no-store" },
  });
}
