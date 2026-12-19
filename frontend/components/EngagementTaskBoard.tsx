"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";

type Task = {
  id: string;
  title: string;
  description: string;
  task_type: string;
  status: string;
  approval_status: string;
  execution_mode: "planning_only";
  assigned_agent: string;
  result_summary: string;
  created_at: string;
};

type TaskEvent = {
  id: number;
  task_id: string;
  event_type: string;
  previous_status: string | null;
  new_status: string | null;
  summary: string;
  created_at: string;
};

const fieldClass = "w-full rounded-xl border border-white/10 bg-[#080f20] px-3 py-3 text-sm text-slate-100 outline-none transition focus:border-neutral-400/60";
const labelClass = "block space-y-2 text-xs text-slate-400";

export default function EngagementTaskBoard({
  workspaceId,
  engagementId,
  canEdit = true,
  canApprove = false,
}: {
  workspaceId: string;
  engagementId: string;
  canEdit?: boolean;
  canApprove?: boolean;
}) {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [events, setEvents] = useState<TaskEvent[]>([]);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [taskType, setTaskType] = useState("planning");
  const [assignedAgent, setAssignedAgent] = useState("coordinator");
  const [approvalRequired, setApprovalRequired] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch(
        `/api/engagement-tasks?workspaceId=${encodeURIComponent(workspaceId)}&engagementId=${encodeURIComponent(engagementId)}`,
        { cache: "no-store" },
      );
      const result = await response.json() as {
        error?: string;
        tasks?: Task[];
        events?: TaskEvent[];
      };
      if (!response.ok) throw new Error(result.error || "Planning tasks could not be loaded.");
      setTasks(Array.isArray(result.tasks) ? result.tasks : []);
      setEvents(Array.isArray(result.events) ? result.events : []);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Planning tasks could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, [workspaceId, engagementId]);

  /* eslint-disable react-hooks/set-state-in-effect -- Load persisted workspace records when the selected engagement changes. */
  useEffect(() => { void load(); }, [load]);
  /* eslint-enable react-hooks/set-state-in-effect */

  async function createTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canEdit) { setError("This workspace is read-only for your role."); return; }
    if (!title.trim()) {
      setError("Enter a task title.");
      return;
    }
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/engagement-tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workspaceId,
          engagementId,
          title: title.trim(),
          description,
          taskType,
          assignedAgent,
          approvalRequired,
        }),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error || "Planning task could not be created.");
      setTitle("");
      setDescription("");
      setApprovalRequired(false);
      setNotice("Planning task saved. No agent was launched and no target was contacted.");
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Planning task could not be created.");
    } finally {
      setSaving(false);
    }
  }

  async function updateTask(task: Task, updates: Record<string, unknown>) {
    if (!canEdit) { setError("This workspace is read-only for your role."); return; }
    if ((updates.approvalStatus === "approved" || updates.approvalStatus === "rejected") && !canApprove) { setError("Only workspace owners and admins can decide task approvals."); return; }
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/engagement-tasks", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: task.id, workspaceId, ...updates }),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error || "Planning task could not be updated.");
      setNotice("Planning task updated.");
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Planning task could not be updated.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="space-y-4 rounded-2xl border border-white/10 bg-slate-950/55 p-4 shadow-lg shadow-black/10">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-semibold text-white">Agent task orchestration</h3>
          <p className="mt-1 text-xs leading-5 text-slate-400">Create and track planning tasks, approval decisions and task history. This board does not execute agents, run tools or contact assessment targets.</p>
        </div>
        <span className="rounded-full border border-amber-400/20 bg-amber-400/5 px-2.5 py-1 text-[10px] text-amber-200">PLANNING ONLY</span>
      </div>

      {canEdit ? (
      <form onSubmit={createTask} className="grid gap-3 rounded-xl border border-white/10 bg-slate-900/50 p-4 md:grid-cols-2">
        <label className={labelClass}>Task title
          <input className={fieldClass} value={title} onChange={(event) => setTitle(event.target.value)} maxLength={180} placeholder="e.g. Review assessment scope" />
        </label>
        <label className={labelClass}>Task category
          <select className={fieldClass} value={taskType} onChange={(event) => setTaskType(event.target.value)}>
            <option value="scope_review">Scope review</option>
            <option value="planning">Assessment planning</option>
            <option value="evidence_review">Evidence review</option>
            <option value="reporting">Reporting</option>
          </select>
        </label>
        <label className={labelClass}>Assigned planning role
          <select className={fieldClass} value={assignedAgent} onChange={(event) => setAssignedAgent(event.target.value)}>
            <option value="coordinator">Coordinator</option>
            <option value="scope_reviewer">Scope reviewer</option>
            <option value="planner">Planner</option>
            <option value="evidence_reviewer">Evidence reviewer</option>
            <option value="report_writer">Report writer</option>
          </select>
        </label>
        <label className={labelClass}>Task description
          <textarea className={fieldClass} rows={2} value={description} onChange={(event) => setDescription(event.target.value)} maxLength={12000} placeholder="Describe the documentation or review task..." />
        </label>
        <label className="flex items-center gap-2 text-xs text-slate-400 md:col-span-2">
          <input type="checkbox" checked={approvalRequired} onChange={(event) => setApprovalRequired(event.target.checked)} />
          Require owner/admin approval before moving this task into planning
        </label>
        <div className="md:col-span-2">
          <button disabled={saving} className="rounded-xl bg-neutral-300 px-4 py-2.5 text-sm font-semibold text-slate-950 disabled:opacity-50">
            {saving ? "Saving..." : "Create planning task"}
          </button>
        </div>
      </form>
      ) : <p className="rounded-xl border border-white/10 bg-slate-900/40 p-4 text-xs text-slate-400">View-only access: you can review tasks and history but cannot change them.</p>}


      {error && <p role="alert" className="rounded-lg border border-rose-400/20 bg-rose-400/5 p-3 text-xs text-rose-200">{error}</p>}
      {notice && <p role="status" className="rounded-lg border border-emerald-400/20 bg-emerald-400/5 p-3 text-xs text-emerald-200">{notice}</p>}

      {loading ? <p className="text-sm text-slate-500">Loading task history...</p> : !tasks.length ? (
        <div className="rounded-xl border border-dashed border-white/10 p-6 text-center text-sm text-slate-500">No planning tasks have been created for this engagement.</div>
      ) : (
        <div className="space-y-3">
          {tasks.map((task) => {
            const taskEvents = events.filter((event) => event.task_id === task.id);
            return (
              <article key={task.id} className="rounded-xl border border-white/10 bg-slate-900/50 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-semibold text-white">{task.title}</h4>
                    <p className="mt-1 text-xs text-slate-500">{task.task_type.replaceAll("_", " ")} · {task.assigned_agent.replaceAll("_", " ")}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <span className="rounded-full bg-white/5 px-2.5 py-1 text-[10px] text-slate-300">{task.status.replaceAll("_", " ")}</span>
                    {task.approval_status !== "not_required" && <span className="rounded-full bg-amber-400/10 px-2.5 py-1 text-[10px] text-amber-200">Approval: {task.approval_status}</span>}
                  </div>
                </div>
                {task.description && <p className="mt-3 whitespace-pre-wrap text-xs leading-5 text-slate-400">{task.description}</p>}
                <p className="mt-3 text-[10px] uppercase tracking-wide text-amber-200/80">Execution mode: {task.execution_mode}</p>

                {canEdit && <div className="mt-3 flex flex-wrap gap-2">
                  {task.status === "queued" && <button disabled={saving} onClick={() => void updateTask(task, { status: "planning" })} className="rounded-lg border border-white/10 px-3 py-2 text-xs text-slate-200 disabled:opacity-50">Start planning</button>}
                  {task.status === "planning" && <button disabled={saving} onClick={() => void updateTask(task, { status: "awaiting_approval" })} className="rounded-lg border border-amber-400/20 px-3 py-2 text-xs text-amber-200 disabled:opacity-50">Request approval</button>}
                  {task.status === "planning" && <button disabled={saving} onClick={() => void updateTask(task, { status: "completed" })} className="rounded-lg border border-emerald-400/20 px-3 py-2 text-xs text-emerald-200 disabled:opacity-50">Mark review complete</button>}
                  {task.status === "awaiting_approval" && <span className="self-center text-[11px] text-slate-500">Owner/admin decision required</span>}
                  {canApprove && task.status === "awaiting_approval" && <button disabled={saving} onClick={() => void updateTask(task, { approvalStatus: "approved" })} className="rounded-lg border border-emerald-400/20 px-3 py-2 text-xs text-emerald-200 disabled:opacity-50">Approve (owner/admin)</button>}
                  {canApprove && task.status === "awaiting_approval" && <button disabled={saving} onClick={() => void updateTask(task, { approvalStatus: "rejected" })} className="rounded-lg border border-rose-400/20 px-3 py-2 text-xs text-rose-200 disabled:opacity-50">Reject (owner/admin)</button>}
                  {task.status === "paused" && <button disabled={saving} onClick={() => void updateTask(task, { status: "planning" })} className="rounded-lg border border-white/10 px-3 py-2 text-xs text-slate-200 disabled:opacity-50">Resume planning</button>}
                  {task.status === "failed" && <button disabled={saving} onClick={() => void updateTask(task, { status: "planning" })} className="rounded-lg border border-white/10 px-3 py-2 text-xs text-slate-200 disabled:opacity-50">Retry planning</button>}
                  {(task.status === "queued" || task.status === "planning" || task.status === "awaiting_approval") && <button disabled={saving} onClick={() => void updateTask(task, { status: "paused" })} className="rounded-lg border border-white/10 px-3 py-2 text-xs text-slate-400 disabled:opacity-50">Pause</button>}
                </div>}

                {taskEvents.length > 0 && <details className="mt-4 border-t border-white/10 pt-3">
                  <summary className="cursor-pointer text-xs text-slate-400">Task history ({taskEvents.length})</summary>
                  <ol className="mt-3 space-y-2">
                    {taskEvents.map((event) => <li key={event.id} className="text-xs text-slate-500"><span className="text-slate-300">{event.summary}</span><span className="ml-2 text-[10px]">{new Date(event.created_at).toLocaleString()}</span></li>)}
                  </ol>
                </details>}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
