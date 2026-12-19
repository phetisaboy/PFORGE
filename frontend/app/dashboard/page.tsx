"use client";

import { useEffect, useMemo, useState } from "react";
import { useWorkspaceEngagements } from "@/lib/useWorkspaceEngagements";

type Finding = {
  id?: string;
  title?: string;
  severity?: string;
  description?: string;
  createdAt?: string;
};

type EventRecord = {
  id?: string;
  title?: string;
  detail?: string;
  createdAt?: string;
};

type Engagement = {
  id?: string;
  name?: string;
  status?: string;
  createdAt?: string;
  updatedAt?: string;
  findings?: Finding[];
  events?: EventRecord[];
  completedStages?: string[];
  simulatedTasks?: string[];
};

const news = [
  {
    source: "CISA",
    category: "Known exploited vulnerabilities",
    title: "CISA Known Exploited Vulnerabilities Catalog",
    detail: "Track vulnerabilities that have been added to the agency's exploited vulnerability catalog.",
    url: "https://www.cisa.gov/known-exploited-vulnerabilities-catalog",
  },
  {
    source: "NIST",
    category: "Vulnerability intelligence",
    title: "National Vulnerability Database",
    detail: "Search vulnerability records, CVE details, severity information and references.",
    url: "https://nvd.nist.gov/",
  },
  {
    source: "OWASP",
    category: "Application security",
    title: "OWASP Top 10",
    detail: "Review the leading web application security risk categories and guidance.",
    url: "https://owasp.org/www-project-top-ten/",
  },
  {
    source: "OWASP",
    category: "API security",
    title: "OWASP API Security Project",
    detail: "Explore common API security risks and defensive recommendations.",
    url: "https://owasp.org/www-project-api-security/",
  },
];

const severityOrder = ["Critical", "High", "Medium", "Low", "Informational"];

function dateValue(value?: string) {
  if (!value) return 0;
  const parsed = new Date(value).getTime();
  return Number.isFinite(parsed) ? parsed : 0;
}

function dateLabel(value?: string) {
  if (!value) return "Date unavailable";
  const parsed = new Date(value);
  if (!Number.isFinite(parsed.getTime())) return "Date unavailable";
  return parsed.toLocaleString();
}

function Panel({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={`rounded-2xl border border-white/10 bg-[#0b1729]/90 p-5 shadow-xl shadow-black/10 ${className}`}>
      {children}
    </section>
  );
}

function SectionHeading({
  eyebrow,
  title,
  detail,
}: {
  eyebrow: string;
  title: string;
  detail: string;
}) {
  return (
    <div className="mb-5">
      <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-neutral-300">{eyebrow}</p>
      <h2 className="mt-1 text-lg font-semibold text-white">{title}</h2>
      <p className="mt-1 text-xs leading-5 text-slate-400">{detail}</p>
    </div>
  );
}

export default function DashboardPage() {
  const {
    workspaces,
    workspaceId,
    setWorkspaceId,
    engagements: workspaceRecords,
    mode,
    loaded,
    error,
  } = useWorkspaceEngagements();
  const engagements = useMemo(() => workspaceRecords.map((record) => ({
    ...(record.data || {}),
    id: record.id,
    name: record.name,
    status: record.status,
    createdAt: record.created_at,
  } as Engagement)), [workspaceRecords]);
  const [period, setPeriod] = useState("30");
  const [now, setNow] = useState(0);

  /* eslint-disable react-hooks/set-state-in-effect -- Initialize dashboard date after browser hydration. */
  useEffect(() => {
    setNow(Date.now());
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect */

  const findings = useMemo(
    () => engagements.flatMap((item) =>
      (Array.isArray(item.findings) ? item.findings : []).map((finding) => ({
        ...finding,
        engagementName: item.name || "Unnamed engagement",
      }))
    ),
    [engagements]
  );

  const events = useMemo(
    () => engagements.flatMap((item) =>
      (Array.isArray(item.events) ? item.events : []).map((event) => ({
        ...event,
        engagementName: item.name || "Unnamed engagement",
      }))
    ).sort((a, b) => dateValue(b.createdAt) - dateValue(a.createdAt)),
    [engagements]
  );

  const activeCount = engagements.filter((item) =>
    (item.status || "").toLowerCase() === "active"
  ).length;

  const completedCount = engagements.filter((item) =>
    (item.status || "").toLowerCase() === "completed"
  ).length;

  const severityCounts = severityOrder.map((severity) => ({
    severity,
    count: findings.filter((finding) =>
      (finding.severity || "").toLowerCase() === severity.toLowerCase()
    ).length,
  }));

  const maxSeverity = Math.max(1, ...severityCounts.map((item) => item.count));

  const days = Number(period);
  const trend = Array.from({ length: 7 }, (_, index) => {
    const day = new Date(now);
    day.setDate(day.getDate() - (6 - index));
    const start = new Date(day.getFullYear(), day.getMonth(), day.getDate()).getTime();
    const end = start + 86400000;
    const count = findings.filter((finding) => {
      const created = dateValue(finding.createdAt);
      return created >= start && created < end;
    }).length;
    return {
      label: day.toLocaleDateString(undefined, { weekday: "short" }),
      count,
    };
  });

  const maxTrend = Math.max(1, ...trend.map((item) => item.count));

  const recentFindings = [...findings]
    .sort((a, b) => dateValue(b.createdAt) - dateValue(a.createdAt))
    .slice(0, 5);

  const visibleEvents = events.slice(0, 8);

  const periodFindings = findings.filter((finding) => {
    const created = dateValue(finding.createdAt);
    return created > 0 && created >= now - days * 86400000;
  }).length;

  const metrics = [
    { label: "Engagements", value: engagements.length, note: mode === "cloud" ? "Records in the selected cloud workspace" : "Browser-local records; not cloud-synced" },
    { label: "Active workspaces", value: activeCount, note: "Currently marked Active" },
    { label: "Recorded findings", value: findings.length, note: "User-supplied observations" },
    { label: "Completed engagements", value: completedCount, note: "Marked complete in the workspace" },
    { label: "Activity events", value: events.length, note: "Saved Agent activity records" },
    { label: "Findings in selected period", value: periodFindings, note: `Last ${days} days` },
  ];

  if (!loaded) {
    return <div className="p-8 text-sm text-slate-400">Loading security dashboard...</div>;
  }

  return (
    <div className="pf-page space-y-6 text-slate-200">
      <header className="relative overflow-hidden rounded-3xl border border-neutral-400/15 bg-gradient-to-br from-[#102747] via-[#0b192e] to-[#07101f] p-6">
        <div className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full bg-neutral-400/10 blur-3xl" />
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-[10px] font-semibold tracking-[0.25em] text-neutral-300">PFORGE / SECURITY OVERVIEW</p>
            <h1 className="mt-2 text-2xl font-bold text-white md:text-3xl">Dashboard</h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-400">
              Your security workspace at a glance. Metrics reflect the selected workspace&apos;s saved assessment records.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {mode === "cloud" && workspaces.length > 1 && (
              <label className="text-xs text-slate-300">
                Workspace
                <select
                  value={workspaceId}
                  onChange={(event) => setWorkspaceId(event.target.value)}
                  className="ml-2 rounded-lg border border-white/10 bg-[#0b1729] px-3 py-2 text-xs text-white"
                >
                  {workspaces.map((workspace) => <option key={workspace.id} value={workspace.id}>{workspace.name}</option>)}
                </select>
              </label>
            )}
            <a href="/pentests" className="rounded-xl bg-neutral-400 px-4 py-2.5 text-xs font-bold text-slate-950 hover:bg-neutral-300">
              Open Pentests
            </a>
            <a href="/modules" className="rounded-xl border border-white/10 px-4 py-2.5 text-xs text-slate-300 hover:bg-white/5">
              Explore modules
            </a>
          </div>
        </div>
      </header>

      {error && <p role="status" className="rounded-xl border border-amber-400/20 bg-amber-500/5 px-4 py-3 text-xs leading-5 text-amber-100/80">{error}</p>}
      <section>
        <SectionHeading
          eyebrow="01 / Security overview"
          title="Workspace metrics"
          detail="A live summary of saved Agent records. These figures are not independently verified security results."
        />
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {metrics.map((metric) => (
            <Panel key={metric.label} className="transition hover:border-neutral-300/25">
              <p className="text-xs text-slate-400">{metric.label}</p>
              <p className="mt-3 text-3xl font-bold tabular-nums text-white">{metric.value}</p>
              <p className="mt-2 text-[11px] text-slate-500">{metric.note}</p>
            </Panel>
          ))}
        </div>
        <div className="mt-3 rounded-xl border border-amber-400/15 bg-amber-500/5 px-4 py-3 text-xs leading-5 text-amber-100/80">
          Security score: Not assessed. PFORGE will not generate a security score without a validated assessment data source.
        </div>
      </section>

      <section>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <SectionHeading
            eyebrow="02 / Security analytics"
            title="Security trends"
            detail="Visual summaries of recorded observations and their timestamps."
          />
          <select
            value={period}
            onChange={(event) => setPeriod(event.target.value)}
            className="mb-5 rounded-lg border border-white/10 bg-[#0b1729] px-3 py-2 text-xs text-slate-300 outline-none"
            aria-label="Analytics period"
          >
            <option value="7">7 days</option>
            <option value="30">30 days</option>
            <option value="90">90 days</option>
          </select>
        </div>

        <div className="grid gap-4 xl:grid-cols-2">
          <Panel>
            <h3 className="text-sm font-semibold text-white">Findings over time</h3>
            <p className="mt-1 text-xs text-slate-500">Recorded findings by day, across the last seven days.</p>
            {findings.length === 0 ? (
              <div className="flex h-48 items-center justify-center text-center text-xs text-slate-500">
                No finding activity recorded yet.
              </div>
            ) : (
              <div className="mt-6 flex h-44 items-end justify-between gap-3">
                {trend.map((item) => (
                  <div key={item.label} className="flex h-full flex-1 flex-col items-center justify-end gap-2">
                    <span className="text-[10px] tabular-nums text-slate-400">{item.count}</span>
                    <div className="flex h-32 w-full items-end overflow-hidden rounded-t-md bg-slate-800/70">
                      <div
                        className="w-full rounded-t-md bg-gradient-to-t from-neutral-600 to-neutral-300 transition-all"
                        style={{ height: `${item.count === 0 ? 0 : Math.max(5, item.count / maxTrend * 100)}%` }}
                      />
                    </div>
                    <span className="text-[10px] text-slate-500">{item.label}</span>
                  </div>
                ))}
              </div>
            )}
          </Panel>

          <Panel>
            <h3 className="text-sm font-semibold text-white">Findings by severity</h3>
            <p className="mt-1 text-xs text-slate-500">Severity labels as entered in the findings register.</p>
            <div className="mt-6 space-y-4">
              {severityCounts.map((item) => (
                <div key={item.severity}>
                  <div className="mb-2 flex justify-between text-xs">
                    <span className="text-slate-300">{item.severity}</span>
                    <span className="tabular-nums text-slate-400">{item.count}</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full rounded-full bg-neutral-400 transition-all"
                      style={{ width: `${item.count / maxSeverity * 100}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
            <p className="mt-5 text-[10px] leading-5 text-slate-500">
              Recorded classifications only. PFORGE has not independently validated these findings or severity ratings.
            </p>
          </Panel>
        </div>
      </section>

      <section className="grid gap-4 xl:grid-cols-2">
        <Panel>
          <SectionHeading
            eyebrow="03 / Recent activity"
            title="Workspace activity"
            detail="Latest events saved by the AI Pentest Agent."
          />
          {visibleEvents.length === 0 ? (
            <div className="rounded-xl border border-dashed border-white/10 p-8 text-center text-xs text-slate-500">
              No recent activity yet. Create an engagement to begin recording workspace activity.
            </div>
          ) : (
            <div className="space-y-4">
              {visibleEvents.map((event, index) => (
                <div key={event.id || `${event.title}-${index}`} className="flex gap-3">
                  <div className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-neutral-300/15 bg-neutral-300/5 text-xs text-neutral-200">
                    {index + 1}
                  </div>
                  <div className="min-w-0 flex-1 border-b border-white/5 pb-3">
                    <p className="text-sm font-medium text-white">{event.title || "Workspace event"}</p>
                    <p className="mt-1 text-xs leading-5 text-slate-400">{event.detail || "No additional details."}</p>
                    <p className="mt-2 text-[10px] text-slate-600">{event.engagementName} · {dateLabel(event.createdAt)}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Panel>

        <Panel>
          <SectionHeading
            eyebrow="03 / Findings register"
            title="Recently recorded findings"
            detail="Observations submitted to the Agent workspace."
          />
          {recentFindings.length === 0 ? (
            <div className="rounded-xl border border-dashed border-white/10 p-8 text-center text-xs text-slate-500">
              No findings have been recorded.
            </div>
          ) : (
            <div className="space-y-3">
              {recentFindings.map((finding, index) => (
                <article key={finding.id || `${finding.title}-${index}`} className="rounded-xl border border-white/10 bg-slate-900/50 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-medium text-white">{finding.title || "Untitled finding"}</h3>
                    <span className="rounded-full border border-neutral-300/15 bg-neutral-300/5 px-2 py-1 text-[10px] text-neutral-200">
                      {finding.severity || "Unclassified"}
                    </span>
                  </div>
                  <p className="mt-2 line-clamp-2 text-xs leading-5 text-slate-400">{finding.description || "No description supplied."}</p>
                  <p className="mt-2 text-[10px] text-slate-600">{finding.engagementName} · {dateLabel(finding.createdAt)}</p>
                </article>
              ))}
            </div>
          )}
        </Panel>
      </section>

      <section>
        <SectionHeading
          eyebrow="04 / What's new"
          title="Cybersecurity intelligence"
          detail="Trusted vulnerability databases and security project resources. Open the original source for current advisories."
        />
        <div className="grid gap-3 sm:grid-cols-2">
          {news.map((item) => (
            <a
              key={item.title}
              href={item.url}
              target="_blank"
              rel="noreferrer"
              className="group rounded-2xl border border-white/10 bg-[#0b1729]/90 p-5 transition hover:border-neutral-300/30 hover:bg-[#102039]"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-neutral-300">{item.source}</span>
                <span className="text-[10px] text-slate-500">{item.category}</span>
              </div>
              <h3 className="mt-4 text-sm font-semibold text-white group-hover:text-neutral-200">{item.title}</h3>
              <p className="mt-2 text-xs leading-5 text-slate-400">{item.detail}</p>
              <p className="mt-4 text-xs text-neutral-300">Visit source ↗</p>
            </a>
          ))}
        </div>
      </section>

      <footer className="border-t border-white/5 py-4 text-center text-[10px] leading-5 text-slate-600">
        PFORGE Dashboard · {mode === "cloud" ? "Workspace-scoped cloud records" : "Browser-local fallback records"} · Findings are not independently verified
      </footer>
    </div>
  );
}
