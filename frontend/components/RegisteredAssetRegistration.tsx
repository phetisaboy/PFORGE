"use client";

import { useEffect, useState, type FormEvent } from "react";

type Workspace = { id: string; name: string; role: string };

export default function RegisteredAssetRegistration() {
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [workspaceId, setWorkspaceId] = useState("");
  const [domain, setDomain] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const response = await fetch("/api/workspaces", { cache: "no-store" });
        const result = await response.json() as { error?: string; workspaces?: Workspace[] };
        if (!response.ok) throw new Error(result.error || "Workspaces could not be loaded.");
        const available = Array.isArray(result.workspaces) ? result.workspaces : [];
        if (cancelled) return;
        setWorkspaces(available);
        const preferred = typeof window !== "undefined" ? localStorage.getItem("pforge-active-workspace-v1") : null;
        setWorkspaceId(available.find((item) => item.id === preferred)?.id || available[0]?.id || "");
      } catch (cause) {
        if (!cancelled) setError(cause instanceof Error ? cause.message : "Workspaces could not be loaded.");
      }
    }
    void load();
    return () => { cancelled = true; };
  }, []);

  async function register(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/registered-assets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ workspaceId, domain }),
      });
      const result = await response.json() as { error?: string; message?: string };
      if (!response.ok) throw new Error(result.error || "Domain registration failed.");
      setDomain("");
      setNotice(result.message || "Domain registered. Verification is still required.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Domain registration failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-3 rounded-xl border border-white/10 bg-white/[0.02] p-4">
      <div>
        <h2 className="text-sm font-semibold text-white">Registered assets</h2>
        <p className="mt-1 text-xs leading-5 text-slate-400">
          Register a domain as an asset in this workspace. Registration records ownership context only; it does not verify authorization or make the domain eligible for review.
        </p>
      </div>
      {error && <p role="alert" className="text-xs text-rose-300">{error}</p>}
      {notice && <p role="status" className="text-xs text-amber-200">{notice}</p>}
      <form onSubmit={register} className="grid gap-3 md:grid-cols-[1fr_1fr_auto]">
        <label className="text-[10px] text-slate-400">Workspace
          <select value={workspaceId} onChange={(event) => setWorkspaceId(event.target.value)} required className="mt-2 h-10 w-full rounded-lg border border-white/10 bg-[#080f20] px-3 text-xs text-white">
            {workspaces.filter((item) => ["owner", "admin", "member"].includes(item.role)).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>
        <label className="text-[10px] text-slate-400">Domain
          <input value={domain} onChange={(event) => setDomain(event.target.value)} required maxLength={253} placeholder="example.com" className="mt-2 h-10 w-full rounded-lg border border-white/10 bg-[#080f20] px-3 text-xs text-white" />
        </label>
        <button type="submit" disabled={!workspaceId || !domain.trim() || busy} className="self-end rounded-lg bg-neutral-200 px-4 py-2.5 text-xs font-semibold text-slate-950 disabled:opacity-40">
          {busy ? "Registering…" : "Register domain"}
        </button>
      </form>
      <p className="text-[10px] text-slate-500">A newly registered domain remains pending until a supported authorization verification method succeeds. Pending assets cannot be selected for domain review.</p>
    </section>
  );
}
