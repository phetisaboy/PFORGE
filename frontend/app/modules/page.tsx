"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useWorkspaceEngagements } from "@/lib/useWorkspaceEngagements";
import IntegrationsWorkspace from "@/components/IntegrationsWorkspace";
import SupplyChainWorkspace from "@/components/SupplyChainWorkspace";
import RegisteredAssetRegistration from "@/components/RegisteredAssetRegistration";

type WorkspaceRecord = {
  id: string;
  title: string;
  detail: string;
  status: string;
  createdAt: string;
};

type Finding = {
  id?: string;
  title?: string;
  name?: string;
  severity?: string;
  status?: string;
  description?: string;
  createdAt?: string;
  engagement_id?: string;
  source_type?: string;
  confidence?: number | null;
  category?: string;
  affected_asset?: string;
  remediation?: string;
  updated_at?: string;
};

const RECORD_PREFIX = "pforge-module-records-v1-";

const moduleInfo: Record<string, { title: string; description: string }> = {
  issues: {
    title: "Issues",
    description: "Review and organize observations recorded in PFORGE engagements.",
  },
  "pr-reviews": {
    title: "PR Reviews",
    description: "Track pull request security review records and review notes.",
  },
  integrations: {
    title: "Integrations",
    description: "Manage workspace provider connection records and review integration history. OAuth and automatic synchronization are not connected yet.",
  },
  repositories: {
    title: "Repositories",
    description: "Maintain a workspace-scoped inventory of repositories and their ownership.",
  },
  domains: {
    title: "Domains",
    description: "Maintain a workspace-scoped domain inventory and ownership records.",
  },
  perimeter: {
    title: "Perimeter",
    description: "Organize known external assets and perimeter review notes.",
  },
  "asset-discovery": {
    title: "Asset Discovery",
    description: "Record assets discovered through authorized inventory processes.",
  },
  "supply-chain": {
    title: "Supply Chain",
    description: "Track software components, dependencies and supply-chain notes in the selected workspace.",
  },
  containers: {
    title: "Containers",
    description: "Maintain a container inventory and review records.",
  },
  knowledge: {
    title: "Knowledge",
    description: "Keep security references, documentation and internal notes.",
  },
  api: {
    title: "API",
    description: "Review API workspace information and integration guidance.",
  },
  onboarding: {
    title: "Workspace onboarding",
    description: "Set up the essential parts of your PFORGE workspace.",
  },
};

const recordConfig: Record<string, {
  singular: string;
  titlePlaceholder: string;
  detailPlaceholder: string;
  statuses: string[];
}> = {
  integrations: {
    singular: "Integration note",
    titlePlaceholder: "Provider or integration name",
    detailPlaceholder: "Record setup status, documentation links and non-secret configuration notes. Never store tokens or secrets here...",
    statuses: ["Not connected", "Planning", "Configured", "Needs review"],
  },
  "pr-reviews": {
    singular: "Review record",
    titlePlaceholder: "Pull request or review title",
    detailPlaceholder: "Record the repository, PR reference and review notes...",
    statuses: ["Pending", "In review", "Completed", "Needs attention"],
  },
  repositories: {
    singular: "Repository",
    titlePlaceholder: "Repository name",
    detailPlaceholder: "Provider, repository URL, owner and notes...",
    statuses: ["Inventory", "In scope", "Out of scope", "Archived"],
  },
  domains: {
    singular: "Domain",
    titlePlaceholder: "example.com",
    detailPlaceholder: "Owner, purpose, authorization and review notes...",
    statuses: ["Recorded", "In scope", "Out of scope", "Needs review"],
  },
  perimeter: {
    singular: "Perimeter asset",
    titlePlaceholder: "Asset name or reference",
    detailPlaceholder: "Asset owner, source and authorized review notes...",
    statuses: ["Recorded", "Needs review", "Reviewed", "Out of scope"],
  },
  "asset-discovery": {
    singular: "Asset",
    titlePlaceholder: "Asset name or identifier",
    detailPlaceholder: "Source, owner, discovery date and notes...",
    statuses: ["Recorded", "Needs verification", "Verified by user", "Archived"],
  },
  "supply-chain": {
    singular: "Component",
    titlePlaceholder: "Package or component name",
    detailPlaceholder: "Version, source, license and review notes...",
    statuses: ["Recorded", "Needs review", "Reviewed", "Accepted"],
  },
  containers: {
    singular: "Container record",
    titlePlaceholder: "Container or image name",
    detailPlaceholder: "Image reference, owner, environment and notes...",
    statuses: ["Recorded", "Needs review", "Reviewed", "Archived"],
  },
  knowledge: {
    singular: "Knowledge entry",
    titlePlaceholder: "Reference title",
    detailPlaceholder: "Add a security reference, documentation summary or notes...",
    statuses: ["Draft", "Available", "Needs update", "Archived"],
  },
};



function Panel({ children }: { children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-white/[0.08] bg-slate-950/30 p-5">
      {children}
    </section>
  );
}

function EmptyState({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div className="py-10 text-center">
      <div className="mx-auto flex size-11 items-center justify-center rounded-xl border border-white/10 bg-white/[0.03] text-lg text-slate-400">
        P
      </div>
      <h3 className="mt-4 font-semibold text-white">{title}</h3>
      <p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-slate-400">
        {description}
      </p>
    </div>
  );
}

function IssuesWorkspace() {
  const { workspaces, workspaceId, setWorkspaceId, engagements, mode, loaded, error } = useWorkspaceEngagements();
  const [query, setQuery] = useState("");
  const [severity, setSeverity] = useState("all");
  const [status, setStatus] = useState("all");
  const [normalizedFindings, setNormalizedFindings] = useState<Finding[]>([]);
  const [normalizedError, setNormalizedError] = useState("");
  const [savingId, setSavingId] = useState("");
  const [notice, setNotice] = useState("");
  const [actionError, setActionError] = useState("");

  async function loadNormalizedFindings() {
    if (mode !== "cloud" || !workspaceId) { setNormalizedFindings([]); return; }
    try {
      const response = await fetch("/api/engagement-findings?workspaceId=" + encodeURIComponent(workspaceId), { cache: "no-store" });
      const result = await response.json() as { error?: string; findings?: Finding[] };
      if (!response.ok) throw new Error(result.error || "Normalized findings could not be loaded.");
      setNormalizedFindings(Array.isArray(result.findings) ? result.findings : []);
      setNormalizedError("");
    } catch (cause) {
      setNormalizedError(cause instanceof Error ? cause.message : "Normalized findings could not be loaded.");
    }
  }

  useEffect(() => {
    let cancelled = false;
    async function load() {
      if (mode !== "cloud" || !workspaceId) { if (!cancelled) setNormalizedFindings([]); return; }
      try {
        const response = await fetch("/api/engagement-findings?workspaceId=" + encodeURIComponent(workspaceId), { cache: "no-store" });
        const result = await response.json() as { error?: string; findings?: Finding[] };
        if (!response.ok) throw new Error(result.error || "Normalized findings could not be loaded.");
        if (!cancelled) { setNormalizedFindings(Array.isArray(result.findings) ? result.findings : []); setNormalizedError(""); }
      } catch (cause) {
        if (!cancelled) setNormalizedError(cause instanceof Error ? cause.message : "Normalized findings could not be loaded.");
      }
    }
    void load();
    return () => { cancelled = true; };
  }, [workspaceId, mode]);

  async function updateFinding(item: Finding & { id: string }, updates: { status?: string; severity?: string }) {
    if (mode !== "cloud" || !workspaceId) return;
    setSavingId(item.id); setActionError(""); setNotice("");
    try {
      const response = await fetch("/api/engagement-findings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: item.id, workspaceId, ...updates }),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error || "Finding could not be updated.");
      setNotice("Finding updated.");
      await loadNormalizedFindings();
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : "Finding could not be updated.");
    } finally { setSavingId(""); }
  }

  const findings = useMemo(() => {
    const legacy = engagements.flatMap((record) => {
      const rawFindings = record.data?.findings;
      if (!Array.isArray(rawFindings)) return [];
      return rawFindings
        .filter((value): value is Finding => !!value && typeof value === "object" && !Array.isArray(value))
        .map((finding) => ({ ...finding, engagementName: record.name || "Unnamed engagement", isNormalized: false }));
    });
    const normalized = mode === "cloud" ? normalizedFindings.map((finding) => ({
      ...finding,
      engagementName: engagements.find((record) => record.id === finding.engagement_id)?.name || "Workspace engagement",
      isNormalized: true,
    })) : [];
    return [...normalized, ...legacy];
  }, [engagements, normalizedFindings, mode]);

  const filtered = useMemo(() => findings.filter((item) => {
    const searchable = (item.title || item.name || "") + " " + (item.description || "") + " " +
      (item.engagementName || "") + " " + (item.category || "") + " " + (item.affected_asset || "");
    return (!query || searchable.toLowerCase().includes(query.toLowerCase())) &&
      (severity === "all" || (item.severity || "").toLowerCase() === severity) &&
      (status === "all" || (item.status || "unverified").toLowerCase() === status);
  }), [findings, query, severity, status]);

  const levels = ["critical", "high", "medium", "low", "informational"];
  const statuses = ["draft", "needs_review", "confirmed", "accepted_risk", "false_positive", "resolved", "reopened"];
  const countFor = (value: string) => findings.filter((item) => (item.severity || "").toLowerCase() === value).length;

  return (
    <div className="space-y-5">
      <Panel>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold text-white">Issues &amp; findings</h2>
            <p className="mt-1 text-sm text-slate-400">Triage workspace findings, review provenance and track human validation. Imported and AI-assisted records are not automatically verified.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {workspaces.length > 1 && <select aria-label="Select workspace" value={workspaceId} onChange={(event) => setWorkspaceId(event.target.value)} className="max-w-48 rounded-lg border border-white/10 bg-slate-950 px-3 py-2 text-xs text-slate-300">{workspaces.map((workspace) => <option key={workspace.id} value={workspace.id}>{workspace.name}</option>)}</select>}
            <span className={"rounded-full border px-3 py-1 text-xs " + (mode === "cloud" ? "border-emerald-500/20 bg-emerald-500/[0.07] text-emerald-300" : "border-amber-500/20 bg-amber-500/[0.07] text-amber-300")}>{mode === "cloud" ? "Cloud workspace" : mode === "local" ? "Browser only" : "Connecting"}</span>
            {mode === "cloud" && <button type="button" onClick={() => void loadNormalizedFindings()} className="rounded-lg border border-white/10 px-3 py-2 text-xs text-slate-300 hover:bg-white/5">Refresh</button>}
          </div>
        </div>
        {error && <p role="status" className="mt-3 text-xs text-amber-300">{error}</p>}
        {normalizedError && <p role="alert" className="mt-2 text-xs text-amber-300">{normalizedError}</p>}
        {actionError && <p role="alert" className="mt-2 text-xs text-rose-300">{actionError}</p>}
        {notice && <p role="status" className="mt-2 text-xs text-emerald-300">{notice}</p>}
      </Panel>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {levels.map((level) => <Panel key={level}><p className="text-xs uppercase tracking-wider text-slate-500">{level}</p><p className="mt-2 text-3xl font-semibold text-white">{countFor(level)}</p></Panel>)}
      </div>

      <Panel>
        <div className="grid gap-3 md:grid-cols-[1fr_190px_190px]">
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search title, description, asset or category..." className="min-h-11 rounded-lg border border-white/10 bg-slate-950 px-4 text-sm text-white outline-none focus:border-neutral-400/50" />
          <select aria-label="Filter by severity" value={severity} onChange={(event) => setSeverity(event.target.value)} className="min-h-11 rounded-lg border border-white/10 bg-slate-950 px-3 text-sm text-slate-300">
            <option value="all">All severities</option>
            {levels.map((level) => <option key={level} value={level}>{level[0].toUpperCase() + level.slice(1)}</option>)}
          </select>
          <select aria-label="Filter by status" value={status} onChange={(event) => setStatus(event.target.value)} className="min-h-11 rounded-lg border border-white/10 bg-slate-950 px-3 text-sm text-slate-300">
            <option value="all">All statuses</option>
            {statuses.map((value) => <option key={value} value={value}>{value.replaceAll("_", " ")}</option>)}
            <option value="unverified">Unverified legacy records</option>
          </select>
        </div>

        {!loaded ? <p className="py-8 text-center text-sm text-slate-400">Loading workspace findings...</p> : filtered.length === 0 ? (
          <EmptyState title="No matching findings" description="Try changing your filters or record findings in an engagement. PFORGE does not invent or independently verify vulnerabilities." />
        ) : (
          <div className="mt-5 space-y-3">
            {filtered.map((item, index) => {
              const normalized = Boolean((item as Finding & { isNormalized?: boolean }).isNormalized);
              const itemId = item.id || "";
              return (
                <article key={itemId || (item.title || item.name || "finding") + "-" + index} className="rounded-xl border border-white/[0.08] bg-slate-900/45 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <h3 className="font-semibold text-white">{item.title || item.name || "Untitled finding"}</h3>
                      <p className="mt-1 text-sm leading-6 text-slate-400">{item.description || "No description supplied."}</p>
                      <p className="mt-2 text-xs text-slate-500">Engagement: {item.engagementName || "Unspecified"} · {normalized ? "Normalized record" : "Legacy engagement note"}</p>
                    </div>
                    <div className="flex flex-wrap gap-2 text-xs"><span className="rounded-full border border-white/10 px-3 py-1 text-slate-300">{item.severity || "Unclassified"}</span><span className="rounded-full border border-white/10 px-3 py-1 text-slate-300">{(item.status || "unverified").replaceAll("_", " ")}</span></div>
                  </div>
                  <div className="mt-3 grid gap-2 text-xs text-slate-400 sm:grid-cols-2 lg:grid-cols-4">
                    <p><span className="text-slate-500">Category:</span> {item.category || "Not classified"}</p>
                    <p><span className="text-slate-500">Affected asset:</span> {item.affected_asset || "Not specified"}</p>
                    <p><span className="text-slate-500">Confidence:</span> {typeof item.confidence === "number" ? Math.round(item.confidence * 100) + "%" : "Not provided"}</p>
                    <p><span className="text-slate-500">Source:</span> {(item.source_type || "legacy").replaceAll("_", " ")}</p>
                  </div>
                  {item.remediation && <p className="mt-3 rounded-lg border border-white/[0.06] bg-black/10 p-3 text-xs leading-5 text-slate-400"><span className="font-semibold text-slate-300">Suggested remediation:</span> {item.remediation}</p>}
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.06] pt-3">
                    <p className="text-[11px] text-slate-500">{normalized && item.updated_at ? "Updated " + new Date(item.updated_at).toLocaleString() : "Historical record"} · Human validation required</p>
                    {normalized && itemId && <div className="flex flex-wrap items-center gap-2">
                      <label className="text-xs text-slate-500">Triage status
                        <select aria-label={"Triage status for " + (item.title || "finding")} disabled={savingId === itemId} value={item.status || "draft"} onChange={(event) => void updateFinding(item as Finding & { id: string }, { status: event.target.value })} className="ml-2 rounded-lg border border-white/10 bg-slate-950 px-2 py-2 text-xs text-slate-200">
                          {statuses.map((value) => <option key={value} value={value}>{value.replaceAll("_", " ")}</option>)}
                        </select>
                      </label>
                      <label className="text-xs text-slate-500">Severity
                        <select aria-label={"Severity for " + (item.title || "finding")} disabled={savingId === itemId} value={item.severity || "informational"} onChange={(event) => void updateFinding(item as Finding & { id: string }, { severity: event.target.value })} className="ml-2 rounded-lg border border-white/10 bg-slate-950 px-2 py-2 text-xs text-slate-200">
                          {levels.map((value) => <option key={value} value={value}>{value}</option>)}
                        </select>
                      </label>
                      {savingId === itemId && <span className="text-xs text-slate-500">Saving...</span>}
                    </div>}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </Panel>
    </div>
  );
}

function RecordsWorkspace({ view }: { view: string }) {
  const config = recordConfig[view];
  const [records, setRecords] = useState<WorkspaceRecord[]>([]);
  const [title, setTitle] = useState("");
  const [detail, setDetail] = useState("");
  const [status, setStatus] = useState(config.statuses[0]);
  const [query, setQuery] = useState("");
  const [message, setMessage] = useState("");
  const [storageMode, setStorageMode] = useState<"loading" | "cloud" | "local">("loading");
  const [workspaceId, setWorkspaceId] = useState("");
  const [workspaces, setWorkspaces] = useState<{ id: string; name: string; role: string }[]>([]);
  const [workspaceRole, setWorkspaceRole] = useState("viewer");
  const [legacyRecords, setLegacyRecords] = useState<WorkspaceRecord[]>([]);
  const [importingLegacy, setImportingLegacy] = useState(false);
  const [editingId, setEditingId] = useState("");
  const [editTitle, setEditTitle] = useState("");
  const [editDetail, setEditDetail] = useState("");
  const [editStatus, setEditStatus] = useState(config.statuses[0]);

  useEffect(() => {
    let cancelled = false;

    async function loadRecords() {
      try {
        const workspaceResponse = await fetch("/api/workspaces", { cache: "no-store" });
        const workspacePayload = await workspaceResponse.json() as {
          error?: string;
          workspaces?: { id: string; name: string; role: string }[];
        };
        if (!workspaceResponse.ok) {
          throw new Error(workspacePayload.error || "Workspace access is unavailable.");
        }

        const availableWorkspaces = Array.isArray(workspacePayload.workspaces)
          ? workspacePayload.workspaces
          : [];
        if (!availableWorkspaces.length) throw new Error("No workspace is available for this account.");
        setWorkspaces(availableWorkspaces);

        const preferredWorkspaceId = localStorage.getItem("pforge-active-workspace-v1");
        const selectedWorkspace =
          availableWorkspaces.find((item) => item.id === workspaceId) ||
          availableWorkspaces.find((item) => item.id === preferredWorkspaceId) ||
          availableWorkspaces[0];
        if (selectedWorkspace.id !== workspaceId) {
          setWorkspaceId(selectedWorkspace.id);
          localStorage.setItem("pforge-active-workspace-v1", selectedWorkspace.id);
          return;
        }

        const response = await fetch(
          `/api/module-records?workspaceId=${encodeURIComponent(selectedWorkspace.id)}&moduleKey=${encodeURIComponent(view)}`,
          { cache: "no-store" }
        );
        const payload = await response.json() as {
          error?: string;
          records?: {
            id: string;
            title: string;
            detail: string;
            status: string;
            created_at: string;
          }[];
        };
        if (!response.ok) throw new Error(payload.error || "Cloud records are unavailable.");

        if (cancelled) return;
        setWorkspaceId(selectedWorkspace.id);
        setWorkspaceRole(selectedWorkspace.role);
        setRecords((payload.records || []).map((item) => ({
          id: item.id,
          title: item.title,
          detail: item.detail,
          status: item.status,
          createdAt: item.created_at,
        })));
        try {
          const legacy = JSON.parse(localStorage.getItem(RECORD_PREFIX + view) || "[]");
          setLegacyRecords(Array.isArray(legacy) ? legacy.filter((item): item is WorkspaceRecord =>
            !!item && typeof item === "object" &&
            typeof item.id === "string" &&
            typeof item.title === "string" &&
            typeof item.detail === "string" &&
            typeof item.status === "string"
          ) : []);
        } catch {
          setLegacyRecords([]);
        }
        setStorageMode("cloud");
        setMessage("");
      } catch (error) {
        if (cancelled) return;
        try {
          const value = JSON.parse(localStorage.getItem(RECORD_PREFIX + view) || "[]");
          setRecords(Array.isArray(value) ? value as WorkspaceRecord[] : []);
        } catch {
          setRecords([]);
        }
        setStorageMode("local");
        setMessage(error instanceof Error
          ? `${error.message} Showing browser-only records until cloud storage is configured.`
          : "Cloud storage is unavailable. Showing browser-only records.");
      }
    }

    void loadRecords();
    return () => { cancelled = true; };
  }, [view, config.statuses, workspaceId]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!title.trim()) {
      setMessage("Enter a title before saving.");
      return;
    }

    if (storageMode === "loading") {
      setMessage("Wait until the workspace has finished loading.");
      return;
    }
    if (storageMode === "cloud" && workspaceRole === "viewer") {
      setMessage("Your workspace role is view-only. Ask an owner or admin for editor access.");
      return;
    }

    if (storageMode === "cloud") {
      const response = await fetch("/api/module-records", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          workspaceId,
          moduleKey: view,
          title: title.trim(),
          detail: detail.trim(),
          status,
        }),
      });
      const payload = await response.json() as {
        error?: string;
        record?: { id: string; title: string; detail: string; status: string; created_at: string };
      };
      if (!response.ok || !payload.record) {
        setMessage(payload.error || "The record could not be saved to the workspace.");
        return;
      }
      const item = payload.record;
      setRecords((current) => [{
        id: item.id,
        title: item.title,
        detail: item.detail,
        status: item.status,
        createdAt: item.created_at,
      }, ...current]);
      setMessage("Record saved to your cloud workspace.");
    } else {
      const next: WorkspaceRecord[] = [
        {
          id: `${Date.now()}-${records.length}`,
          title: title.trim(),
          detail: detail.trim(),
          status,
          createdAt: new Date().toISOString(),
        },
        ...records,
      ];
      try {
        localStorage.setItem(RECORD_PREFIX + view, JSON.stringify(next));
        setRecords(next);
        setMessage("Record saved in this browser only.");
      } catch {
        setMessage("Unable to save. Check browser storage availability.");
        return;
      }
    }

    setTitle("");
    setDetail("");
    setStatus(config.statuses[0]);
  }

  async function updateRecord(event: FormEvent<HTMLFormElement>, id: string) {
    event.preventDefault();
    if (!editTitle.trim()) {
      setMessage("Enter a title before saving changes.");
      return;
    }

    if (storageMode === "cloud") {
      const response = await fetch("/api/module-records", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          id,
          title: editTitle.trim(),
          detail: editDetail,
          status: editStatus,
        }),
      });
      const payload = await response.json() as {
        error?: string;
        record?: { id: string; title: string; detail: string; status: string; created_at: string };
      };
      if (!response.ok || !payload.record) {
        setMessage(payload.error || "The record could not be updated.");
        return;
      }
      const item = payload.record;
      setRecords((current) => current.map((record) => record.id === id ? {
        id: item.id,
        title: item.title,
        detail: item.detail,
        status: item.status,
        createdAt: item.created_at,
      } : record));
      setMessage("Workspace record updated.");
    } else {
      const next = records.map((record) => record.id === id ? {
        ...record,
        title: editTitle.trim(),
        detail: editDetail,
        status: editStatus,
      } : record);
      try {
        localStorage.setItem(RECORD_PREFIX + view, JSON.stringify(next));
        setRecords(next);
        setMessage("Browser-only record updated.");
      } catch {
        setMessage("Unable to update browser storage.");
        return;
      }
    }

    setEditingId("");
  }

  async function remove(id: string) {
    if (storageMode === "cloud") {
      const response = await fetch(`/api/module-records?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      const payload = await response.json() as { error?: string };
      if (!response.ok) {
        setMessage(payload.error || "The record could not be deleted.");
        return;
      }
      setRecords((current) => current.filter((item) => item.id !== id));
      setMessage("Record deleted from the workspace.");
      return;
    }

    const next = records.filter((item) => item.id !== id);
    try {
      localStorage.setItem(RECORD_PREFIX + view, JSON.stringify(next));
      setRecords(next);
      setMessage("Browser-only record deleted.");
    } catch {
      setMessage("Unable to update browser storage.");
    }
  }

  async function importLegacyRecords() {
    if (storageMode !== "cloud" || workspaceRole === "viewer" || !workspaceId || importingLegacy || !legacyRecords.length) return;
    setImportingLegacy(true);
    setMessage("");
    try {
      for (const record of legacyRecords) {
        const response = await fetch("/api/module-records", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            workspaceId,
            moduleKey: view,
            title: record.title,
            detail: record.detail,
            status: record.status,
            legacyLocalId: record.id,
          }),
        });
        const payload = await response.json() as { error?: string };
        if (!response.ok) throw new Error(payload.error || `Could not import "${record.title}".`);
      }

      const reload = await fetch(
        `/api/module-records?workspaceId=${encodeURIComponent(workspaceId)}&moduleKey=${encodeURIComponent(view)}`,
        { cache: "no-store" }
      );
      const refreshed = await reload.json() as {
        error?: string;
        records?: { id: string; title: string; detail: string; status: string; created_at: string }[];
      };
      if (!reload.ok) throw new Error(refreshed.error || "Imported records could not be verified.");
      setRecords((refreshed.records || []).map((item) => ({
        id: item.id,
        title: item.title,
        detail: item.detail,
        status: item.status,
        createdAt: item.created_at,
      })));
      localStorage.removeItem(RECORD_PREFIX + view);
      setLegacyRecords([]);
      setMessage("Legacy records imported and verified in the cloud workspace.");
    } catch (error) {
      setMessage(error instanceof Error
        ? `${error.message} Your browser backup has been kept; you can safely retry the import.`
        : "Import failed. Your browser backup has been kept.");
    } finally {
      setImportingLegacy(false);
    }
  }

  const filtered = records.filter((item) =>
    `${item.title} ${item.detail} ${item.status}`.toLowerCase().includes(query.toLowerCase())
  );

  return (
    <div className="space-y-5">
      <Panel>
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold text-white">Add {config.singular}</h2>
            <p className="mt-1 text-sm text-slate-400">
              {storageMode === "cloud"
                ? "Records are saved to the selected cloud workspace."
                : storageMode === "local"
                  ? "Cloud storage is unavailable; these records stay in this browser."
                  : "Connecting to your workspace..."}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {workspaces.length > 1 && (
              <select
                aria-label="Select workspace"
                value={workspaceId}
                onChange={(event) => {
                  setStorageMode("loading");
                  setRecords([]);
                  localStorage.setItem("pforge-active-workspace-v1", event.target.value);
                  const nextWorkspace = workspaces.find((item) => item.id === event.target.value);
                  setWorkspaceRole(nextWorkspace?.role || "viewer");
                  setWorkspaceId(event.target.value);
                }}
                className="max-w-40 rounded-lg border border-white/10 bg-slate-950 px-2 py-1.5 text-xs text-slate-300"
              >
                {workspaces.map((workspace) => (
                  <option key={workspace.id} value={workspace.id}>{workspace.name}</option>
                ))}
              </select>
            )}
            <span className={`rounded-full border px-3 py-1 text-xs ${
              storageMode === "cloud"
                ? "border-emerald-500/20 bg-emerald-500/[0.07] text-emerald-300"
                : "border-amber-500/20 bg-amber-500/[0.07] text-amber-300"
            }`}>
              {storageMode === "cloud" ? "Cloud synced" : storageMode === "loading" ? "Connecting" : "Browser only"}
            </span>
          </div>
        </div>

        <form onSubmit={save} className="mt-5 space-y-3">
          <input
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder={config.titlePlaceholder}
            maxLength={180}
            required
            disabled={storageMode === "loading"}
            className="min-h-11 w-full rounded-lg border border-white/10 bg-slate-950 px-4 text-sm text-white outline-none focus:border-neutral-400/50 disabled:opacity-50"
          />
          <textarea
            value={detail}
            onChange={(event) => setDetail(event.target.value)}
            placeholder={config.detailPlaceholder}
            rows={3}
            maxLength={4000}
            disabled={storageMode === "loading"}
            className="w-full rounded-lg border border-white/10 bg-slate-950 p-3 text-sm text-white outline-none focus:border-neutral-400/50 disabled:opacity-50"
          />
          <div className="flex flex-wrap gap-3">
            <select
              value={status}
              onChange={(event) => setStatus(event.target.value)}
              className="min-h-10 rounded-lg border border-white/10 bg-slate-950 px-3 text-sm text-slate-300"
            >
              {config.statuses.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
            <button type="submit" disabled={storageMode === "loading" || (storageMode === "cloud" && workspaceRole === "viewer")} className="rounded-lg bg-neutral-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-neutral-500 disabled:cursor-not-allowed disabled:opacity-50">
              Save record
            </button>
          </div>
          {message && <p role="status" aria-live="polite" className="text-xs text-slate-400">{message}</p>}
        </form>
      </Panel>

      <Panel>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-semibold text-white">{config.singular} inventory</h2>
            <p className="mt-1 text-sm text-slate-400">{records.length} saved records</p>
            {storageMode === "cloud" && legacyRecords.length > 0 && (
              <p className="mt-1 text-xs text-amber-300">
                {legacyRecords.length} browser-only record(s) can be imported into this workspace.
              </p>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {storageMode === "cloud" && legacyRecords.length > 0 && workspaceRole !== "viewer" && (
              <button
                type="button"
                onClick={() => void importLegacyRecords()}
                disabled={importingLegacy}
                className="rounded-lg border border-neutral-500/30 px-3 py-2 text-xs font-semibold text-neutral-200 hover:bg-white/[0.05] disabled:opacity-50"
              >
                {importingLegacy ? "Importing..." : `Import ${legacyRecords.length} legacy record(s)`}
              </button>
            )}
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search records..."
            className="min-h-10 rounded-lg border border-white/10 bg-slate-950 px-3 text-sm text-white outline-none focus:border-neutral-400/50"
          />
          </div>
        </div>

        {storageMode === "loading" ? (
          <p className="py-8 text-center text-sm text-slate-400">Loading workspace records...</p>
        ) : filtered.length === 0 ? (
          <EmptyState title="No records yet" description="Add a record above to start organizing this workspace." />
        ) : (
          <div className="mt-4 divide-y divide-white/[0.07]">
            {filtered.map((item) => (
              <article key={item.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-start sm:justify-between">
                {editingId === item.id ? (
                  <form onSubmit={(event) => void updateRecord(event, item.id)} className="grid min-w-0 flex-1 gap-2">
                    <input
                      value={editTitle}
                      onChange={(event) => setEditTitle(event.target.value)}
                      maxLength={180}
                      required
                      aria-label="Edit record title"
                      className="min-h-10 rounded-lg border border-white/10 bg-slate-950 px-3 text-sm text-white"
                    />
                    <textarea
                      value={editDetail}
                      onChange={(event) => setEditDetail(event.target.value)}
                      maxLength={4000}
                      rows={3}
                      aria-label="Edit record details"
                      className="rounded-lg border border-white/10 bg-slate-950 p-3 text-sm text-white"
                    />
                    <div className="flex flex-wrap gap-2">
                      <select
                        value={editStatus}
                        onChange={(event) => setEditStatus(event.target.value)}
                        className="min-h-9 rounded-lg border border-white/10 bg-slate-950 px-3 text-xs text-slate-300"
                      >
                        {config.statuses.map((option) => <option key={option} value={option}>{option}</option>)}
                      </select>
                      <button type="submit" className="rounded-lg bg-neutral-200 px-3 py-2 text-xs font-semibold text-black">Save changes</button>
                      <button type="button" onClick={() => setEditingId("")} className="rounded-lg border border-white/10 px-3 py-2 text-xs text-slate-300">Cancel</button>
                    </div>
                  </form>
                ) : (
                  <>
                    <div className="min-w-0">
                      <h3 className="font-medium text-white">{item.title}</h3>
                      <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-slate-400">{item.detail || "No additional notes."}</p>
                      <p className="mt-2 text-xs text-slate-500">{item.createdAt ? new Date(item.createdAt).toLocaleString() : "Date unavailable"}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="rounded-full border border-white/10 px-3 py-1 text-xs text-slate-300">{item.status}</span>
                      {(storageMode === "local" || workspaceRole !== "viewer") && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(item.id);
                            setEditTitle(item.title);
                            setEditDetail(item.detail);
                            setEditStatus(item.status);
                          }}
                          className="rounded-lg border border-white/10 px-3 py-1.5 text-xs text-slate-400 hover:text-white"
                        >
                          Edit
                        </button>
                      )}
                      {(storageMode === "local" || workspaceRole === "owner" || workspaceRole === "admin") && (
                        <button type="button" onClick={() => void remove(item.id)} className="rounded-lg border border-white/10 px-3 py-1.5 text-xs text-slate-400 hover:text-white">
                          Delete
                        </button>
                      )}
                    </div>
                  </>
                )}
              </article>
            ))}
          </div>
        )}
      </Panel>
    </div>
  );
}

function OnboardingWorkspace() {
  const tasks = [
    "Review workspace settings",
    "Record your first repository",
    "Add an authorized domain",
    "Review integration setup",
    "Create your first engagement",
  ];
  const [records, setRecords] = useState<{ id: string; title: string; status: string }[]>([]);
  const [workspaceId, setWorkspaceId] = useState("");
  const [role, setRole] = useState("viewer");
  const [loading, setLoading] = useState(true);
  const [savingTask, setSavingTask] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const workspaceResponse = await fetch("/api/workspaces", { cache: "no-store" });
        const workspacePayload = await workspaceResponse.json() as {
          error?: string;
          workspaces?: { id: string; name: string; role: string }[];
        };
        if (!workspaceResponse.ok) throw new Error(workspacePayload.error || "Workspace access is unavailable.");
        const available = Array.isArray(workspacePayload.workspaces) ? workspacePayload.workspaces : [];
        if (!available.length) throw new Error("No workspace is available for this account.");
        const preferred = localStorage.getItem("pforge-active-workspace-v1");
        const selected = available.find((item) => item.id === preferred) || available[0];
        const response = await fetch(
          `/api/module-records?workspaceId=${encodeURIComponent(selected.id)}&moduleKey=onboarding`,
          { cache: "no-store" }
        );
        const payload = await response.json() as {
          error?: string;
          records?: { id: string; title: string; status: string }[];
        };
        if (!response.ok) throw new Error(payload.error || "Onboarding progress could not be loaded.");
        if (cancelled) return;
        setWorkspaceId(selected.id);
        setRole(selected.role);
        setRecords(Array.isArray(payload.records) ? payload.records : []);
        localStorage.setItem("pforge-active-workspace-v1", selected.id);
        setMessage("");
      } catch (error) {
        if (!cancelled) setMessage(error instanceof Error ? error.message : "Onboarding could not be loaded.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => { cancelled = true; };
  }, []);

  const completed = tasks.filter((task) =>
    records.some((record) => record.title === task && record.status === "Completed")
  );

  async function toggle(task: string) {
    if (role === "viewer") {
      setMessage("Your workspace role is view-only. Ask an owner or admin for editor access.");
      return;
    }
    if (!workspaceId || savingTask) return;
    setSavingTask(task);
    setMessage("");
    const existing = records.find((record) => record.title === task);
    const nextStatus = existing?.status === "Completed" ? "Not started" : "Completed";
    try {
      const response = await fetch("/api/module-records", {
        method: existing ? "PATCH" : "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(existing
          ? { id: existing.id, status: nextStatus }
          : { workspaceId, moduleKey: "onboarding", title: task, detail: "PFORGE workspace setup checklist item.", status: nextStatus }),
      });
      const payload = await response.json() as {
        error?: string;
        record?: { id: string; title: string; status: string };
      };
      if (!response.ok || !payload.record) throw new Error(payload.error || "Progress could not be saved.");
      setRecords((current) => existing
        ? current.map((record) => record.id === existing.id ? payload.record! : record)
        : [...current, payload.record!]);
      setMessage("Progress saved to this workspace.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Progress could not be saved.");
    } finally {
      setSavingTask("");
    }
  }

  return (
    <Panel>
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="font-semibold text-white">Workspace setup checklist</h2>
          <p className="mt-1 text-sm text-slate-400">Your progress is saved to the selected workspace and shared with its members.</p>
        </div>
        <span className="text-sm font-semibold text-neutral-300">{completed.length}/{tasks.length}</span>
      </div>
      <div className="mt-5 h-2 overflow-hidden rounded-full bg-white/10">
        <div className="h-full rounded-full bg-neutral-500 transition-all" style={{ width: `${completed.length / tasks.length * 100}%` }} />
      </div>
      {loading ? (
        <p className="py-6 text-sm text-slate-400">Loading workspace checklist...</p>
      ) : (
        <div className="mt-5 space-y-3">
          {tasks.map((task) => {
            const isComplete = completed.includes(task);
            return (
              <label key={task} className="flex cursor-pointer items-center gap-3 rounded-lg border border-white/[0.07] p-3 text-sm text-slate-200">
                <input type="checkbox" checked={isComplete} disabled={role === "viewer" || savingTask !== ""} onChange={() => void toggle(task)} className="size-4 accent-neutral-500" />
                <span className={isComplete ? "text-slate-500 line-through" : ""}>{task}</span>
                {savingTask === task && <span className="ml-auto text-xs text-slate-500">Saving...</span>}
              </label>
            );
          })}
        </div>
      )}
      {message && <p role="status" aria-live="polite" className="mt-4 text-xs text-slate-400">{message}</p>}
    </Panel>
  );
}

function ApiWorkspace() {
  const endpoints = [
    {
      path: "/api/workspaces",
      methods: "GET · POST",
      purpose: "List workspaces available to the signed-in user or create a workspace.",
      access: "Authenticated · workspace membership enforced by Supabase RLS",
    },
    {
      path: "/api/engagements",
      methods: "GET · POST · PATCH · DELETE",
      purpose: "Read and manage engagement records within an accessible workspace.",
      access: "Authenticated · workspace role policies enforced by Supabase RLS",
    },
    {
      path: "/api/module-records",
      methods: "GET · POST · PATCH · DELETE",
      purpose: "Read and manage module records such as repositories, domains, integrations, knowledge and PR review notes.",
      access: "Authenticated · module allowlist and workspace role policies",
    },
    {
      path: "/api/workspace-integrations",
      methods: "GET · POST · PATCH · DELETE",
      purpose: "Manage provider connection registry records and review their event history. OAuth callbacks and provider synchronization are not enabled.",
      access: "Authenticated · workspace owner/admin for reads and changes; owner-only deletion",
    },
    {
      path: "/api/engagement-findings",
      methods: "GET · POST · PATCH · DELETE",
      purpose: "Manage normalized findings with provenance, severity, status and remediation metadata.",
      access: "Authenticated · workspace editor writes; owner/admin deletion · RLS enforced",
    },
    {
      path: "/api/engagement-evidence",
      methods: "GET · POST · PATCH · DELETE",
      purpose: "Manage evidence metadata and references linked to workspace engagements and findings.",
      access: "Authenticated · workspace editor writes; owner/admin deletion · RLS enforced",
    },
    {
      path: "/api/engagement-tasks",
      methods: "GET · POST · PATCH · DELETE",
      purpose: "Track planning-only task states, human approvals and event history. No agent execution or target interaction.",
      access: "Authenticated · workspace editor task management; owner/admin approvals and deletion · database transition guard",
    },
    {
      path: "/api/audit-logs",
      methods: "GET",
      purpose: "Read the latest metadata-only workspace activity events.",
      access: "Authenticated · workspace owner/admin only · RLS enforced",
    },
    {
      path: "/api/pentest-agent",
      methods: "POST",
      purpose: "Generate advisory workspace chat responses or a written assessment plan.",
      access: "Authenticated · planning only · no target interaction",
    },
    {
      path: "/api/pentest-agent/orchestrate",
      methods: "POST",
      purpose: "Review supplied engagement documentation and prepare safe next actions and a report draft.",
      access: "Authenticated · planning and documentation only · no target interaction",
    },
  ];

  return (
    <div className="space-y-5">
      <Panel>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold text-white">PFORGE API reference</h2>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-400">
              A reference for the API routes currently implemented in this branch. Requests use the signed-in user&apos;s session; workspace data access is additionally constrained by Supabase Row Level Security.
            </p>
          </div>
          <span className="rounded-full border border-emerald-500/20 bg-emerald-500/[0.07] px-3 py-1.5 text-xs text-emerald-300">Implemented routes</span>
        </div>
      </Panel>

      <div className="space-y-3">
        {endpoints.map((endpoint) => (
          <Panel key={endpoint.path}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <code className="break-all text-sm font-semibold text-white">{endpoint.path}</code>
              <span className="rounded-md border border-white/10 px-2.5 py-1 text-[11px] text-neutral-300">{endpoint.methods}</span>
            </div>
            <p className="mt-3 text-sm leading-6 text-slate-400">{endpoint.purpose}</p>
            <p className="mt-3 text-xs text-slate-500">{endpoint.access}</p>
          </Panel>
        ))}
      </div>

      <Panel>
        <h3 className="font-semibold text-white">Request and response conventions</h3>
        <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-6 text-slate-400">
          <li>Send JSON bodies with the <code className="text-slate-300">Content-Type: application/json</code> header for write requests.</li>
          <li>Successful reads return JSON data; validation and authorization failures return a JSON <code className="text-slate-300">error</code> message with an appropriate HTTP status.</li>
          <li>Workspace and module-record responses are marked private and non-cacheable.</li>
          <li>Never send Supabase service-role keys, provider secrets, passwords or access tokens from browser code.</li>
          <li>AI planning endpoints are advisory only. They do not scan, test, probe or interact with targets.</li>
        </ul>
      </Panel>

      <Panel>
        <h3 className="font-semibold text-white">Not yet provided</h3>
        <p className="mt-2 text-sm leading-6 text-slate-400">
          Public API-key issuance, external developer authentication, rate-limit administration, webhook delivery and a versioned public API are not implemented. This page documents internal application routes; it is not a public API access portal.
        </p>
      </Panel>
    </div>
  );
}

function PRReviewsWorkspace() {
  return (
    <div className="space-y-5">
      <Panel>
        <h2 className="font-semibold text-white">Pull request security reviews</h2>
        <p className="mt-2 text-sm leading-6 text-slate-400">
          Track review records here. Automated repository review requires a connected provider and a separately implemented review service.
        </p>
        <Link href="/modules?view=integrations" className="mt-4 inline-flex rounded-lg border border-white/10 px-4 py-2 text-sm text-slate-200">
          View integrations
        </Link>
      </Panel>
      <RecordsWorkspace view="pr-reviews" />
    </div>
  );
}

export default function ModulesPage() {
  const searchParams = useSearchParams();
  const view = searchParams.get("view") || "issues";
  const info = moduleInfo[view] || {
    title: view.replace(/-/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase()),
    description: "PFORGE security workspace.",
  };

  const genericViews = Object.keys(recordConfig);

  return (
    <main className="mx-auto min-h-screen max-w-[1500px] space-y-7 p-5 md:p-9">
      <header className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-neutral-400">PFORGE / WORKSPACE</p>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-3xl font-bold text-white">{info.title}</h1>
          <span className="rounded-full border border-white/10 px-3 py-1 text-xs text-slate-400">Workspace module</span>
        </div>
        <p className="max-w-3xl text-sm leading-6 text-slate-400">{info.description}</p>
      </header>

      {view === "issues" && <IssuesWorkspace />}
      {view === "pr-reviews" && <PRReviewsWorkspace />}
      {view === "integrations" && <IntegrationsWorkspace />}
      {view === "supply-chain" && <SupplyChainWorkspace />}
      {view === "domains" && <RegisteredAssetRegistration />}
      {view === "onboarding" && <OnboardingWorkspace />}
      {view === "api" && <ApiWorkspace />}
      {genericViews.includes(view) && view !== "pr-reviews" && view !== "integrations" && view !== "supply-chain" && (
        <RecordsWorkspace key={view} view={view} />
      )}

      {!moduleInfo[view] && (
        <Panel>
          <EmptyState title="Module not found" description="Choose a module from the PFORGE navigation." />
          <Link href="/dashboard" className="mt-4 inline-flex text-sm text-neutral-300">Return to dashboard</Link>
        </Panel>
      )}

      <footer className="border-t border-white/[0.07] pt-5 text-xs text-slate-500">
        PFORGE SECURITY WORKSPACE | VERIFY AUTHORIZATION AND EVIDENCE BEFORE ACTING
      </footer>
    </main>
  );
}