import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import GrantCreditsForm from "./GrantCreditsForm";

export const dynamic = "force-dynamic";

const ADMIN_EMAIL = "aboderinsemilore504@gmail.com";
const PAGE_SIZE = 1000;

type LedgerEntry = {
  id: number;
  kind: "signup_grant" | "debit" | "refund" | "admin_grant";
  credits: number;
  note: string | null;
  created_at: string;
};

type WorkspaceCard = {
  id: string;
  name: string;
  ownerEmail: string;
  balance: number;
  recentEntries: LedgerEntry[];
};

function signedCredits(entry: LedgerEntry) {
  return entry.kind === "debit" ? -entry.credits : entry.credits;
}

function entryLabel(kind: LedgerEntry["kind"]) {
  switch (kind) {
    case "signup_grant": return "Signup grant";
    case "admin_grant": return "Admin grant";
    case "debit": return "Job debit";
    case "refund": return "Job refund";
  }
}

async function loadWorkspaceCards(): Promise<WorkspaceCard[] | null> {
  try {
    const authClient = await createClient();
    const { data: { user }, error: authError } = await authClient.auth.getUser();

    if (authError || !user?.email || user.email.toLowerCase() !== ADMIN_EMAIL) {
      return null;
    }

    const serviceClient = createServiceRoleClient();
    const [{ data: firstWorkspaces, error: workspaceError }, firstUsers] = await Promise.all([
      serviceClient
        .from("workspaces")
        .select("id, name, created_by, created_at")
        .order("created_at", { ascending: true })
        .range(0, PAGE_SIZE - 1),
      serviceClient.auth.admin.listUsers({ page: 1, perPage: PAGE_SIZE }),
    ]);

    if (workspaceError || !firstWorkspaces || firstUsers.error) return null;

    const workspaces = [...firstWorkspaces];
    let workspacePage = 2;
    while (firstWorkspaces.length === PAGE_SIZE) {
      const result = await serviceClient
        .from("workspaces")
        .select("id, name, created_by, created_at")
        .order("created_at", { ascending: true })
        .range((workspacePage - 1) * PAGE_SIZE, workspacePage * PAGE_SIZE - 1);
      if (result.error || !result.data) return null;
      workspaces.push(...result.data);
      if (result.data.length < PAGE_SIZE) break;
      workspacePage += 1;
    }

    const users = [...firstUsers.data.users];
    let userPage = 2;
    while (firstUsers.data.users.length === PAGE_SIZE) {
      const result = await serviceClient.auth.admin.listUsers({ page: userPage, perPage: PAGE_SIZE });
      if (result.error) return null;
      users.push(...result.data.users);
      if (result.data.users.length < PAGE_SIZE) break;
      userPage += 1;
    }

    const emailByUserId = new Map(users.map((account) => [account.id, account.email ?? "Email unavailable"]));
    return await Promise.all(workspaces.map(async (workspace) => {
      const ledger: LedgerEntry[] = [];
      let ledgerPage = 1;

      while (true) {
        const result = await serviceClient
          .from("credits_ledger")
          .select("id, kind, credits, note, created_at")
          .eq("workspace_id", workspace.id)
          .order("created_at", { ascending: false })
          .order("id", { ascending: false })
          .range((ledgerPage - 1) * PAGE_SIZE, ledgerPage * PAGE_SIZE - 1);

        if (result.error || !result.data) throw new Error("Ledger lookup failed.");
        ledger.push(...(result.data as LedgerEntry[]));
        if (result.data.length < PAGE_SIZE) break;
        ledgerPage += 1;
      }

      return {
        id: workspace.id,
        name: workspace.name,
        ownerEmail: emailByUserId.get(workspace.created_by) ?? "Email unavailable",
        balance: ledger.reduce((total, entry) => total + signedCredits(entry), 0),
        recentEntries: ledger.slice(0, 5),
      };
    }));
  } catch {
    return null;
  }
}

export default async function AdminCreditsPage() {
  const workspaceCards = await loadWorkspaceCards();
  if (!workspaceCards) notFound();

  return (
    <main className="mx-auto w-full max-w-5xl space-y-6">
      <header className="border-b border-white/[0.08] pb-5">
        <p className="text-xs font-medium uppercase tracking-[0.16em] text-neutral-500">PFORGE / Administration</p>
        <h1 className="mt-2 text-2xl font-semibold text-white">Workspace credits</h1>
        <p className="mt-2 text-sm text-neutral-400">Review ledger-derived balances and record verified payments.</p>
      </header>

      <div className="flex items-center justify-between gap-3 text-xs text-neutral-500">
        <span>{workspaceCards.length} workspace{workspaceCards.length === 1 ? "" : "s"}</span>
        <span>Balances are calculated from the immutable ledger</span>
      </div>

      {workspaceCards.length === 0 ? (
        <section className="rounded-xl border border-white/10 bg-[#101010] p-6 text-sm text-neutral-400">
          No workspaces exist yet.
        </section>
      ) : (
        <div className="space-y-4">
          {workspaceCards.map((workspace) => (
            <section key={workspace.id} className="rounded-xl border border-white/10 bg-[#101010] p-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <h2 className="truncate text-base font-semibold text-white">{workspace.name}</h2>
                  <p className="mt-1 break-all text-xs text-neutral-500">Owner: {workspace.ownerEmail}</p>
                  <p className="mt-1 font-mono text-[10px] text-neutral-600">{workspace.id}</p>
                </div>
                <div className="shrink-0 sm:text-right">
                  <p className="text-[11px] text-neutral-500">Current balance</p>
                  <p className="mt-1 text-2xl font-semibold text-white">{workspace.balance.toLocaleString()}</p>
                  <p className="text-[10px] text-neutral-500">credits</p>
                </div>
              </div>

              <GrantCreditsForm workspaceId={workspace.id} />

              <div className="mt-5 border-t border-white/[0.08] pt-4">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-xs font-semibold text-neutral-300">Recent ledger activity</h3>
                  <span className="text-[10px] text-neutral-600">Latest 5 entries</span>
                </div>
                {workspace.recentEntries.length === 0 ? (
                  <p className="mt-3 text-xs text-neutral-600">No ledger entries.</p>
                ) : (
                  <div className="mt-2 divide-y divide-white/[0.06]">
                    {workspace.recentEntries.map((entry) => (
                      <div key={entry.id} className="flex flex-col gap-1 py-2 sm:flex-row sm:items-center sm:justify-between">
                        <div className="min-w-0">
                          <p className="text-xs text-neutral-300">{entryLabel(entry.kind)}</p>
                          <p className="mt-0.5 truncate text-[11px] text-neutral-600">{entry.note || "No note"}</p>
                          <p className="mt-0.5 text-[10px] text-neutral-600">{new Date(entry.created_at).toLocaleString()}</p>
                        </div>
                        <span className={`shrink-0 text-xs font-medium ${entry.kind === "debit" ? "text-neutral-400" : "text-emerald-300"}`}>
                          {entry.kind === "debit" ? "−" : "+"}{entry.credits} credits
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          ))}
        </div>
      )}
    </main>
  );
}
