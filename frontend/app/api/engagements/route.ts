import { NextRequest, NextResponse } from "next/server";
import { createClient, getVerifiedUser } from "@/lib/supabase/server";


const MAX_BODY_LENGTH = 300_000;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ALLOWED_STATUSES = new Set(["Active", "Paused", "Completed"]);

type JsonObject = Record<string, unknown>;

function asObject(value: unknown): JsonObject | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as JsonObject
    : null;
}

function validId(value: unknown): value is string {
  return typeof value === "string" && UUID_PATTERN.test(value);
}

function parseBody(raw: string): JsonObject | null {
  try {
    return asObject(JSON.parse(raw));
  } catch {
    return null;
  }
}

function errorResponse(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

async function readBody(request: NextRequest) {
  const raw = await request.text();
  if (raw.length > MAX_BODY_LENGTH) return { tooLarge: true as const, body: null };
  return { tooLarge: false as const, body: parseBody(raw) };
}

export async function GET(request: NextRequest) {
  const user = await getVerifiedUser();
  if (!user) return errorResponse("Authentication required.", 401);

  const workspaceId = request.nextUrl.searchParams.get("workspaceId");
  if (!validId(workspaceId)) return errorResponse("A valid workspaceId is required.", 400);

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("engagements")
    .select("id, workspace_id, created_by, name, status, data, created_at, updated_at")
    .eq("workspace_id", workspaceId)
    .order("updated_at", { ascending: false })
    .limit(100);

  if (error) return errorResponse("Engagement records could not be loaded.", 500);

  return NextResponse.json({ engagements: data ?? [] }, {
    headers: { "Cache-Control": "private, no-store" },
  });
}

export async function POST(request: NextRequest) {
  const user = await getVerifiedUser();
  if (!user) return errorResponse("Authentication required.", 401);

  const parsed = await readBody(request);
  if (parsed.tooLarge) return errorResponse("Request is too large.", 413);
  if (!parsed.body) return errorResponse("Invalid JSON request.", 400);

  const workspaceId = parsed.body.workspaceId;
  const name = typeof parsed.body.name === "string" ? parsed.body.name.trim() : "";
  const status = typeof parsed.body.status === "string" ? parsed.body.status : "Active";
  const data = asObject(parsed.body.data) ?? {};

  if (!validId(workspaceId)) return errorResponse("A valid workspaceId is required.", 400);
  if (name.length < 1 || name.length > 160) return errorResponse("Engagement name must be between 1 and 160 characters.", 400);
  if (!ALLOWED_STATUSES.has(status)) return errorResponse("Invalid engagement status.", 400);
  if (JSON.stringify(data).length > 262_144) return errorResponse("Engagement data exceeds the 256 KiB limit.", 413);

  const supabase = await createClient();
  const legacyLocalId = typeof data.legacyLocalId === "string"
    ? data.legacyLocalId.slice(0, 160)
    : null;

  // Retried legacy imports resolve to the original cloud record instead of duplicating it.
  if (legacyLocalId) {
    const { data: existing, error: lookupError } = await supabase
      .from("engagements")
      .select("id, workspace_id, created_by, name, status, data, created_at, updated_at")
      .eq("workspace_id", workspaceId)
      .contains("data", { legacyLocalId })
      .maybeSingle();

    if (lookupError) {
      return errorResponse("The existing import could not be checked.", 500);
    }
    if (existing) {
      return NextResponse.json({ engagement: existing, alreadyImported: true });
    }
  }

  const { data: created, error } = await supabase
    .from("engagements")
    .insert({
      workspace_id: workspaceId,
      created_by: user.id,
      name,
      status,
      data,
    })
    .select("id, workspace_id, created_by, name, status, data, created_at, updated_at")
    .single();

  if (error) {
    if (error.code === "42501") return errorResponse("You do not have permission to create records in this workspace.", 403);
    return errorResponse("The engagement record could not be created.", 500);
  }

  return NextResponse.json({ engagement: created }, { status: 201 });
}

export async function PATCH(request: NextRequest) {
  const user = await getVerifiedUser();
  if (!user) return errorResponse("Authentication required.", 401);

  const parsed = await readBody(request);
  if (parsed.tooLarge) return errorResponse("Request is too large.", 413);
  if (!parsed.body) return errorResponse("Invalid JSON request.", 400);

  const id = parsed.body.id;
  if (!validId(id)) return errorResponse("A valid engagement id is required.", 400);

  const updates: { name?: string; status?: string; data?: JsonObject } = {};

  if (parsed.body.name !== undefined) {
    if (typeof parsed.body.name !== "string") return errorResponse("Invalid engagement name.", 400);
    const name = parsed.body.name.trim();
    if (name.length < 1 || name.length > 160) return errorResponse("Engagement name must be between 1 and 160 characters.", 400);
    updates.name = name;
  }

  if (parsed.body.status !== undefined) {
    if (typeof parsed.body.status !== "string" || !ALLOWED_STATUSES.has(parsed.body.status)) {
      return errorResponse("Invalid engagement status.", 400);
    }
    updates.status = parsed.body.status;
  }

  if (parsed.body.data !== undefined) {
    const data = asObject(parsed.body.data);
    if (!data) return errorResponse("Engagement data must be a JSON object.", 400);
    if (JSON.stringify(data).length > 262_144) return errorResponse("Engagement data exceeds the 256 KiB limit.", 413);
    updates.data = data;
  }

  if (!Object.keys(updates).length) return errorResponse("No supported fields were supplied.", 400);

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("engagements")
    .update(updates)
    .eq("id", id)
    .select("id, workspace_id, created_by, name, status, data, created_at, updated_at")
    .maybeSingle();

  if (error) {
    if (error.code === "42501") return errorResponse("You do not have permission to update this record.", 403);
    return errorResponse("The engagement record could not be updated.", 500);
  }
  if (!data) return errorResponse("Engagement not found or not accessible.", 404);

  return NextResponse.json({ engagement: data }, {
    headers: { "Cache-Control": "private, no-store" },
  });
}

export async function DELETE(request: NextRequest) {
  const user = await getVerifiedUser();
  if (!user) return errorResponse("Authentication required.", 401);

  const id = request.nextUrl.searchParams.get("id");
  if (!validId(id)) return errorResponse("A valid engagement id is required.", 400);

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("engagements")
    .delete()
    .eq("id", id)
    .select("id")
    .maybeSingle();

  if (error) {
    if (error.code === "42501") return errorResponse("Only workspace owners and admins can delete engagement records.", 403);
    return errorResponse("The engagement record could not be deleted.", 500);
  }
  if (!data) return errorResponse("Engagement not found or not accessible.", 404);

  return NextResponse.json({ deleted: true, id: data.id }, {
    headers: { "Cache-Control": "private, no-store" },
  });
}
