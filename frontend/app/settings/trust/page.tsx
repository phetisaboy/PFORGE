export default function SettingsTrustPage() {
  return (
    <main className="space-y-5">
      <header>
        <h2 className="text-xl font-semibold text-white">Trust & security</h2>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-neutral-400">
          Review the security principles and data-handling boundaries that apply to this PROBEFORGE workspace.
        </p>
      </header>
      <section className="rounded-xl border border-white/10 bg-[#101010] p-5">
        <h3 className="font-semibold text-white">Workspace access</h3>
        <p className="mt-2 text-sm leading-6 text-neutral-400">
          Workspace membership and role changes are enforced by server-side authorization and database policies. Audit history is available to workspace owners and administrators.
        </p>
      </section>
      <section className="rounded-xl border border-white/10 bg-[#101010] p-5">
        <h3 className="font-semibold text-white">Credentials and integrations</h3>
        <p className="mt-2 text-sm leading-6 text-neutral-400">
          Keep provider credentials in server-side secret configuration. Do not place API keys, tokens or passwords in browser storage, workspace notes or public repositories.
        </p>
      </section>
      <section className="rounded-xl border border-white/10 bg-[#101010] p-5">
        <h3 className="font-semibold text-white">Authorized security testing</h3>
        <p className="mt-2 text-sm leading-6 text-neutral-400">
          Only assess systems when you have explicit permission and a clearly defined scope. Planning and evidence records do not independently establish authorization.
        </p>
      </section>
      <p className="text-xs text-neutral-500">This page summarizes current application controls; it is not an independent certification or third-party trust report.</p>
    </main>
  );
}
