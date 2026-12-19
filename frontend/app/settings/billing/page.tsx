const metrics = [
  ["Credit balance", "Not connected"],
  ["PR review allowance", "Not configured"],
  ["Monthly usage", "Unavailable"],
];

export default function SettingsBillingPage() {
  return (
    <main className="space-y-5">
      <header>
        <h2 className="text-xl font-semibold text-white">Billing & Usage</h2>
        <p className="mt-2 text-sm leading-6 text-neutral-400">Review workspace billing configuration, allowances and usage. Payment processing is not connected yet.</p>
      </header>
      <div className="grid gap-3 sm:grid-cols-3">
        {metrics.map(([label, value]) => (
          <section key={label} className="rounded-xl border border-white/10 bg-[#101010] p-4">
            <p className="text-sm text-neutral-400">{label}</p>
            <p className="mt-3 text-xl font-semibold text-white">{value}</p>
          </section>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {[
          ["Plans & subscriptions", "Plan selection will be enabled after pricing and subscription services are configured."],
          ["Payment methods", "Payment details must be collected through a secure payment provider."],
          ["Auto top-up & spending limits", "Automatic charges and monthly spending caps are not active."],
          ["Enterprise & startup plans", "Plan details and eligibility have not yet been configured."],
        ].map(([title, description]) => (
          <section key={title} className="rounded-xl border border-white/10 bg-[#101010] p-5">
            <h3 className="font-semibold text-white">{title}</h3>
            <p className="mt-2 text-sm leading-6 text-neutral-400">{description}</p>
          </section>
        ))}
      </div>
      <section className="rounded-xl border border-white/10 bg-[#101010] p-5">
        <h3 className="font-semibold text-white">Billing history</h3>
        <p className="mt-3 text-sm text-neutral-400">No transactions are available. Records will appear after a secure billing provider is connected.</p>
      </section>
      <p className="text-xs text-neutral-500">No payment method is stored or charged by this page.</p>
    </main>
  );
}
