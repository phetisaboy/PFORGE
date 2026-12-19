import { NextRequest, NextResponse } from "next/server";
import { createClient, getVerifiedUser } from "@/lib/supabase/server";
import { cleanRecordText, isPlainRecord, isUuid } from "@/lib/security-records";

const MAX_BODY_LENGTH = 24_000;
const PRIVATE_HEADERS = { "Cache-Control": "private, no-store" };
const TASK_TYPES = ["scope_review", "planning", "evidence_review", "reporting"] as const;
const AGENTS = ["coordinator", "scope_reviewer", "planner", "evidence_reviewer", "report_writer"] as const;
const STATUSES = ["queued", "planning", "awaiting_approval", "paused", "completed", "failed", "cancelled"] as const;
const APPROVALS = ["not_required", "pending", "approved", "rejected"] as const;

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

function oneOf<T extends readonly string[]>(value: unknown, allowed: T): value is T[number] {
  return typeof value === "string" && (allowed as readonly string[]).includes(value);
}

export async function GET(request: NextRequest) {
  if (!(await getVerifiedUser())) return fail("Authentication required.", 401);
  const workspaceId = request.nextUrl.searchParams.get("workspaceId");
  const engagementId = request.nextUrl.searchParams.get("engagementId");
  if (!isUuid(workspaceId)) return fail("A valid workspaceId is required.", 400);
  if (engagementId && !isUuid(engagementId)) return fail("A valid engagementId is required.", 400);

  const supabase = await createClient();
  let query = supabase
    .from("engagement_tasks")
    .select("id, workspace_id, engagement_id, parent_task_id, created_by, title, description, task_type, status, approval_status, execution_mode, assigned_agent, result_summary, metadata, created_at, updated_at")
    .eq("workspace_id", workspaceId)
    .order("updated_at", { ascending: false })
    .limit(250);
  if (engagementId) query = query.eq("engagement_id", engagementId);

  const { data: tasks, error } = await query;
  if (error) return fail("Planning tasks could not be loaded.", error.code === "42501" ? 403 : 500);

  const taskIds = (tasks ?? []).map((task) => task.id);
  let events: unknown[] = [];
  if (taskIds.length) {
    const result = await supabase
      .from("engagement_task_events")
      .select("id, workspace_id, task_id, actor_user_id, event_type, previous_status, new_status, summary, created_at")
      .eq("workspace_id", workspaceId)
      .in("task_id", taskIds)
      .order("created_at", { ascending: false })
      .limit(500);
    if (result.error) return fail("Task history could not be loaded.", result.error.code === "42501" ? 403 : 500);
    events = result.data ?? [];
  }

  return NextResponse.json({ tasks: tasks ?? [], events }, { headers: PRIVATE_HEADERS });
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
  const parentTaskId = body.parentTaskId === undefined || body.parentTaskId === null || body.parentTaskId === ""
    ? null : body.parentTaskId;
  const title = cleanRecordText(body.title, 180);
  const description = cleanRecordText(body.description ?? "", 12_000);
  const taskType = body.taskType ?? "planning";
  const assignedAgent = body.assignedAgent ?? "coordinator";
  const approvalRequired = body.approvalRequired === true;
  const metadata = body.metadata === undefined ? {} : body.metadata;

  if (!isUuid(workspaceId) || !isUuid(engagementId) || (parentTaskId !== null && !isUuid(parentTaskId))) {
    return fail("Valid workspaceId, engagementId and optional parentTaskId values are required.", 400);
  }
  if (!title || description === null) return fail("Task title or description is invalid.", 400);
  if (!oneOf(taskType, TASK_TYPES)) return fail("Invalid task type.", 400);
  if (!oneOf(assignedAgent, AGENTS)) return fail("Invalid planning agent.", 400);
  if (!isPlainRecord(metadata) || JSON.stringify(metadata).length > 65_536) return fail("Invalid task metadata.", 400);

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("engagement_tasks")
    .insert({
      workspace_id: workspaceId,
      engagement_id: engagementId,
      parent_task_id: parentTaskId,
      created_by: user.id,
      title,
      description,
      task_type: taskType,
      status: approvalRequired ? "awaiting_approval" : "queued",
      approval_status: approvalRequired ? "pending" : "not_required",
      assigned_agent: assignedAgent,
      metadata,
      execution_mode: "planning_only",
    })
    .select("*")
    .single();

  if (error) {
    if (error.code === "42501") return fail("You do not have permission to create planning tasks in this workspace.", 403);
    if (error.code === "23503") return fail("The engagement or parent task does not belong to this workspace.", 400);
    return fail("The planning task could not be created.", 500);
  }
  return NextResponse.json({ task: data }, { status: 201, headers: PRIVATE_HEADERS });
}

export async function PATCH(request: NextRequest) {
  if (!(await getVerifiedUser())) return fail("Authentication required.", 401);
  const parsed = await readJson(request);
  if (parsed.tooLarge) return fail("Request is too large.", 413);
  if (!parsed.body) return fail("A JSON object is required.", 400);
  const body = parsed.body;
  if (!isUuid(body.id) || !isUuid(body.workspaceId)) return fail("Valid task id and workspaceId values are required.", 400);

  const user = await getVerifiedUser();
  if (!user) return fail("Authentication required.", 401);

  const supabase = await createClient();
  const { data: current, error: readError } = await supabase
    .from("engagement_tasks")
    .select("id, status, approval_status")
    .eq("id", body.id)
    .eq("workspace_id", body.workspaceId)
    .maybeSingle();
  if (readError) return fail("Planning task could not be loaded.", readError.code === "42501" ? 403 : 500);
  if (!current) return fail("Planning task not found or not accessible.", 404);

  const updates: Record<string, unknown> = {};
  const textFields = [
    ["title", "title", 180],
    ["description", "description", 12_000],
    ["resultSummary", "result_summary", 12_000],
  ] as const;
  for (const [inputKey, column, maxLength] of textFields) {
    if (body[inputKey] === undefined) continue;
    const value = cleanRecordText(body[inputKey], maxLength);
    if (value === null || (inputKey === "title" && !value)) return fail(`Invalid ${inputKey} value.`, 400);
    updates[column] = value;
  }

  if (body.taskType !== undefined) {
    if (!oneOf(body.taskType, TASK_TYPES)) return fail("Invalid task type.", 400);
    updates.task_type = body.taskType;
  }
  if (body.assignedAgent !== undefined) {
    if (!oneOf(body.assignedAgent, AGENTS)) return fail("Invalid planning agent.", 400);
    updates.assigned_agent = body.assignedAgent;
  }
  if (body.metadata !== undefined) {
    if (!isPlainRecord(body.metadata) || JSON.stringify(body.metadata).length > 65_536) return fail("Invalid task metadata.", 400);
    updates.metadata = body.metadata;
  }

  const nextApproval = body.approvalStatus;
  const nextStatus = body.status;
  if (nextApproval !== undefined && nextStatus !== undefined) {
    return fail("Submit approval decisions separately from ordinary status changes.", 400);
  }
  if (nextApproval !== undefined && !oneOf(nextApproval, APPROVALS)) return fail("Invalid approval status.", 400);
  if (nextStatus !== undefined && !oneOf(nextStatus, STATUSES)) return fail("Invalid task status.", 400);

  if (nextApproval === "approved" || nextApproval === "rejected") {
    const { data: membership, error: membershipError } = await supabase
      .from("workspace_members")
      .select("role")
      .eq("workspace_id", body.workspaceId)
      .eq("user_id", user.id)
      .maybeSingle();
    if (membershipError || !membership || !["owner", "admin"].includes(membership.role)) {
      return fail("Only workspace owners and admins can approve or reject planning tasks.", 403);
    }
  }

  if (nextApproval === "approved") {
    if (current.status !== "awaiting_approval" || current.approval_status !== "pending") {
      return fail("Only tasks awaiting approval can be approved.", 409);
    }
    updates.approval_status = "approved";
    updates.status = "planning";
  } else if (nextApproval === "rejected") {
    if (current.status !== "awaiting_approval" || current.approval_status !== "pending") {
      return fail("Only tasks awaiting approval can be rejected.", 409);
    }
    updates.approval_status = "rejected";
    updates.status = "paused";
  } else if (nextApproval !== undefined) {
    return fail("Approval can only be changed through an owner/admin approval decision.", 409);
  }

  if (nextStatus !== undefined && nextApproval === undefined) {
    const allowed: Record<string, string[]> = {
      queued: ["planning", "paused", "cancelled"],
      planning: ["awaiting_approval", "paused", "completed", "failed", "cancelled"],
      awaiting_approval: ["paused", "cancelled"],
      paused: ["planning", "cancelled"],
      failed: ["planning", "cancelled"],
      completed: [],
      cancelled: [],
    };
    if (!allowed[current.status]?.includes(nextStatus)) {
      return fail(`Task cannot move from ${current.status} to ${nextStatus}.`, 409);
    }
    if (nextStatus === "awaiting_approval") updates.approval_status = "pending";
    updates.status = nextStatus;
  }

  const transitionStatus = typeof updates.status === "string" ? updates.status : null;
  const transitionApproval = typeof updates.approval_status === "string" ? updates.approval_status : null;
  delete updates.status;
  delete updates.approval_status;

  if (!Object.keys(updates).length && !transitionStatus && !transitionApproval) {
    return fail("No supported task updates were supplied.", 400);
  }

  let transitionedTask: Record<string, unknown> | null = null;
  if (transitionStatus || transitionApproval) {
    const transitionResult = await supabase.rpc("transition_engagement_task", {
      target_task_id: body.id,
      target_workspace_id: body.workspaceId,
      next_status: transitionStatus,
      next_approval_status: transitionApproval,
    });
    if (transitionResult.error) {
      const status = transitionResult.error.code === "42501" ? 403
        : transitionResult.error.code === "P0002" ? 404 : 409;
      return fail("Task transition rejected: " + transitionResult.error.message, status);
    }
    const resultRows = Array.isArray(transitionResult.data) ? transitionResult.data : [];
    transitionedTask = (resultRows[0] as Record<string, unknown> | undefined) ?? null;
  }

  if (Object.keys(updates).length) {
    const { data, error } = await supabase
      .from("engagement_tasks")
      .update(updates)
      .eq("id", body.id)
      .eq("workspace_id", body.workspaceId)
      .select("*")
      .maybeSingle();

    if (error) return fail("Planning task could not be updated.", error.code === "42501" ? 403 : 500);
    if (!data) return fail("Planning task not found or not accessible.", 404);
    return NextResponse.json({ task: data }, { headers: PRIVATE_HEADERS });
  }

  if (!transitionedTask) return fail("Planning task could not be updated.", 500);
  return NextResponse.json({ task: transitionedTask }, { headers: PRIVATE_HEADERS });
}

export async function DELETE(request: NextRequest) {
  if (!(await getVerifiedUser())) return fail("Authentication required.", 401);
  const id = request.nextUrl.searchParams.get("id");
  const workspaceId = request.nextUrl.searchParams.get("workspaceId");
  if (!isUuid(id) || !isUuid(workspaceId)) return fail("Valid task id and workspaceId values are required.", 400);

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("engagement_tasks")
    .delete()
    .eq("id", id)
    .eq("workspace_id", workspaceId)
    .select("id")
    .maybeSingle();

  if (error) return fail("Planning task could not be deleted.", error.code === "42501" ? 403 : 500);
  if (!data) return fail("Task not found or not accessible. Workspace admins may delete tasks.", 404);
  return NextResponse.json({ deleted: true, id: data.id }, { headers: PRIVATE_HEADERS });
}
