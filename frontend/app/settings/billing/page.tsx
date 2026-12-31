"use client";

import { useEffect, useState } from "react";

type Workspace = { id: string; name: string };
type LedgerEntry = {
  id: number;
  job_id: string | null;
  kind: "signup_grant" | "debit" | "refund" | "admin_grant";
  credits: number;
  note: string | null;
  created_at: string;
};

const ACTIVE_WORKSPACE_KEY = "pforge-active-workspace-v1";

function labelFor(kind: LedgerEntry["kind"]) {
  switch (kind) {
    case "signup_grant": return "Signup grant";
    case "admin_grant": return "Admin grant";
    case "debit": return "Job debit";
    case "refund": return "Job refund";
  }
}

export default function SettingsBillingPage() {
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [workspaceId, setWorkspaceId] = useState("");
  const [workspaceName, setWorkspaceName] = useState("");
  const [balance, setBalance] = useState<number | null>(null);
  const [entries, setEntries] = useState<LedgerEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const response = await fetch("/api/workspaces", { cache: "no-store" });
        const payload = await response.json() as { error?: string; workspaces?: Workspace[] };
        if (!response.ok) throw new Error(payload.error || "Workspaces could not be loaded.");
        const available = payload.workspaces ?? [];
        const saved = localStorage.getItem(ACTIVE_WORKSPACE_KEY) || "";
        const selected = available.find((item) => item.id === saved) ?? available[0];
        if (cancelled) return;
        setWorkspaces(available);
        setWorkspaceId(selected?.id ?? "");
        setWorkspaceName(selected?.name ?? "");
        if (selected) localStorage.setItem(ACTIVE_WORKSPACE_KEY, selected.id);
      } catch (cause) {
        if (!cancelled) setError(cause instanceof Error ? cause.message : "Billing is unavailable.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!workspaceId) {
      setBalance(null);
      setEntries([]);
      return;
    }
    let cancelled = false;
    async function loadLedger() {
      setLoading(true);
      setError("");
      try {
        const response = await fetch(`/api/billing?workspaceId=${encodeURIComponent(workspaceId)}`, { cache: "no-store" });
        const payload = await response.json() as { error?: string; balance?: number; entries?: LedgerEntry[] };
        if (!response.ok) throw new Error(payload.error || "Credit history could not be loaded.");
        if (cancelled) return;
        setBalance(payload.balance ?? 0);
        setEntries(payload.entries ?? []);
      } catch (cause) {
        if (!cancelled) setError(cause instanceof Error ? cause.message : "Credit history could not be loaded.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void loadLedger();
    return () => { cancelled = true; };
  }, [workspaceId]);

  function switchWorkspace(id: string) {
    const selected = workspaces.find((item) => item.id === id);
    setWorkspaceId(id);
    setWorkspaceName(selected?.name ?? "");
    localStorage.setItem(ACTIVE_WORKSPACE_KEY, id);
  }

  return (
    <main className="space-y-5">
      <header>
        <h2 className="text-xl font-semibold text-white">Credits</h2>
        <p className="mt-2 text-sm leading-6 text-neutral-400">Workspace credit balance and its movement history.</p>
      </header>

      {workspaces.length > 1 && (
        <label className="block max-w-sm">
          <span className="mb-2 block text-xs text-neutral-400">Workspace</span>
          <select value={workspaceId} onChange={(event) => switchWorkspace(event.target.value)}
            className="min-h-10 w-full rounded-lg border border-white/10 bg-[#101010] px-3 text-sm text-white">
            {workspaces.map((workspace) => <option key={workspace.id} value={workspace.id}>{workspace.name}</option>)}
          </select>
        </label>
      )}

      <section className="rounded-xl border border-white/10 bg-[#101010] p-5">
        <p className="text-sm text-neutral-400">Available credits {workspaceName ? `· ${workspaceName}` : ""}</p>
        <p className="mt-2 text-3xl font-semibold text-white">{loading && balance === null ? "…" : balance ?? "—"}</p>
        <p className="mt-2 text-xs text-neutral-500">Balance is calculated from the append-only credit ledger.</p>
      </section>

      <section className="rounded-xl border border-white/10 bg-[#101010] p-5">
        <div className="flex items-center justify-between gap-3">
          <h3 className="font-semibold text-white">Credit history</h3>
          <span className="text-xs text-neutral-500">Latest 100 movements</span>
        </div>
        {error && <p role="alert" className="mt-4 text-sm text-red-300">{error}</p>}
        {loading ? <p className="mt-4 text-sm text-neutral-500">Loading credit history…</p>
          : entries.length === 0 ? <p className="mt-4 text-sm text-neutral-500">No credit movements yet.</p>
          : <div className="mt-4 divide-y divide-white/[0.08]">
            {entries.map((entry) => (
              <div key={entry.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-white">{labelFor(entry.kind)}</p>
                  <p className="mt-1 truncate text-xs text-neutral-500">{entry.note || entry.job_id || "Credit movement"}</p>
                  <p className="mt-1 text-[11px] text-neutral-600">{new Date(entry.created_at).toLocaleString()}</p>
                </div>
                <p className={`shrink-0 text-sm font-semibold ${entry.kind === "debit" ? "text-neutral-300" : "text-emerald-300"}`}>
                  {entry.kind === "debit" ? "−" : "+"}{entry.credits} credits
                </p>
              </div>
            ))}
          </div>}
      </section>
    </main>
  );
}
