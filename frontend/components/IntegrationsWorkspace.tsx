"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";

type Workspace = { id: string; name: string; role: string };
type Integration = {
  id: string;
  provider: string;
  connection_label: string;
  external_account_label: string;
  connection_status: string;
  scopes: string[];
  sync_enabled: boolean;
  last_sync_at: string | null;
  last_error: string;
  updated_at: string;
};
type IntegrationEvent = { id: number; integration_id: string; event_type: string; summary: string; created_at: string };

const providers = ["github", "gitlab", "bitbucket", "slack", "jira", "linear", "servicenow", "mcp"];
const inputClass = "w-full rounded-xl border border-white/10 bg-slate-950 px-3 py-3 text-sm text-slate-100 outline-none focus:border-neutral-400/60";

export default function IntegrationsWorkspace() {
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [workspaceId, setWorkspaceId] = useState("");
  const [integrations, setIntegrations] = useState<Integration[]>([]);
  const [events, setEvents] = useState<IntegrationEvent[]>([]);
  const [provider, setProvider] = useState("github");
  const [label, setLabel] = useState("");
  const [scopes, setScopes] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const role = workspaces.find((item) => item.id === workspaceId)?.role || "viewer";
  const canManage = role === "owner" || role === "admin";
  const isOwner = role === "owner";

  const load = useCallback(async (selectedId: string) => {
    if (!selectedId) return;
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/workspace-integrations?workspaceId=" + encodeURIComponent(selectedId), { cache: "no-store" });
      const result = await response.json() as { error?: string; integrations?: Integration[]; events?: IntegrationEvent[] };
      if (!response.ok) throw new Error(result.error || "Integration registry could not be loaded.");
      setIntegrations(Array.isArray(result.integrations) ? result.integrations : []);
      setEvents(Array.isArray(result.events) ? result.events : []);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Integration registry could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function loadWorkspaces() {
      try {
        const response = await fetch("/api/workspaces", { cache: "no-store" });
        const result = await response.json() as { error?: string; workspaces?: Workspace[] };
        if (!response.ok) throw new Error(result.error || "Workspace list could not be loaded.");
        const available = Array.isArray(result.workspaces) ? result.workspaces : [];
        if (!available.length) throw new Error("No workspace is available for this account.");
        if (cancelled) return;
        setWorkspaces(available);
        const preferred = localStorage.getItem("pforge-active-workspace-v1");
        const selected = available.find((item) => item.id === preferred) || available[0];
        setWorkspaceId(selected.id);
        void load(selected.id);
      } catch (cause) {
        if (!cancelled) {
          setError(cause instanceof Error ? cause.message : "Workspace list could not be loaded.");
          setLoading(false);
        }
      }
    }
    void loadWorkspaces();
    return () => { cancelled = true; };
  }, [load]);

  async function createConnection(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!workspaceId || !label.trim()) { setError("Choose a workspace and enter a connection label."); return; }
    setSaving(true); setError(""); setNotice("");
    try {
      const requestedScopes = scopes.split(",").map((value) => value.trim()).filter(Boolean);
      const response = await fetch("/api/workspace-integrations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ workspaceId, provider, connectionLabel: label, scopes: requestedScopes }),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error || "Connection record could not be created.");
      setLabel(""); setScopes("");
      setNotice("Integration registry record created. Provider authorization has not been connected.");
      await load(workspaceId);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Connection record could not be created.");
    } finally { setSaving(false); }
  }

  async function disconnect(item: Integration) {
    setSaving(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/workspace-integrations", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: item.id, workspaceId, connectionStatus: "disconnected", syncEnabled: false }),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error || "Connection could not be disconnected.");
      setNotice("Connection record marked disconnected.");
      await load(workspaceId);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Connection could not be disconnected.");
    } finally { setSaving(false); }
  }

  async function remove(item: Integration) {
    if (!window.confirm("Remove this integration registry record? Its history will remain available to workspace admins.")) return;
    setSaving(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/workspace-integrations?id=" + encodeURIComponent(item.id) + "&workspaceId=" + encodeURIComponent(workspaceId), { method: "DELETE" });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error || "Integration record could not be removed.");
      setNotice("Integration record removed.");
      await load(workspaceId);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Integration record could not be removed.");
    } finally { setSaving(false); }
  }

  return (
    <div className="space-y-5">
      <section className="rounded-xl border border-white/[0.08] bg-slate-950/30 p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-semibold text-white">Provider integration registry</h2>
            <p className="mt-1 max-w-3xl text-sm leading-6 text-slate-400">Manage workspace connection records and review their history. OAuth authorization, token storage, webhooks and automatic synchronization are not connected yet.</p>
          </div>
          <span className="rounded-full border border-amber-400/20 bg-amber-400/5 px-3 py-1 text-xs text-amber-200">REGISTRY ONLY</span>
        </div>
        {workspaces.length > 1 && <label className="mt-4 block max-w-sm text-xs text-slate-400">Workspace
          <select className={inputClass + " mt-2"} value={workspaceId} onChange={(event) => { setWorkspaceId(event.target.value); localStorage.setItem("pforge-active-workspace-v1", event.target.value); void load(event.target.value); }}>
            {workspaces.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.role}</option>)}
          </select>
        </label>}
      </section>

      {error && <p role="alert" className="rounded-lg border border-rose-400/20 bg-rose-400/5 p-3 text-xs text-rose-200">{error}</p>}
      {notice && <p role="status" className="rounded-lg border border-emerald-400/20 bg-emerald-400/5 p-3 text-xs text-emerald-200">{notice}</p>}

      {canManage && <section className="rounded-xl border border-white/[0.08] bg-slate-950/30 p-5">
        <h3 className="font-semibold text-white">Add a provider record</h3>
        <form onSubmit={createConnection} className="mt-4 grid gap-3 md:grid-cols-2">
          <label className="block space-y-2 text-xs text-slate-400">Provider
            <select className={inputClass} value={provider} onChange={(event) => setProvider(event.target.value)}>{providers.map((item) => <option key={item} value={item}>{item.toUpperCase()}</option>)}</select>
          </label>
          <label className="block space-y-2 text-xs text-slate-400">Connection label
            <input className={inputClass} value={label} onChange={(event) => setLabel(event.target.value)} maxLength={120} placeholder="e.g. Main GitHub organization" />
          </label>
          <label className="block space-y-2 text-xs text-slate-400 md:col-span-2">Requested scope labels (comma-separated)
            <input className={inputClass} value={scopes} onChange={(event) => setScopes(event.target.value)} placeholder="repo:read, pull_requests:read" />
          </label>
          <div className="md:col-span-2"><button disabled={saving} className="rounded-xl bg-neutral-300 px-4 py-2.5 text-sm font-semibold text-slate-950 disabled:opacity-50">{saving ? "Saving..." : "Create connection record"}</button></div>
        </form>
        <p className="mt-3 text-xs leading-5 text-slate-500">Do not paste credentials or tokens here. The registry intentionally cannot mark a provider as connected; that requires a trusted OAuth callback and server-side secret storage.</p>
      </section>}

      <section className="rounded-xl border border-white/[0.08] bg-slate-950/30 p-5">
        <h3 className="font-semibold text-white">Workspace connections</h3>
        {!canManage && <p className="mt-2 text-xs text-slate-500">Only workspace owners and admins can view or manage integration records.</p>}
        {loading ? <p className="py-6 text-sm text-slate-400">Loading integration records...</p> : integrations.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-500">No provider connection records have been created.</p>
        ) : <div className="mt-4 space-y-3">
          {integrations.map((item) => <article key={item.id} className="rounded-xl border border-white/10 bg-slate-900/50 p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div><h4 className="text-sm font-semibold text-white">{item.connection_label}</h4><p className="mt-1 text-xs uppercase text-slate-500">{item.provider} · {item.external_account_label || "Account not linked"}</p></div>
              <span className="rounded-full bg-white/5 px-2.5 py-1 text-[10px] text-slate-300">{item.connection_status}</span>
            </div>
            <p className="mt-3 text-xs text-slate-500">Requested scopes: {item.scopes.length ? item.scopes.join(", ") : "None recorded"}</p>
            <p className="mt-1 text-xs text-slate-500">Automatic sync: {item.sync_enabled ? "Enabled" : "Disabled"} · Last sync: {item.last_sync_at ? new Date(item.last_sync_at).toLocaleString() : "Never"}</p>
            {item.last_error && <p className="mt-2 text-xs text-rose-300">{item.last_error}</p>}
            {canManage && <div className="mt-3 flex flex-wrap gap-2">
              {item.connection_status !== "disconnected" && <button disabled={saving} onClick={() => void disconnect(item)} className="rounded-lg border border-white/10 px-3 py-2 text-xs text-slate-300 disabled:opacity-50">Mark disconnected</button>}
              {isOwner && <button disabled={saving} onClick={() => void remove(item)} className="rounded-lg border border-rose-400/20 px-3 py-2 text-xs text-rose-200 disabled:opacity-50">Remove record</button>}
            </div>}
          </article>)}
        </div>}
      </section>

      {canManage && <section className="rounded-xl border border-white/[0.08] bg-slate-950/30 p-5">
        <h3 className="font-semibold text-white">Connection activity</h3>
        {events.length === 0 ? <p className="mt-2 text-xs text-slate-500">No integration events recorded yet.</p> : <ol className="mt-3 space-y-2">{events.map((event) => <li key={event.id} className="text-xs text-slate-400"><span className="text-slate-200">{event.summary}</span><span className="ml-2 text-slate-600">{new Date(event.created_at).toLocaleString()}</span></li>)}</ol>}
      </section>}
    </div>
  );
}
