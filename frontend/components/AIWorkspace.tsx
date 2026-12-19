"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { useWorkspaceEngagements } from "@/lib/useWorkspaceEngagements";

type Message = { id: string; role: "user" | "assistant"; content: string; createdAt: string };
type Chat = { id: string; title: string; messages: Message[]; updatedAt: string };
type Engagement = {
  id?: string; name?: string; status?: string; plan?: string; evidenceNotes?: string;
  findings?: Array<{ id?: string; title?: string; severity?: string; description?: string; createdAt?: string }>;
  events?: Array<{ id?: string; title?: string; detail?: string; createdAt?: string }>;
};
type Tab = "Chat" | "Agents" | "Findings" | "Files" | "Network" | "Terminal";
const CHAT_KEY = "pforge-ai-workspace-chats-v1";
const TABS: Tab[] = ["Chat", "Agents", "Findings", "Files", "Network", "Terminal"];
const makeId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

export default function AIWorkspace() {
  const searchParams = useSearchParams();
  const initialPrompt = searchParams.get("prompt") || "";
  const [tab, setTab] = useState<Tab>("Chat");
  const [chats, setChats] = useState<Chat[]>([]);
  const [activeId, setActiveId] = useState("");
  const [draft, setDraft] = useState(initialPrompt);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [historyOpen, setHistoryOpen] = useState(false);
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState("");
  const {
    workspaces,
    workspaceId,
    setWorkspaceId,
    engagements: workspaceRecords,
    mode,
    loaded: engagementsLoaded,
    error: workspaceError,
  } = useWorkspaceEngagements();
  const engagements = useMemo(() => workspaceRecords.map((record) => ({
    ...(record.data || {}),
    id: record.id,
    name: record.name,
    status: record.status,
    createdAt: record.created_at,
  } as Engagement)), [workspaceRecords]);
  const [loaded, setLoaded] = useState(false);

  /* eslint-disable react-hooks/set-state-in-effect -- Restore local chat and engagement state after browser hydration. */
  useEffect(() => {
    let restored: Chat[] = [];
    try {
      const raw: unknown = JSON.parse(localStorage.getItem(CHAT_KEY) || "[]");
      if (Array.isArray(raw)) restored = raw.filter((item): item is Chat =>
        !!item && typeof item.id === "string" && typeof item.title === "string" && Array.isArray(item.messages)
      );
    } catch { /* Keep the existing stored value untouched if it cannot be parsed. */ }
    const next = restored.length ? restored : [{ id: makeId(), title: "New conversation", messages: [], updatedAt: new Date().toISOString() }];
    setChats(next);
    setActiveId(next[0].id);
    setLoaded(true);
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect */

  /* eslint-disable react-hooks/set-state-in-effect -- Surface a local-storage write failure from the persistence effect. */
  useEffect(() => {
    if (!loaded) return;
    try { localStorage.setItem(CHAT_KEY, JSON.stringify(chats)); } catch { setError("Chat history could not be saved in this browser."); }
  }, [chats, loaded]);
  /* eslint-enable react-hooks/set-state-in-effect */

  const activeChat = chats.find((chat) => chat.id === activeId) || chats[0];
  const findings = useMemo(() => engagements.flatMap((engagement) =>
    (Array.isArray(engagement.findings) ? engagement.findings : []).map((finding) => ({ ...finding, engagementName: engagement.name || "Untitled engagement" }))
  ), [engagements]);
  const files = useMemo(() => engagements.flatMap((engagement) => {
    const docs: { id: string; name: string; kind: string; content: string; engagement: string }[] = [];
    if (engagement.plan?.trim()) docs.push({ id: `${engagement.id}-plan`, name: `${engagement.name || "Engagement"} — Assessment plan`, kind: "Plan", content: engagement.plan, engagement: engagement.name || "Untitled engagement" });
    if (engagement.evidenceNotes?.trim()) docs.push({ id: `${engagement.id}-evidence`, name: `${engagement.name || "Engagement"} — Evidence notes`, kind: "Evidence notes", content: engagement.evidenceNotes, engagement: engagement.name || "Untitled engagement" });
    return docs;
  }), [engagements]);
  const currentTitle = activeChat?.title || "New conversation";
  const activeWorkspace = workspaces.find((workspace) => workspace.id === workspaceId);
  const canUseAI = mode === "cloud" && ["owner", "admin", "member"].includes(activeWorkspace?.role || "");

  const newChat = useCallback(() => {
    const chat: Chat = { id: makeId(), title: "New conversation", messages: [], updatedAt: new Date().toISOString() };
    setChats((current) => [chat, ...current]);
    setActiveId(chat.id);
    setTab("Chat");
    setHistoryOpen(false);
    setError("");
  }, []);

  function updateChat(id: string, updater: (chat: Chat) => Chat) {
    setChats((current) => current.map((chat) => chat.id === id ? updater(chat) : chat));
  }

  async function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const content = draft.trim();
    if (!content || loading || !activeChat) return;
    if (!canUseAI) { setError("AI assistance requires workspace editor access and a connected cloud workspace."); return; }
    const userMessage: Message = { id: makeId(), role: "user", content, createdAt: new Date().toISOString() };
    const previous = activeChat.messages;
    const nextMessages = [...previous, userMessage];
    setDraft("");
    setError("");
    setLoading(true);
    updateChat(activeChat.id, (chat) => ({
      ...chat,
      title: chat.messages.length === 0 ? content.slice(0, 48) : chat.title,
      messages: nextMessages,
      updatedAt: new Date().toISOString()
    }));
    try {
      const response = await fetch("/api/pentest-agent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "workspace-chat",
          workspaceId,
          messages: nextMessages.slice(-16).map(({ role, content: text }) => ({ role, content: text }))
        })
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(typeof payload.error === "string" ? payload.error : "The assistant could not respond.");
      const assistantMessage: Message = { id: makeId(), role: "assistant", content: String(payload.plan || "No response was returned."), createdAt: new Date().toISOString() };
      updateChat(activeChat.id, (chat) => ({ ...chat, messages: [...chat.messages, assistantMessage], updatedAt: new Date().toISOString() }));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The assistant could not respond. Try again.");
    } finally { setLoading(false); }
  }

  function shareChat() {
    const text = (activeChat?.messages || []).map((message) => `${message.role === "user" ? "You" : "PFORGE AI"}:\n${message.content}`).join("\n\n");
    if (!text) { setError("There is no conversation to share yet."); return; }
    void navigator.clipboard?.writeText(text).then(() => setError("Conversation copied to clipboard.")).catch(() => setError("Clipboard access is unavailable in this browser."));
  }

  function saveTitle() {
    if (!activeChat || !titleDraft.trim()) return;
    updateChat(activeChat.id, (chat) => ({ ...chat, title: titleDraft.trim().slice(0, 70) }));
    setEditingTitle(false);
  }

  return (
    <div className="mx-auto flex h-full min-h-0 w-full max-w-[1440px] flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[10px] font-medium uppercase tracking-[0.18em] text-neutral-500">PFORGE / AI WORKSPACE</p>
          <h2 className="mt-1 truncate text-lg font-semibold text-white">AI Workspace</h2>
          <p className="mt-1 text-xs text-neutral-500">Advisory chat and read-only views of your saved assessment records.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button onClick={shareChat} className="rounded-md border border-white/10 px-3 py-2 text-xs text-neutral-300 hover:bg-white/[0.06]">Share</button>
          <button onClick={() => { setTitleDraft(currentTitle); setEditingTitle(true); }} className="rounded-md border border-white/10 px-3 py-2 text-xs text-neutral-300 hover:bg-white/[0.06]">Rename chat</button>
          <button onClick={() => setHistoryOpen((value) => !value)} className="rounded-md border border-white/10 px-3 py-2 text-xs text-neutral-300 hover:bg-white/[0.06]">History</button>
          <button onClick={newChat} className="rounded-md bg-white px-3 py-2 text-xs font-semibold text-black hover:bg-neutral-200">＋ New chat</button>
          {mode === "cloud" && workspaces.length > 1 && (
            <label className="text-xs text-neutral-400">
              Workspace
              <select
                value={workspaceId}
                onChange={(event) => setWorkspaceId(event.target.value)}
                className="ml-2 rounded-md border border-white/10 bg-[#111] px-2 py-2 text-xs text-white"
              >
                {workspaces.map((workspace) => <option key={workspace.id} value={workspace.id}>{workspace.name}</option>)}
              </select>
            </label>
          )}
          <Link href="/pentests" className="rounded-md border border-white/10 px-3 py-2 text-xs text-neutral-300 hover:bg-white/[0.06]">Start a pentest ↗</Link>
        </div>
      </div>

      {editingTitle && <form onSubmit={(event) => { event.preventDefault(); saveTitle(); }} className="flex gap-2">
        <input autoFocus value={titleDraft} onChange={(event) => setTitleDraft(event.target.value)} maxLength={70} aria-label="Chat title" className="min-w-0 flex-1 rounded-md border border-white/10 bg-[#111] px-3 py-2 text-sm text-white outline-none focus:border-white/30" />
        <button className="rounded-md bg-white px-3 py-2 text-xs font-semibold text-black">Save</button>
        <button type="button" onClick={() => setEditingTitle(false)} className="rounded-md border border-white/10 px-3 py-2 text-xs text-neutral-300">Cancel</button>
      </form>}

      {!engagementsLoaded && mode === "cloud" && <p role="status" className="text-xs text-neutral-500">Loading records from the selected workspace…</p>}
      {workspaceError && <p role="status" className="rounded-lg border border-amber-400/20 bg-amber-500/5 px-3 py-2 text-xs text-amber-100/80">{workspaceError}</p>}
      {mode === "local" && <p className="text-[10px] text-amber-200/70">Assessment records are shown from this browser only; they are not synced to a cloud workspace.</p>}
      <div className="flex min-h-0 flex-1 overflow-hidden rounded-xl border border-white/10 bg-[#0c0c0c]">
        <section className="flex min-w-0 flex-1 flex-col">
          <div className="flex shrink-0 gap-1 overflow-x-auto border-b border-white/10 px-3 py-2">
            {TABS.map((item) => <button key={item} onClick={() => setTab(item)} className={`shrink-0 rounded-md px-3 py-2 text-xs transition-colors ${tab === item ? "bg-white text-black font-semibold" : "text-neutral-500 hover:bg-white/[0.06] hover:text-white"}`}>
              {item}{item === "Agents" ? ` (${engagements.length})` : item === "Findings" ? ` (${findings.length})` : item === "Files" ? ` (${files.length})` : ""}
            </button>)}
          </div>

          {tab === "Chat" && <div className="flex min-h-0 flex-1 flex-col">
            <div className="flex-1 space-y-5 overflow-y-auto px-4 py-5 sm:px-7">
              {activeChat?.messages.length ? activeChat.messages.map((message) => <div key={message.id} className={`flex ${message.role === "user" ? "justify-end" : "justify-start"}`}>
                <article className={`max-w-[min(88%,760px)] rounded-2xl px-4 py-3 ${message.role === "user" ? "bg-[#262626] text-white" : "border border-white/[0.08] bg-[#141414] text-neutral-200"}`}>
                  <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-neutral-500">{message.role === "user" ? "You" : "PFORGE AI"}</p>
                  <p className="whitespace-pre-wrap break-words text-sm leading-6">{message.content}</p>
                </article>
              </div>) : <div className="mx-auto flex min-h-[300px] max-w-xl flex-col items-center justify-center text-center">
                <div className="grid h-10 w-10 place-items-center rounded-xl border border-white/10 bg-white/[0.04] text-sm font-bold text-white">P</div>
                <h3 className="mt-4 text-base font-semibold text-white">What can I help you work through?</h3>
                <p className="mt-2 text-xs leading-5 text-neutral-500">Ask about cybersecurity concepts, defensive practices, secure development, or high-level assessment planning.</p>
                <div className="mt-5 grid w-full gap-2 text-left sm:grid-cols-2">
                  {["Explain a security concept in beginner terms", "Help me review a defensive security checklist", "Plan documentation for an authorized assessment", "Explain a secure coding practice"].map((prompt) => <button key={prompt} onClick={() => setDraft(prompt)} className="rounded-lg border border-white/10 px-3 py-3 text-xs text-neutral-400 hover:bg-white/[0.04] hover:text-white">{prompt} ↗</button>)}
                </div>
              </div>}
              {loading && <div className="text-xs text-neutral-500">PFORGE AI is preparing a response…</div>}
              {error && <p role="status" className="rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2 text-xs text-neutral-300">{error}</p>}
            </div>
            <form onSubmit={sendMessage} className="shrink-0 border-t border-white/10 bg-[#101010] p-3 sm:p-4">
              <div className="mx-auto flex max-w-4xl items-end gap-2 rounded-xl border border-white/10 bg-[#080808] p-2 focus-within:border-white/25">
                <textarea value={draft} disabled={!canUseAI || loading} onChange={(event) => setDraft(event.target.value)} rows={2} maxLength={4000} placeholder="Message PFORGE AI…" aria-label="Message PFORGE AI" className="max-h-36 min-h-[48px] min-w-0 flex-1 resize-y bg-transparent px-2 py-2 text-sm text-white outline-none placeholder:text-neutral-600" />
                <button disabled={!canUseAI || !draft.trim() || loading} className="rounded-lg bg-white px-4 py-2.5 text-xs font-semibold text-black disabled:cursor-not-allowed disabled:opacity-40">{loading ? "…" : "Send ↗"}</button>
              </div>
              <p className="mt-2 text-center text-[10px] text-neutral-600">Planning and educational guidance only · No live target interaction or command execution</p>
              {!canUseAI && <p className="mt-2 text-center text-[10px] text-amber-200/70">AI chat is available to workspace editors in a connected cloud workspace.</p>}
            </form>
          </div>}

          {tab === "Agents" && <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
            <div className="mb-4 flex items-center justify-between"><div><h3 className="text-sm font-semibold text-white">Saved assessment agents</h3><p className="mt-1 text-xs text-neutral-500">{mode === "cloud" ? "Read-only records from the selected Supabase workspace." : "Read-only browser-local records."}</p></div><Link href="/pentests" className="text-xs text-neutral-300 underline underline-offset-4">Open pentests</Link></div>
            {engagements.length ? <div className="grid gap-2 md:grid-cols-2">{engagements.map((agent, index) => <article key={agent.id || index} className="rounded-lg border border-white/10 bg-white/[0.02] p-4"><div className="flex items-center justify-between gap-2"><h4 className="truncate text-sm font-medium text-white">{agent.name || "Untitled engagement"}</h4><span className="text-[10px] text-neutral-500">{agent.status || "Saved"}</span></div><p className="mt-2 text-xs text-neutral-500">{agent.findings?.length || 0} findings · {agent.plan ? "Plan saved" : "No plan yet"}</p></article>)}</div> : <Empty title="No saved agents yet" detail="Create an engagement in Pentests and it will appear here." />}
          </div>}

          {tab === "Findings" && <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-4 sm:p-6">
            <h3 className="text-sm font-semibold text-white">Recorded findings</h3><p className="mb-4 text-xs text-neutral-500">Findings saved in the selected workspace are shown below.</p>
            {findings.length ? findings.map((finding, index) => <article key={finding.id || index} className="rounded-lg border border-white/10 p-4"><div className="flex flex-wrap justify-between gap-2"><h4 className="text-sm font-medium text-white">{finding.title || "Untitled finding"}</h4><span className="text-[10px] text-neutral-400">{finding.severity || "Unclassified"}</span></div><p className="mt-2 whitespace-pre-wrap text-xs leading-5 text-neutral-400">{finding.description || "No description recorded."}</p><p className="mt-2 text-[10px] text-neutral-600">{finding.engagementName} · User-recorded, not independently verified</p></article>) : <Empty title="No findings recorded" detail="Findings added in the Pentest Agent workspace will appear here." />}
          </div>}

          {tab === "Files" && <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
            <h3 className="text-sm font-semibold text-white">Saved workspace documents</h3><p className="mb-4 mt-1 text-xs text-neutral-500">Plans and evidence notes from the selected workspace.</p>
            {files.length ? <div className="space-y-2">{files.map((file) => <details key={file.id} className="rounded-lg border border-white/10 p-4"><summary className="cursor-pointer text-sm text-white">{file.name}<span className="ml-2 text-[10px] text-neutral-500">{file.kind}</span></summary><pre className="mt-3 whitespace-pre-wrap break-words text-xs leading-5 text-neutral-400">{file.content}</pre></details>)}</div> : <Empty title="No saved documents yet" detail="Generated plans and saved evidence notes from Pentests will be listed here." />}
          </div>}

          {tab === "Network" && <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6"><h3 className="text-sm font-semibold text-white">Network overview</h3><p className="mt-1 text-xs text-neutral-500">Reference-only workspace. No network discovery, scanning, or target connections run here.</p><div className="mt-5 grid gap-3 sm:grid-cols-3">{[["Scope records", engagements.length.toString()],["Saved findings", findings.length.toString()],["Live connections","0"]].map(([label,value]) => <div key={label} className="rounded-lg border border-white/10 bg-white/[0.02] p-4"><p className="text-xs text-neutral-500">{label}</p><p className="mt-2 text-xl font-semibold text-white">{value}</p></div>)}</div><div className="mt-4 rounded-lg border border-white/10 p-4 text-xs leading-6 text-neutral-400">Use the Pentests workspace to document approved scope, exclusions, and assessment context. This view does not resolve domains, inspect hosts, or contact external systems.</div></div>}

          {tab === "Terminal" && <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6"><h3 className="text-sm font-semibold text-white">Terminal reference</h3><p className="mt-1 text-xs text-neutral-500">Read-only notes area. This is not a shell and does not execute commands.</p><div className="mt-5 rounded-lg border border-white/10 bg-black p-4 font-mono text-xs leading-7"><p className="text-neutral-500">PFORGE / informational console</p><p className="text-neutral-300">$ status</p><p className="text-neutral-500">Execution disabled · No local or remote command runner is connected.</p><p className="mt-3 text-neutral-300">$ help</p><p className="text-neutral-500">Use Chat for explanations, or Pentests for human-reviewed planning and documentation.</p><p className="mt-3 text-neutral-300">$ <span className="animate-pulse">▍</span></p></div></div>}
        </section>

        {historyOpen && <aside className="flex w-64 shrink-0 flex-col border-l border-white/10 bg-[#090909]"><div className="flex items-center justify-between border-b border-white/10 px-3 py-3"><span className="text-xs font-semibold text-white">Chat history</span><button onClick={() => setHistoryOpen(false)} aria-label="Close chat history" className="text-neutral-500 hover:text-white">×</button></div><div className="min-h-0 flex-1 space-y-1 overflow-y-auto p-2">{chats.map((chat) => <button key={chat.id} onClick={() => { setActiveId(chat.id); setTab("Chat"); }} className={`w-full rounded-md px-3 py-3 text-left text-xs ${chat.id === activeId ? "bg-white/[0.09] text-white" : "text-neutral-400 hover:bg-white/[0.04]"}`}><span className="block truncate">{chat.title}</span><span className="mt-1 block text-[10px] text-neutral-600">{chat.messages.length} messages</span></button>)}</div></aside>}
      </div>
      <p className="text-center text-[10px] text-neutral-600">Local chat history · Existing pentest records remain separate · No automated testing or command execution</p>
    </div>
  );
}

function Empty({ title, detail }: { title: string; detail: string }) {
  return <div className="flex min-h-48 flex-col items-center justify-center rounded-lg border border-dashed border-white/10 px-5 text-center"><span className="text-sm text-neutral-500">□</span><h4 className="mt-3 text-sm font-medium text-neutral-300">{title}</h4><p className="mt-1 max-w-sm text-xs leading-5 text-neutral-600">{detail}</p></div>;
}
