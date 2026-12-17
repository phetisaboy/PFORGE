export default function Loading() {
  return (
    <main
      className="pforge-splash"
      role="status"
      aria-live="polite"
      aria-label="Loading PFORGE security workspace"
    >
      <div className="pforge-splash-grid" aria-hidden="true" />
      <section className="pforge-splash-content">
        <div className="pforge-splash-symbol" aria-hidden="true">
          <span>P</span>
          <i />
        </div>

        <p className="pforge-splash-brand">PFORGE</p>
        <p className="pforge-splash-caption">SECURITY WORKSPACE</p>

        <div className="pforge-splash-loader" aria-hidden="true">
          <span />
        </div>

        <p className="pforge-splash-status">
          Preparing your workspace<span className="pforge-splash-dots" />
        </p>
      </section>

      <footer className="pforge-splash-footer">
        <span>ASSESS</span>
        <i />
        <span>UNDERSTAND</span>
        <i />
        <span>IMPROVE</span>
      </footer>
    </main>
  );
}
