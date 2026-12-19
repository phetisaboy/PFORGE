import { NextRequest, NextResponse } from "next/server";
import { createClient, getVerifiedUser } from "@/lib/supabase/server";
import {
  FINDING_SEVERITIES,
  FINDING_STATUSES,
  cleanRecordText,
  isPlainRecord,
  isUuid,
} from "@/lib/security-records";

const MAX_BODY_LENGTH = 24_000;
const CLIENT_FINDING_SOURCE_TYPES = ["user_supplied", "ai_assisted", "imported"] as const;
const PRIVATE_HEADERS = { "Cache-Control": "private, no-store" };

function fail(message: string, status: number) {
  return NextResponse.json({ error: message }, { status, headers: PRIVATE_HEADERS });
}

async function readJson(request: NextRequest) {
  const raw = await request.text();
  if (raw.length > MAX_BODY_LENGTH) return { tooLarge: true, body: null };
  try {
    const value: unknown = JSON.parse(raw);
    return { tooLarge: false, body: isPlainRecord(value) ? value : null };
  } catch {
    return { tooLarge: false, body: null };
  }
}

export async function GET(request: NextRequest) {
  if (!(await getVerifiedUser())) return fail("Authentication required.", 401);

  const workspaceId = request.nextUrl.searchParams.get("workspaceId");
  const engagementId = request.nextUrl.searchParams.get("engagementId");
  if (!isUuid(workspaceId)) return fail("A valid workspaceId is required.", 400);
  if (engagementId && !isUuid(engagementId)) return fail("A valid engagementId is required.", 400);

  const supabase = await createClient();
  let query = supabase
    .from("engagement_findings")
    .select("id, workspace_id, engagement_id, created_by, title, description, severity, status, confidence, category, affected_asset, source_type, remediation, metadata, created_at, updated_at")
    .eq("workspace_id", workspaceId)
    .order("updated_at", { ascending: false })
    .limit(250);

  if (engagementId) query = query.eq("engagement_id", engagementId);

  const { data, error } = await query;
  if (error) return fail("Findings could not be loaded.", error.code === "42501" ? 403 : 500);

  return NextResponse.json({ findings: data ?? [] }, { headers: PRIVATE_HEADERS });
}

export async function POST(request: NextRequest) {
  const user = await getVerifiedUser();
  if (!user) return fail("Authentication required.", 401);

  const parsed = await readJson(request);
  if (parsed.tooLarge) return fail("Request is too large.", 413);
  if (!parsed.body) return fail("A JSON object is required.", 400);

  const body = parsed.body;
  const workspaceId = body.workspaceId;
  const engagementId = body.engagementId;
  const title = cleanRecordText(body.title, 180);
  const description = cleanRecordText(body.description ?? "", 12_000);
  const severity = body.severity ?? "informational";
  const status = body.status ?? "draft";
  const confidence = body.confidence === null || body.confidence === undefined
    ? null
    : body.confidence;
  const category = cleanRecordText(body.category ?? "", 120);
  const affectedAsset = cleanRecordText(body.affectedAsset ?? "", 500);
  const sourceType = body.sourceType ?? "user_supplied";
  const remediation = cleanRecordText(body.remediation ?? "", 12_000);
  const metadata = body.metadata === undefined ? {} : body.metadata;

  if (!isUuid(workspaceId) || !isUuid(engagementId)) {
    return fail("Valid workspaceId and engagementId values are required.", 400);
  }
  if (!title || description === null || category === null || affectedAsset === null || remediation === null) {
    return fail("One or more text fields are invalid or exceed their length limits.", 400);
  }
  if (!FINDING_SEVERITIES.includes(severity as typeof FINDING_SEVERITIES[number])) {
    return fail("Invalid finding severity.", 400);
  }
  if (!FINDING_STATUSES.includes(status as typeof FINDING_STATUSES[number])) {
    return fail("Invalid finding status.", 400);
  }
  if (!CLIENT_FINDING_SOURCE_TYPES.includes(sourceType as typeof CLIENT_FINDING_SOURCE_TYPES[number])) {
    return fail("Invalid finding source type.", 400);
  }
  if (confidence !== null && (typeof confidence !== "number" || !Number.isFinite(confidence) || confidence < 0 || confidence > 1)) {
    return fail("Confidence must be a number between 0 and 1.", 400);
  }
  if (!isPlainRecord(metadata) || JSON.stringify(metadata).length > 65_536) {
    return fail("Metadata must be a JSON object of 64 KiB or less.", 400);
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("engagement_findings")
    .insert({
      workspace_id: workspaceId,
      engagement_id: engagementId,
      created_by: user.id,
      title,
      description,
      severity,
      status,
      confidence,
      category,
      affected_asset: affectedAsset,
      source_type: sourceType,
      remediation,
      metadata,
    })
    .select("*")
    .single();

  if (error) {
    if (error.code === "42501") return fail("You do not have permission to add findings to this workspace.", 403);
    if (error.code === "23503") return fail("The engagement does not belong to this workspace.", 400);
    return fail("The finding could not be saved.", 500);
  }

  return NextResponse.json({ finding: data }, { status: 201, headers: PRIVATE_HEADERS });
}

export async function PATCH(request: NextRequest) {
  if (!(await getVerifiedUser())) return fail("Authentication required.", 401);

  const parsed = await readJson(request);
  if (parsed.tooLarge) return fail("Request is too large.", 413);
  if (!parsed.body) return fail("A JSON object is required.", 400);

  const body = parsed.body;
  if (!isUuid(body.id) || !isUuid(body.workspaceId)) {
    return fail("Valid finding id and workspaceId values are required.", 400);
  }

  const updates: Record<string, unknown> = {};
  const textFields = [
    ["title", "title", 180],
    ["description", "description", 12_000],
    ["category", "category", 120],
    ["affectedAsset", "affected_asset", 500],
    ["remediation", "remediation", 12_000],
  ] as const;

  for (const [inputKey, column, maxLength] of textFields) {
    if (body[inputKey] === undefined) continue;
    const value = cleanRecordText(body[inputKey], maxLength);
    if (value === null || (inputKey === "title" && !value)) {
      return fail(`Invalid ${inputKey} value.`, 400);
    }
    updates[column] = value;
  }

  if (body.severity !== undefined) {
    if (!FINDING_SEVERITIES.includes(body.severity as typeof FINDING_SEVERITIES[number])) return fail("Invalid finding severity.", 400);
    updates.severity = body.severity;
  }
  if (body.status !== undefined) {
    if (!FINDING_STATUSES.includes(body.status as typeof FINDING_STATUSES[number])) return fail("Invalid finding status.", 400);
    updates.status = body.status;
  }
  if (body.sourceType !== undefined) {
    if (!CLIENT_FINDING_SOURCE_TYPES.includes(body.sourceType as typeof CLIENT_FINDING_SOURCE_TYPES[number])) return fail("Invalid finding source type. Tool-verified provenance is reserved for trusted server-side validation.", 400);
    updates.source_type = body.sourceType;
  }
  if (body.confidence !== undefined) {
    if (body.confidence !== null && (typeof body.confidence !== "number" || !Number.isFinite(body.confidence) || body.confidence < 0 || body.confidence > 1)) {
      return fail("Confidence must be a number between 0 and 1.", 400);
    }
    updates.confidence = body.confidence;
  }
  if (body.metadata !== undefined) {
    if (!isPlainRecord(body.metadata) || JSON.stringify(body.metadata).length > 65_536) return fail("Invalid metadata object.", 400);
    updates.metadata = body.metadata;
  }
  if (!Object.keys(updates).length) return fail("No supported fields were supplied.", 400);

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("engagement_findings")
    .update(updates)
    .eq("id", body.id)
    .eq("workspace_id", body.workspaceId)
    .select("*")
    .maybeSingle();

  if (error) return fail("The finding could not be updated.", error.code === "42501" ? 403 : 500);
  if (!data) return fail("Finding not found or not accessible.", 404);

  return NextResponse.json({ finding: data }, { headers: PRIVATE_HEADERS });
}

export async function DELETE(request: NextRequest) {
  if (!(await getVerifiedUser())) return fail("Authentication required.", 401);

  const id = request.nextUrl.searchParams.get("id");
  const workspaceId = request.nextUrl.searchParams.get("workspaceId");
  if (!isUuid(id) || !isUuid(workspaceId)) return fail("Valid finding id and workspaceId values are required.", 400);

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("engagement_findings")
    .delete()
    .eq("id", id)
    .eq("workspace_id", workspaceId)
    .select("id")
    .maybeSingle();

  if (error) return fail("The finding could not be deleted.", error.code === "42501" ? 403 : 500);
  if (!data) return fail("Finding not found or not accessible. Workspace admins may delete findings.", 404);

  return NextResponse.json({ deleted: true, id: data.id }, { headers: PRIVATE_HEADERS });
}
