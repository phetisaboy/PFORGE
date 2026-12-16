"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

type Finding = {
  id?: string;
  title?: string;
  name?: string;
  severity?: string;
  status?: string;
  description?: string;
  createdAt?: string;
};

type Engagement = {
  id?: string;
  name?: string;
  findings?: Finding[];
};

const engagementKey = "probeforge-ai-pentest-agent-v1";
const integrationKey = "pforge-integration-settings-v1";

const integrationProviders = [
  {
    name: "GitHub",
    description: "Source code hosting and repository collaboration.",
    detail: "A future GitHub connection can support repository inventory and pull request review workflows.",
    mark: "GH",
  },
  {
    name: "GitLab",
    description: "Repository hosting and development workflows.",
    detail: "A future GitLab connection can support project inventory and review workflows.",
    mark: "GL",
  },
  {
    name: "Bitbucket",
    description: "Git repository hosting and team collaboration.",
    detail: "A future Bitbucket connection can support repository inventory and review workflows.",
    mark: "BB",
  },
  {
    name: "Azure Repos",
    description: "Source control within Azure DevOps.",
    detail: "A future Azure Repos connection can support repository inventory and review workflows.",
    mark: "AZ",
  },
];

function readEngagements(): Engagement[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(engagementKey) || "[]");
    if (Array.isArray(parsed)) return parsed as Engagement[];
    if (parsed && typeof parsed === "object") {
      const value = parsed as Record<string, unknown>;
      if (Array.isArray(value.engagements)) return value.engagements as Engagement[];
      if (Array.isArray(value.records)) return value.records as Engagement[];
    }
  } catch {}
  return [];
}

function Panel({ children }: { children: React.ReactNode }) {
  return <section className="rounded-xl border border-white/[0.08] bg-slate-950/30 p-5">{children}</section>;
}

function EmptyState({ title, description, href, action }: {
  title: string; description: string; href?: string; action?: string;
}) {
  return (
    <div className="py-12 text-center">
      <div className="mx-auto flex size-12 items-center justify-center rounded-xl border border-white/10 bg-white/[0.03] text-xl text-slate-400">◇</div>
      <h3 className="mt-4 font-semibold text-white">{title}</h3>
      <p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-slate-400">{description}</p>
      {href && action && (
        <Link href={href} className="mt-5 inline-flex rounded-lg border border-white/10 px-4 py-2.5 text-sm font-medium text-slate-200 hover:border-cyan-400/40">
          {action} →
        </Link>
      )}
    </div>
  );
}

function IssuesWorkspace() {
  const [findings, setFindings] = useState<Finding[]>([]);
  const [query, setQuery] = useState("");
  const [severity, setSeverity] = useState("all");

  useEffect(() => {
    const engagements = readEngagements();
    setFindings(engagements.flatMap((engagement) =>
      Array.isArray(engagement.findings) ? engagement.findings : []
    ));
  }, []);

  const filtered = useMemo(() => findings.filter((finding) => {
    const text = `${finding.title || ""} ${finding.name || ""} ${finding.description || ""}`.toLowerCase();
    return (!query || text.includes(query.toLowerCase())) &&
      (severity === "all" || (finding.severity || "").toLowerCase() === severity);
  }), [findings, query, severity]);

  const counts = ["critical", "high", "medium", "low"].map((level) => [
    level,
    findings.filter((item) => (item.severity || "").toLowerCase() === level).length,
  ] as const);

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {counts.map(([level, count]) => (
          <Panel key={level}>
            <p className="text-xs uppercase tracking-wider text-slate-500">{level}</p>
            <p className="mt-2 text-3xl font-semibold text-white">{count}</p>
          </Panel>
        ))}
      </div>
      <Panel>
        <div className="flex flex-col gap-3 sm:flex-row">
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search findings..." className="min-h-11 flex-1 rounded-lg border border-white/10 bg-slate-950 px-4 text-sm text-white outline-none placeholder:text-slate-500 focus:border-cyan-400/50" />
          <select value={severity} onChange={(e) => setSeverity(e.target.value)} className="min-h-11 rounded-lg border border-white/10 bg-slate-950 px-3 text-sm text-slate-300">
            <option value="all">All severities</option>
            <option value="critical">Critical</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
        </div>
        {filtered.length ? (
          <div className="mt-5 divide-y divide-white/[0.07]">
            {filtered.map((finding, index) => (
              <div key={finding.id || `${finding.title || finding.name}-${index}`} className="flex flex-col gap-2 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="font-medium text-white">{finding.title || finding.name || "Untitled finding"}</p>
                  <p className="mt-1 line-clamp-2 text-sm text-slate-400">{finding.description || "No description supplied."}</p>
                </div>
                <div className="flex shrink-0 gap-2">
                  <span className="rounded-full border border-white/10 px-2.5 py-1 text-xs text-slate-300">{finding.severity || "Unclassified"}</span>
                  <span className="rounded-full border border-white/10 px-2.5 py-1 text-xs text-slate-400">{finding.status || "Unverified"}</span>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState title="No findings available" description="Findings recorded in your existing local assessment engagements will appear here. This page does not invent or independently verify vulnerabilities." href="/red-team" action="Open AI Pentest Agent" />
        )}
      </Panel>
    </div>
  );
}

function PRReviewsWorkspace() {
  return (
    <Panel>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold text-white">Pull request security reviews</h2>
          <p className="mt-1 text-sm text-slate-400">Review activity will appear here when a supported repository provider is connected.</p>
        </div>
        <Link href="/modules?view=integrations" className="rounded-lg border border-white/10 px-4 py-2 text-sm text-slate-200 hover:border-cyan-400/40">View integrations</Link>
      </div>
      <EmptyState title="No PR review history" description="No repository provider or pull request review service is connected. PFORGE will not claim to have reviewed code until a review workflow is implemented and run." />
    </Panel>
  );
}

function IntegrationsWorkspace() {
  const [expanded, setExpanded] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});

  useEffect(() => {
    try {
      const parsed = JSON.parse(localStorage.getItem(integrationKey) || "{}");
      if (parsed && typeof parsed === "object") setNotes(parsed);
    } catch {}
  }, []);

  function saveNote(name: string, value: string) {
    const next = { ...notes, [name]: value };
    setNotes(next);
    localStorage.setItem(integrationKey, JSON.stringify(next));
  }

  return (
    <div className="space-y-4">
      <Panel>
        <h2 className="font-semibold text-white">Repository providers</h2>
        <p className="mt-1 text-sm leading-6 text-slate-400">Prepare provider configuration. Live OAuth connections and repository permissions are not enabled by this interface.</p>
      </Panel>
      <div className="grid gap-4 md:grid-cols-2">
        {integrationProviders.map((provider) => (
          <Panel key={provider.name}>
            <div className="flex items-start justify-between gap-3">
              <div className="flex size-11 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-sm font-bold text-slate-200">{provider.mark}</div>
              <span className="rounded-full border border-amber-500/20 bg-amber-500/[0.07] px-2.5 py-1 text-xs text-amber-300">Not connected</span>
            </div>
            <h3 className="mt-4 font-semibold text-white">{provider.name}</h3>
            <p className="mt-1 text-sm text-slate-400">{provider.description}</p>
            <button onClick={() => setExpanded(expanded === provider.name ? null : provider.name)} className="mt-4 rounded-lg border border-white/10 px-3 py-2 text-sm text-slate-200 hover:border-cyan-400/40">
              {expanded === provider.name ? "Hide setup details" : "Configure"}
            </button>
            {expanded === provider.name && (
              <div className="mt-4 space-y-3 rounded-lg border border-white/[0.08] bg-black/20 p-4">
                <p className="text-sm leading-6 text-slate-400">{provider.detail}</p>
                <label className="block text-xs font-medium text-slate-400">Workspace note (optional)</label>
                <textarea value={notes[provider.name] || ""} onChange={(e) => saveNote(provider.name, e.target.value)} rows={2} placeholder="Add a note about this provider..." className="w-full rounded-lg border border-white/10 bg-slate-950 p-3 text-sm text-white outline-none placeholder:text-slate-600 focus:border-cyan-400/50" />
                <p className="text-xs text-slate-500">Notes are saved in this browser only. No credentials are requested or stored.</p>
              </div>
            )}
          </Panel>
        ))}
      </div>
      <Panel>
        <h2 className="font-semibold text-white">Other integration categories</h2>
        <p className="mt-1 text-sm text-slate-400">Cloud infrastructure and knowledge sources are planned workspace areas. Their external connections are not active yet.</p>
        <div className="mt-4 flex flex-wrap gap-2">
          {["Cloud infrastructure", "Knowledge sources", "Team services"].map((item) => <span key={item} className="rounded-lg border border-white/10 px-3 py-2 text-xs text-slate-400">{item}</span>)}
        </div>
      </Panel>
    </div>
  );
}

function BillingWorkspace() {
  return (
    <div className="space-y-5">
      <Panel>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Account billing</p>
            <h2 className="mt-2 text-xl font-semibold text-white">Billing & Usage</h2>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-400">Manage your future plan, usage information and payment configuration from one place.</p>
          </div>
          <span className="rounded-full border border-amber-500/20 bg-amber-500/[0.07] px-3 py-1.5 text-xs text-amber-300">Billing provider not connected</span>
        </div>
      </Panel>
      <div className="grid gap-4 md:grid-cols-3">
        {[
          ["Credit balance", "Unavailable"],
          ["PR review allowance", "Unavailable"],
          ["Monthly usage", "Unavailable"],
        ].map(([label, value]) => (
          <Panel key={label}>
            <p className="text-sm text-slate-400">{label}</p>
            <p className="mt-3 text-2xl font-semibold text-white">{value}</p>
            <p className="mt-1 text-xs text-slate-500">No billing account connected</p>
          </Panel>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel>
          <h3 className="font-semibold text-white">Plans & subscriptions</h3>
          <p className="mt-2 text-sm leading-6 text-slate-400">Plan selection and subscription management will be enabled when a billing provider and pricing configuration are available.</p>
          <span className="mt-4 inline-flex rounded-full border border-white/10 px-3 py-1.5 text-xs text-slate-500">Not configured</span>
        </Panel>
        <Panel>
          <h3 className="font-semibold text-white">Payment methods</h3>
          <p className="mt-2 text-sm leading-6 text-slate-400">No payment method is connected. Card details should only be collected through a secure payment provider.</p>
          <span className="mt-4 inline-flex rounded-full border border-white/10 px-3 py-1.5 text-xs text-slate-500">No payment method</span>
        </Panel>
        <Panel>
          <h3 className="font-semibold text-white">Auto top-up & spending limits</h3>
          <p className="mt-2 text-sm leading-6 text-slate-400">Automatic charges and monthly caps are not active.</p>
        </Panel>
        <Panel>
          <h3 className="font-semibold text-white">Enterprise & startup plans</h3>
          <p className="mt-2 text-sm leading-6 text-slate-400">Enterprise and startup plan details can be added after PFORGE pricing and eligibility are defined.</p>
        </Panel>
      </div>
      <Panel>
        <h3 className="font-semibold text-white">Billing history</h3>
        <EmptyState title="No billing history" description="Transactions will appear here after a secure billing provider is integrated." />
      </Panel>
    </div>
  );
}

const pageInfo: Record<string, { title: string; description: string }> = {
  issues: { title: "Issues", description: "Review, search and organize security findings recorded in PFORGE engagements." },
  "pr-reviews": { title: "PR Reviews", description: "Workspace for pull request security review activity." },
  integrations: { title: "Integrations", description: "Prepare connections to source control and external services." },
  billing: { title: "Billing & Usage", description: "Review account usage and future billing configuration." },
};

export default function ModulesPage() {
  const [view, setView] = useState("issues");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setView(params.get("view") || "issues");
  }, []);

  const info = pageInfo[view] || {
    title: view.replace(/-/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase()),
    description: "PFORGE workspace for organizing security information and assessment records.",
  };

  return (
    <main className="mx-auto min-h-screen max-w-[1500px] space-y-7 p-5 md:p-9">
      <header className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-cyan-400">PFORGE / WORKSPACE</p>
        <h1 className="text-3xl font-bold text-white">{info.title}</h1>
        <p className="max-w-3xl text-sm leading-6 text-slate-400">{info.description}</p>
      </header>

      {view === "issues" && <IssuesWorkspace />}
      {view === "pr-reviews" && <PRReviewsWorkspace />}
      {view === "integrations" && <IntegrationsWorkspace />}
      {view === "billing" && <BillingWorkspace />}

      {!["issues", "pr-reviews", "integrations", "billing"].includes(view) && (
        <Panel>
          <EmptyState
            title={`${info.title} workspace`}
            description="This module is part of the PFORGE workspace navigation. Its dedicated functionality is scheduled for a later implementation pass."
            href="/dashboard"
            action="Back to dashboard"
          />
        </Panel>
      )}

      <footer className="border-t border-white/[0.07] pt-5 text-xs text-slate-500">
        PFORGE SECURITY WORKSPACE · RECORDED DATA ONLY
      </footer>
    </main>
  );
}
