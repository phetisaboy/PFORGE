"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";

type Workspace = { id: string; name: string; role: string };

const ACTIVE_WORKSPACE_KEY = "pforge-active-workspace-v1";

export default function WorkspaceManager() {
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [activeId, setActiveId] = useState("");
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  const loadWorkspaces = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/workspaces", { cache: "no-store" });
      const payload = await response.json() as {
        error?: string;
        workspaces?: Workspace[];
      };
      if (!response.ok) throw new Error(payload.error || "Workspaces could not be loaded.");
      const available = Array.isArray(payload.workspaces) ? payload.workspaces : [];
      setWorkspaces(available);
      const savedId = localStorage.getItem(ACTIVE_WORKSPACE_KEY) || "";
      const selectedId = available.some((item) => item.id === savedId)
        ? savedId
        : available[0]?.id || "";
      setActiveId(selectedId);
      if (selectedId) localStorage.setItem(ACTIVE_WORKSPACE_KEY, selectedId);
      setMessage("");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Workspace access is unavailable.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) void loadWorkspaces();
    });
    return () => { cancelled = true; };
  }, [loadWorkspaces]);

  async function createWorkspace(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanName = name.trim();
    if (!cleanName || cleanName.length > 100) {
      setMessage("Workspace names must be between 1 and 100 characters.");
      return;
    }

    setSaving(true);
    setMessage("");
    try {
      const response = await fetch("/api/workspaces", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: cleanName }),
      });
      const payload = await response.json() as {
        error?: string;
        workspace?: Workspace;
      };
      if (!response.ok || !payload.workspace) {
        throw new Error(payload.error || "Workspace creation failed.");
      }
      await loadWorkspaces();
      localStorage.setItem(ACTIVE_WORKSPACE_KEY, payload.workspace.id);
      setActiveId(payload.workspace.id);
      setName("");
      setMessage("Workspace created. Reloading to open it...");
      window.location.reload();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Workspace creation failed.");
    } finally {
      setSaving(false);
    }
  }

  function selectWorkspace(id: string) {
    setActiveId(id);
    localStorage.setItem(ACTIVE_WORKSPACE_KEY, id);
    setMessage("Workspace selected. Reloading the workspace...");
    window.location.reload();
  }

  return (
    <section className="rounded-2xl border border-white/10 bg-[#101010] p-5 sm:p-6">
      <div>
        <h2 className="font-semibold text-white">Workspaces</h2>
        <p className="mt-1 text-sm text-neutral-400">
          Create separate spaces for projects and select which workspace your modules use.
        </p>
      </div>

      <form onSubmit={createWorkspace} className="mt-5 flex flex-col gap-3 sm:flex-row">
        <input
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={100}
          placeholder="New workspace name"
          aria-label="New workspace name"
          required
          className="min-h-11 min-w-0 flex-1 rounded-lg border border-white/10 bg-black px-3 text-sm text-white outline-none focus:border-neutral-400"
        />
        <button
          type="submit"
          disabled={saving || loading}
          className="min-h-11 rounded-lg bg-neutral-200 px-4 text-sm font-semibold text-black hover:bg-white disabled:opacity-50"
        >
          {saving ? "Creating..." : "Create workspace"}
        </button>
      </form>

      <div className="mt-5 space-y-2">
        {loading ? (
          <p className="py-3 text-sm text-neutral-500">Loading workspaces...</p>
        ) : workspaces.length === 0 ? (
          <p className="py-3 text-sm text-neutral-500">No workspaces are available for this account.</p>
        ) : workspaces.map((workspace) => (
          <div key={workspace.id} className="flex flex-col gap-3 rounded-xl border border-white/10 p-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-white">{workspace.name}</p>
              <p className="mt-1 text-[10px] capitalize text-neutral-500">{workspace.role} · {workspace.id}</p>
            </div>
            {activeId === workspace.id ? (
              <span className="w-fit rounded-full border border-emerald-500/20 px-3 py-1 text-xs text-emerald-300">Selected</span>
            ) : (
              <button
                type="button"
                onClick={() => selectWorkspace(workspace.id)}
                className="w-fit rounded-lg border border-white/10 px-3 py-2 text-xs text-neutral-300 hover:bg-white/[0.05]"
              >
                Switch workspace
              </button>
            )}
          </div>
        ))}
      </div>

      {message && <p role="status" aria-live="polite" className="mt-4 text-xs text-neutral-400">{message}</p>}
    </section>
  );
}
