"use client";

import { createClient } from "@/lib/supabase/client";
import { useCallback, useEffect, useState, type FormEvent } from "react";

type Finding = { id: string; title: string; description: string; severity: string; status: string; source_type: string; affected_asset: string; remediation: string; created_at: string };
type Evidence = { id: string; title: string; description: string; evidence_type: string; finding_id: string | null; source_label: string; source_url: string; storage_path: string; sha256: string | null; created_at: string };

const inputClass = "w-full rounded-xl border border-white/10 bg-[#080f20] px-3 py-3 text-sm text-slate-100 outline-none focus:border-neutral-400/60";
const labelClass = "block space-y-2 text-xs text-slate-400";

export default function SecurityRecordsPanel({ workspaceId, engagementId, mode, canEdit = true }: { workspaceId: string; engagementId: string; mode: "findings" | "evidence"; canEdit?: boolean }) {
  const [findings, setFindings] = useState<Finding[]>([]);
  const [evidence, setEvidence] = useState<Evidence[]>([]);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [severity, setSeverity] = useState("medium");
  const [category, setCategory] = useState("");
  const [affectedAsset, setAffectedAsset] = useState("");
  const [remediation, setRemediation] = useState("");
  const [evidenceType, setEvidenceType] = useState("note");
  const [sourceLabel, setSourceLabel] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [findingId, setFindingId] = useState("");
  const [sha256, setSha256] = useState("");
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const query = "workspaceId=" + encodeURIComponent(workspaceId) + "&engagementId=" + encodeURIComponent(engagementId);
      const responses = await Promise.all([
        fetch("/api/engagement-findings?" + query, { cache: "no-store" }),
        fetch("/api/engagement-evidence?" + query, { cache: "no-store" }),
      ]);
      const results = await Promise.all(responses.map((response) => response.json()));
      if (!responses[0].ok) throw new Error(results[0].error || "Findings could not be loaded.");
      if (!responses[1].ok) throw new Error(results[1].error || "Evidence could not be loaded.");
      setFindings(Array.isArray(results[0].findings) ? results[0].findings : []);
      setEvidence(Array.isArray(results[1].evidence) ? results[1].evidence : []);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Security records could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, [workspaceId, engagementId]);

  /* eslint-disable react-hooks/set-state-in-effect -- Load persisted workspace records when the selected engagement changes. */
  useEffect(() => { void load(); }, [load]);
  /* eslint-enable react-hooks/set-state-in-effect */

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!title.trim()) { setError("Enter a record title."); return; }
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const endpoint = mode === "findings" ? "/api/engagement-findings" : "/api/engagement-evidence";
      let objectPath = "";
      let digest = sha256 || null;
      let selectedEvidenceType = evidenceType;
      const supabase = mode === "evidence" && uploadFile ? createClient() : null;

      if (mode === "evidence" && uploadFile) {
        const allowedTypes = ["application/pdf", "image/png", "image/jpeg", "image/webp", "text/plain", "text/csv", "application/json"];
        if (!allowedTypes.includes(uploadFile.type)) throw new Error("Choose a PDF, PNG, JPEG, WebP, TXT, CSV or JSON file.");
        if (uploadFile.size > 10 * 1024 * 1024) throw new Error("Evidence files must be 10 MB or smaller.");
        const hashBuffer = await crypto.subtle.digest("SHA-256", await uploadFile.arrayBuffer());
        digest = Array.from(new Uint8Array(hashBuffer)).map((byte) => byte.toString(16).padStart(2, "0")).join("");
        const safeName = uploadFile.name.replace(/[^a-zA-Z0-9._-]/g, "_").replace(/\.{2,}/g, "_").slice(0, 120) || "evidence";
        objectPath = workspaceId + "/" + engagementId + "/" + crypto.randomUUID() + "-" + safeName;
        const upload = await supabase!.storage.from("pforge-engagement-evidence").upload(objectPath, uploadFile, {
          contentType: uploadFile.type,
          cacheControl: "3600",
          upsert: false,
        });
        if (upload.error) throw new Error("Evidence upload failed: " + upload.error.message);
        selectedEvidenceType = uploadFile.type.startsWith("image/") ? "screenshot" : "file_reference";
      }

      const payload = mode === "findings"
        ? { workspaceId, engagementId, title, description, severity, category, affectedAsset, remediation, sourceType: "user_supplied" }
        : { workspaceId, engagementId, title, description, evidenceType: selectedEvidenceType, sourceLabel, sourceUrl, storagePath: objectPath, findingId: findingId || null, sha256: digest };
      const response = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const result = await response.json();
      if (!response.ok) {
        if (objectPath && supabase) await supabase.storage.from("pforge-engagement-evidence").remove([objectPath]);
        throw new Error(result.error || "Record could not be saved.");
      }
      setTitle(""); setDescription(""); setNotice(mode === "findings" ? "Finding saved as user-supplied; it has not been independently validated." : objectPath ? "Evidence file uploaded privately, hashed and linked to its metadata record." : "Evidence metadata saved without a file.");
      if (mode === "evidence") { setSourceLabel(""); setSourceUrl(""); setSha256(""); setFindingId(""); setUploadFile(null); }
      else { setCategory(""); setAffectedAsset(""); setRemediation(""); }
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Record could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  async function openEvidenceFile(item: Evidence) {
    if (!item.storage_path) return;
    try {
      const supabase = createClient();
      const result = await supabase.storage.from("pforge-engagement-evidence").createSignedUrl(item.storage_path, 60);
      if (result.error || !result.data?.signedUrl) throw new Error(result.error?.message || "A download link could not be created.");
      window.location.assign(result.data.signedUrl);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Evidence file could not be opened.");
    }
  }

  async function updateStatus(item: Finding, status: string) {
    setSaving(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/engagement-findings", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: item.id, workspaceId, status }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Finding status could not be updated.");
      setNotice("Finding status updated.");
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Finding status could not be updated.");
    } finally { setSaving(false); }
  }

  return (
    <section className="space-y-4 rounded-2xl border border-white/10 bg-slate-950/55 p-4 shadow-lg shadow-black/10">
      <div>
        <h3 className="font-semibold text-white">{mode === "findings" ? "Normalized findings register" : "Evidence register"}</h3>
        <p className="mt-1 text-xs leading-5 text-slate-400">{mode === "findings" ? "Workspace-scoped findings with provenance, status, severity and remediation. Records are not automatically validated." : "Workspace-scoped evidence metadata and references. Private evidence metadata and file uploads are workspace-scoped; uploaded files are stored in the private evidence bucket."}</p>
      </div>
      {canEdit ? (
      <form onSubmit={submit} className="grid gap-3 rounded-xl border border-white/10 bg-slate-900/50 p-4 md:grid-cols-2">
        <label className={labelClass}>{mode === "findings" ? "Finding title" : "Evidence title"}
          <input className={inputClass} value={title} onChange={(event) => setTitle(event.target.value)} maxLength={180} />
        </label>
        {mode === "findings" ? <>
          <label className={labelClass}>Severity
            <select className={inputClass} value={severity} onChange={(event) => setSeverity(event.target.value)}><option value="informational">Informational</option><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option><option value="critical">Critical</option></select>
          </label>
          <label className={labelClass}>Category<input className={inputClass} value={category} onChange={(event) => setCategory(event.target.value)} maxLength={120} /></label>
          <label className={labelClass}>Affected asset<input className={inputClass} value={affectedAsset} onChange={(event) => setAffectedAsset(event.target.value)} maxLength={500} /></label>
          <label className={labelClass + " md:col-span-2"}>Remediation notes<textarea className={inputClass} rows={2} value={remediation} onChange={(event) => setRemediation(event.target.value)} maxLength={12000} /></label>
        </> : <>
          <label className={labelClass}>Evidence type
            <select className={inputClass} value={evidenceType} onChange={(event) => setEvidenceType(event.target.value)}><option value="note">Note</option><option value="url">URL reference</option><option value="file_reference">File reference</option><option value="screenshot">Screenshot reference</option><option value="log">Log</option><option value="request_response">Request/response reference</option><option value="other">Other</option></select>
          </label>
          <label className={labelClass}>Link to finding
            <select className={inputClass} value={findingId} onChange={(event) => setFindingId(event.target.value)}><option value="">Not linked</option>{findings.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select>
          </label>
          <label className={labelClass}>Source label<input className={inputClass} value={sourceLabel} onChange={(event) => setSourceLabel(event.target.value)} maxLength={240} /></label>
          <label className={labelClass}>Source URL<input className={inputClass} type="url" value={sourceUrl} onChange={(event) => setSourceUrl(event.target.value)} maxLength={2048} placeholder="https://..." /></label>
          <label className={labelClass}>SHA-256 digest<input className={inputClass} value={sha256} onChange={(event) => setSha256(event.target.value)} maxLength={64} /></label>
          <label className={labelClass + " md:col-span-2"}>Attach evidence file (10 MB maximum)
            <input className={inputClass} type="file" accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,.csv,.json" onChange={(event) => setUploadFile(event.target.files?.[0] || null)} />
            <span className="text-[10px] text-slate-500">Private workspace storage. Do not upload passwords, API keys, personal records or unrelated sensitive data.</span>
          </label>
        </>}
        <label className={labelClass + " md:col-span-2"}>{mode === "findings" ? "Description" : "Evidence description"}
          <textarea className={inputClass} rows={3} value={description} onChange={(event) => setDescription(event.target.value)} maxLength={12000} />
        </label>
        <div className="md:col-span-2"><button disabled={saving} className="rounded-xl bg-neutral-300 px-4 py-2.5 text-sm font-semibold text-slate-950 disabled:opacity-50">{saving ? "Saving..." : mode === "findings" ? "Save finding" : "Save evidence metadata"}</button></div>
      </form>
      ) : <p className="rounded-xl border border-white/10 bg-slate-900/40 p-4 text-xs text-slate-400">View-only access: you can review these records but cannot add or change them.</p>}

      {error && <p role="alert" className="rounded-lg border border-rose-400/20 bg-rose-400/5 p-3 text-xs text-rose-200">{error}</p>}
      {notice && <p role="status" className="rounded-lg border border-emerald-400/20 bg-emerald-400/5 p-3 text-xs text-emerald-200">{notice}</p>}
      {loading ? <p className="text-sm text-slate-500">Loading records...</p> : mode === "findings" ? (
        <div className="space-y-3">{findings.length === 0 ? <p className="rounded-xl border border-dashed border-white/10 p-5 text-center text-sm text-slate-500">No normalized findings yet.</p> : findings.map((item) => (
          <article key={item.id} className="rounded-xl border border-white/10 bg-slate-900/50 p-4">
            <div className="flex flex-wrap items-start justify-between gap-2"><h4 className="text-sm font-semibold text-white">{item.title}</h4><span className="rounded-full bg-white/5 px-2.5 py-1 text-[10px] text-slate-300">{item.severity}</span></div>
            <p className="mt-2 whitespace-pre-wrap text-xs leading-5 text-slate-400">{item.description || "No description supplied."}</p>
            <p className="mt-2 text-[11px] text-slate-500">Status: {item.status.replaceAll("_", " ")} · Source: {item.source_type.replaceAll("_", " ")} · Asset: {item.affected_asset || "Not specified"}</p>
            {item.remediation && <p className="mt-2 text-xs text-slate-400">Remediation: {item.remediation}</p>}
            <label className="mt-3 block text-xs text-slate-500">Review status
              <select disabled={!canEdit || saving} className={inputClass + " mt-1"} value={item.status} onChange={(event) => void updateStatus(item, event.target.value)}>{["draft", "needs_review", "confirmed", "accepted_risk", "false_positive", "resolved", "reopened"].map((status) => <option key={status} value={status}>{status.replaceAll("_", " ")}</option>)}</select>
            </label>
            <p className="mt-2 text-[10px] text-slate-600">Created {new Date(item.created_at).toLocaleString()} · Not independently validated</p>
          </article>
        ))}</div>
      ) : (
        <div className="space-y-3">{evidence.length === 0 ? <p className="rounded-xl border border-dashed border-white/10 p-5 text-center text-sm text-slate-500">No evidence metadata yet.</p> : evidence.map((item) => (
          <article key={item.id} className="rounded-xl border border-white/10 bg-slate-900/50 p-4">
            <h4 className="text-sm font-semibold text-white">{item.title}</h4>
            <p className="mt-1 text-[11px] text-slate-500">{item.evidence_type.replaceAll("_", " ")} · {item.finding_id ? "Linked to finding" : "Unlinked"}</p>
            {item.description && <p className="mt-2 whitespace-pre-wrap text-xs text-slate-400">{item.description}</p>}
            {item.source_label && <p className="mt-2 text-xs text-slate-500">Source: {item.source_label}</p>}
            {item.source_url && <a className="mt-2 block break-all text-xs text-sky-300 underline" href={item.source_url} target="_blank" rel="noreferrer">{item.source_url}</a>}
            {item.sha256 && <p className="mt-2 break-all font-mono text-[10px] text-slate-500">SHA-256: {item.sha256}</p>}
            {item.storage_path && <button type="button" onClick={() => void openEvidenceFile(item)} className="mt-2 rounded-lg border border-white/10 px-3 py-2 text-xs text-sky-300 hover:bg-white/5">Open private evidence file</button>}
            <p className="mt-2 text-[10px] text-slate-600">Added {new Date(item.created_at).toLocaleString()} · {item.storage_path ? "Private file + metadata" : "Metadata only"}</p>
          </article>
        ))}</div>
      )}
    </section>
  );
}
