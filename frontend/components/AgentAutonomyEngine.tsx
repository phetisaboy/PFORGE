"use client";

import { useEffect, useMemo, useState } from "react";

type Task = {
  id: string;
  title: string;
  description: string;
  priority: "critical" | "high" | "medium" | "low";
  status: "pending" | "in_progress" | "awaiting_approval" | "completed" | "blocked";
  humanReviewRequired: boolean;
};

type AgentReview = {
  reviewStatus?: "completed" | "partial";
  executiveSummary?: string;
  scopeReview?: unknown;
  evidenceReview?: unknown;
  findingReviews?: unknown;
  nextActions?: Array<{
    title?: string;
    description?: string;
    reason?: string;
    priority?: string;
    rationale?: string;
    approvalRequired?: boolean;
  }>;
  reportDraft?: string;
  agentTrace?: Array<{
    agentId: string;
    name: string;
    status: string;
    summary: string;
  }>;
};

type RunHistoryItem = {
  id: string;
  createdAt: string;
  agentsCompleted: number;
  summary: string;
  review: AgentReview;
};

type RunEvent = {
  id: string;
  runId: string;
  eventType: string;
  stage: string;
  status: string;
  summary: string;
  createdAt: string;
};

type SavedState = {
  lifecycleVersion?: number;
  tasks: Task[];
  review: AgentReview | null;
  lastRun: string | null;
  runCount: number;
  paused: boolean;
  history: RunHistoryItem[];
  events: RunEvent[];
};

type Props = {
  engagement: unknown;
  workspaceId: string;
  canRun: boolean;
};

const EMPTY_STATE: SavedState = {
  tasks: [],
  review: null,
  lastRun: null,
  runCount: 0,
  paused: false,
  history: [],
  events: [],
};

function makeId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function readEngagement(value: unknown): Record<string, unknown> {
  try {
    return JSON.parse(JSON.stringify(value ?? {})) as Record<string, unknown>;
  } catch {
    return {};
  }
}

function getText(value: unknown): string {
  if (typeof value === "string") return value;
  if (value == null) return "";
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
}

function asText(value: unknown, fallback = ""): string {
  return typeof value === "string" && value.trim() ? value : fallback;
}

function normalizePriority(value?: string): Task["priority"] {
  const priority = (value || "").toLowerCase();
  if (priority.includes("critical")) return "critical";
  if (priority.includes("high")) return "high";
  if (priority.includes("low")) return "low";
  return "medium";
}

function mapCloudTask(value: Record<string, unknown>): Task {
  const metadata = asRecord(value.metadata);
  const cloudStatus = asText(value.status, "queued");
  const status: Task["status"] =
    cloudStatus === "planning" ? "in_progress" :
    cloudStatus === "awaiting_approval" ? "awaiting_approval" :
    cloudStatus === "completed" ? "completed" :
    cloudStatus === "paused" || cloudStatus === "failed" || cloudStatus === "cancelled" ? "blocked" : "pending";
  return {
    id: asText(value.id, makeId()),
    title: asText(value.title, "Untitled task"),
    description: asText(value.description),
    priority: normalizePriority(asText(metadata.priority)),
    status,
    humanReviewRequired: true,
  };
}

function cloudStatusForTask(status: Task["status"]): string {
  if (status === "in_progress") return "planning";
  if (status === "awaiting_approval") return "awaiting_approval";
  if (status === "completed") return "completed";
  if (status === "blocked") return "paused";
  return "queued";
}

function lines(value: unknown): string[] {
  return typeof value === "string"
    ? value.split(/\r?\n/).map((item) => item.trim()).filter(Boolean)
    : [];
}

function Robot({ working }: { working: boolean }) {
  return (
    <div className="relative flex h-32 items-center justify-center overflow-hidden rounded-2xl border border-neutral-300/15 bg-[#071426]">
      <div className="absolute h-28 w-28 rounded-full bg-neutral-400/10 blur-2xl" />
      <svg viewBox="0 0 120 120" className="relative h-28 w-28" role="img" aria-label="PROBEFORGE AI robot">
        <path d="M60 8v12M53 8h14" stroke="#67e8f9" strokeWidth="3" strokeLinecap="round" />
        <circle cx="60" cy="8" r="3" fill={working ? "#34d399" : "#67e8f9"} />
        <rect x="19" y="25" width="82" height="68" rx="22" fill="#102b49" stroke="#67e8f9" strokeWidth="2.5" />
        <rect x="30" y="39" width="60" height="34" rx="12" fill="#061326" stroke="#38bdf8" strokeWidth="1.5" />
        <circle cx="47" cy="55" r="5" fill={working ? "#34d399" : "#67e8f9"} />
        <circle cx="73" cy="55" r="5" fill={working ? "#34d399" : "#67e8f9"} />
        <path d="M46 81h28" stroke="#D4D4D4" strokeWidth="3" strokeLinecap="round" />
        <path d="M19 48H9v24h10M101 48h10v24h-10" fill="none" stroke="#D4D4D4" strokeWidth="3" strokeLinecap="round" />
        <path d="M43 100h34" stroke="#38bdf8" strokeWidth="3" strokeLinecap="round" />
      </svg>
      {working && <span className="absolute right-3 top-3 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-emerald-300"><span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" /> Working</span>}
    </div>
  );
}

export default function AgentAutonomyEngine({ engagement, workspaceId, canRun }: Props) {
  const record = useMemo(() => readEngagement(engagement), [engagement]);
  const engagementId = String(record.id || "unknown-engagement");
  const storageKey = `probeforge-agent-autonomy-v1:${engagementId}`;

  const [saved, setSaved] = useState<SavedState>(EMPTY_STATE);
  const [loaded, setLoaded] = useState(false);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [activeView, setActiveView] = useState<"overview" | "tasks" | "review" | "report">("overview");

  /* eslint-disable react-hooks/set-state-in-effect -- Restore the selected engagement's browser-local agent state. */
  useEffect(() => {
    setLoaded(false);
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<SavedState>;
        setSaved({
          ...EMPTY_STATE,
          ...parsed,

          lifecycleVersion: 2,tasks: Array.isArray(parsed.tasks)
            ? parsed.tasks.map((task: Task) => ({
                ...task,
                status: (
                  (parsed.lifecycleVersion !== 2 && task.status === "completed")
                    ? "awaiting_approval"
                    : ["pending", "in_progress", "awaiting_approval", "completed", "blocked"].includes(task.status)
                      ? task.status
                      : "pending"
                ) as Task["status"],
                humanReviewRequired: true,
              }))
            : [],
        });
      } else {
        setSaved(EMPTY_STATE);
      }
    } catch {
      setSaved(EMPTY_STATE);
    }
    setLoaded(true);
  }, [storageKey]);
  /* eslint-enable react-hooks/set-state-in-effect */

  /* eslint-disable react-hooks/set-state-in-effect -- Report a browser-local persistence failure to the user. */
  useEffect(() => {
    if (!loaded) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify(saved));
    } catch {
      setError("The browser could not save this agent workspace.");
    }
  }, [saved, storageKey, loaded]);
  /* eslint-enable react-hooks/set-state-in-effect */

  /* eslint-disable react-hooks/set-state-in-effect -- Restore workspace-scoped agent run history after local state is hydrated. */
  useEffect(() => {
    if (!loaded || !workspaceId || engagementId === "unknown-engagement") return;
    let cancelled = false;

    async function loadRunHistory() {
      try {
        const query = new URLSearchParams({ workspaceId, engagementId });
        const response = await fetch(`/api/pentest-agent/orchestrate?${query.toString()}`, { cache: "no-store" });
        const payload = response.ok
          ? await response.json() as { runs?: Array<Record<string, unknown>>; events?: Array<Record<string, unknown>> }
          : { runs: [], events: [] };
        const taskResponse = await fetch(`/api/engagement-tasks?workspaceId=${encodeURIComponent(workspaceId)}&engagementId=${encodeURIComponent(engagementId)}`, { cache: "no-store" });
        const taskPayload = taskResponse.ok
          ? await taskResponse.json() as { tasks?: Array<Record<string, unknown>> }
          : null;
        const cloudTasks = Array.isArray(taskPayload?.tasks) ? taskPayload.tasks.map(mapCloudTask) : null;
        if (cancelled || !Array.isArray(payload.runs)) return;

        const events: RunEvent[] = Array.isArray(payload.events) ? payload.events.slice(0, 100).map((entry) => ({
          id: asText(entry.id, makeId()),
          runId: asText(entry.run_id),
          eventType: asText(entry.event_type, "event"),
          stage: asText(entry.stage),
          status: asText(entry.status),
          summary: asText(entry.summary),
          createdAt: asText(entry.created_at),
        })) : [];

        const history: RunHistoryItem[] = payload.runs.slice(0, 30).map((entry) => {
          const result = asRecord(entry.result);
          const reviewData = asRecord(result.review);
          const traceSource = Array.isArray(reviewData.agentTrace)
            ? reviewData.agentTrace
            : Array.isArray(result.agentTrace) ? result.agentTrace : [];
          const agentTrace = traceSource.slice(0, 8).map((value) => {
            const agent = asRecord(value);
            return {
              agentId: asText(agent.agentId, "specialist"),
              name: asText(agent.name, "Specialist agent"),
              status: asText(agent.status, "completed"),
              summary: asText(agent.summary, "Review completed."),
            };
          });
          const review: AgentReview = {
            reviewStatus: reviewData.reviewStatus === "partial" ? "partial" : "completed",
            executiveSummary: asText(reviewData.executiveSummary),
            scopeReview: reviewData.scopeReview ?? "",
            evidenceReview: reviewData.evidenceReview ?? "",
            findingReviews: reviewData.findingReviews ?? [],
            reportDraft: asText(reviewData.reportDraft),
            agentTrace,
            nextActions: Array.isArray(reviewData.nextActions)
              ? reviewData.nextActions as AgentReview["nextActions"]
              : [],
          };
          return {
            id: asText(entry.id, makeId()),
            createdAt: asText(entry.created_at, asText(result.completedAt, "")),
            agentsCompleted: agentTrace.filter((agent) => agent.status === "completed").length,
            summary: asText(review.executiveSummary, "Multi-agent record review"),
            review,
          };
        });

        const latest = payload.runs[0];
        if (!latest) {
          setSaved((previous) => ({ ...previous, history, events, ...(cloudTasks ? { tasks: cloudTasks } : {}) }));
          return;
        }

        const latestResult = asRecord(latest.result);
        const latestReview = asRecord(latestResult.review);
        const traceSource = Array.isArray(latestReview.agentTrace) ? latestReview.agentTrace : [];
        const agentTrace = traceSource.slice(0, 8).map((entry) => {
          const agent = asRecord(entry);
          return {
            agentId: asText(agent.agentId, "specialist"),
            name: asText(agent.name, "Specialist agent"),
            status: asText(agent.status, "completed"),
            summary: asText(agent.summary, "Review completed."),
          };
        });
        const restoredReview: AgentReview = {
          reviewStatus: latestReview.reviewStatus === "partial" ? "partial" : "completed",
          executiveSummary: asText(latestReview.executiveSummary),
          scopeReview: latestReview.scopeReview ?? "",
          evidenceReview: latestReview.evidenceReview ?? "",
          findingReviews: latestReview.findingReviews ?? [],
          reportDraft: asText(latestReview.reportDraft),
          agentTrace,
          nextActions: Array.isArray(latestReview.nextActions) ? latestReview.nextActions as AgentReview["nextActions"] : [],
        };
        const restoredTasks: Task[] = (restoredReview.nextActions ?? []).map((action, index) => ({
          id: `${asText(latest.id, "run")}-${index}`,
          title: asText(action.title, "Review recommended action"),
          description: asText(action.reason, "Human review required."),
          priority: normalizePriority(action.priority),
          status: "pending",
          humanReviewRequired: true,
        }));

        if (cancelled) return;
        setSaved((previous) => ({
          ...previous,
          review: restoredReview,
          tasks: previous.tasks.length ? previous.tasks : restoredTasks,
          lastRun: asText(latest.created_at, asText(latestResult.completedAt, previous.lastRun || "")) || null,
          runCount: Math.max(previous.runCount, payload.runs?.length || 0),
          history,
          events,
          ...(cloudTasks ? { tasks: cloudTasks } : {}),
        }));
      } catch {
        // History remains optional until the migration is applied to the connected Supabase project.
      }
    }

    void loadRunHistory();
    return () => { cancelled = true; };
  }, [loaded, workspaceId, engagementId]);
  /* eslint-enable react-hooks/set-state-in-effect */

  const name = asText(record.name, "Untitled engagement");
  const organization = asText(record.organization || record.programmeName, "Organization not provided");
  const engagementType = asText(record.engagementType, "Assessment");
  const environment = asText(record.environment, "Not specified");
  const scopeType = asText(record.scopeType, "Not specified");
  const scope = asText(record.scope, "No written scope has been recorded.");
  const targets = lines(record.targets);
  const exclusions = asText(record.exclusions, "No exclusions recorded.");
  const objectives = asText(record.objectives, "No objectives recorded.");
  const authorizationReference = asText(record.authorizationReference, "Not provided");
  const authorizationConfirmed = record.authorizationConfirmed === true;
  const findings = Array.isArray(record.findings) ? record.findings : [];
  const evidenceNotes = asText(record.evidenceNotes, "No evidence notes supplied.");
  const plan = asText(record.plan, "No assessment plan has been saved.");

  const completedTasks = saved.tasks.filter((task) => task.status === "completed").length;
  const awaitingApprovalTasks = saved.tasks.filter((task) => task.status === "awaiting_approval").length;
  const blockedTasks = saved.tasks.filter((task) => task.status === "blocked").length;
  const inProgressTasks = saved.tasks.filter((task) => task.status === "in_progress").length;
  const taskProgress = saved.tasks.length
    ? Math.round((completedTasks / saved.tasks.length) * 100)
    : 0;

  const startedRunIds = Array.from(new Set(
    saved.events.filter((event) => event.eventType === "run_started").map((event) => event.runId)
  ));
  const interruptedRunIds = startedRunIds.filter((runId) =>
    !saved.events.some((event) =>
      event.runId === runId &&
      ["run_completed", "run_partial", "run_failed"].includes(event.eventType)
    )
  );

  const assessmentState = saved.paused
    ? "New reviews paused"
    : running
      ? "Agent reviewing records"
      : !saved.review
        ? "Awaiting first review"
        : blockedTasks
          ? "Blocked by missing information"
          : saved.tasks.length === 0
            ? "Awaiting action queue"
            : completedTasks === saved.tasks.length
              ? "All tasks completed"
              : awaitingApprovalTasks > 0
                ? "Awaiting human approval"
                : inProgressTasks > 0
                  ? "Work in progress"
                  : "Pending actions";

  async function runAgent() {
    if (!canRun) { setError("AI review requires workspace editor access in a connected cloud workspace."); return; }
    if (running || saved.paused) return;

    if (!authorizationConfirmed || !scope.trim() || scope === "No written scope has been recorded.") {
      setError("Recorded user authorization confirmation and written scope are required before the agent can review this workspace.");
      return;
    }

    setRunning(true);
    setError("");
    setNotice("");

    try {
      const response = await fetch("/api/pentest-agent/orchestrate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workspaceId,
          authorizationConfirmed: true,
          engagement: record,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "The agent review could not be completed.");
      }

      const resultRoot = asRecord(data.result ?? data);
      const reviewRoot = asRecord(resultRoot.review ?? resultRoot);

      const review: AgentReview = {
        reviewStatus: reviewRoot.reviewStatus === "partial" ? "partial" : "completed",
        executiveSummary: asText(reviewRoot.executiveSummary ?? reviewRoot.executive_summary),
        scopeReview: reviewRoot.scopeReview ?? reviewRoot.scope_review ?? "",
        evidenceReview: reviewRoot.evidenceReview ?? reviewRoot.evidence_review ?? "",
        findingReviews: reviewRoot.findingReviews ?? reviewRoot.finding_reviews ?? "",
        reportDraft: asText(reviewRoot.reportDraft ?? reviewRoot.report_draft),
        agentTrace: Array.isArray(reviewRoot.agentTrace)
          ? reviewRoot.agentTrace.slice(0, 8).map((entry) => {
              const agent = asRecord(entry);
              return {
                agentId: asText(agent.agentId, "specialist"),
                name: asText(agent.name, "Specialist agent"),
                status: asText(agent.status, "completed"),
                summary: asText(agent.summary, "Review completed."),
              };
            })
          : [],
        nextActions: [],
      };

      const rawRecommendations =
        reviewRoot.nextActions ??
        reviewRoot.next_actions ??
        reviewRoot.recommendations ??
        resultRoot.nextActions ??
        resultRoot.next_actions ??
        [];

      const recommendations: unknown[] = Array.isArray(rawRecommendations)
        ? rawRecommendations
        : [];

      review.nextActions = recommendations.map((item) => {
        const recommendation = typeof item === "string" ? { title: item } : asRecord(item);
        return {
          title: asText(recommendation.title ?? recommendation.action ?? recommendation.name, "Review recommended action"),
          reason: asText(recommendation.description ?? recommendation.rationale ?? recommendation.reason, "Human review required."),
          priority: asText(recommendation.priority, "medium"),
          approvalRequired: recommendation.approvalRequired !== false,
        };
      });

      const generatedTasks: Task[] = recommendations.map((item): Task => {
        const recommendation = typeof item === "string"
          ? { title: item }
          : asRecord(item);
        return {
          id: makeId(),
          title: asText(
            recommendation.title ?? recommendation.action ?? recommendation.name,
            "Review recommended action"
          ),
          description: asText(
            recommendation.description ?? recommendation.rationale ?? recommendation.reason,
            "Review this recommendation."
          ),
          priority: normalizePriority(asText(recommendation.priority)),
          status: "pending",
          humanReviewRequired: true,
        };
      }).filter((task) => task.title.trim().length > 0);

      const persistedTasks: Task[] = [];
      let taskPersistenceWarning = "";
      const existingResponse = await fetch(`/api/engagement-tasks?workspaceId=${encodeURIComponent(workspaceId)}&engagementId=${encodeURIComponent(engagementId)}`, { cache: "no-store" });
      const existingPayload = existingResponse.ok
        ? await existingResponse.json() as { tasks?: Array<Record<string, unknown>> }
        : null;
      if (!existingResponse.ok || !existingPayload) {
        taskPersistenceWarning = "Workspace task storage is unavailable. Recommendations are kept in this browser until the task migrations and API are ready.";
        persistedTasks.push(...generatedTasks);
      } else {
        const existingTasks = Array.isArray(existingPayload.tasks) ? existingPayload.tasks : [];
        for (const task of generatedTasks) {
          const existing = existingTasks.find((item) => asText(item.title).trim().toLowerCase() === task.title.trim().toLowerCase());
          if (existing) {
            persistedTasks.push(mapCloudTask(existing));
            continue;
          }
          const createResponse = await fetch("/api/engagement-tasks", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              workspaceId,
              engagementId,
              title: task.title,
              description: task.description,
              taskType: "planning",
              assignedAgent: "coordinator",
              approvalRequired: false,
              metadata: { priority: task.priority, source: "ai_review_recommendation", humanReviewRequired: true },
            }),
          });
          if (!createResponse.ok) {
            taskPersistenceWarning = "Some recommendations could not be saved to the workspace. The remaining queue is available in this browser.";
            persistedTasks.push(task);
            continue;
          }
          const created = await createResponse.json() as { task?: Record<string, unknown> };
          if (created.task) persistedTasks.push(mapCloudTask(created.task));
          else persistedTasks.push(task);
        }
      }

      setSaved((previous) => {
        const oldByTitle = new Map(previous.tasks.map((task) => [task.title.trim().toLowerCase(), task]));
        const generatedTitles = new Set(generatedTasks.map((task) => task.title.trim().toLowerCase()));

        const mergedTasks = persistedTasks.map((task) => {
          const existing = oldByTitle.get(task.title.trim().toLowerCase());
          return existing
            ? { ...task, id: existing.id, status: existing.status }
            : task;
        });

        const retainedTasks = previous.tasks.filter(
          (task) => !generatedTitles.has(task.title.trim().toLowerCase())
        );

        const completedAt = asText(resultRoot.completedAt, new Date().toISOString());
        const runId = asText(resultRoot.runId, makeId());
        const trace = Array.isArray(review.agentTrace) ? review.agentTrace : [];
        const historyItem: RunHistoryItem = {
          id: runId,
          createdAt: completedAt,
          agentsCompleted: trace.filter((agent) => agent.status === "completed").length,
          summary: asText(review.executiveSummary, "Multi-agent record review"),
          review,
        };

        return {
          tasks: [...mergedTasks, ...retainedTasks],
          review,
          lastRun: completedAt,
          runCount: previous.runCount + 1,
          paused: false,
          history: [historyItem, ...previous.history.filter((item) => item.id !== runId)].slice(0, 30),
          events: previous.events,
        };
      });

      setNotice(taskPersistenceWarning || "Multi-agent review completed. Recommendations are stored in the workspace and remain subject to human review.");
      setActiveView("overview");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unexpected orchestration error.");
    } finally {
      setRunning(false);
    }
  }

  async function updateTask(id: string, status: Task["status"]) {
    if (!canRun) return;
    const current = saved.tasks.find((task) => task.id === id);
    if (!current) return;
    const isCloudTask = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
    if (!isCloudTask) {
      setSaved((previous) => ({
        ...previous,
        tasks: previous.tasks.map((task) => task.id === id ? { ...task, status } : task),
      }));
      setNotice("This task is currently browser-local; apply the workspace task migrations to enable cross-device persistence.");
      return;
    }
    const patchTask = async (change: Record<string, unknown>) => {
      const result = await fetch("/api/engagement-tasks", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, workspaceId, ...change }),
      });
      const body = await result.json().catch(() => ({}));
      if (!result.ok) throw new Error(asText(body.error, "The task update was rejected by workspace permissions or task-state rules."));
    };
    try {
      if (status === "awaiting_approval" && current.status === "pending") {
        await patchTask({ status: "planning" });
        await patchTask({ status: "awaiting_approval" });
      } else if (status === "completed") {
        await patchTask({ approvalStatus: "approved" });
        await patchTask({ status: "completed" });
      } else {
        await patchTask({ status: cloudStatusForTask(status) });
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The task update could not be saved.");
      return;
    }
    setSaved((previous) => ({
      ...previous,
      tasks: previous.tasks.map((task) => task.id === id ? { ...task, status } : task),
    }));
    setError("");
  }

  function togglePause() {
    if (!canRun) return;
    setSaved((previous) => ({ ...previous, paused: !previous.paused }));
  }

  const priorityClass: Record<Task["priority"], string> = {
    critical: "border-rose-400/30 bg-rose-400/10 text-rose-300",
    high: "border-orange-400/30 bg-orange-400/10 text-orange-300",
    medium: "border-sky-400/30 bg-sky-400/10 text-sky-300",
    low: "border-slate-500/30 bg-slate-500/10 text-slate-300",
  };

  const statusClass: Record<Task["status"], string> = {
    pending: "text-slate-300",
    in_progress: "text-neutral-300",
    awaiting_approval: "text-amber-300",
    completed: "text-emerald-300",
    blocked: "text-rose-300",
  };

  if (!loaded) {
    return <section className="rounded-2xl border border-neutral-400/15 bg-[#080d1b] p-6 text-sm text-slate-400">Restoring agent workspace...</section>;
  }

  return (
    <section className="space-y-5 text-slate-100">
      {/* Engagement context: one source of truth at the top */}
      <div className="overflow-hidden rounded-2xl border border-neutral-300/15 bg-[#080d1b] shadow-[0_0_45px_rgba(8,145,178,0.07)]">
        <div className="border-b border-white/[0.07] bg-gradient-to-r from-[#102746] via-[#0b1b32] to-[#080d1b] p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-neutral-300">Engagement context / active workspace</p>
              <h2 className="mt-2 text-xl font-bold text-white sm:text-2xl">{name}</h2>
              <p className="mt-1 text-sm text-slate-400">{organization} - {engagementType} - {environment}</p>
            </div>
            <span className={`rounded-full border px-3 py-1.5 text-xs ${authorizationConfirmed ? "border-emerald-300/20 bg-emerald-300/10 text-emerald-200" : "border-amber-300/20 bg-amber-300/10 text-amber-200"}`}>
              {authorizationConfirmed ? "User authorization attested" : "Authorization not confirmed"}
            </span>
          </div>
        </div>

        <div className="grid gap-3 p-4 md:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-xl border border-white/[0.07] bg-white/[0.025] p-3 xl:col-span-2">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-neutral-300">Written scope</p>
            <p className="mt-2 whitespace-pre-wrap text-xs leading-5 text-slate-300">{scope}</p>
            <p className="mt-2 text-[10px] text-slate-500">Classification: {scopeType}</p>
          </div>
          <div className="rounded-xl border border-white/[0.07] bg-white/[0.025] p-3">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-neutral-300">Recorded assets</p>
            <p className="mt-2 text-2xl font-semibold text-white">{targets.length}</p>
            <p className="mt-1 text-[10px] leading-4 text-slate-500">Stored as documentation only</p>
            {targets.length > 0 && <p className="mt-2 line-clamp-3 whitespace-pre-wrap break-all text-[10px] text-slate-400">{targets.join("\n")}</p>}
          </div>
          <div className="rounded-xl border border-white/[0.07] bg-white/[0.025] p-3">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-amber-300">Exclusions</p>
            <p className="mt-2 line-clamp-5 whitespace-pre-wrap text-xs leading-5 text-slate-300">{exclusions}</p>
          </div>
        </div>

        <div className="grid gap-3 border-t border-white/[0.07] p-4 md:grid-cols-3">
          <div>
            <p className="text-[10px] uppercase tracking-wider text-slate-500">Objectives</p>
            <p className="mt-1 whitespace-pre-wrap text-xs leading-5 text-slate-300">{objectives}</p>
          </div>
          <div>
            <p className="text-[10px] uppercase tracking-wider text-slate-500">Authorization reference</p>
            <p className="mt-1 break-words text-xs text-slate-300">{authorizationReference}</p>
            <p className="mt-1 text-[10px] text-amber-300/80">User-provided; not independently verified.</p>
          </div>
          <div>
            <p className="text-[10px] uppercase tracking-wider text-slate-500">Recorded information</p>
            <p className="mt-1 text-xs text-slate-300">{findings.length} findings - {evidenceNotes === "No evidence notes supplied." ? 0 : 1} evidence note set</p>
            <p className="mt-1 text-[10px] text-slate-500">{plan === "No assessment plan has been saved." ? "No plan saved" : "Assessment plan saved"}</p>
          </div>
        </div>
      </div>

      {error && <div className="rounded-xl border border-rose-400/25 bg-rose-400/10 p-3 text-sm text-rose-200">{error}</div>}
      {notice && <div className="rounded-xl border border-emerald-400/20 bg-emerald-400/10 p-3 text-sm text-emerald-200">{notice}</div>}

      {/* Agent on the right; review results and queue below */}
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_310px]">
        <div className="min-w-0 space-y-4">
          <div className="rounded-2xl border border-white/[0.08] bg-[#0b1222] p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-neutral-300">Agent results</p>
                <h3 className="mt-1 text-lg font-semibold text-white">Assessment workspace</h3>
              </div>
              <span className="rounded-full border border-neutral-300/20 bg-neutral-300/10 px-3 py-1 text-xs text-neutral-200">{assessmentState}</span>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                ["Agent runs", saved.runCount],
                ["Tracked tasks", saved.tasks.length],
                ["Completed", completedTasks],
                ["Blocked", blockedTasks],
              ].map(([label, value]) => (
                <div key={label} className="rounded-xl border border-white/[0.07] bg-white/[0.025] p-3">
                  <p className="text-[10px] uppercase tracking-wider text-slate-500">{label}</p>
                  <p className="mt-1 text-xl font-semibold tabular-nums text-white">{value}</p>
                </div>
              ))}
            </div>
            <div className="mt-4 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-slate-300">Recommendation review progress</p>
                <p className="mt-1 text-[10px] text-slate-500">{completedTasks} of {saved.tasks.length} tasks completed</p>
              </div>
              <span className="text-lg font-semibold tabular-nums text-neutral-300">{taskProgress}%</span>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/[0.07]">
              <div className="h-full rounded-full bg-gradient-to-r from-neutral-500 to-neutral-500 transition-all" style={{ width: `${taskProgress}%` }} />
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {([
              ["overview", "Overview"],
              ["tasks", "Action queue"],
              ["review", "AI review"],
              ["report", "Report draft"],
            ] as const).map(([view, label]) => (
              <button key={view} type="button" onClick={() => setActiveView(view)} className={`rounded-lg border px-3 py-2 text-xs font-medium transition ${activeView === view ? "border-neutral-300/30 bg-neutral-300/10 text-neutral-200" : "border-white/10 bg-white/[0.025] text-slate-400 hover:text-white"}`}>
                {label}
              </button>
            ))}
          </div>

          {activeView === "overview" && (
            <div className="grid gap-3 md:grid-cols-2">
              <article className="rounded-2xl border border-white/[0.08] bg-[#0b1222] p-5">
                <h3 className="text-sm font-semibold text-white">Executive summary</h3>
                <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-slate-300">{getText(saved.review?.executiveSummary) || "Run the agent review to generate an engagement-specific summary."}</p>
              </article>
              <article className="rounded-2xl border border-white/[0.08] bg-[#0b1222] p-5">
                <h3 className="text-sm font-semibold text-white">Assessment plan</h3>
                <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-slate-300">{plan}</p>
              </article>
              <article className="rounded-2xl border border-white/[0.08] bg-[#0b1222] p-5 md:col-span-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-white">Next recommended actions</h3>
                  <button type="button" onClick={() => setActiveView("tasks")} className="text-xs text-neutral-300 hover:text-neutral-200">Open action queue</button>
                </div>
                {saved.tasks.length ? (
                  <div className="mt-3 space-y-2">
                    {saved.tasks.slice(0, 4).map((task) => (
                      <div key={task.id} className="flex items-start gap-3 rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
                        <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-neutral-300" />
                        <div className="min-w-0 flex-1">
                          <p className="text-sm text-slate-200">{task.title}</p>
                          <p className="mt-1 text-xs text-slate-500">{task.description}</p>
                        </div>
                        <span className={`text-[10px] ${statusClass[task.status]}`}>{task.status.replace("_", " ")}</span>
                      </div>
                    ))}
                  </div>
                ) : <p className="mt-3 text-sm text-slate-500">The action queue will appear after the first review and will be stored in the workspace.</p>}
              </article>
            </div>
          )}

          {activeView === "tasks" && (
            <div className="rounded-2xl border border-white/[0.08] bg-[#0b1222] p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-semibold text-white">Prioritized action queue</h3>
                <span className="text-xs text-slate-500">Persisted in this workspace across devices</span>
              </div>
              {saved.tasks.length === 0 ? (
                <p className="mt-4 rounded-xl border border-dashed border-white/10 p-5 text-sm text-slate-500">No recommendations yet. Run the agent review to prepare the initial queue.</p>
              ) : (
                <div className="mt-4 space-y-3">
                  {saved.tasks.map((task) => (
                    <article key={task.id} className="rounded-xl border border-white/[0.07] bg-white/[0.025] p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h4 className="text-sm font-semibold text-slate-100">{task.title}</h4>
                        <div className="flex gap-2">
                          <span className={`rounded-full border px-2 py-1 text-[10px] uppercase ${priorityClass[task.priority]}`}>{task.priority}</span>
                          <span className={`rounded-full px-2 py-1 text-[10px] uppercase ${statusClass[task.status]}`}>{task.status.replace("_", " ")}</span>
                        </div>
                      </div>
                      <p className="mt-2 text-sm leading-6 text-slate-400">{task.description}</p>
                      {task.humanReviewRequired && <p className="mt-2 text-xs text-amber-300/80">{task.status === "awaiting_approval" ? "Awaiting the workspace approval workflow." : task.status === "completed" ? "Completed and recorded in the workspace task history." : "Human review is required before marking this task complete."}</p>}
                      {canRun && <div className="mt-3 flex flex-wrap gap-2">
                        {task.status === "completed" ? (
                          <span className="text-xs text-emerald-300">Completed · immutable task history</span>
                        ) : (
                          <>
                            {task.status !== "in_progress" && (
                              <button
                                type="button"
                                onClick={() => updateTask(task.id, "in_progress")}
                                className="rounded-lg border border-neutral-300/20 px-3 py-1.5 text-xs text-neutral-200 hover:bg-neutral-300/10"
                              >
                                Mark in progress
                              </button>
                            )}

                            {task.status !== "awaiting_approval" && (
                              <button
                                type="button"
                                onClick={() => updateTask(task.id, "awaiting_approval")}
                                className="rounded-lg border border-amber-300/20 px-3 py-1.5 text-xs text-amber-200 hover:bg-amber-300/10"
                              >
                                Mark awaiting review
                              </button>
                            )}

                            {task.status === "awaiting_approval" && (
                              <button
                                type="button"
                                onClick={() => updateTask(task.id, "completed")}
                                className="rounded-lg border border-emerald-300/20 px-3 py-1.5 text-xs text-emerald-200 hover:bg-emerald-300/10"
                              >
                                Mark reviewed &amp; complete
                              </button>
                            )}

                            {task.status !== "blocked" && (
                              <button
                                type="button"
                                onClick={() => updateTask(task.id, "blocked")}
                                className="rounded-lg border border-rose-300/20 px-3 py-1.5 text-xs text-rose-200 hover:bg-rose-300/10"
                              >
                                Mark blocked
                              </button>
                            )}

                            {task.status === "blocked" && (
                              <button
                                type="button"
                                onClick={() => updateTask(task.id, "pending")}
                                className="rounded-lg border border-white/10 px-3 py-1.5 text-xs text-slate-300"
                              >
                                Reopen task
                              </button>
                            )}
                          </>
                        )}
                      </div>}
                    </article>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeView === "review" && (
            <div className="space-y-3">
              <article className="rounded-2xl border border-white/[0.08] bg-[#0b1222] p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-white">Specialist agent activity</h3>
                  <span className={`text-[10px] uppercase tracking-wider ${saved.review?.reviewStatus === "partial" ? "text-amber-300" : "text-neutral-300"}`}>{saved.review?.reviewStatus === "partial" ? "Partial review" : "Multi-agent review"}</span>
                </div>
                {saved.review?.agentTrace?.length ? (
                  <ol className="mt-4 space-y-3">
                    {saved.review.agentTrace.map((agent) => (
                      <li key={agent.agentId} className="flex gap-3 rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
                        <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-emerald-400" />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-xs font-semibold text-slate-200">{agent.name}</p>
                            <span className={`text-[10px] uppercase ${agent.status === "failed" ? "text-amber-300" : "text-emerald-300"}`}>{agent.status}</span>
                          </div>
                          <p className="mt-1 text-xs leading-5 text-slate-400">{agent.summary}</p>
                        </div>
                      </li>
                    ))}
                  </ol>
                ) : <p className="mt-3 text-xs text-slate-500">The specialist activity trail will appear after the next multi-agent review.</p>}
              </article>
              {([
                ["Executive summary", saved.review?.executiveSummary],
                ["Scope review", saved.review?.scopeReview],
                ["Evidence review", saved.review?.evidenceReview],
                ["Finding documentation review", saved.review?.findingReviews],
              ] as Array<[string, unknown]>).map(([heading, content]) => (
                <article key={String(heading)} className="rounded-2xl border border-white/[0.08] bg-[#0b1222] p-5">
                  <h3 className="text-sm font-semibold text-neutral-200">{String(heading)}</h3>
                  <p className="mt-3 whitespace-pre-wrap text-sm leading-7 text-slate-300">{getText(content) || "This review section will appear after the first agent run."}</p>
                </article>
              ))}
            </div>
          )}

          {activeView === "report" && (
            <div className="rounded-2xl border border-white/[0.08] bg-[#0b1222] p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="font-semibold text-white">AI report draft</h3>
                <span className="rounded-full border border-amber-300/20 bg-amber-300/10 px-3 py-1 text-xs text-amber-200">Draft - Not approved</span>
              </div>
              <pre className="mt-4 max-h-[600px] overflow-auto whitespace-pre-wrap break-words rounded-xl bg-black/20 p-4 text-sm leading-6 text-slate-300">{getText(saved.review?.reportDraft) || "The report draft will appear after the first agent review."}</pre>
              <p className="mt-3 text-xs text-slate-500">Generated from supplied records. This draft is not evidence verification or an approved assessment report.</p>
            </div>
          )}
        </div>

        <aside className="space-y-4 xl:sticky xl:top-5">
          <div className="rounded-2xl border border-neutral-300/15 bg-[#0b1222] p-4">
            <Robot working={running} />
            <div className="mt-4 flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-white">PROBEFORGE AI</h3>
                <p className="text-[10px] uppercase tracking-wider text-neutral-300">{running ? "Processing records" : saved.paused ? "Paused" : "Agent standing by"}</p>
              </div>
              <span className={`h-2.5 w-2.5 rounded-full ${running ? "animate-pulse bg-emerald-400" : saved.paused ? "bg-amber-400" : "bg-neutral-300"}`} />
            </div>

            <p className="mt-3 text-xs leading-5 text-slate-400">
              {running
                ? "Reviewing the engagement information and preparing structured recommendations."
                : saved.paused
                  ? "New AI reviews are paused. Existing saved reviews and action records remain available."
                  : !saved.review
                    ? "The agent is ready to review the engagement context and prepare an action queue."
                    : blockedTasks
                      ? "Some recommendations are blocked. Review the missing information and update the engagement records."
                      : "The latest review is saved. Continue with the prioritized recommendations or request another review."}
            </p>

            {!canRun && <p className="mt-3 text-xs text-amber-200/80">AI reviews and task changes require editor access in a connected cloud workspace.</p>}
            <div className="mt-4 space-y-2">
              <button type="button" onClick={runAgent} disabled={!canRun || running || saved.paused} className="w-full rounded-xl bg-neutral-400 px-4 py-3 text-sm font-semibold text-slate-950 transition hover:bg-neutral-300 disabled:cursor-not-allowed disabled:opacity-50">
                {running ? "Reviewing records..." : saved.review ? "Run review again" : "Start AI review"}
              </button>
              <button type="button" onClick={togglePause} disabled={!canRun || running} className="w-full rounded-xl border border-white/10 px-4 py-2.5 text-xs text-slate-300 hover:border-neutral-300/30 hover:text-white disabled:opacity-40">
                {saved.paused ? "Resume new reviews" : "Pause new reviews"}
              </button>
              <p className="text-[10px] leading-4 text-slate-500">This prevents new review runs. It does not interrupt a review already running.</p>
            </div>

            <div className="mt-4 rounded-xl border border-white/[0.07] bg-white/[0.025] p-3">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Current activity</p>
              <p className="mt-1 text-xs text-slate-300">{running ? "Analysing saved engagement records..." : saved.lastRun ? `Last review: ${new Date(saved.lastRun).toLocaleString()}` : "Waiting for first review"}</p>
              <p className="mt-2 text-[10px] text-slate-500">{inProgressTasks} in progress - {awaitingApprovalTasks} awaiting approval - {blockedTasks} blocked - {saved.tasks.filter((task) => task.status === "pending").length} pending</p>
            </div>
          </div>

          <div className="rounded-2xl border border-white/[0.08] bg-[#0b1222] p-4">
            <h3 className="text-sm font-semibold text-white">Recent run history</h3>
            <div className="mt-3 space-y-2">
              {saved.history.length ? saved.history.slice(0, 10).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setSaved((previous) => ({
                      ...previous,
                      review: item.review,
                      lastRun: item.createdAt || previous.lastRun,
                    }));
                    setActiveView("review");
                    setNotice("Viewing a saved historical review. The original run has not been changed.");
                    setError("");
                  }}
                  className="block w-full rounded-lg border border-white/[0.06] bg-white/[0.02] p-2.5 text-left transition hover:border-neutral-300/30 hover:bg-white/[0.04]"
                >
                  <p className="text-[11px] font-medium text-slate-200">{item.agentsCompleted}/4 specialist agents completed</p>
                  <p className="mt-1 line-clamp-2 text-[10px] leading-4 text-slate-400">{item.summary}</p>
                  <p className="mt-1 text-[10px] text-slate-500">{item.createdAt ? new Date(item.createdAt).toLocaleString() : "Date unavailable"}</p>
                  <span className="mt-2 inline-block text-[10px] text-neutral-300">Open saved review →</span>
                </button>
              )) : <p className="text-xs text-slate-500">No saved review runs yet.</p>}
            </div>
          </div>

          <div className="rounded-2xl border border-white/[0.08] bg-[#0b1222] p-4">
            <h3 className="text-sm font-semibold text-white">Persistent run timeline</h3>
            <p className="mt-1 text-[10px] text-slate-500">Append-only events from the connected workspace.</p>
            {interruptedRunIds.length > 0 && (
              <div className="mt-3 rounded-lg border border-amber-300/20 bg-amber-300/[0.05] p-3">
                <p className="text-xs font-semibold text-amber-200">Interrupted review detected</p>
                <p className="mt-1 text-[10px] leading-4 text-slate-400">A run has a start event but no recorded terminal event. Its outcome is unknown; inspect the timeline and manually decide whether to rerun. Nothing is resumed automatically.</p>
                <p className="mt-1 text-[10px] text-slate-500">{interruptedRunIds.length} run(s) need review.</p>
              </div>
            )}
            <ol className="mt-3 space-y-2">
              {saved.events.slice(0, 12).map((event) => (
                <li key={event.id} className="border-l border-white/10 pl-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[10px] font-medium text-slate-200">{event.stage || "Review run"} · {event.eventType.replaceAll("_", " ")}</span>
                    <span className="text-[10px] text-slate-500">{event.createdAt ? new Date(event.createdAt).toLocaleTimeString() : ""}</span>
                  </div>
                  <p className="mt-1 text-[10px] leading-4 text-slate-400">{event.summary}</p>
                </li>
              ))}
              {!saved.events.length && <li className="text-xs text-slate-500">No persistent run events yet. Apply the event-history migration before the next review.</li>}
            </ol>
          </div>

          <div className="rounded-2xl border border-white/[0.08] bg-[#0b1222] p-4">
            <h3 className="text-sm font-semibold text-white">Agent activity</h3>
            <div className="mt-3 space-y-2 text-xs">
              <div className="flex justify-between gap-3"><span className="text-slate-500">Last run</span><span className="text-right text-slate-300">{saved.lastRun ? new Date(saved.lastRun).toLocaleString() : "Not run"}</span></div>
              <div className="flex justify-between gap-3"><span className="text-slate-500">Review status</span><span className="text-neutral-300">{saved.review ? "Reviewed" : "Awaiting review"}</span></div>
              <div className="flex justify-between gap-3"><span className="text-slate-500">Task progress</span><span className="text-slate-300">{taskProgress}%</span></div>
            </div>
          </div>

          <div className="rounded-2xl border border-amber-300/15 bg-amber-300/[0.04] p-4">
            <h3 className="text-sm font-semibold text-amber-200">Execution boundary</h3>
            <p className="mt-2 text-xs leading-6 text-slate-400">The agent reviews local engagement records and supplied documentation only. It does not contact, scan or test targets. It cannot independently verify authorization, scope, evidence or findings. Human review remains required.</p>
          </div>
        </aside>
      </div>
    </section>
  );
}
