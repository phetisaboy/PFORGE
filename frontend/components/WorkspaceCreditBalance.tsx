"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

type Workspace = { id: string; name: string };
const ACTIVE_WORKSPACE_KEY = "pforge-active-workspace-v1";

export default function WorkspaceCreditBalance() {
  const [workspaceId, setWorkspaceId] = useState("");
  const [balance, setBalance] = useState<number | null>(null);
  const [workspaceName, setWorkspaceName] = useState("");
  const [unavailable, setUnavailable] = useState(false);

  const refreshBalance = useCallback(async (id: string) => {
    if (!id) return;
    try {
      const response = await fetch(
        `/api/billing?workspaceId=${encodeURIComponent(id)}`,
        { cache: "no-store" },
      );
      const payload = await response.json() as { balance?: number; error?: string };
      if (!response.ok || typeof payload.balance !== "number") {
        throw new Error(payload.error || "Credit balance unavailable.");
      }
      setBalance(payload.balance);
      setUnavailable(false);
    } catch {
      setUnavailable(true);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function initialize() {
      try {
        const response = await fetch("/api/workspaces", { cache: "no-store" });
        const payload = await response.json() as { workspaces?: Workspace[] };
        if (!response.ok) return;
        const workspaces = Array.isArray(payload.workspaces) ? payload.workspaces : [];
        const savedId = localStorage.getItem(ACTIVE_WORKSPACE_KEY) || "";
        const selected = workspaces.find((item) => item.id === savedId) || workspaces[0];
        if (!selected || cancelled) return;
        setWorkspaceId(selected.id);
        setWorkspaceName(selected.name);
        localStorage.setItem(ACTIVE_WORKSPACE_KEY, selected.id);
        await refreshBalance(selected.id);
      } catch {
        if (!cancelled) setUnavailable(true);
      }
    }

    void initialize();
    return () => { cancelled = true; };
  }, [refreshBalance]);

  useEffect(() => {
    if (!workspaceId) return;

    const refresh = () => { void refreshBalance(workspaceId); };
    const handleVisibility = () => {
      if (document.visibilityState === "visible") refresh();
    };

    window.addEventListener("focus", refresh);
    window.addEventListener("pforge:credits-changed", refresh);
    document.addEventListener("visibilitychange", handleVisibility);
    // Worker refunds happen asynchronously on the server, so periodically reconcile the ledger.
    const interval = window.setInterval(refresh, 30_000);

    return () => {
      window.removeEventListener("focus", refresh);
      window.removeEventListener("pforge:credits-changed", refresh);
      document.removeEventListener("visibilitychange", handleVisibility);
      window.clearInterval(interval);
    };
  }, [workspaceId, refreshBalance]);

  if (!workspaceId || unavailable) return null;

  const low = balance !== null && balance <= 0;

  return (
    <Link
      href="/settings/billing"
      aria-label={`${workspaceName} credit balance: ${balance ?? "loading"} credits. Open Billing.`}
      title="Open Billing"
      className={`inline-flex shrink-0 items-center gap-2 rounded-lg border px-2.5 py-2 text-[11px] font-semibold transition-colors sm:px-3 ${
        low
          ? "border-amber-400/30 bg-amber-400/10 text-amber-200 hover:bg-amber-400/15"
          : "border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/20 hover:text-white"
      }`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${low ? "bg-amber-300" : "bg-emerald-400"}`} aria-hidden="true" />
      <span className="hidden sm:inline">{workspaceName}</span>
      <span>{balance === null ? "…" : balance}</span>
      <span className="text-slate-500">credits</span>
      {low && <span className="hidden text-amber-200 sm:inline">Low</span>}
    </Link>
  );
}
