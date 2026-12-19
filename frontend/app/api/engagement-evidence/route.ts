import { NextRequest, NextResponse } from "next/server";
import { createClient, getVerifiedUser } from "@/lib/supabase/server";
import {
  EVIDENCE_TYPES,
  cleanRecordText,
  isPlainRecord,
  isUuid,
} from "@/lib/security-records";

const MAX_BODY_LENGTH = 24_000;
const PRIVATE_HEADERS = { "Cache-Control": "private, no-store" };

function fail(message: string, status: number) {
  return NextResponse.json({ error: message }, { status, headers: PRIVATE_HEADERS });
}

function validSourceUrl(value: string) {
  if (!value) return true;
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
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
  const findingId = request.nextUrl.searchParams.get("findingId");
  if (!isUuid(workspaceId)) return fail("A valid workspaceId is required.", 400);
  if (engagementId && !isUuid(engagementId)) return fail("A valid engagementId is required.", 400);
  if (findingId && !isUuid(findingId)) return fail("A valid findingId is required.", 400);

  const supabase = await createClient();
  let query = supabase
    .from("engagement_evidence")
    .select("id, workspace_id, engagement_id, finding_id, created_by, evidence_type, title, description, source_label, source_url, storage_path, sha256, metadata, created_at, updated_at")
    .eq("workspace_id", workspaceId)
    .order("created_at", { ascending: false })
    .limit(250);

  if (engagementId) query = query.eq("engagement_id", engagementId);
  if (findingId) query = query.eq("finding_id", findingId);

  const { data, error } = await query;
  if (error) return fail("Evidence records could not be loaded.", error.code === "42501" ? 403 : 500);

  return NextResponse.json({ evidence: data ?? [] }, { headers: PRIVATE_HEADERS });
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
  const findingId = body.findingId === undefined || body.findingId === null || body.findingId === ""
    ? null
    : body.findingId;
  const evidenceType = body.evidenceType ?? "note";
  const title = cleanRecordText(body.title, 180);
  const description = cleanRecordText(body.description ?? "", 12_000);
  const sourceLabel = cleanRecordText(body.sourceLabel ?? "", 240);
  const sourceUrl = cleanRecordText(body.sourceUrl ?? "", 2048);
  const storagePath = cleanRecordText(body.storagePath ?? "", 1024);
  const sha256 = body.sha256 === undefined || body.sha256 === null || body.sha256 === ""
    ? null
    : body.sha256;
  const metadata = body.metadata === undefined ? {} : body.metadata;

  if (!isUuid(workspaceId) || !isUuid(engagementId) || (findingId !== null && !isUuid(findingId))) {
    return fail("Valid workspaceId, engagementId and optional findingId values are required.", 400);
  }
  if (!title || description === null || sourceLabel === null || sourceUrl === null || storagePath === null) {
    return fail("One or more text fields are invalid or exceed their length limits.", 400);
  }
  if (!EVIDENCE_TYPES.includes(evidenceType as typeof EVIDENCE_TYPES[number])) {
    return fail("Invalid evidence type.", 400);
  }
  if (!validSourceUrl(sourceUrl)) return fail("Source URL must use HTTP or HTTPS.", 400);
  if (storagePath) {
    const prefix = workspaceId + "/" + engagementId + "/";
    const objectName = storagePath.startsWith(prefix) ? storagePath.slice(prefix.length) : "";
    if (!objectName || objectName.length > 180 || !/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(objectName) || objectName.includes("..")) {
      return fail("Evidence storage path must be inside this workspace and engagement.", 400);
    }
  }
  if (evidenceType === "url" && !sourceUrl) return fail("A source URL is required for URL evidence.", 400);
  if (sha256 !== null && (typeof sha256 !== "string" || !/^[0-9a-f]{64}$/i.test(sha256))) {
    return fail("SHA-256 must contain exactly 64 hexadecimal characters.", 400);
  }
  if (!isPlainRecord(metadata) || JSON.stringify(metadata).length > 65_536) {
    return fail("Metadata must be a JSON object of 64 KiB or less.", 400);
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("engagement_evidence")
    .insert({
      workspace_id: workspaceId,
      engagement_id: engagementId,
      finding_id: findingId,
      created_by: user.id,
      evidence_type: evidenceType,
      title,
      description,
      source_label: sourceLabel,
      source_url: sourceUrl,
      storage_path: storagePath,
      sha256,
      metadata,
    })
    .select("*")
    .single();

  if (error) {
    if (error.code === "42501") return fail("You do not have permission to add evidence to this workspace.", 403);
    if (error.code === "23503") return fail("The engagement or finding does not belong to this workspace.", 400);
    return fail("The evidence record could not be saved.", 500);
  }

  return NextResponse.json({ evidence: data }, { status: 201, headers: PRIVATE_HEADERS });
}

export async function PATCH(request: NextRequest) {
  if (!(await getVerifiedUser())) return fail("Authentication required.", 401);

  const parsed = await readJson(request);
  if (parsed.tooLarge) return fail("Request is too large.", 413);
  if (!parsed.body) return fail("A JSON object is required.", 400);

  const body = parsed.body;
  if (!isUuid(body.id) || !isUuid(body.workspaceId)) {
    return fail("Valid evidence id and workspaceId values are required.", 400);
  }

  const updates: Record<string, unknown> = {};
  const textFields = [
    ["title", "title", 180],
    ["description", "description", 12_000],
    ["sourceLabel", "source_label", 240],
    ["sourceUrl", "source_url", 2048],
  ] as const;

  for (const [inputKey, column, maxLength] of textFields) {
    if (body[inputKey] === undefined) continue;
    const value = cleanRecordText(body[inputKey], maxLength);
    if (value === null || (inputKey === "title" && !value)) return fail(`Invalid ${inputKey} value.`, 400);
    if (inputKey === "sourceUrl" && !validSourceUrl(value)) return fail("Source URL must use HTTP or HTTPS.", 400);
    updates[column] = value;
  }

  if (body.findingId !== undefined) {
    if (body.findingId !== null && body.findingId !== "" && !isUuid(body.findingId)) return fail("Invalid findingId.", 400);
    updates.finding_id = body.findingId || null;
  }
  if (body.evidenceType !== undefined) {
    if (!EVIDENCE_TYPES.includes(body.evidenceType as typeof EVIDENCE_TYPES[number])) return fail("Invalid evidence type.", 400);
    updates.evidence_type = body.evidenceType;
  }
  if (body.sha256 !== undefined) {
    if (body.sha256 !== null && body.sha256 !== "" && (typeof body.sha256 !== "string" || !/^[0-9a-f]{64}$/i.test(body.sha256))) {
      return fail("SHA-256 must contain exactly 64 hexadecimal characters.", 400);
    }
    updates.sha256 = body.sha256 || null;
  }
  if (body.metadata !== undefined) {
    if (!isPlainRecord(body.metadata) || JSON.stringify(body.metadata).length > 65_536) return fail("Invalid metadata object.", 400);
    updates.metadata = body.metadata;
  }
  if (!Object.keys(updates).length) return fail("No supported fields were supplied.", 400);

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("engagement_evidence")
    .update(updates)
    .eq("id", body.id)
    .eq("workspace_id", body.workspaceId)
    .select("*")
    .maybeSingle();

  if (error) {
    if (error.code === "23503") return fail("The linked finding does not belong to this workspace.", 400);
    return fail("The evidence record could not be updated.", error.code === "42501" ? 403 : 500);
  }
  if (!data) return fail("Evidence record not found or not accessible.", 404);

  return NextResponse.json({ evidence: data }, { headers: PRIVATE_HEADERS });
}

export async function DELETE(request: NextRequest) {
  if (!(await getVerifiedUser())) return fail("Authentication required.", 401);

  const id = request.nextUrl.searchParams.get("id");
  const workspaceId = request.nextUrl.searchParams.get("workspaceId");
  if (!isUuid(id) || !isUuid(workspaceId)) return fail("Valid evidence id and workspaceId values are required.", 400);

  const supabase = await createClient();
  const existing = await supabase
    .from("engagement_evidence")
    .select("id, storage_path")
    .eq("id", id)
    .eq("workspace_id", workspaceId)
    .maybeSingle();

  if (existing.error) return fail("The evidence record could not be loaded.", existing.error.code === "42501" ? 403 : 500);
  if (!existing.data) return fail("Evidence not found or not accessible. Only its creator or a workspace owner/admin may delete it.", 404);

  const { data, error } = await supabase
    .from("engagement_evidence")
    .delete()
    .eq("id", id)
    .eq("workspace_id", workspaceId)
    .select("id")
    .maybeSingle();

  if (error) return fail("The evidence metadata could not be deleted.", error.code === "42501" ? 403 : 500);
  if (!data) return fail("Evidence metadata not found or not accessible.", 404);

  // Delete the authorized metadata row before attempting object cleanup. This
  // prevents a failed storage permission check from leaving a broken evidence
  // record that points to a file that has already been removed.
  let fileCleanupPending = false;
  if (existing.data.storage_path) {
    const removal = await supabase.storage
      .from("pforge-engagement-evidence")
      .remove([existing.data.storage_path]);
    fileCleanupPending = !!removal.error;
  }

  return NextResponse.json(
    { deleted: true, id: data.id, fileCleanupPending },
    { headers: PRIVATE_HEADERS },
  );
}
