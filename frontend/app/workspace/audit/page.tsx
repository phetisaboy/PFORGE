"use client";

import { useEffect, useMemo, useState } from "react";

type Workspace = { id: string; name: string; role: string };
type AuditLog = {
  id: number;
  actor: string;
  action: "insert" | "update" | "delete";
  entityType: string;
  entityId: string;
  summary: string;
  createdAt: string;
};

export default function WorkspaceAuditPage() {
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [workspaceId, setWorkspaceId] = useState("");
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [filter, setFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    async function loadWorkspaces() {
      try {
        const response = await fetch("/api/workspaces", { cache: "no-store" });
        const payload = await response.json() as { error?: string; workspaces?: Workspace[] };
        if (!response.ok) throw new Error(payload.error || "Workspace list could not be loaded.");
        const available = Array.isArray(payload.workspaces) ? payload.workspaces : [];
        if (!available.length) throw new Error("No workspace is available.");
        if (cancelled) return;
        setWorkspaces(available);
        const preferred = localStorage.getItem("pforge-active-workspace-v1");
        setWorkspaceId(available.find((item) => item.id === preferred)?.id || available[0].id);
      } catch (cause) {
        if (!cancelled) setError(cause instanceof Error ? cause.message : "Workspace access is unavailable.");
        if (!cancelled) setLoading(false);
      }
    }
    void loadWorkspaces();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!workspaceId) return;
    let cancelled = false;
    async function loadLogs() {
      setLoading(true);
      setError("");
      try {
        const response = await fetch(`/api/audit-logs?workspaceId=${encodeURIComponent(workspaceId)}`, { cache: "no-store" });
        const payload = await response.json() as { error?: string; logs?: AuditLog[] };
        if (!response.ok) throw new Error(payload.error || "Audit history could not be loaded.");
        if (!cancelled) {
          setLogs(Array.isArray(payload.logs) ? payload.logs : []);
          localStorage.setItem("pforge-active-workspace-v1", workspaceId);
        }
      } catch (cause) {
        if (!cancelled) setError(cause instanceof Error ? cause.message : "Audit history could not be loaded.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void loadLogs();
    return () => { cancelled = true; };
  }, [workspaceId]);

  const visibleLogs = useMemo(() => logs.filter((entry) => filter === "all" || entry.action === filter), [logs, filter]);

  return (
    <main className="mx-auto max-w-6xl space-y-6">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-neutral-400">PFORGE / GOVERNANCE</p>
        <h1 className="mt-2 text-3xl font-semibold text-white">Workspace audit logs</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-400">Review metadata-only records of engagement, inventory, membership, finding and evidence changes. Audit access is limited to workspace owners and admins.</p>
      </header>

      {error && <p role="alert" className="rounded-xl border border-rose-500/20 bg-rose-500/[0.06] p-3 text-sm text-rose-200">{error}</p>}

      <section className="rounded-2xl border border-white/10 bg-[#10182A] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h2 className="font-semibold text-white">Activity history</h2><p className="mt-1 text-xs text-slate-500">Showing up to 100 latest events</p></div>
          <div className="flex flex-wrap gap-2">
            {workspaces.length > 1 && <select aria-label="Select workspace" value={workspaceId} onChange={(event) => setWorkspaceId(event.target.value)} className="min-h-10 rounded-lg border border-white/10 bg-slate-950 px-3 text-xs text-slate-200">{workspaces.map((workspace) => <option key={workspace.id} value={workspace.id}>{workspace.name}</option>)}</select>}
            <select aria-label="Filter audit action" value={filter} onChange={(event) => setFilter(event.target.value)} className="min-h-10 rounded-lg border border-white/10 bg-slate-950 px-3 text-xs text-slate-200"><option value="all">All actions</option><option value="insert">Created</option><option value="update">Updated</option><option value="delete">Deleted</option></select>
          </div>
        </div>

        {loading ? <p className="py-14 text-center text-sm text-slate-400">Loading audit history...</p> : visibleLogs.length === 0 ? (
          <p className="py-14 text-center text-sm text-slate-400">No audit events are available for this workspace.</p>
        ) : (
          <div className="mt-5 divide-y divide-white/[0.07]">
            {visibleLogs.map((entry) => (
              <article key={entry.id} className="flex flex-col gap-2 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full border border-white/10 px-2.5 py-1 text-[10px] uppercase tracking-wide text-slate-300">{entry.action}</span>
                    <span className="text-[10px] uppercase tracking-wide text-slate-500">{entry.entityType.replaceAll("_", " ")}</span>
                  </div>
                  <p className="mt-2 text-sm font-medium text-white">{entry.summary}</p>
                  <p className="mt-1 text-xs text-slate-400">By {entry.actor}</p>
                </div>
                <time className="shrink-0 text-xs text-slate-500" dateTime={entry.createdAt}>{new Date(entry.createdAt).toLocaleString()}</time>
              </article>
            ))}
          </div>
        )}
      </section>
      <p className="text-xs leading-5 text-slate-500">Audit entries contain event metadata only. They do not copy engagement evidence, report content, tokens, credentials or other record payloads.</p>
    </main>
  );
}
