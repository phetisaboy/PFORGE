export default function SettingsSupportPage() {
  return (
    <main className="space-y-5">
      <header>
        <h2 className="text-xl font-semibold text-white">Help & Support</h2>
        <p className="mt-2 text-sm leading-6 text-neutral-400">Find guidance for using PROBEFORGE and preparing a support request.</p>
      </header>
      <section className="rounded-xl border border-white/10 bg-[#101010] p-5">
        <h3 className="font-semibold text-white">Product guidance</h3>
        <p className="mt-2 text-sm leading-6 text-neutral-400">Use the workspace documentation and module descriptions to understand current capabilities. Features marked as planned or not connected should not be treated as operational integrations.</p>
      </section>
      <section className="rounded-xl border border-white/10 bg-[#101010] p-5">
        <h3 className="font-semibold text-white">Before requesting support</h3>
        <p className="mt-2 text-sm leading-6 text-neutral-400">Include the affected module, what you expected, what happened, and any relevant non-sensitive error message. Do not include passwords, API keys, access tokens or private evidence.</p>
      </section>
      <p className="text-xs text-neutral-500">A connected ticketing or support provider is not configured yet.</p>
    </main>
  );
}
