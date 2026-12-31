const metrics = [
  {
    label: "Security score",
    value: "—",
    note: "Not assessed",
    icon: "◈",
  },
  {
    label: "Open issues",
    value: "—",
    note: "No findings data",
    icon: "◇",
  },
  {
    label: "Issues found",
    value: "—",
    note: "No testing data",
    icon: "⌖",
  },
  {
    label: "Fix rate",
    value: "—",
    note: "No remediation data",
    icon: "↗",
  },
];

const modules = [
  {
    title: "Pentests",
    description: "Manage security testing engagements.",
    icon: "◈",
    href: "/red-team",
    status: "Available",
  },
  {
    title: "Issues",
    description: "Review and track discovered findings.",
    icon: "◇",
    href: "/modules?view=issues",
    status: "Planned",
  },
  {
    title: "PR Reviews",
    description: "Security review workflows for code changes.",
    icon: "⑂",
    href: "/modules?view=pr-reviews",
    status: "Planned",
  },
  {
    title: "Asset Discovery",
    description: "Organise assets in your security workspace.",
    icon: "◉",
    href: "/modules?view=asset-discovery",
    status: "Planned",
  },
];

export default function Home() {
  return (
    <div className="dashboard">
      <section className="welcome-section">
        <div>
          <div className="eyebrow">
            <span className="eyebrow-line" />
            SECURITY OPERATIONS WORKSPACE
          </div>
          <h1>Security overview</h1>
          <p>
            Your workspace for security testing, findings and security
            intelligence.
          </p>
        </div>

        <a href="/red-team" className="primary-action">
          <span>＋</span>
          New pentest
        </a>
      </section>

      <section className="metric-grid" aria-label="Security metrics">
        {metrics.map((metric) => (
          <article className="metric-card" key={metric.label}>
            <div className="metric-card-top">
              <span>{metric.label}</span>
              <span className="metric-icon">{metric.icon}</span>
            </div>
            <div className="metric-value">{metric.value}</div>
            <div className="metric-note">{metric.note}</div>
          </article>
        ))}
      </section>

      <section className="dashboard-grid">
        <article className="panel activity-panel">
          <div className="panel-heading">
            <div>
              <h2>Testing activity</h2>
              <p>Security testing activity will appear here.</p>
            </div>
            <span className="subtle-label">ACTIVITY</span>
          </div>

          <div className="empty-chart">
            <div className="empty-chart-symbol">⌁</div>
            <strong>No testing activity yet</strong>
            <span>
              Complete a supported workflow to start building your activity
              history.
            </span>
          </div>
        </article>

        <article className="panel severity-panel">
          <div className="panel-heading">
            <div>
              <h2>Issues by severity</h2>
              <p>Finding distribution</p>
            </div>
            <span className="subtle-label">FINDINGS</span>
          </div>

          <div className="empty-state compact-empty">
            <span className="empty-state-icon">◇</span>
            <strong>No findings available</strong>
            <span>Severity information appears when findings are recorded.</span>
          </div>
        </article>
      </section>

      <section className="panel recent-panel">
        <div className="panel-heading">
          <div>
            <h2>Recent tests</h2>
            <p>Your latest security testing engagements.</p>
          </div>
          <a href="/red-team" className="text-link">View pentests →</a>
        </div>

        <div className="table-empty">
          <span className="table-empty-icon">◈</span>
          <div>
            <strong>No pentests recorded</strong>
            <p>Your recorded engagements will appear here.</p>
          </div>
        </div>
      </section>

      <section className="section-heading">
        <div>
          <h2>Workspace modules</h2>
          <p>Explore the tools and areas available in PFORGE.</p>
        </div>
      </section>

      <section className="module-grid">
        {modules.map((module) => (
          <a href={module.href} className="module-card" key={module.title}>
            <div className="module-card-top">
              <span className="module-icon">{module.icon}</span>
              <span
                className={`module-status ${
                  module.status === "Available" ? "status-available" : ""
                }`}
              >
                <span className="status-dot" />
                {module.status}
              </span>
            </div>
            <h3>{module.title}</h3>
            <p>{module.description}</p>
            <span className="module-arrow">↗</span>
          </a>
        ))}
      </section>

      <footer className="dashboard-footer">
        <span>PFORGE SECURITY WORKSPACE</span>
        <span>Metrics are shown only when supported data is available.</span>
      </footer>
    </div>
  );
}