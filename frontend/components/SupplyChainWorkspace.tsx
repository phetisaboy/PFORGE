"use client";

import { useEffect, useMemo, useState, type ChangeEvent } from "react";

type ComponentRecord = {
  name: string;
  version: string;
  purl: string;
  license: string;
  supplier: string;
  scope: string;
  hashes: string;
};

type Workspace = { id: string; name: string; role: string };
type SavedImport = { id: string; title: string; detail: string; status: string; created_at: string };

const MAX_FILE_BYTES = 2 * 1024 * 1024;
const MAX_COMPONENTS = 5000;

function text(value: unknown, max = 240): string {
  return typeof value === "string" ? value.replace(/[\u0000-\u001f]/g, " ").trim().slice(0, max) : "";
}

function licenseNames(value: unknown): string {
  if (typeof value === "string") return text(value, 160);
  if (Array.isArray(value)) return value.map(licenseNames).filter(Boolean).join(", ").slice(0, 240);
  if (!value || typeof value !== "object") return "";
  const item = value as Record<string, unknown>;
  return text(item.name || item.license || item.expression || item.id, 160);
}

function parseCycloneDx(data: Record<string, unknown>): ComponentRecord[] {
  const raw = Array.isArray(data.components) ? data.components : [];
  return raw.slice(0, MAX_COMPONENTS).flatMap((value) => {
    if (!value || typeof value !== "object" || Array.isArray(value)) return [];
    const item = value as Record<string, unknown>;
    const hashes = Array.isArray(item.hashes) ? item.hashes.map((entry) => {
      if (!entry || typeof entry !== "object") return "";
      const hash = entry as Record<string, unknown>;
      return [text(hash.alg, 20), text(hash.content, 96)].filter(Boolean).join(":");
    }).filter(Boolean).join(", ") : "";
    return [{
      name: text(item.name, 240) || "(unnamed component)",
      version: text(item.version, 120),
      purl: text(item.purl, 500),
      license: licenseNames(item.licenses),
      supplier: text((item.supplier as Record<string, unknown> | undefined)?.name, 180),
      scope: text(item.scope, 60),
      hashes: hashes.slice(0, 400),
    }];
  });
}

function parseSpdx(data: Record<string, unknown>): ComponentRecord[] {
  const raw = Array.isArray(data.packages) ? data.packages : [];
  return raw.slice(0, MAX_COMPONENTS).flatMap((value) => {
    if (!value || typeof value !== "object" || Array.isArray(value)) return [];
    const item = value as Record<string, unknown>;
    const checksums = Array.isArray(item.checksums) ? item.checksums.map((entry) => {
      if (!entry || typeof entry !== "object") return "";
      const hash = entry as Record<string, unknown>;
      return [text(hash.algorithm, 20), text(hash.checksumValue, 96)].filter(Boolean).join(":");
    }).filter(Boolean).join(", ") : "";
    return [{
      name: text(item.name, 240) || "(unnamed package)",
      version: text(item.versionInfo, 120),
      purl: text(item.externalRefs && Array.isArray(item.externalRefs)
        ? (item.externalRefs as Record<string, unknown>[]).find((ref) => text(ref.referenceType).toLowerCase().includes("purl"))?.referenceLocator
        : "", 500),
      license: text(item.licenseConcluded || item.licenseDeclared, 240),
      supplier: text(item.supplier || item.originator, 180),
      scope: text(item.primaryPackagePurpose, 60),
      hashes: checksums.slice(0, 400),
    }];
  });
}

function csvCell(value: string): string {
  // Prevent spreadsheet formula execution when imported SBOM fields are exported.
  const safe = /^[\s]*[=+\-@]/.test(value) ? "'" + value : value;
  return '"' + safe.replace(/"/g, '""') + '"';
}

export default function SupplyChainWorkspace() {
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [workspaceId, setWorkspaceId] = useState("");
  const [role, setRole] = useState("viewer");
  const [components, setComponents] = useState<ComponentRecord[]>([]);
  const [fileName, setFileName] = useState("");
  const [format, setFormat] = useState("");
  const [search, setSearch] = useState("");
  const [imports, setImports] = useState<SavedImport[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function loadWorkspace(selectedId?: string) {
    const response = await fetch("/api/workspaces", { cache: "no-store" });
    const payload = await response.json() as { error?: string; workspaces?: Workspace[] };
    if (!response.ok) throw new Error(payload.error || "Workspace access is unavailable.");
    const available = Array.isArray(payload.workspaces) ? payload.workspaces : [];
    if (!available.length) throw new Error("No workspace is available for this account.");
    const preferred = selectedId || localStorage.getItem("pforge-active-workspace-v1");
    const selected = available.find((item) => item.id === preferred) || available[0];
    setWorkspaces(available);
    setWorkspaceId(selected.id);
    setRole(selected.role);
    localStorage.setItem("pforge-active-workspace-v1", selected.id);
    const recordsResponse = await fetch(`/api/module-records?workspaceId=${encodeURIComponent(selected.id)}&moduleKey=supply-chain`, { cache: "no-store" });
    const recordsPayload = await recordsResponse.json() as { error?: string; records?: SavedImport[] };
    if (!recordsResponse.ok) throw new Error(recordsPayload.error || "Supply-chain history could not be loaded.");
    setImports(Array.isArray(recordsPayload.records) ? recordsPayload.records : []);
  }

  useEffect(() => {
    let cancelled = false;
    async function initialize() {
      try {
        const response = await fetch("/api/workspaces", { cache: "no-store" });
        const payload = await response.json() as { error?: string; workspaces?: Workspace[] };
        if (!response.ok) throw new Error(payload.error || "Workspace access is unavailable.");
        const available = Array.isArray(payload.workspaces) ? payload.workspaces : [];
        if (!available.length) throw new Error("No workspace is available for this account.");
        const preferred = localStorage.getItem("pforge-active-workspace-v1");
        const selected = available.find((item) => item.id === preferred) || available[0];
        const recordsResponse = await fetch(`/api/module-records?workspaceId=${encodeURIComponent(selected.id)}&moduleKey=supply-chain`, { cache: "no-store" });
        const recordsPayload = await recordsResponse.json() as { error?: string; records?: SavedImport[] };
        if (!recordsResponse.ok) throw new Error(recordsPayload.error || "Supply-chain history could not be loaded.");
        if (cancelled) return;
        setWorkspaces(available);
        setWorkspaceId(selected.id);
        setRole(selected.role);
        setImports(Array.isArray(recordsPayload.records) ? recordsPayload.records : []);
        localStorage.setItem("pforge-active-workspace-v1", selected.id);
      } catch (cause) {
        if (!cancelled) setError(cause instanceof Error ? cause.message : "Workspace could not be loaded.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void initialize();
    return () => { cancelled = true; };
  }, []);

  async function importFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    setError("");
    setMessage("");
    if (!file) return;
    if (file.size > MAX_FILE_BYTES) {
      setError("SBOM file exceeds the 2 MiB limit.");
      return;
    }
    try {
      const parsed: unknown = JSON.parse(await file.text());
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("The file must contain a JSON object.");
      const data = parsed as Record<string, unknown>;
      let result: ComponentRecord[] = [];
      let detected = "";
      if (Array.isArray(data.components) && (data.bomFormat === "CycloneDX" || typeof data.specVersion === "string")) {
        result = parseCycloneDx(data);
        detected = "CycloneDX";
      } else if (Array.isArray(data.packages) && (typeof data.spdxVersion === "string" || typeof data.SPDXID === "string")) {
        result = parseSpdx(data);
        detected = "SPDX";
      } else {
        throw new Error("Unsupported SBOM. Import CycloneDX JSON or SPDX JSON.");
      }
      if (!result.length) throw new Error("No component/package entries were found in this SBOM.");
      setComponents(result);
      setFileName(file.name.slice(0, 180));
      setFormat(detected);
      setMessage(`Imported ${result.length}${result.length === MAX_COMPONENTS ? "+" : ""} component entries for local review. The source file stays in this browser.`);
    } catch (cause) {
      setComponents([]);
      setFileName("");
      setFormat("");
      setError(cause instanceof Error ? cause.message : "SBOM could not be parsed.");
    }
  }

  const filtered = useMemo(() => components.filter((item) =>
    [item.name, item.version, item.purl, item.license, item.supplier].join(" ").toLowerCase().includes(search.toLowerCase())
  ), [components, search]);

  function exportCsv() {
    const rows = [
      ["Name", "Version", "Package URL", "License", "Supplier", "Scope", "Hashes"],
      ...filtered.map((item) => [item.name, item.version, item.purl, item.license, item.supplier, item.scope, item.hashes]),
    ];
    const csv = rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "pforge-sbom-components.csv";
    anchor.click();
    URL.revokeObjectURL(url);
  }

  async function saveImport() {
    if (!workspaceId || !fileName || !components.length || role === "viewer" || saving) return;
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const summary = [
        `Format: ${format}`,
        `Components parsed: ${components.length}`,
        `Source filename: ${fileName}`,
        "Import mode: local JSON parsing; source file not uploaded.",
        "Advisory matching: not performed.",
      ].join("\n");
      const response = await fetch("/api/module-records", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workspaceId,
          moduleKey: "supply-chain",
          title: fileName.slice(0, 180),
          detail: summary,
          status: "Imported",
        }),
      });
      const payload = await response.json() as { error?: string; record?: SavedImport };
      if (!response.ok || !payload.record) throw new Error(payload.error || "Import history could not be saved.");
      setImports((current) => [payload.record!, ...current]);
      setMessage("Import summary saved to the selected cloud workspace. The SBOM file itself was not uploaded.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Import summary could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  const licenses = useMemo(() => new Set(components.map((item) => item.license).filter(Boolean)).size, [components]);

  return (
    <div className="space-y-5">
      <section className="rounded-xl border border-white/[0.08] bg-slate-950/30 p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-semibold text-white">SBOM inventory</h2>
            <p className="mt-1 max-w-3xl text-sm leading-6 text-slate-400">Import CycloneDX or SPDX JSON files to inspect declared software components, versions, package URLs and license metadata. Parsing happens locally in your browser.</p>
          </div>
          {workspaces.length > 1 && <select aria-label="Select workspace" value={workspaceId} onChange={(event) => {
            setLoading(true); setComponents([]); setFileName(""); setFormat(""); setError(""); setMessage("");
            void loadWorkspace(event.target.value).catch((cause) => setError(cause instanceof Error ? cause.message : "Workspace could not be changed.")).finally(() => setLoading(false));
          }} className="rounded-lg border border-white/10 bg-slate-950 px-3 py-2 text-xs text-slate-300">{workspaces.map((workspace) => <option key={workspace.id} value={workspace.id}>{workspace.name}</option>)}</select>}
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <label className="inline-flex cursor-pointer items-center rounded-lg bg-neutral-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-neutral-500">
            Import SBOM JSON
            <input type="file" accept=".json,application/json" onChange={(event) => void importFile(event)} className="sr-only" />
          </label>
          <span className="text-xs text-slate-500">Maximum 2 MiB · up to 5,000 entries · no source upload</span>
          {components.length > 0 && <button type="button" onClick={exportCsv} className="rounded-lg border border-white/10 px-4 py-2.5 text-xs text-slate-300 hover:bg-white/5">Export filtered CSV</button>}
          {components.length > 0 && <button type="button" onClick={() => void saveImport()} disabled={saving || loading || role === "viewer"} className="rounded-lg border border-white/10 px-4 py-2.5 text-xs text-slate-300 disabled:opacity-50">{saving ? "Saving..." : "Save import summary"}</button>}
        </div>
        {loading && <p role="status" className="mt-3 text-xs text-slate-500">Loading workspace...</p>}
        {error && <p role="alert" className="mt-3 text-xs text-rose-300">{error}</p>}
        {message && <p role="status" className="mt-3 text-xs text-slate-300">{message}</p>}
        {role === "viewer" && !loading && <p className="mt-2 text-xs text-amber-300">View-only role: you can inspect and export SBOM data, but cannot save import history.</p>}
      </section>

      {components.length > 0 && <>
        <div className="grid gap-3 sm:grid-cols-3">
          {[[ "Components", components.length ], [ "Distinct licenses", licenses ], [ "Visible after filter", filtered.length ]].map(([label, value]) => <section key={label} className="rounded-xl border border-white/[0.08] bg-slate-950/30 p-4"><p className="text-xs text-slate-500">{label}</p><p className="mt-2 text-2xl font-semibold text-white">{value}</p></section>)}
        </div>
        <section className="overflow-hidden rounded-xl border border-white/[0.08] bg-slate-950/30">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] p-4">
            <div><h3 className="font-semibold text-white">Component list</h3><p className="mt-1 text-xs text-slate-500">{format} · {fileName}</p></div>
            <input aria-label="Search components" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search name, version, PURL, license..." className="min-h-10 w-full max-w-md rounded-lg border border-white/10 bg-slate-950 px-3 text-xs text-white" />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-xs">
              <thead className="bg-white/[0.025] text-[10px] uppercase tracking-wider text-slate-500"><tr><th className="px-4 py-3">Component</th><th className="px-4 py-3">Version</th><th className="px-4 py-3">License</th><th className="px-4 py-3">Supplier</th><th className="px-4 py-3">Package URL</th></tr></thead>
              <tbody className="divide-y divide-white/[0.06]">{filtered.map((item, index) => <tr key={item.purl + item.name + item.version + index}><td className="px-4 py-3 font-medium text-slate-200">{item.name}</td><td className="px-4 py-3 text-slate-400">{item.version || "Not declared"}</td><td className="px-4 py-3 text-slate-400">{item.license || "Not declared"}</td><td className="px-4 py-3 text-slate-400">{item.supplier || "Not declared"}</td><td className="max-w-xs truncate px-4 py-3 font-mono text-[10px] text-slate-500">{item.purl || "Not declared"}</td></tr>)}</tbody>
            </table>
          </div>
          {filtered.length === 0 && <p className="p-8 text-center text-xs text-slate-500">No components match this search.</p>}
        </section>
      </>}

      <section className="rounded-xl border border-white/[0.08] bg-slate-950/30 p-5">
        <div className="flex items-center justify-between gap-3"><div><h3 className="font-semibold text-white">Import history</h3><p className="mt-1 text-xs text-slate-500">Workspace-scoped summaries. Original SBOM files are not stored.</p></div><span className="text-xs text-slate-500">{imports.length} records</span></div>
        {imports.length === 0 ? <p className="py-7 text-center text-xs text-slate-500">No saved imports in this workspace.</p> : <div className="mt-3 divide-y divide-white/[0.06]">{imports.map((item) => <article key={item.id} className="py-3"><div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-medium text-slate-200">{item.title}</p><span className="rounded-full border border-white/10 px-2 py-1 text-[10px] text-slate-400">{item.status}</span></div><p className="mt-1 whitespace-pre-wrap text-xs leading-5 text-slate-500">{item.detail}</p><p className="mt-1 text-[10px] text-slate-600">{new Date(item.created_at).toLocaleString()}</p></article>)}</div>}
      </section>
      <p className="text-[10px] leading-5 text-slate-600">An SBOM is an inventory, not proof that a component is safe or vulnerable. PFORGE does not currently correlate this inventory with live vulnerability advisories or claim vulnerability status.</p>
    </div>
  );
}
