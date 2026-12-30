import { NextRequest, NextResponse } from "next/server";
import { createClient, getVerifiedUser } from "@/lib/supabase/server";
import { isPlainRecord, isUuid } from "@/lib/security-records";
import { JOB_TYPES } from "@/lib/assessment-job-types";
import { resolveAndValidateScope, ScopeValidationError } from "@/lib/asset-scope";

const MAX_BODY_LENGTH = 72 * 1024;
const MAX_METADATA_LENGTH = 64 * 1024;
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

function stableJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(",")}]`;
  if (isPlainRecord(value)) {
    return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stableJson(value[key])}`).join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

function validJobType(value: unknown): value is typeof JOB_TYPES[number] {
  return typeof value === "string" && JOB_TYPES.includes(value as typeof JOB_TYPES[number]);
}

export async function GET(request: NextRequest) {
  if (!(await getVerifiedUser())) return fail("Authentication required.", 401);

  const workspaceId = request.nextUrl.searchParams.get("workspaceId");
  const engagementId = request.nextUrl.searchParams.get("engagementId");
  if (!isUuid(workspaceId)) return fail("A valid workspaceId is required.", 400);
  if (engagementId && !isUuid(engagementId)) return fail("A valid engagementId is required.", 400);

  const supabase = await createClient();
  let query = supabase
    .from("assessment_jobs")
    .select("id, workspace_id, engagement_id, created_by, job_type, status, approval_status, approval_decided_by, approval_decided_at, idempotency_key, input_metadata, result_metadata, error_code, created_at, updated_at")
    .eq("workspace_id", workspaceId)
    .order("created_at", { ascending: false })
    .limit(100);

  if (engagementId) query = query.eq("engagement_id", engagementId);
  const { data: jobs, error } = await query;
  if (error) return fail("Assessment jobs could not be loaded.", error.code === "42501" ? 403 : 500);

  const jobIds = (jobs ?? []).map((job) => job.id);
  let events: unknown[] = [];
  if (jobIds.length) {
    const result = await supabase
      .from("assessment_job_events")
      .select("id, workspace_id, job_id, actor_user_id, event_type, previous_status, new_status, summary, event_metadata, created_at")
      .eq("workspace_id", workspaceId)
      .in("job_id", jobIds)
      .order("created_at", { ascending: false })
      .limit(500);
    if (result.error) return fail("Assessment job history could not be loaded.", result.error.code === "42501" ? 403 : 500);
    events = result.data ?? [];
  }

  return NextResponse.json({ jobs: jobs ?? [], events }, { headers: PRIVATE_HEADERS });
}

export async function POST(request: NextRequest) {
  const user = await getVerifiedUser();
  if (!user) return fail("Authentication required.", 401);

  const parsed = await readJson(request);
  if (parsed.tooLarge) return fail("Request is too large.", 413);
  if (!parsed.body) return fail("A JSON object is required.", 400);

  const body = parsed.body;
  const allowedKeys = new Set(["workspaceId", "engagementId", "jobType", "inputMetadata", "idempotencyKey"]);
  if (Object.keys(body).some((key) => !allowedKeys.has(key))) {
    return fail("The request contains unsupported fields.", 400);
  }

  const workspaceId = body.workspaceId;
  const engagementId = body.engagementId;
  const jobType = body.jobType;
  const inputMetadata = body.inputMetadata === undefined ? {} : body.inputMetadata;
  const idempotencyKey = body.idempotencyKey === undefined ? null : body.idempotencyKey;

  if (!isUuid(workspaceId) || !isUuid(engagementId)) {
    return fail("Valid workspaceId and engagementId values are required.", 400);
  }
  if (!validJobType(jobType)) return fail("Unsupported assessment job type.", 400);
  if (!isPlainRecord(inputMetadata) || JSON.stringify(inputMetadata).length > MAX_METADATA_LENGTH) {
    return fail("inputMetadata must be a JSON object of 64 KiB or less.", 400);
  }
  if (["__pforge_scope", "__pforge_stub__", "validated_scope"].some((key) => key in inputMetadata)) {
    return fail("Server-reserved scope fields cannot be supplied by the client.", 400);
  }
  if (idempotencyKey !== null && (
    typeof idempotencyKey !== "string" || idempotencyKey.length < 8 || idempotencyKey.length > 128
  )) {
    return fail("idempotencyKey must contain between 8 and 128 characters.", 400);
  }

  const supabase = await createClient();

  if (jobType === "domain_review" || inputMetadata.scope !== undefined) {
    const { data: membership, error: membershipError } = await supabase
      .from("workspace_members")
      .select("workspace_id")
      .eq("workspace_id", workspaceId)
      .eq("user_id", user.id)
      .maybeSingle();
    if (membershipError || !membership) {
      return fail("You do not have access to this workspace.", 403);
    }
    try {
      await resolveAndValidateScope(workspaceId, inputMetadata.scope);
    } catch (error) {
      if (error instanceof ScopeValidationError) {
        return NextResponse.json({ error: error.code, code: error.code }, { status: 422, headers: PRIVATE_HEADERS });
      }
      return fail("Asset scope validation is unavailable.", 503);
    }
  }

  // RLS verifies membership and role. The actor is always derived from verified claims.
  const { data: created, error } = await supabase
    .from("assessment_jobs")
    .insert({
      workspace_id: workspaceId,
      engagement_id: engagementId,
      created_by: user.id,
      job_type: jobType,
      input_metadata: inputMetadata,
      ...(idempotencyKey ? { idempotency_key: idempotencyKey } : {}),
    })
    .select("id, workspace_id, engagement_id, created_by, job_type, status, approval_status, approval_decided_by, approval_decided_at, idempotency_key, input_metadata, result_metadata, error_code, created_at, updated_at")
    .single();

  if (error) {
    if (error.code === "23505" && idempotencyKey) {
      const { data: existing, error: lookupError } = await supabase
        .from("assessment_jobs")
        .select("id, workspace_id, engagement_id, created_by, job_type, status, approval_status, approval_decided_by, approval_decided_at, idempotency_key, input_metadata, result_metadata, error_code, created_at, updated_at")
        .eq("workspace_id", workspaceId)
        .eq("idempotency_key", idempotencyKey)
        .maybeSingle();
      if (!lookupError && existing) {
        const sameRequest =
          existing.engagement_id === engagementId &&
          existing.job_type === jobType &&
          stableJson(existing.input_metadata) === stableJson(inputMetadata);
        if (!sameRequest) return fail("This idempotencyKey was already used for a different job request.", 409);
        return NextResponse.json({ job: existing, alreadySubmitted: true }, { headers: PRIVATE_HEADERS });
      }
    }
    if (error.code === "42501") return fail("You do not have permission to submit jobs in this workspace.", 403);
    if (error.code === "23503") return fail("The engagement does not belong to this workspace.", 400);
    if (error.code === "23514") return fail("The job request failed a database validation rule.", 400);
    return fail("The assessment job could not be submitted.", 500);
  }

  return NextResponse.json({ job: created, alreadySubmitted: false }, {
    status: 201,
    headers: PRIVATE_HEADERS,
  });
}
