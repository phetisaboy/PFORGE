import { createHash, createHmac, randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { createClient, getVerifiedUser } from "@/lib/supabase/server";
import { isPlainRecord, isUuid } from "@/lib/security-records";
import { JOB_TYPES } from "@/lib/assessment-job-types";
import { resolveAndValidateScope, ScopeValidationError } from "@/lib/asset-scope";

const PRIVATE_HEADERS = { "Cache-Control": "private, no-store" };

function fail(message: string, status: number) {
  return NextResponse.json({ error: message }, { status, headers: PRIVATE_HEADERS });
}

function localServiceUrl(value: string): URL | null {
  try {
    const url = new URL(value);
    if (url.protocol !== "http:" || !["127.0.0.1", "localhost", "[::1]"].includes(url.hostname)) return null;
    return url;
  } catch {
    return null;
  }
}

export async function POST(request: NextRequest) {
  if (!(await getVerifiedUser())) return fail("Authentication required.", 401);
  const raw = await request.text();
  if (raw.length > 2_000) return fail("Request is too large.", 413);

  let body: Record<string, unknown> | null = null;
  try {
    const parsed: unknown = JSON.parse(raw);
    body = isPlainRecord(parsed) ? parsed : null;
  } catch {
    return fail("Invalid JSON request.", 400);
  }
  if (!body || Object.keys(body).some((key) => !["jobId", "workspaceId"].includes(key))) {
    return fail("A jobId and workspaceId are required.", 400);
  }
  if (!isUuid(body.jobId) || !isUuid(body.workspaceId)) {
    return fail("Valid jobId and workspaceId values are required.", 400);
  }

  const serviceUrlValue = process.env.PFORGE_JOB_SERVICE_URL ?? "http://127.0.0.1:8010";
  const serviceUrl = localServiceUrl(serviceUrlValue);
  const keyId = process.env.PFORGE_SERVICE_HMAC_KEY_ID ?? "";
  const secretHex = process.env.PFORGE_SERVICE_HMAC_KEY ?? "";
  if (!serviceUrl || !/^[A-Za-z0-9._-]{1,64}$/.test(keyId) || !/^[0-9a-fA-F]{64,}$/.test(secretHex) || secretHex.length % 2 !== 0) {
    return fail("The local job service is not securely configured.", 503);
  }

  const supabase = await createClient();
  const { data: job, error } = await supabase
    .from("assessment_jobs")
    .select("id, workspace_id, engagement_id, job_type, status, approval_status, input_metadata")
    .eq("id", body.jobId)
    .eq("workspace_id", body.workspaceId)
    .maybeSingle();

  if (error) return fail("The approved job could not be verified.", error.code === "42501" ? 403 : 500);
  if (!job) return fail("Assessment job not found or not accessible.", 404);
  if (job.approval_status !== "approved" || job.status !== "queued") {
    return fail("Only jobs approved by an eligible workspace administrator can be dispatched.", 409);
  }
  if (!(JOB_TYPES as readonly string[]).includes(job.job_type) || !isPlainRecord(job.input_metadata)) {
    return fail("The stored job payload is not supported.", 422);
  }
  if (["__pforge_scope", "__pforge_stub__", "validated_scope"].some((key) => key in job.input_metadata)) {
    return fail("Stored job contains a reserved server-only field.", 422);
  }

  // Re-resolve the asset and current authorization immediately before handoff.
  // The worker receives this server-derived snapshot inside the signed envelope.
  let validatedScope = null;
  if (job.input_metadata.scope !== undefined || job.job_type === "domain_review") {
    try {
      validatedScope = await resolveAndValidateScope(job.workspace_id, job.input_metadata.scope);
    } catch (error) {
      if (error instanceof ScopeValidationError) {
        return NextResponse.json({ error: error.code, code: error.code }, { status: 422, headers: PRIVATE_HEADERS });
      }
      return fail("Dispatch scope validation is unavailable.", 503);
    }
  }

  // The Supabase session/RLS check above is the authority. The Python service
  // receives only this approved record and server-derived scope, signed here.
  const envelope = {
    job_id: job.id,
    workspace_id: job.workspace_id,
    engagement_id: job.engagement_id,
    job_type: job.job_type,
    input: {
      ...job.input_metadata,
      ...(validatedScope ? {
        __pforge_scope: validatedScope,
        ...(job.job_type === "domain_review" && validatedScope.asset_type === "lab"
          ? { __pforge_stub__: true } : {}),
      } : {}),
    },
  };
  const payload = JSON.stringify(envelope);
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const requestId = randomUUID();
  const contentType = "application/json";
  const digest = createHash("sha256").update(payload, "utf8").digest("hex");
  const canonical = [
    "PFORGE-SERVICE-V1", keyId, "POST", "/internal/dispatch",
    timestamp, requestId, contentType, digest,
  ].join("\n");
  const signature = createHmac("sha256", Buffer.from(secretHex, "hex"))
    .update(canonical, "utf8").digest("hex");

  let response: Response;
  try {
    response = await fetch(new URL("/internal/dispatch", serviceUrl), {
      method: "POST",
      headers: {
        "content-type": contentType,
        "x-pforge-key-id": keyId,
        "x-pforge-timestamp": timestamp,
        "x-pforge-request-id": requestId,
        "x-pforge-signature": signature,
      },
      body: payload,
      cache: "no-store",
      signal: AbortSignal.timeout(5_000),
    });
  } catch {
    return fail("The local Python job service is unavailable.", 503);
  }

  const result: unknown = await response.json().catch(() => null);
  if (!response.ok || !isPlainRecord(result)) {
    return fail("The Python service rejected the approved job handoff.", response.status >= 500 ? 503 : 502);
  }
  return NextResponse.json({ dispatch: result }, { status: 202, headers: PRIVATE_HEADERS });
}
