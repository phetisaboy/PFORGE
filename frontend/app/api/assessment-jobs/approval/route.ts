import { NextRequest, NextResponse } from "next/server";
import { createClient, getVerifiedUser } from "@/lib/supabase/server";
import { isPlainRecord, isUuid } from "@/lib/security-records";

const PRIVATE_HEADERS = { "Cache-Control": "private, no-store" };

function fail(message: string, status: number) {
  return NextResponse.json({ error: message }, { status, headers: PRIVATE_HEADERS });
}

export async function POST(request: NextRequest) {
  if (!(await getVerifiedUser())) return fail("Authentication required.", 401);

  const raw = await request.text();
  if (raw.length > 2_000) return fail("Request is too large.", 413);

  let body: Record<string, unknown> | null = null;
  try {
    const value: unknown = JSON.parse(raw);
    body = isPlainRecord(value) ? value : null;
  } catch {
    return fail("Invalid JSON request.", 400);
  }
  if (!body) return fail("A JSON object is required.", 400);

  const allowed = new Set(["jobId", "workspaceId", "decision"]);
  if (Object.keys(body).some((key) => !allowed.has(key))) {
    return fail("The request contains unsupported fields.", 400);
  }
  if (!isUuid(body.jobId) || !isUuid(body.workspaceId)) {
    return fail("Valid jobId and workspaceId values are required.", 400);
  }
  if (body.decision !== "approved" && body.decision !== "rejected") {
    return fail("Decision must be approved or rejected.", 400);
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("decide_assessment_job_approval", {
    target_job_id: body.jobId,
    target_workspace_id: body.workspaceId,
    approval_decision: body.decision,
  });

  if (error) {
    if (error.code === "42501") {
      return fail("Approval denied. Only an eligible workspace owner or admin who did not submit this job can decide it.", 403);
    }
    if (error.code === "P0002") return fail("Assessment job not found or not accessible.", 404);
    if (error.code === "22023") return fail("The job is not awaiting a valid approval decision.", 409);
    if (error.code === "P0001") return fail(error.message || "Insufficient workspace credits.", 402);
    return fail("The assessment job approval could not be recorded.", 500);
  }

  return NextResponse.json({ job: Array.isArray(data) ? data[0] ?? null : data }, {
    headers: PRIVATE_HEADERS,
  });
}
