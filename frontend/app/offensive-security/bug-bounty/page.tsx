"use client";

import React, { useEffect, useMemo, useState } from "react";

type Programme = {
  id: string; name: string; platform: string; url: string; scope: string;
  exclusions: string; rules: string; reward: string; status: string;
  notes: string; updatedAt: string; verifiedAt?: string;
};
type Evidence = { id: string; name: string; type: string; size: number; dataUrl: string; addedAt: string };
type Finding = {
  id: string; programmeId: string; title: string; severity: string; asset: string;
  status: string; impact: string; evidence: string; createdAt: string;
  evidenceFiles?: Evidence[]; report?: string;
};
type ChatMessage = { role: "user" | "assistant"; content: string };

const STORAGE_KEY = "probeforge-bug-bounty";
const FINDINGS_KEY = "probeforge-bug-bounty-findings";
const CHECKLIST_KEY = "probeforge-bug-bounty-checklists";
const platforms = ["HackerOne", "Bugcrowd", "Intigriti", "YesWeHack", "Other"];
const directories = [
  { name: "HackerOne", url: "https://hackerone.com/directory/programs", note: "Browse public programmes and read each programme brief." },
  { name: "Bugcrowd", url: "https://bugcrowd.com/programs", note: "Use public programme filters; private programmes require an invitation." },
  { name: "Intigriti", url: "https://www.intigriti.com/programs", note: "Browse published programmes and their current scope." },
  { name: "YesWeHack", url: "https://yeswehack.com/programs", note: "Browse public programmes and review their rules." },
];
const checklistItems = [
  "Read the complete official programme brief",
  "Confirm the programme is currently active",
  "Confirm the exact asset is explicitly in scope",
  "Review exclusions, prohibited tests and rate limits",
  "Confirm account, identity and participation requirements",
  "Record the date the scope was last checked",
  "Plan non-destructive, manual research only",
  "Stop if the observed behaviour affects an out-of-scope system",
];
const inputClass = "w-full rounded-lg border border-white/10 bg-[#0b1220] px-3 py-2.5 text-sm text-white outline-none focus:border-cyan-500";
const labelClass = "mb-1.5 block text-xs font-medium text-slate-400";
const panelClass = "rounded-xl border border-white/10 bg-[#0c1424] p-4";

function Field({ label, value, onChange, placeholder, multiline = false }: {
  label: string; value: string; onChange: (value: string) => void; placeholder?: string; multiline?: boolean;
}) {
  return <label className="block"><span className={labelClass}>{label}</span>
    {multiline
      ? <textarea className={`${inputClass} min-h-24 resize-y`} value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} />
      : <input className={inputClass} value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} />}
  </label>;
}

const blankProgramme: Programme = {
  id: "", name: "", platform: "HackerOne", url: "", scope: "", exclusions: "",
  rules: "", reward: "", status: "Watching", notes: "", updatedAt: "",
};

export default function BugBountyPage() {
  const [programmes, setProgrammes] = useState<Programme[]>([]);
  const [findings, setFindings] = useState<Finding[]>([]);
  const [checks, setChecks] = useState<Record<string, boolean[]>>({});
  const [ready, setReady] = useState(false);
  const [selectedId, setSelectedId] = useState("");
  const [form, setForm] = useState<Programme>(blankProgramme);
  const [showForm, setShowForm] = useState(false);
  const [search, setSearch] = useState("");
  const [discoverySearch, setDiscoverySearch] = useState("");
  const [tab, setTab] = useState<"dashboard"|"discover"|"programmes"|"workflow"|"findings"|"assistant">("dashboard");
  const [assistantTask, setAssistantTask] = useState("general");
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [findingForm, setFindingForm] = useState(false);
  const [newFinding, setNewFinding] = useState({ title:"", severity:"Needs assessment", asset:"", impact:"", evidence:"" });
  const [evidenceFiles, setEvidenceFiles] = useState<File[]>([]);
  const [reportFinding, setReportFinding] = useState<Finding|null>(null);

  useEffect(() => {
    try {
      const ps = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
      const fs = JSON.parse(localStorage.getItem(FINDINGS_KEY) || "[]");
      const cs = JSON.parse(localStorage.getItem(CHECKLIST_KEY) || "{}");
      if (Array.isArray(ps)) setProgrammes(ps.map((p:any) => ({...blankProgramme,...p,id:String(p.id || crypto.randomUUID())})));
      if (Array.isArray(fs)) setFindings(fs.map((f:any) => ({...f,evidenceFiles:Array.isArray(f.evidenceFiles)?f.evidenceFiles:[]})));
      if (cs && typeof cs === "object") setChecks(cs);
    } catch { setError("Some saved data could not be read. Export backups regularly."); }
    setReady(true);
  }, []);
  useEffect(() => { if (ready) localStorage.setItem(STORAGE_KEY, JSON.stringify(programmes)); }, [programmes, ready]);
  useEffect(() => { if (ready) localStorage.setItem(FINDINGS_KEY, JSON.stringify(findings)); }, [findings, ready]);
  useEffect(() => { if (ready) localStorage.setItem(CHECKLIST_KEY, JSON.stringify(checks)); }, [checks, ready]);

  const selected = programmes.find(p => p.id === selectedId) || null;
  const filtered = useMemo(() => programmes.filter(p => `${p.name} ${p.platform} ${p.status}`.toLowerCase().includes(search.toLowerCase())), [programmes, search]);
  const activeFindings = findings.filter(f => f.status !== "Submitted");
  const completedChecks = selected ? (checks[selected.id] || []).filter(Boolean).length : 0;

  function saveProgramme() {
    if (!form.name.trim()) return setError("Programme name is required.");
    if (form.url && !/^https?:\/\//i.test(form.url)) return setError("Programme URL must begin with https:// or http://");
    const saved = {...form,id:form.id || crypto.randomUUID(),updatedAt:new Date().toISOString()};
    setProgrammes(old => form.id ? old.map(p => p.id===form.id?saved:p) : [saved,...old]);
    setSelectedId(saved.id); setShowForm(false); setForm(blankProgramme); setError("");
  }
  function editProgramme(p:Programme) { setForm({...p}); setShowForm(true); setError(""); }
  function deleteProgramme(id:string) {
    if (!window.confirm("Delete this programme and its linked findings?")) return;
    setProgrammes(old=>old.filter(p=>p.id!==id)); setFindings(old=>old.filter(f=>f.programmeId!==id));
    setChecks(old=>{const next={...old};delete next[id];return next;});
    if(selectedId===id)setSelectedId("");
  }
  async function addFinding() {
    if(!selectedId)return setError("Select a programme first.");
    if(!newFinding.title.trim())return setError("Finding title is required.");
    const files:Evidence[]=[];
    for(const file of evidenceFiles){
      if(file.size>700*1024){setError(`${file.name} is larger than 700 KB. Compress it before attaching.`);return;}
      const dataUrl=await new Promise<string>((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(String(r.result));r.onerror=reject;r.readAsDataURL(file);});
      files.push({id:crypto.randomUUID(),name:file.name,type:file.type,size:file.size,dataUrl,addedAt:new Date().toISOString()});
    }
    const item:Finding={...newFinding,id:crypto.randomUUID(),programmeId:selectedId,status:"Draft",createdAt:new Date().toISOString(),evidenceFiles:files};
    try { const projected=JSON.stringify([...findings,item]); if(projected.length>4_000_000)throw new Error("Storage limit"); }
    catch { setError("Browser storage limit reached. Export your backup and use smaller evidence files."); return; }
    setFindings(old=>[item,...old]); setNewFinding({title:"",severity:"Needs assessment",asset:"",impact:"",evidence:""});
    setEvidenceFiles([]);setFindingForm(false);setError("");
  }
  async function askAssistant() {
    if(!question.trim()||loading)return;
    const userMessage:ChatMessage={role:"user",content:question.trim()};
    const next=[...messages,userMessage];setMessages(next);setQuestion("");setLoading(true);setError("");
    try{
      const response=await fetch("/api/bug-bounty-assistant",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({
        task:assistantTask,message:userMessage.content,
        programme:selected?{name:selected.name,platform:selected.platform,url:selected.url,scope:selected.scope,exclusions:selected.exclusions,rules:selected.rules,reward:selected.reward}:{},
        history:messages.slice(-6),
      })});
      const data=await response.json();if(!response.ok)throw new Error(data.error||"Assistant request failed.");
      setMessages(old=>[...old,{role:"assistant",content:data.answer}]);
    }catch(e){setError(e instanceof Error?e.message:"Could not reach assistant.");}
    finally{setLoading(false);}
  }
  function exportData(){
    const blob=new Blob([JSON.stringify({version:2,exportedAt:new Date().toISOString(),programmes,findings,checks},null,2)],{type:"application/json"});
    const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download="probeforge-bug-bounty-backup.json";a.click();URL.revokeObjectURL(url);
  }
  async function importData(file?:File){
    if(!file)return;
    try{const d=JSON.parse(await file.text());if(!Array.isArray(d.programmes)||!Array.isArray(d.findings))throw new Error();
      setProgrammes(d.programmes.map((p:any)=>({...blankProgramme,...p})));
      setFindings(d.findings);setChecks(d.checks&&typeof d.checks==="object"?d.checks:{});setError("Backup imported. Refresh the page if the dashboard does not update.");
    }catch{setError("Could not import this backup. No existing records were intentionally deleted.");}
  }
  function updateFinding(id:string, patch:Partial<Finding>){setFindings(old=>old.map(f=>f.id===id?{...f,...patch}:f));}
  function makeReport(f:Finding){
    const p=programmes.find(x=>x.id===f.programmeId);
    return `# ${f.title}\n\n**Programme:** ${p?.name||"Not recorded"}\n**Platform:** ${p?.platform||"Not recorded"}\n**Status:** Draft — not submitted\n**Severity:** ${f.severity}\n\n## Summary\n[Describe the confirmed behaviour. Do not claim a vulnerability without evidence.]\n\n## Affected in-scope asset\n${f.asset||"[NEEDS EVIDENCE]"}\n\n## Preconditions\n[NEEDS EVIDENCE]\n\n## Safe reproduction summary\n[Document only actions permitted by the programme rules. Do not include activity outside scope.]\n\n## Impact\n${f.impact||"[NEEDS EVIDENCE]"}\n\n## Evidence\n${f.evidence||"[NEEDS EVIDENCE]"}\n\n## Attachments\n${(f.evidenceFiles||[]).map(x=>`- ${x.name}`).join("\n")||"[No files attached]"}\n\n## Remediation\n[Provide a practical defensive recommendation after the issue is confirmed.]\n\n## Scope verification\nRe-check the current official programme brief before submission.\n`;
  }
  function downloadReport(f:Finding){
    const text=makeReport(f);const blob=new Blob([text],{type:"text/markdown"});const url=URL.createObjectURL(blob);
    const a=document.createElement("a");a.href=url;a.download=`probeforge-report-${f.title.toLowerCase().replace(/[^a-z0-9]+/g,"-").slice(0,45)||"draft"}.md`;a.click();URL.revokeObjectURL(url);
  }
  function downloadEvidence(file:Evidence){
    const a=document.createElement("a");a.href=file.dataUrl;a.download=file.name;a.click();
  }
  const tabs=[["dashboard","Dashboard"],["discover","Discover programmes"],["programmes","My programmes"],["workflow","Research workflow"],["findings","Findings & reports"],["assistant","AI assistant"]] as const;

  return <main className="min-h-screen space-y-5 bg-[#080d19] p-4 text-slate-100 md:p-6">
    <header className="flex flex-wrap items-start justify-between gap-4">
      <div><div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-cyan-400"><span className="h-2 w-2 rounded-full bg-cyan-400"/> Offensive Security / Bug Bounty</div>
        <h1 className="text-2xl font-bold tracking-tight md:text-3xl">Bug Bounty Research</h1>
        <p className="mt-2 max-w-2xl text-sm text-slate-400">Discover programmes, verify scope, organise authorised research, manage evidence and prepare reports.</p></div>
      <div className="flex flex-wrap gap-2">
        <button onClick={exportData} className="rounded-lg border border-white/10 px-3 py-2 text-xs hover:bg-white/5">Export backup</button>
        <label className="cursor-pointer rounded-lg border border-white/10 px-3 py-2 text-xs hover:bg-white/5">Import backup<input type="file" accept=".json,application/json" className="hidden" onChange={e=>importData(e.target.files?.[0])}/></label>
        <button onClick={()=>{setForm(blankProgramme);setShowForm(true);}} className="rounded-lg bg-cyan-500 px-3 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400">+ Add programme</button>
      </div>
    </header>

    <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
      {[["Programmes",programmes.length],["Researching",programmes.filter(p=>p.status==="Researching").length],["Open findings",activeFindings.length],["Reports drafted",findings.filter(f=>f.report||f.status==="Draft").length]].map(([l,v])=><div key={String(l)} className={panelClass}><p className="text-xs text-slate-400">{l}</p><p className="mt-2 text-2xl font-bold">{v}</p></div>)}
    </div>
    <div className="rounded-xl border border-cyan-500/20 bg-cyan-500/5 p-3 text-xs leading-5 text-slate-300"><strong className="text-cyan-300">Research safety:</strong> Only work on assets explicitly authorised by the programme owner. Confirm the current brief before each engagement. PROBEFORGE does not scan or test targets.</div>
    <nav className="flex flex-wrap gap-2 border-b border-white/10 pb-3">{tabs.map(([id,label])=><button key={id} onClick={()=>setTab(id)} className={`rounded-lg px-3 py-2 text-sm ${tab===id?"bg-cyan-500 font-semibold text-slate-950":"bg-white/5 text-slate-300 hover:bg-white/10"}`}>{label}</button>)}</nav>
    {error&&<div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-200">{error}</div>}

    {tab==="dashboard"&&<section className="grid gap-4 lg:grid-cols-2">
      <div className={panelClass}><h2 className="font-semibold">Research overview</h2><div className="mt-4 space-y-3 text-sm">
        <div className="flex justify-between"><span className="text-slate-400">Programmes being watched</span><strong>{programmes.filter(p=>p.status==="Watching").length}</strong></div>
        <div className="flex justify-between"><span className="text-slate-400">Active research</span><strong>{programmes.filter(p=>p.status==="Researching").length}</strong></div>
        <div className="flex justify-between"><span className="text-slate-400">Findings requiring review</span><strong>{findings.filter(f=>f.status==="Draft"||f.status==="Needs review").length}</strong></div>
        <div className="flex justify-between"><span className="text-slate-400">Ready/submitted reports</span><strong>{findings.filter(f=>f.status==="Ready for review"||f.status==="Submitted").length}</strong></div>
      </div><button onClick={()=>setTab("discover")} className="mt-5 rounded-lg bg-cyan-500 px-3 py-2 text-xs font-semibold text-slate-950">Find a programme</button></div>
      <div className={panelClass}><h2 className="font-semibold">Recent findings</h2>{findings.slice(0,5).length===0?<p className="mt-3 text-sm text-slate-400">No findings recorded yet.</p>:<div className="mt-3 space-y-3">{findings.slice(0,5).map(f=><button key={f.id} onClick={()=>setTab("findings")} className="block w-full border-b border-white/5 pb-2 text-left"><span className="text-sm font-medium">{f.title}</span><span className="ml-2 text-xs text-cyan-300">{f.status}</span><p className="text-xs text-slate-500">{programmes.find(p=>p.id===f.programmeId)?.name||"Programme removed"}</p></button>)}</div>}</div>
    </section>}

    {tab==="discover"&&<section className="space-y-4">
      <div className={panelClass}><h2 className="text-lg font-semibold">Programme finder</h2><p className="mt-1 text-sm text-slate-400">Search the official public directories. Open a programme brief, verify its rules and add it to your workspace.</p>
        <input className={`${inputClass} mt-4`} value={discoverySearch} onChange={e=>setDiscoverySearch(e.target.value)} placeholder="Search term to use on a platform (e.g. web application, API, education)"/>
        <p className="mt-2 text-xs text-slate-500">Your search term is not sent to PROBEFORGE. Use it on the platform's own directory.</p>
      </div>
      <div className="grid gap-3 md:grid-cols-2">{directories.map(d=><article key={d.name} className={panelClass}><div className="flex items-center justify-between"><h3 className="font-semibold">{d.name}</h3><a href={d.url} target="_blank" rel="noreferrer" className="text-xs text-cyan-300 hover:underline">Open directory ↗</a></div><p className="mt-2 text-xs leading-5 text-slate-400">{d.note}</p><button onClick={()=>{setForm({...blankProgramme,platform:d.name,url:d.url,name:""});setShowForm(true);}} className="mt-4 rounded-lg border border-white/10 px-3 py-2 text-xs hover:bg-white/5">Add programme from {d.name}</button></article>)}</div>
      <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-4 text-xs leading-5 text-amber-100/80"><strong>Integration status:</strong> These are official-directory links, not a claim of live API synchronisation. Platform APIs have different access requirements. Connectors can be enabled when you have legitimate researcher API access and credentials; never paste tokens into this page or commit them to GitHub.</div>
    </section>}

    {tab==="programmes"&&<div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(280px,.8fr)]">
      <section className="space-y-3"><input className={inputClass} value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search saved programmes..."/>
        {filtered.length===0&&<div className={`${panelClass} py-10 text-center`}><p className="font-semibold">No programmes saved</p><p className="mt-2 text-sm text-slate-400">Use Discover programmes or add a programme manually.</p></div>}
        {filtered.map(p=><button key={p.id} onClick={()=>setSelectedId(p.id)} className={`w-full rounded-xl border p-4 text-left ${selectedId===p.id?"border-cyan-500/60 bg-cyan-500/5":"border-white/10 bg-[#0c1424] hover:border-white/20"}`}><div className="flex flex-wrap justify-between gap-2"><strong>{p.name}</strong><span className="rounded-full bg-white/10 px-2 py-1 text-[10px]">{p.status}</span></div><p className="mt-2 text-xs text-slate-400">{p.platform} · {p.reward||"Reward not recorded"}</p></button>)}</section>
      <section className={panelClass}>{!selected?<div className="py-10 text-center text-sm text-slate-400">Select a programme to view its details.</div>:<>
        <div className="flex justify-between gap-3"><div><h2 className="text-lg font-bold">{selected.name}</h2><p className="text-xs text-slate-400">{selected.platform}</p></div><button onClick={()=>editProgramme(selected)} className="text-xs text-cyan-300">Edit</button></div>
        {selected.url&&<a href={selected.url} target="_blank" rel="noreferrer" className="mt-3 inline-block break-all text-xs text-cyan-300">Open official brief ↗</a>}
        <div className="mt-4 space-y-4 text-sm">{[["Reward",selected.reward],["In scope",selected.scope],["Out of scope",selected.exclusions],["Rules",selected.rules],["Notes",selected.notes],["Last record update",selected.updatedAt?new Date(selected.updatedAt).toLocaleString():"Not recorded"]].map(([l,v])=><div key={l}><p className="mb-1 text-xs font-semibold uppercase text-slate-400">{l}</p><p className="whitespace-pre-wrap text-slate-300">{v||"Not recorded — verify on official page."}</p></div>)}</div>
        <div className="mt-5 flex flex-wrap gap-2"><button onClick={()=>{setTab("workflow");}} className="rounded-lg bg-cyan-500 px-3 py-2 text-xs font-semibold text-slate-950">Research workflow</button><button onClick={()=>{setAssistantTask("scope");setTab("assistant");}} className="rounded-lg border border-white/10 px-3 py-2 text-xs">Analyse scope with AI</button><button onClick={()=>setFindingForm(true)} className="rounded-lg border border-white/10 px-3 py-2 text-xs">+ Add finding</button><button onClick={()=>deleteProgramme(selected.id)} className="rounded-lg border border-red-500/20 px-3 py-2 text-xs text-red-300">Delete</button></div>
      </>}</section>
    </div>}

    {tab==="workflow"&&<section className="space-y-4">{!selected?<div className={panelClass}><p className="text-sm text-slate-300">Select a programme in My programmes to load its research checklist.</p><button onClick={()=>setTab("programmes")} className="mt-3 text-xs text-cyan-300">Go to programmes →</button></div>:<><div className={panelClass}><h2 className="font-semibold">{selected.name} — research readiness</h2><p className="mt-1 text-xs text-slate-400">Complete these checks before starting any research. This is a planning checklist, not permission to test.</p><div className="mt-3 h-2 overflow-hidden rounded-full bg-white/10"><div className="h-full bg-cyan-400" style={{width:`${completedChecks/checklistItems.length*100}%`}}/></div><p className="mt-2 text-xs text-slate-400">{completedChecks} of {checklistItems.length} checks complete</p></div>
        <div className={panelClass}><div className="space-y-3">{checklistItems.map((item,i)=><label key={item} className="flex items-start gap-3 text-sm"><input type="checkbox" checked={(checks[selected.id]||[])[i]||false} onChange={e=>setChecks(old=>({...old,[selected.id]:Object.assign([...((old[selected.id]||[]))],{[i]:e.target.checked})}))} className="mt-1 accent-cyan-400"/><span>{item}</span></label>)}</div></div>
        <div className="flex flex-wrap gap-2"><button onClick={()=>{setAssistantTask("scope");setTab("assistant");}} className="rounded-lg bg-cyan-500 px-3 py-2 text-xs font-semibold text-slate-950">Ask AI to review supplied scope</button><button onClick={()=>setFindingForm(true)} className="rounded-lg border border-white/10 px-3 py-2 text-xs">Record a finding</button></div>
      </>}</section>}

    {tab==="findings"&&<section className="space-y-3"><div className="flex flex-wrap justify-between gap-3"><p className="text-sm text-slate-400">Track observations, evidence and report drafts.</p><button disabled={!selected} onClick={()=>setFindingForm(true)} className="rounded-lg bg-cyan-500 px-3 py-2 text-xs font-semibold text-slate-950 disabled:opacity-40">+ Add finding</button></div>
      {findings.length===0&&<div className={panelClass}><p className="text-sm text-slate-400">No findings recorded yet.</p></div>}
      {findings.map(f=><article key={f.id} className={panelClass}><div className="flex flex-wrap justify-between gap-2"><h3 className="font-semibold">{f.title}</h3><span className="text-xs text-cyan-300">{f.severity}</span></div><p className="mt-1 text-xs text-slate-400">{programmes.find(p=>p.id===f.programmeId)?.name||"Programme removed"} · {f.asset||"Asset not recorded"}</p><p className="mt-2 text-sm text-slate-300">{f.impact||"Impact not recorded"}</p>{f.evidence&&<p className="mt-2 whitespace-pre-wrap text-xs text-slate-400">Evidence notes: {f.evidence}</p>}
        {(f.evidenceFiles||[]).length>0&&<div className="mt-3 space-y-1">{f.evidenceFiles!.map(file=><button key={file.id} onClick={()=>downloadEvidence(file)} className="block text-xs text-cyan-300 hover:underline">Download evidence: {file.name}</button>)}</div>}
        <div className="mt-3 flex flex-wrap items-center gap-2"><label className="text-xs text-slate-400">Status <select value={f.status} onChange={e=>updateFinding(f.id,{status:e.target.value})} className="ml-1 rounded bg-[#0b1220] p-1 text-slate-200">{["Draft","Needs review","Validated","Ready for review","Submitted","Closed"].map(s=><option key={s}>{s}</option>)}</select></label><button onClick={()=>{setSelectedId(f.programmeId);setAssistantTask("severity");setTab("assistant");setQuestion(`Help assess the severity of this observation using only the supplied evidence. Title: ${f.title}. Impact: ${f.impact}. Evidence: ${f.evidence}`);}} className="text-xs text-cyan-300">Assess severity with AI</button><button onClick={()=>setReportFinding(f)} className="text-xs text-cyan-300">Preview report</button><button onClick={()=>downloadReport(f)} className="text-xs text-cyan-300">Download report</button><button onClick={()=>setFindings(old=>old.filter(x=>x.id!==f.id))} className="text-xs text-red-300">Delete</button></div>
      </article>)}
    </section>}

    {tab==="assistant"&&<section className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_260px]"><div className={panelClass}><div className="flex justify-between border-b border-white/10 pb-3"><div><h2 className="font-semibold">PROBEFORGE AI Research Assistant</h2><p className="mt-1 text-xs text-slate-400">Server-side DeepSeek configuration</p></div><button onClick={()=>setMessages([])} className="text-xs text-slate-400">Clear conversation</button></div>
      <div className="my-4 max-h-[480px] min-h-48 space-y-3 overflow-y-auto">{messages.length===0&&<div className="rounded-lg bg-white/5 p-4 text-sm text-slate-400">Ask about scope, security concepts, evidence quality, severity reasoning or report writing. Programme context is included when selected.</div>}{messages.map((m,i)=><div key={i} className={`whitespace-pre-wrap rounded-xl p-3 text-sm leading-6 ${m.role==="user"?"ml-6 bg-cyan-500/10":"mr-4 bg-white/5 text-slate-300"}`}><p className="mb-1 text-[10px] font-semibold uppercase text-cyan-300">{m.role==="user"?"You":"PROBEFORGE AI"}</p>{m.content}</div>)}{loading&&<p className="text-xs text-cyan-300">Working...</p>}</div>
      <textarea className={`${inputClass} min-h-24`} value={question} onChange={e=>setQuestion(e.target.value)} placeholder="Ask your research question..." onKeyDown={e=>{if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();askAssistant();}}}/><div className="mt-2 flex justify-end"><button disabled={loading||!question.trim()} onClick={askAssistant} className="rounded-lg bg-cyan-500 px-4 py-2 text-sm font-semibold text-slate-950 disabled:opacity-40">{loading?"Working...":"Ask AI"}</button></div>
    </div><aside className="space-y-3"><div className={panelClass}><p className="mb-2 text-xs font-semibold uppercase text-slate-400">Assistant task</p><select className={inputClass} value={assistantTask} onChange={e=>setAssistantTask(e.target.value)}><option value="general">General research</option><option value="scope">Scope analysis</option><option value="research">Security research</option><option value="severity">Severity assessment</option><option value="report">Report drafting</option></select><p className="mt-3 text-xs text-slate-400">Selected programme</p><p className="mt-1 text-sm">{selected?.name||"None selected"}</p></div><div className={panelClass}><p className="font-semibold">Official directories</p>{directories.map(d=><a key={d.name} href={d.url} target="_blank" rel="noreferrer" className="mt-2 block text-sm text-cyan-300 hover:underline">{d.name} ↗</a>)}</div><div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-3 text-xs leading-5 text-amber-100/80">AI suggestions are not proof. Verify findings and programme rules yourself. The assistant does not scan or test targets.</div></aside></section>}

    {showForm&&<div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/75 p-4"><div className="my-8 w-full max-w-2xl rounded-2xl border border-white/10 bg-[#0c1424] p-5 shadow-2xl"><div className="mb-5 flex justify-between"><h2 className="text-lg font-bold">{form.id?"Edit programme":"Add programme"}</h2><button onClick={()=>setShowForm(false)}>✕</button></div><div className="grid gap-4 md:grid-cols-2">
      <Field label="Programme name" value={form.name} onChange={v=>setForm({...form,name:v})} placeholder="Programme name"/><label><span className={labelClass}>Platform</span><select className={inputClass} value={form.platform} onChange={e=>setForm({...form,platform:e.target.value})}>{platforms.map(p=><option key={p}>{p}</option>)}</select></label>
      <div className="md:col-span-2"><Field label="Official programme URL" value={form.url} onChange={v=>setForm({...form,url:v})} placeholder="https://..."/></div>
      <Field label="Published reward policy" value={form.reward} onChange={v=>setForm({...form,reward:v})} placeholder="Copy from official page"/><label><span className={labelClass}>Status</span><select className={inputClass} value={form.status} onChange={e=>setForm({...form,status:e.target.value})}>{["Watching","Researching","Paused","Completed"].map(s=><option key={s}>{s}</option>)}</select></label>
      <div className="md:col-span-2"><Field label="In-scope assets" value={form.scope} onChange={v=>setForm({...form,scope:v})} multiline placeholder="Exact assets from official brief"/></div>
      <div className="md:col-span-2"><Field label="Out-of-scope assets" value={form.exclusions} onChange={v=>setForm({...form,exclusions:v})} multiline placeholder="Exclusions and prohibited testing"/></div>
      <div className="md:col-span-2"><Field label="Official rules and severity guidance" value={form.rules} onChange={v=>setForm({...form,rules:v})} multiline placeholder="Relevant programme rules"/></div>
      <div className="md:col-span-2"><Field label="Research notes" value={form.notes} onChange={v=>setForm({...form,notes:v})} multiline placeholder="Notes and verification reminders"/></div>
    </div><div className="mt-5 flex justify-end gap-2"><button onClick={()=>setShowForm(false)} className="rounded-lg border border-white/10 px-4 py-2 text-sm">Cancel</button><button onClick={saveProgramme} className="rounded-lg bg-cyan-500 px-4 py-2 text-sm font-semibold text-slate-950">Save programme</button></div></div></div>}

    {findingForm&&<div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/75 p-4"><div className="my-8 w-full max-w-xl rounded-2xl border border-white/10 bg-[#0c1424] p-5"><div className="mb-4 flex justify-between"><h2 className="font-bold">Record research finding</h2><button onClick={()=>setFindingForm(false)}>✕</button></div><div className="space-y-3">
      <Field label="Finding title" value={newFinding.title} onChange={v=>setNewFinding({...newFinding,title:v})} placeholder="Potential issue title"/><Field label="Affected authorised asset" value={newFinding.asset} onChange={v=>setNewFinding({...newFinding,asset:v})} placeholder="Exact in-scope asset"/>
      <label><span className={labelClass}>Severity</span><select className={inputClass} value={newFinding.severity} onChange={e=>setNewFinding({...newFinding,severity:e.target.value})}>{["Needs assessment","Informational","Low","Medium","High","Critical"].map(s=><option key={s}>{s}</option>)}</select></label>
      <Field label="Observed impact" value={newFinding.impact} onChange={v=>setNewFinding({...newFinding,impact:v})} multiline placeholder="Describe only what evidence supports"/><Field label="Evidence notes" value={newFinding.evidence} onChange={v=>setNewFinding({...newFinding,evidence:v})} multiline placeholder="Record non-sensitive evidence details"/>
      <label className="block"><span className={labelClass}>Attach evidence files (700 KB maximum each)</span><input type="file" multiple accept="image/*,.txt,.log,.json,.har,.pdf" onChange={e=>setEvidenceFiles(Array.from(e.target.files||[]))} className="block w-full text-xs text-slate-400"/><span className="mt-1 block text-[11px] text-slate-500">Redact passwords, tokens, personal information and unrelated user data before attaching.</span></label>
      {evidenceFiles.map(f=><p key={f.name} className="text-xs text-slate-400">{f.name} · {Math.ceil(f.size/1024)} KB</p>)}
    </div><div className="mt-4 flex justify-end gap-2"><button onClick={()=>setFindingForm(false)} className="rounded-lg border border-white/10 px-4 py-2 text-sm">Cancel</button><button onClick={addFinding} className="rounded-lg bg-cyan-500 px-4 py-2 text-sm font-semibold text-slate-950">Save finding</button></div></div></div>}

    {reportFinding&&<div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/75 p-4"><div className="my-8 w-full max-w-3xl rounded-2xl border border-white/10 bg-[#0c1424] p-5"><div className="flex justify-between"><h2 className="font-bold">Report preview</h2><button onClick={()=>setReportFinding(null)}>✕</button></div><pre className="mt-4 max-h-[65vh] overflow-auto whitespace-pre-wrap rounded-lg bg-[#080d19] p-4 text-xs leading-5 text-slate-300">{makeReport(reportFinding)}</pre><div className="mt-4 flex justify-end"><button onClick={()=>downloadReport(reportFinding)} className="rounded-lg bg-cyan-500 px-4 py-2 text-sm font-semibold text-slate-950">Download Markdown report</button></div></div></div>}
  </main>;
}