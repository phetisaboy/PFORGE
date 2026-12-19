"use client";

import { useEffect, useMemo, useState } from "react";

type Engagement = {
  id: string;
  workspace_id: string;
  name: string;
  status: "Active" | "Paused" | "Completed";
  data: Record<string, unknown>;
  created_at: string;
  updated_at: string;
};

type Workspace = { id: string; name: string; role: string };
type NormalizedFinding = { id: string; engagement_id: string; title: string; description: string; severity: string; status: string; remediation: string; source_type: string };

function textValue(value: unknown, fallback = "Not provided") {
  return typeof value === "string" && value.trim() ? value.trim() : fallback;
}

function makeReport(record: Engagement, normalizedFindings: NormalizedFinding[]) {
  const data = record.data || {};
  const legacyFindings = Array.isArray(data.findings) ? data.findings : [];
  const findings = [...legacyFindings, ...normalizedFindings.filter((finding) => finding.engagement_id === record.id)];
  const stages = Array.isArray(data.completedStages) ? data.completedStages : [];
  const findingsText = findings.length
    ? findings.map((entry, index) => {
        const item = entry && typeof entry === "object" ? entry as Record<string, unknown> : {};
        return `${index + 1}. [${textValue(item.severity, "Unclassified")}] ${textValue(item.title, "Untitled finding")}\n\n${textValue(item.description)}`;
      }).join("\n\n")
    : "No findings have been recorded.";

  return [
    "# PFORGE Assessment Report",
    "",
    `**Engagement:** ${record.name}`,
    `**Status:** ${record.status}`,
    `**Created:** ${new Date(record.created_at).toLocaleString()}`,
    `**Last updated:** ${new Date(record.updated_at).toLocaleString()}`,
    "",
    "## Engagement overview",
    `- Organization: ${textValue(data.organization)}`,
    `- Type: ${textValue(data.engagementType)}`,
    `- Environment: ${textValue(data.environment)}`,
    `- Scope type: ${textValue(data.scopeType)}`,
    `- Authorization reference: ${textValue(data.authorizationReference)}`,
    "",
    "## Scope",
    textValue(data.scope),
    "",
    "## Targets recorded",
    textValue(data.targets),
    "",
    "## Exclusions",
    textValue(data.exclusions),
    "",
    "## Objectives",
    textValue(data.objectives),
    "",
    "## Workflow progress",
    `Stages marked complete: ${stages.length}`,
    "",
    "## Evidence notes",
    textValue(data.evidenceNotes),
    "",
    "## Findings",
    findingsText,
    "",
    "## AI planning notes",
    textValue(data.plan),
    "",
    "## Limitations and validation",
    "- This report is generated from records supplied by the workspace user.",
    "- Authorization references are recorded as supplied and have not been independently verified.",
    "- Findings are not independently validated by this report generator.",
    "- PFORGE did not perform live scanning, probing, exploitation, or target interaction.",
    "- A qualified reviewer should verify evidence, severity, scope, and remediation before distribution.",
    "",
    "## Reporting requirements",
    textValue(data.reportingRequirements),
    "",
  ].join("\n");
}

export default function WorkspaceHistory({ mode }: { mode: "history" | "reports" }) {
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [workspaceId, setWorkspaceId] = useState("");
  const [records, setRecords] = useState<Engagement[]>([]);
  const [normalizedFindings, setNormalizedFindings] = useState<NormalizedFinding[]>([]);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("All statuses");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const response = await fetch("/api/workspaces", { cache: "no-store" });
        const payload = await response.json() as { error?: string; workspaces?: Workspace[] };
        if (!response.ok) throw new Error(payload.error || "Workspace list could not be loaded.");
        const available = Array.isArray(payload.workspaces) ? payload.workspaces : [];
        if (!available.length) throw new Error("No workspace is available for this account.");
        if (cancelled) return;
        setWorkspaces(available);
        const preferred = localStorage.getItem("pforge-active-workspace-v1");
        setWorkspaceId(available.find((item) => item.id === preferred)?.id || available[0].id);
      } catch (caught) {
        if (!cancelled) setError(caught instanceof Error ? caught.message : "Workspace access is unavailable.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!workspaceId) return;
    let cancelled = false;
    async function loadRecords() {
      setLoading(true);
      setError("");
      try {
        const response = await fetch(`/api/engagements?workspaceId=${encodeURIComponent(workspaceId)}`, { cache: "no-store" });
        const payload = await response.json() as { error?: string; engagements?: Engagement[] };
        if (!response.ok) throw new Error(payload.error || "Workspace history could not be loaded.");
        if (!cancelled) {
          setRecords(Array.isArray(payload.engagements) ? payload.engagements : []);
          localStorage.setItem("pforge-active-workspace-v1", workspaceId);
        }
      } catch (caught) {
        if (!cancelled) setError(caught instanceof Error ? caught.message : "Workspace history could not be loaded.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void loadRecords();
    return () => { cancelled = true; };
  }, [workspaceId]);

  useEffect(() => {
    if (!workspaceId) return;
    let cancelled = false;
    async function loadFindings() {
      try {
        const response = await fetch("/api/engagement-findings?workspaceId=" + encodeURIComponent(workspaceId), { cache: "no-store" });
        const payload = await response.json() as { error?: string; findings?: NormalizedFinding[] };
        if (!response.ok) throw new Error(payload.error || "Normalized findings could not be loaded.");
        if (!cancelled) setNormalizedFindings(Array.isArray(payload.findings) ? payload.findings : []);
      } catch {
        if (!cancelled) setNormalizedFindings([]);
      }
    }
    void loadFindings();
    return () => { cancelled = true; };
  }, [workspaceId]);

  const filtered = useMemo(() => records.filter((record) => {
    const searchable = `${record.name} ${record.status} ${textValue(record.data?.engagementType, "")}`.toLowerCase();
    return searchable.includes(query.toLowerCase()) && (status === "All statuses" || record.status === status);
  }), [records, query, status]);

  function downloadSarif(record: Engagement) {
    const legacyFindings = Array.isArray(record.data?.findings) ? record.data.findings : [];
    const findings = [...legacyFindings, ...normalizedFindings.filter((finding) => finding.engagement_id === record.id)];
    const severityLevel = (severity: unknown) => {
      const value = typeof severity === "string" ? severity.toLowerCase() : "";
      if (value === "critical" || value === "high") return "error";
      if (value === "medium") return "warning";
      return "note";
    };
    const ruleId = (title: unknown, index: number) => {
      const slug = typeof title === "string"
        ? title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60)
        : "";
      return slug || `pforge-finding-${index + 1}`;
    };
    const rules = new Map<string, { id: string; shortDescription: { text: string } }>();
    const results = findings.flatMap((entry, index) => {
      const item = entry && typeof entry === "object" ? entry as Record<string, unknown> : {};
      const title = textValue(item.title, "Untitled finding");
      const id = ruleId(title, index);
      if (!rules.has(id)) rules.set(id, { id, shortDescription: { text: title } });
      return [{
        ruleId: id,
        level: severityLevel(item.severity),
        message: { text: textValue(item.description, title) },
        properties: {
          severity: textValue(item.severity, "Unclassified"),
          evidence: textValue(item.evidence, ""),
          recommendation: textValue(item.recommendation, ""),
          provenance: "User-supplied PFORGE engagement record; not independently validated",
        },
      }];
    });
    const sarif = {
      $schema: "https://json.schemastore.org/sarif-2.1.0.json",
      version: "2.1.0",
      runs: [{
        tool: { driver: { name: "PFORGE", rules: Array.from(rules.values()) } },
        results,
        properties: {
          engagement: record.name,
          status: record.status,
          generatedAt: new Date().toISOString(),
          validationNotice: "Findings are user-supplied records and have not been independently verified by PFORGE.",
        },
      }],
    };
    const blob = new Blob([JSON.stringify(sarif, null, 2)], { type: "application/sarif+json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    const safeName = record.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "assessment";
    anchor.href = url;
    anchor.download = `pforge-${safeName}.sarif`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
    setNotice("SARIF export downloaded. Findings retain their user-supplied, unverified provenance.");
  }

  function printReport(record: Engagement) {
    const popup = window.open("", "_blank");
    if (!popup) {
      setError("The report window was blocked. Allow pop-ups for this site and try again.");
      return;
    }
    const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (character) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[character] || character);
    const report = escapeHtml(makeReport(record, normalizedFindings));
    popup.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>PFORGE Report - ${escapeHtml(record.name)}</title><style>body{font:14px/1.65 system-ui,sans-serif;color:#111;margin:36px}pre{white-space:pre-wrap;overflow-wrap:anywhere;font:inherit}@media print{body{margin:18mm}}</style></head><body><pre>${report}</pre><script>window.addEventListener("load",()=>window.print())<\/script></body></html>`);
    popup.document.close();
    setNotice("Printable report opened. Use the browser print dialog to save it as PDF.");
  }

  function download(record: Engagement) {
    const blob = new Blob([makeReport(record, normalizedFindings)], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    const slug = record.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "assessment";
    anchor.href = url;
    anchor.download = `pforge-${slug}-report.md`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
    setNotice(`Report exported for ${record.name}. Review it before sharing.`);
  }

  return (
    <main className="mx-auto max-w-6xl space-y-6">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-neutral-400">PFORGE / WORKSPACE</p>
        <h1 className="mt-2 text-3xl font-bold text-white">{mode === "history" ? "Past Runs" : "Reports"}</h1>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-400">
          {mode === "history"
            ? "Review saved assessment engagements and their latest workspace status."
            : "Export a Markdown report from engagement records, supplied evidence and recorded findings."}
        </p>
      </header>

      <section className="rounded-2xl border border-white/10 bg-[#10182A] p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-semibold text-white">Workspace records</h2>
            <p className="mt-1 text-xs text-slate-400">{records.length} saved engagement{records.length === 1 ? "" : "s"}</p>
          </div>
          {workspaces.length > 1 && (
            <select aria-label="Select workspace" value={workspaceId} onChange={(event) => setWorkspaceId(event.target.value)} className="min-h-10 rounded-lg border border-white/10 bg-slate-950 px-3 text-sm text-slate-200">
              {workspaces.map((workspace) => <option key={workspace.id} value={workspace.id}>{workspace.name}</option>)}
            </select>
          )}
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_180px]">
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search engagements..." className="min-h-10 rounded-lg border border-white/10 bg-slate-950 px-3 text-sm text-white outline-none focus:border-neutral-400" />
          <select value={status} onChange={(event) => setStatus(event.target.value)} className="min-h-10 rounded-lg border border-white/10 bg-slate-950 px-3 text-sm text-slate-200">
            <option>All statuses</option><option>Active</option><option>Paused</option><option>Completed</option>
          </select>
        </div>
        {error && <p role="alert" className="mt-4 rounded-lg border border-rose-500/20 bg-rose-500/5 p-3 text-sm text-rose-300">{error}</p>}
        {notice && <p role="status" className="mt-4 text-sm text-emerald-300">{notice}</p>}
        {loading ? <p className="py-12 text-center text-sm text-slate-400">Loading workspace records...</p> :
          filtered.length === 0 ? <p className="py-12 text-center text-sm text-slate-400">No matching engagement records.</p> : (
            <div className="mt-4 divide-y divide-white/[0.07]">
              {filtered.map((record) => (
                <article key={record.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <h3 className="truncate font-medium text-white">{record.name}</h3>
                    <p className="mt-1 text-xs text-slate-400">{textValue(record.data?.engagementType, "Assessment")} · Updated {new Date(record.updated_at).toLocaleString()}</p>
                    <p className="mt-1 text-xs text-slate-500">{Array.isArray(record.data?.findings) ? record.data.findings.length : 0} recorded finding(s)</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="rounded-full border border-white/10 px-3 py-1 text-xs text-slate-300">{record.status}</span>
                    {mode === "reports" && (
                      <div className="flex flex-wrap gap-2">
                        <button type="button" onClick={() => download(record)} className="min-h-9 rounded-lg bg-neutral-300 px-3 py-2 text-xs font-semibold text-slate-950 hover:bg-white">Export Markdown</button>
                        <button type="button" onClick={() => printReport(record)} className="min-h-9 rounded-lg border border-white/10 px-3 py-2 text-xs text-slate-200 hover:bg-white/5">Print / PDF</button>
                        <button type="button" onClick={() => downloadSarif(record)} className="min-h-9 rounded-lg border border-white/10 px-3 py-2 text-xs text-slate-200 hover:bg-white/5">Export SARIF</button>
                      </div>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
      </section>
      <p className="text-xs leading-5 text-slate-500">Reports are generated from saved workspace data. They do not represent independently verified findings or completed live security testing.</p>
    </main>
  );
}
