"use client";

import { useCallback, useEffect, useState } from "react";

type Workspace = { id: string; name: string; role: string };
type Engagement = { id: string; name: string };
type RegisteredAsset = { id: string; asset_type: string; identifier: string; label: string };
type Job = {
  id: string;
  workspace_id: string;
  engagement_id: string;
  job_type: "document_review" | "sarif_import" | "report_generation" | "domain_review";
  status: string;
  approval_status: string;
  created_by: string;
  created_at: string;
  approval_decided_by?: string | null;
  approval_decided_at?: string | null;
  result_metadata?: Record<string, unknown>;
  error_code?: string | null;
};
type JobEvent = {
  id: string;
  job_id: string;
  event_type: string;
  summary: string;
  created_at: string;
};
const DOMAIN_ENGINES = [
  { value: "web", label: "Web Assessment" },
  { value: "api", label: "API Assessment" },
  { value: "network", label: "Network Assessment" },
  { value: "cloud", label: "Cloud Assessment" },
  { value: "source", label: "Source Code Analysis" },
  { value: "dependency", label: "Dependency Analysis" },
  { value: "container", label: "Container Assessment" },
  { value: "infrastructure", label: "Infrastructure Assessment" },
] as const;
const JOB_TYPES = [
  { value: "document_review", label: "Document review", detail: "Queue a review of supplied assessment documents." },
  { value: "sarif_import", label: "SARIF import", detail: "Queue ingestion of a supplied SARIF results file." },
  { value: "report_generation", label: "Report generation", detail: "Queue preparation of a report from saved records." },
  { value: "domain_review", label: "Eight-domain artifact review", detail: "Run one offline analyzer against a supplied web, API, network, cloud, source, dependency, container, or infrastructure artifact. No target contact." },
] as const;

export default function AssessmentJobQueue() {
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [currentUserId, setCurrentUserId] = useState("");
  const [workspaceId, setWorkspaceId] = useState("");
  const [engagements, setEngagements] = useState<Engagement[]>([]);
  const [registeredAssets, setRegisteredAssets] = useState<RegisteredAsset[]>([]);
  const [assetError, setAssetError] = useState("");
  const [selectedAssetId, setSelectedAssetId] = useState("");
  const [engagementId, setEngagementId] = useState("");
  const [jobs, setJobs] = useState<Job[]>([]);
  const [events, setEvents] = useState<JobEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [moduleInput, setModuleInput] = useState("{}");
  const [domainEngine, setDomainEngine] = useState<typeof DOMAIN_ENGINES[number]["value"]>("web");
  const selectedWorkspace = workspaces.find((item) => item.id === workspaceId);
  const canApprove = selectedWorkspace?.role === "owner" || selectedWorkspace?.role === "admin";

  const loadJobs = useCallback(async (id: string) => {
    const response = await fetch(`/api/assessment-jobs?workspaceId=${encodeURIComponent(id)}`, { cache: "no-store" });
    const result = await response.json() as { error?: string; jobs?: Job[]; events?: JobEvent[] };
    if (!response.ok) throw new Error(result.error || "Assessment jobs could not be loaded.");
    const nextJobs = Array.isArray(result.jobs) ? result.jobs : [];
    setJobs(nextJobs);
    if (nextJobs.some((job) => job.status === "failed")) {
      window.dispatchEvent(new Event("pforge:credits-changed"));
    }
    setEvents(Array.isArray(result.events) ? result.events : []);
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function initialize() {
      try {
        const response = await fetch("/api/workspaces", { cache: "no-store" });
        const result = await response.json() as { error?: string; userId?: string; workspaces?: Workspace[] };
        if (!response.ok) throw new Error(result.error || "Workspaces could not be loaded.");
        const available = Array.isArray(result.workspaces) ? result.workspaces : [];
        if (!available.length) throw new Error("No workspace is available for this account.");
        const preferred = typeof window !== "undefined" ? localStorage.getItem("pforge-active-workspace-v1") : null;
        const selected = available.find((item) => item.id === preferred) || available[0];
        if (cancelled) return;
        setCurrentUserId(typeof result.userId === "string" ? result.userId : "");
        setWorkspaces(available);
        setWorkspaceId(selected.id);
      } catch (cause) {
        if (!cancelled) setError(cause instanceof Error ? cause.message : "Workspace initialization failed.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void initialize();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!workspaceId) return;
    let cancelled = false;
    async function refresh() {
      setError("");
      setAssetError("");
      const [engagementResult, jobsResult, assetsResult] = await Promise.allSettled([
        (async () => {
          const response = await fetch(`/api/engagements?workspaceId=${encodeURIComponent(workspaceId)}`, { cache: "no-store" });
          const result = await response.json() as { error?: string; engagements?: Engagement[] };
          if (!response.ok) throw new Error(result.error || "Engagements could not be loaded.");
          return result;
        })(),
        (async () => {
          const response = await fetch(`/api/assessment-jobs?workspaceId=${encodeURIComponent(workspaceId)}`, { cache: "no-store" });
          const result = await response.json() as { error?: string; jobs?: Job[]; events?: JobEvent[] };
          if (!response.ok) throw new Error(result.error || "Assessment jobs could not be loaded.");
          return result;
        })(),
        (async () => {
          const response = await fetch(`/api/registered-assets?workspaceId=${encodeURIComponent(workspaceId)}`, { cache: "no-store" });
          const result = await response.json() as { error?: string; assets?: RegisteredAsset[] };
          if (!response.ok) throw new Error(result.error || "Registered assets could not be loaded.");
          return result;
        })(),
      ]);
      if (cancelled) return;

      const failures: string[] = [];
      if (engagementResult.status === "fulfilled") {
        const available = Array.isArray(engagementResult.value.engagements) ? engagementResult.value.engagements : [];
        setEngagements(available);
        setEngagementId((current) => available.some((item) => item.id === current) ? current : available[0]?.id || "");
      } else {
        failures.push(engagementResult.reason instanceof Error ? engagementResult.reason.message : "Engagements could not be loaded.");
      }

      if (jobsResult.status === "fulfilled") {
        setJobs(Array.isArray(jobsResult.value.jobs) ? jobsResult.value.jobs : []);
        setEvents(Array.isArray(jobsResult.value.events) ? jobsResult.value.events : []);
      } else {
        failures.push(jobsResult.reason instanceof Error ? jobsResult.reason.message : "Assessment jobs could not be loaded.");
      }

      if (assetsResult.status === "fulfilled") {
        const availableAssets = Array.isArray(assetsResult.value.assets) ? assetsResult.value.assets : [];
        setRegisteredAssets(availableAssets);
        setSelectedAssetId((current) => availableAssets.some((item) => item.id === current) ? current : availableAssets[0]?.id || "");
        setAssetError("");
      } else {
        setRegisteredAssets([]);
        setSelectedAssetId("");
        setAssetError(assetsResult.reason instanceof Error ? assetsResult.reason.message : "Registered assets could not be loaded.");
      }
      if (failures.length) setError(failures.join(" "));
    }
    void refresh();
    return () => { cancelled = true; };
  }, [workspaceId]);

  async function submitJob(jobType: typeof JOB_TYPES[number]["value"]) {
    if (!workspaceId || !engagementId) return;
    setBusy(jobType); setError(""); setNotice("");
    try {
      let parsedInput: unknown;
      try { parsedInput = JSON.parse(moduleInput); } catch { throw new Error("Module input must be valid JSON."); }
      if (!parsedInput || typeof parsedInput !== "object" || Array.isArray(parsedInput)) throw new Error("Module input must be a JSON object.");
      if (jobType === "domain_review" && !selectedAssetId) {
        throw new Error("Select a verified registered asset before requesting domain review.");
      }
      const jobInput = jobType === "domain_review"
        ? { scope: { asset_id: selectedAssetId }, engine_id: domainEngine, artifact: parsedInput }
        : parsedInput;
      const response = await fetch("/api/assessment-jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workspaceId,
          engagementId,
          jobType,
          inputMetadata: jobInput,
          idempotencyKey: crypto.randomUUID(),
        }),
      });
      const result = await response.json() as { error?: string; job?: Job };
      if (!response.ok) throw new Error(result.error || "Job request could not be submitted.");
      setNotice(`${jobType.replaceAll("_", " ")} submitted for approval. No assessment has started.`);
      await loadJobs(workspaceId);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Job request failed.");
    } finally { setBusy(""); }
  }

  async function decide(jobId: string, decision: "approved" | "rejected") {
    setBusy(jobId); setError(""); setNotice("");
    try {
      const response = await fetch("/api/assessment-jobs/approval", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jobId, workspaceId, decision }),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error || "Approval decision could not be recorded.");
      setNotice(`Job ${decision}.`);
      window.dispatchEvent(new Event("pforge:credits-changed"));
      await loadJobs(workspaceId);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Approval decision failed.");
    } finally { setBusy(""); }
  }

  async function dispatch(jobId: string) {
    setBusy(jobId); setError(""); setNotice("");
    try {
      const response = await fetch("/api/assessment-jobs/dispatch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jobId, workspaceId }),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error || "Approved job could not be dispatched.");
      setNotice("Approved job handed to the local Python worker queue. Run the worker process to process it.");
      await loadJobs(workspaceId);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Job dispatch failed.");
    } finally { setBusy(""); }
  }

  const eventByJob = new Map<string, JobEvent[]>();
  for (const event of events) eventByJob.set(event.job_id, [...(eventByJob.get(event.job_id) || []), event]);

  return (
    <section className="space-y-4 rounded-2xl border border-white/10 bg-[#0b1729]/90 p-5">
      <div>
        <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-neutral-300">PFORGE / JOB CONTROL</p>
        <h2 className="mt-1 text-lg font-semibold text-white">Assessment job queue</h2>
        <p className="mt-1 max-w-3xl text-xs leading-5 text-slate-400">Submit supplied artifacts for offline source, SARIF, report, or eight-domain artifact review. Approved jobs can be handed to the local Python worker. No target activity or network scanning is performed.</p>
      </div>
      {error && <p role="alert" className="rounded-lg border border-rose-400/20 bg-rose-500/5 p-3 text-xs text-rose-200">{error}</p>}
      {assetError && <p role="alert" className="rounded-lg border border-amber-400/20 bg-amber-500/5 p-3 text-xs text-amber-200">{assetError} Engagements and job history can still be used; domain review stays unavailable until asset data loads.</p>}
      {notice && <p role="status" className="rounded-lg border border-emerald-400/20 bg-emerald-500/5 p-3 text-xs text-emerald-200">{notice}</p>}
      {loading ? <p className="text-xs text-slate-500">Loading workspaces…</p> : workspaces.length > 0 ? (
        <div className="grid gap-3 md:grid-cols-2">
          <label className="text-[10px] text-slate-400">Workspace
            <select value={workspaceId} onChange={(event) => setWorkspaceId(event.target.value)} className="mt-2 h-10 w-full rounded-lg border border-white/10 bg-[#080f20] px-3 text-xs text-white">
              {workspaces.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.role}</option>)}
            </select>
          </label>
          <label className="text-[10px] text-slate-400">Engagement
            <select value={engagementId} onChange={(event) => setEngagementId(event.target.value)} disabled={!engagements.length} className="mt-2 h-10 w-full rounded-lg border border-white/10 bg-[#080f20] px-3 text-xs text-white">
              {engagements.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </label>
        </div>
      ) : null}
      <label className="block text-[10px] text-slate-400">Registered asset for domain review
        <select value={selectedAssetId} onChange={(event) => setSelectedAssetId(event.target.value)} disabled={!registeredAssets.length} className="mt-2 h-10 w-full rounded-lg border border-white/10 bg-[#080f20] px-3 text-xs text-white">
          <option value="">Select a verified registered asset</option>
          {registeredAssets.map((asset) => <option key={asset.id} value={asset.id}>{asset.label}</option>)}
        </select>
        {!assetError && !registeredAssets.length && <span className="mt-2 block text-amber-200">No verified registered assets are available in this workspace. Register the asset and complete verification before requesting domain review. <a href="/modules?view=domains" className="underline">Open Domains</a>.</span>}
      </label>
      <label className="block text-[10px] text-slate-400">Domain engine
        <select value={domainEngine} onChange={(event) => setDomainEngine(event.target.value as typeof domainEngine)} className="mt-2 h-10 w-full rounded-lg border border-white/10 bg-[#080f20] px-3 text-xs text-white">
          {DOMAIN_ENGINES.map((engine) => <option key={engine.value} value={engine.value}>{engine.label}</option>)}
        </select>
      </label>
      <label className="block text-[10px] text-slate-400">Module input (JSON)
        <textarea value={moduleInput} onChange={(event) => setModuleInput(event.target.value)} rows={5} spellCheck={false} className="mt-2 w-full rounded-lg border border-white/10 bg-[#080f20] p-3 font-mono text-[11px] text-slate-200" placeholder='{"source_text":"...","language":"python"}' />
        <span className="mt-1 block text-[9px] text-slate-600">For Eight-domain artifact review, select an engine above and enter only its artifact object here. Document review: source_text + optional language. SARIF: sarif object or JSON string. Report: title + findings array. Maximum input size is 64 KiB.</span>
      </label>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        {JOB_TYPES.map((item) => <div key={item.value} className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-4">
          <h3 className="text-xs font-semibold text-slate-200">{item.label}</h3>
          <p className="mt-2 min-h-10 text-[10px] leading-5 text-slate-500">{item.detail}</p>
          <button type="button" disabled={!engagementId || Boolean(busy) || (item.value === "domain_review" && !selectedAssetId)} onClick={() => void submitJob(item.value)} className="mt-3 rounded-lg bg-neutral-300 px-3 py-2 text-[10px] font-semibold text-slate-950 disabled:cursor-not-allowed disabled:opacity-40">{busy === item.value ? "Submitting…" : "Request job"}</button>
        </div>)}
      </div>
      <div className="space-y-2">
        <div className="flex items-center justify-between"><h3 className="text-xs font-semibold text-slate-200">Recent jobs</h3><span className="text-[10px] text-slate-600">{jobs.length} shown · newest first</span></div>
        {jobs.length === 0 ? <p className="rounded-xl border border-dashed border-white/10 p-6 text-center text-xs text-slate-500">{engagements.length ? "No assessment jobs have been submitted in this workspace." : "Create an engagement before requesting a job."}</p> :
          jobs.map((job) => <article key={job.id} className="rounded-xl border border-white/[0.08] p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div><p className="text-xs font-semibold text-slate-200">{job.job_type.replaceAll("_", " ")}</p><p className="mt-1 text-[10px] text-slate-500">{engagements.find((item) => item.id === job.engagement_id)?.name || "Engagement"} · {new Date(job.created_at).toLocaleString()}</p></div>
              <div className="flex gap-2 text-[9px]"><span className="rounded-full border border-white/10 px-2 py-1 text-slate-300">{job.status}</span><span className="rounded-full border border-amber-400/20 px-2 py-1 text-amber-200">{job.approval_status}</span></div>
            </div>
            {job.approval_status === "approved" && job.status === "queued" && canApprove && <div className="mt-3">
              <button type="button" disabled={Boolean(busy)} onClick={() => void dispatch(job.id)} className="rounded-lg border border-sky-400/20 px-3 py-2 text-[10px] text-sky-200 disabled:opacity-40">{busy === job.id ? "Dispatching…" : "Dispatch to local worker"}</button>
            </div>}
            {job.approval_status === "pending" && canApprove && job.created_by !== currentUserId && <div className="mt-3 flex gap-2">
              <button type="button" disabled={Boolean(busy)} onClick={() => void decide(job.id, "approved")} className="rounded-lg border border-emerald-400/20 px-3 py-2 text-[10px] text-emerald-200 disabled:opacity-40">Approve</button>
              <button type="button" disabled={Boolean(busy)} onClick={() => void decide(job.id, "rejected")} className="rounded-lg border border-rose-400/20 px-3 py-2 text-[10px] text-rose-200 disabled:opacity-40">Reject</button>
            </div>}
            {job.approval_status === "pending" && canApprove && job.created_by === currentUserId && <p className="mt-3 text-[10px] text-amber-200">You submitted this request. Another workspace owner or admin must approve or reject it.</p>}
            <div className="mt-3 border-t border-white/[0.06] pt-2">
              {(eventByJob.get(job.id) || []).slice(0, 3).map((event) => <p key={event.id} className="mt-1 text-[9px] text-slate-500">{event.event_type.replaceAll("_", " ")} · {event.summary}</p>)}
              <details className="mt-3 rounded-lg border border-white/[0.06] bg-black/10 p-3">
                <summary className="cursor-pointer text-[10px] font-medium text-slate-400">Job details and full history</summary>
                <div className="mt-3 space-y-2 text-[10px] text-slate-500">
                  <p className="break-all">Job ID: <span className="font-mono text-slate-400">{job.id}</span></p>
                  <p>Submitted by: <span className="font-mono text-slate-400">{job.created_by}</span></p>
                  {job.approval_decided_by && <p>Decision recorded by: <span className="font-mono text-slate-400">{job.approval_decided_by}</span></p>}
                  {job.approval_decided_at && <p>Decision time: <span className="text-slate-400">{new Date(job.approval_decided_at).toLocaleString()}</span></p>}
                  {job.error_code && <p className="text-rose-300">Error code: {job.error_code}</p>}
                  {job.result_metadata && Object.keys(job.result_metadata).length > 0 && <div><p className="mb-1">Recorded result metadata</p><pre className="max-h-48 overflow-auto whitespace-pre-wrap break-words rounded-md bg-black/20 p-2 text-[9px] text-slate-300">{JSON.stringify(job.result_metadata, null, 2)}</pre></div>}
                  <div className="border-t border-white/[0.06] pt-2">
                    <p className="mb-2 font-semibold text-slate-400">Event history</p>
                    {(eventByJob.get(job.id) || []).length ? (eventByJob.get(job.id) || []).map((event) => <p key={event.id} className="mb-2">{new Date(event.created_at).toLocaleString()} · {event.event_type.replaceAll("_", " ")} · {event.summary}</p>) : <p>No event records returned.</p>}
                  </div>
                </div>
              </details>
            </div>
          </article>)
        }
      </div>
      <p className="text-[9px] text-slate-600">Server-side workspace permissions and the database approval function remain authoritative. Submitters cannot approve their own requests.</p>
    </section>
  );
}
