import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { isPlainRecord, isUuid } from "@/lib/security-records";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

export const runtime = "nodejs";
const PRIVATE_HEADERS = { "Cache-Control": "private, no-store" };
const CALLBACK_PATH = "/api/internal/assessment-jobs/result";

function fail(message: string, status: number) {
  return NextResponse.json({ error: message }, { status, headers: PRIVATE_HEADERS });
}

export async function POST(request: NextRequest) {
  const rawBuffer = Buffer.from(await request.arrayBuffer());
  if (rawBuffer.byteLength > 72 * 1024) return fail("Result callback is too large.", 413);

  const contentType = request.headers.get("content-type") ?? "";
  const keyId = request.headers.get("x-pforge-key-id") ?? "";
  const timestampText = request.headers.get("x-pforge-timestamp") ?? "";
  const requestId = request.headers.get("x-pforge-request-id") ?? "";
  const suppliedSignature = request.headers.get("x-pforge-signature") ?? "";
  const configuredKeyId = process.env.PFORGE_SERVICE_HMAC_KEY_ID ?? "";
  const secretHex = process.env.PFORGE_SERVICE_HMAC_KEY ?? "";

  if (
    contentType !== "application/json" ||
    !/^[A-Za-z0-9._-]{1,64}$/.test(keyId) ||
    keyId !== configuredKeyId ||
    !/^\d{1,12}$/.test(timestampText) ||
    !/^[A-Za-z0-9._:-]{16,128}$/.test(requestId) ||
    !/^[0-9a-f]{64}$/.test(suppliedSignature) ||
    !/^[0-9a-fA-F]{64,}$/.test(secretHex) ||
    secretHex.length % 2 !== 0
  ) return fail("Invalid service authentication headers.", 401);

  const timestamp = Number(timestampText);
  if (!Number.isSafeInteger(timestamp) || Math.abs(Math.floor(Date.now() / 1000) - timestamp) > 300) {
    return fail("Service request timestamp is outside the accepted window.", 401);
  }

  const digest = createHash("sha256").update(rawBuffer).digest("hex");
  const canonical = [
    "PFORGE-SERVICE-V1", keyId, "POST", CALLBACK_PATH,
    timestampText, requestId, contentType, digest,
  ].join("\n");
  const expected = createHmac("sha256", Buffer.from(secretHex, "hex"))
    .update(canonical, "utf8").digest();
  const received = Buffer.from(suppliedSignature, "hex");
  if (received.length !== expected.length || !timingSafeEqual(expected, received)) {
    return fail("Service request signature is invalid.", 401);
  }

  let body: unknown;
  try {
    body = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(rawBuffer));
  } catch {
    return fail("Result callback body must be valid UTF-8 JSON.", 400);
  }
  if (!isPlainRecord(body)) return fail("A result object is required.", 400);
  const allowed = new Set(["job_id", "workspace_id", "status", "result_metadata", "error_code"]);
  if (Object.keys(body).some((key) => !allowed.has(key))) return fail("Unsupported result fields.", 400);
  if (!isUuid(body.job_id) || !isUuid(body.workspace_id)) return fail("Valid job and workspace IDs are required.", 400);
  if (body.status !== "succeeded" && body.status !== "failed") return fail("Only terminal job states can be reported.", 400);
  if (!isPlainRecord(body.result_metadata) || JSON.stringify(body.result_metadata).length > 65_536) {
    return fail("result_metadata must be a JSON object of at most 64 KiB.", 400);
  }
  if (
    (body.status === "succeeded" && body.error_code !== null) ||
    (body.status === "failed" && (typeof body.error_code !== "string" || !/^[A-Z0-9_]{1,80}$/.test(body.error_code)))
  ) return fail("The result error code does not match its terminal status.", 400);

  let supabase;
  try {
    supabase = createServiceRoleClient();
  } catch {
    return fail("The restricted result callback is not configured.", 503);
  }
  const { data, error } = await supabase.rpc("record_assessment_job_result", {
    target_job_id: body.job_id,
    target_workspace_id: body.workspace_id,
    service_key_id: keyId,
    service_request_id: requestId,
    terminal_status: body.status,
    supplied_result_metadata: body.result_metadata,
    supplied_error_code: body.error_code,
  });
  if (error) {
    if (error.code === "42501") return fail("Service callback authorization denied.", 403);
    if (error.code === "P0002") return fail("Approved assessment job not found or already finalized.", 404);
    if (error.code === "22023" || error.code === "23505") return fail("Callback was invalid or already consumed.", 409);
    return fail("The assessment result could not be persisted.", 500);
  }
  return NextResponse.json({ recorded: true, job: data }, { headers: PRIVATE_HEADERS });
}
