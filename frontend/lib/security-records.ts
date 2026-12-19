export const FINDING_SEVERITIES = [
  "informational",
  "low",
  "medium",
  "high",
  "critical",
] as const;

export const FINDING_STATUSES = [
  "draft",
  "needs_review",
  "confirmed",
  "accepted_risk",
  "false_positive",
  "resolved",
  "reopened",
] as const;

export const FINDING_SOURCE_TYPES = [
  "user_supplied",
  "ai_assisted",
  "imported",
  "tool_verified",
] as const;

export const EVIDENCE_TYPES = [
  "note",
  "url",
  "file_reference",
  "screenshot",
  "log",
  "request_response",
  "other",
] as const;

export type FindingSeverity = (typeof FINDING_SEVERITIES)[number];
export type FindingStatus = (typeof FINDING_STATUSES)[number];
export type FindingSourceType = (typeof FINDING_SOURCE_TYPES)[number];
export type EvidenceType = (typeof EVIDENCE_TYPES)[number];

export type EngagementFinding = {
  id: string;
  workspace_id: string;
  engagement_id: string;
  created_by: string;
  title: string;
  description: string;
  severity: FindingSeverity;
  status: FindingStatus;
  confidence: number | null;
  category: string;
  affected_asset: string;
  source_type: FindingSourceType;
  remediation: string;
  metadata: Record<string, unknown>;
  created_at: string;
  updated_at: string;
};

export type EngagementEvidence = {
  id: string;
  workspace_id: string;
  engagement_id: string;
  finding_id: string | null;
  created_by: string;
  evidence_type: EvidenceType;
  title: string;
  description: string;
  source_label: string;
  source_url: string;
  storage_path: string;
  sha256: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
  updated_at: string;
};

export function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

export function isUuid(value: unknown): value is string {
  return typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

export function cleanRecordText(value: unknown, maxLength: number): string | null {
  if (typeof value !== "string") return null;
  const cleaned = value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "").trim();
  return cleaned.length <= maxLength ? cleaned : null;
}

export const TASK_TYPES = [
  "scope_review",
  "planning",
  "evidence_review",
  "reporting",
] as const;

export const TASK_STATUSES = [
  "queued",
  "planning",
  "awaiting_approval",
  "paused",
  "completed",
  "failed",
  "cancelled",
] as const;

export const TASK_APPROVAL_STATUSES = [
  "not_required",
  "pending",
  "approved",
  "rejected",
] as const;

export const PLANNING_AGENTS = [
  "coordinator",
  "scope_reviewer",
  "planner",
  "evidence_reviewer",
  "report_writer",
] as const;

export type PlanningTaskType = (typeof TASK_TYPES)[number];
export type PlanningTaskStatus = (typeof TASK_STATUSES)[number];
export type PlanningTaskApprovalStatus = (typeof TASK_APPROVAL_STATUSES)[number];
export type PlanningAgent = (typeof PLANNING_AGENTS)[number];

export type EngagementTask = {
  id: string;
  workspace_id: string;
  engagement_id: string;
  parent_task_id: string | null;
  created_by: string;
  title: string;
  description: string;
  task_type: PlanningTaskType;
  status: PlanningTaskStatus;
  approval_status: PlanningTaskApprovalStatus;
  execution_mode: "planning_only";
  assigned_agent: PlanningAgent;
  result_summary: string;
  metadata: Record<string, unknown>;
  created_at: string;
  updated_at: string;
};

export type EngagementTaskEvent = {
  id: number;
  workspace_id: string;
  task_id: string;
  actor_user_id: string | null;
  event_type: "created" | "status_changed" | "approval_changed" | "updated" | "deleted";
  previous_status: string | null;
  new_status: string | null;
  summary: string;
  created_at: string;
};
