"use client";

import { useEffect, useState } from "react";

type Workspace = { id: string; name: string; role: string };
type Member = {
  userId: string;
  displayName: string;
  role: "owner" | "admin" | "member" | "viewer";
  joinedAt: string;
};
type AuditEntry = {
  id: number;
  actor: string;
  target: string;
  previousRole: string;
  newRole: string;
  createdAt: string;
};

export default function WorkspaceMembersPage() {
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [workspaceId, setWorkspaceId] = useState("");
  const [members, setMembers] = useState<Member[]>([]);
  const [audit, setAudit] = useState<AuditEntry[]>([]);
  const [currentUserId, setCurrentUserId] = useState("");
  const [currentRole, setCurrentRole] = useState("");
  const [loading, setLoading] = useState(true);
  const [savingUserId, setSavingUserId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function loadWorkspaces() {
      try {
        const response = await fetch("/api/workspaces", { cache: "no-store" });
        const payload = await response.json() as { error?: string; workspaces?: Workspace[] };
        if (!response.ok) throw new Error(payload.error || "Workspaces could not be loaded.");
        const available = Array.isArray(payload.workspaces) ? payload.workspaces : [];
        if (!available.length) throw new Error("No workspace is available for this account.");
        if (cancelled) return;
        setWorkspaces(available);
        const preferred = localStorage.getItem("pforge-active-workspace-v1");
        const selected = available.find((item) => item.id === preferred) || available[0];
        setWorkspaceId(selected.id);
        setCurrentRole(selected.role);
      } catch (loadError) {
        if (!cancelled) setError(loadError instanceof Error ? loadError.message : "Workspace access is unavailable.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadWorkspaces();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!workspaceId) return;
    let cancelled = false;

    async function loadMembers() {
      setLoading(true);
      setError("");
      try {
        const response = await fetch(
          `/api/workspace-members?workspaceId=${encodeURIComponent(workspaceId)}`,
          { cache: "no-store" }
        );
        const payload = await response.json() as {
          error?: string;
          currentUserId?: string;
          currentRole?: string | null;
          members?: Member[];
          audit?: AuditEntry[];
        };
        if (!response.ok) throw new Error(payload.error || "Workspace members could not be loaded.");
        if (cancelled) return;
        setMembers(Array.isArray(payload.members) ? payload.members : []);
        setAudit(Array.isArray(payload.audit) ? payload.audit : []);
        setCurrentUserId(payload.currentUserId || "");
        setCurrentRole(payload.currentRole || "viewer");
        localStorage.setItem("pforge-active-workspace-v1", workspaceId);
      } catch (loadError) {
        if (!cancelled) setError(loadError instanceof Error ? loadError.message : "Workspace members could not be loaded.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadMembers();
    return () => { cancelled = true; };
  }, [workspaceId]);

  async function changeRole(member: Member, role: string) {
    setSavingUserId(member.userId);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/workspace-members", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ workspaceId, userId: member.userId, role }),
      });
      const payload = await response.json() as { error?: string };
      if (!response.ok) throw new Error(payload.error || "The member role could not be changed.");
      setMembers((current) => current.map((item) =>
        item.userId === member.userId ? { ...item, role: role as Member["role"] } : item
      ));
      setNotice(`Updated ${member.displayName}'s role to ${role}.`);
    } catch (changeError) {
      setError(changeError instanceof Error ? changeError.message : "The member role could not be changed.");
    } finally {
      setSavingUserId("");
    }
  }

  const canManage = currentRole === "owner" || currentRole === "admin";

  return (
    <main className="mx-auto max-w-5xl space-y-7">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-neutral-400">Workspace administration</p>
        <h1 className="mt-2 text-3xl font-bold text-white">Members & permissions</h1>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-400">
          Review workspace membership and manage roles. Changes are checked by Supabase on the server and recorded in the workspace role audit log.
        </p>
      </header>

      <section className="rounded-2xl border border-white/10 bg-[#10182A] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold text-white">Workspace members</h2>
            <p className="mt-1 text-sm text-slate-400">{members.length} member{members.length === 1 ? "" : "s"} in this workspace</p>
          </div>
          {workspaces.length > 1 && (
            <select
              aria-label="Select workspace"
              value={workspaceId}
              onChange={(event) => {
                setWorkspaceId(event.target.value);
                setCurrentRole(workspaces.find((item) => item.id === event.target.value)?.role || "viewer");
              }}
              className="min-h-10 rounded-lg border border-white/10 bg-slate-950 px-3 text-sm text-slate-200"
            >
              {workspaces.map((workspace) => (
                <option key={workspace.id} value={workspace.id}>{workspace.name}</option>
              ))}
            </select>
          )}
        </div>

        {error && <p role="alert" className="mt-4 rounded-lg border border-rose-500/20 bg-rose-500/[0.06] p-3 text-sm text-rose-300">{error}</p>}
        {notice && <p role="status" className="mt-4 rounded-lg border border-emerald-500/20 bg-emerald-500/[0.06] p-3 text-sm text-emerald-300">{notice}</p>}

        {loading ? (
          <p className="py-12 text-center text-sm text-slate-400">Loading workspace members...</p>
        ) : members.length === 0 ? (
          <p className="py-12 text-center text-sm text-slate-400">No members are visible in this workspace.</p>
        ) : (
          <div className="mt-5 divide-y divide-white/[0.07]">
            {members.map((member) => {
              const canEditMember = canManage &&
                member.userId !== currentUserId &&
                member.role !== "owner" &&
                !(currentRole === "admin" && member.role === "admin");
              const roleOptions = currentRole === "owner"
                ? ["admin", "member", "viewer"]
                : ["member", "viewer"];
              return (
                <div key={member.userId} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="font-medium text-white">{member.displayName}{member.userId === currentUserId ? " (you)" : ""}</p>
                    <p className="mt-1 text-xs text-slate-500">Joined {new Date(member.joinedAt).toLocaleDateString()}</p>
                  </div>
                  <div className="flex items-center gap-3">
                    {canEditMember ? (
                      <select
                        aria-label={`Role for ${member.displayName}`}
                        value={member.role}
                        disabled={savingUserId === member.userId}
                        onChange={(event) => void changeRole(member, event.target.value)}
                        className="min-h-9 rounded-lg border border-white/10 bg-slate-950 px-3 text-xs text-slate-200 disabled:opacity-50"
                      >
                        {roleOptions.map((role) => <option key={role} value={role}>{role}</option>)}
                      </select>
                    ) : (
                      <span className="rounded-full border border-white/10 px-3 py-1.5 text-xs capitalize text-slate-300">{member.role}</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {(currentRole === "owner" || currentRole === "admin") && (
        <section className="rounded-2xl border border-white/10 bg-[#10182A] p-5 sm:p-6">
          <h2 className="font-semibold text-white">Role change history</h2>
          <p className="mt-1 text-sm text-slate-400">Recent permission changes recorded for this workspace.</p>
          {audit.length === 0 ? (
            <p className="py-8 text-sm text-slate-500">No role changes have been recorded yet.</p>
          ) : (
            <div className="mt-4 divide-y divide-white/[0.07]">
              {audit.map((entry) => (
                <div key={entry.id} className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-sm text-slate-300">
                    <span className="font-medium text-white">{entry.actor}</span> changed {entry.target} from {entry.previousRole} to {entry.newRole}.
                  </p>
                  <time className="text-xs text-slate-500" dateTime={entry.createdAt}>{new Date(entry.createdAt).toLocaleString()}</time>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      <section className="rounded-2xl border border-white/10 bg-[#10182A] p-5 sm:p-6">
        <h2 className="font-semibold text-white">Role permissions</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {[
            ["Owner", "Full workspace control. Only the owner can promote or demote administrators."],
            ["Admin", "Manage workspace records and assign member or viewer roles."],
            ["Member", "Create and update workspace records."],
            ["Viewer", "Read workspace records without making changes."],
          ].map(([role, description]) => (
            <div key={role} className="rounded-xl border border-white/10 bg-black/20 p-4">
              <p className="text-sm font-semibold text-white">{role}</p>
              <p className="mt-1 text-xs leading-5 text-slate-400">{description}</p>
            </div>
          ))}
        </div>
        <p className="mt-4 text-xs leading-5 text-slate-500">
          Email invitations are not enabled yet. Role changes only apply to people who already belong to this workspace.
        </p>
      </section>
    </main>
  );
}
