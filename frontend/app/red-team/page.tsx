"use client";

import { PentestAgentPanel } from "../../components/PentestAgentPanel";

export default function RedTeamPage() {
  return (
    <main className="pf-page pf-page-redteam mx-auto min-h-screen max-w-[1500px] space-y-6 p-5 md:p-9">
      <header className="flex flex-col gap-3">
        <p className="text-xs font-semibold tracking-[0.2em] text-cyan-400">
          SECURITY OPERATIONS
        </p>

        <div>
          <h1 className="text-3xl font-bold text-white">
            AI Pentest Agent
          </h1>

          <p className="mt-3 max-w-3xl text-sm leading-6 text-slate-400">
            Manage authorized security engagements, coordinate assessment
            workflows, review supplied evidence, track findings and prepare
            professional security reports.
          </p>
        </div>
      </header>

      <section aria-label="AI Pentest Agent workspace">
        <PentestAgentPanel />
      </section>

      <footer className="border-t border-white/[0.07] pt-5 text-[10px] text-slate-500">
        PROBEFORGE | AI PENTEST AGENT | AUTHORIZED ASSESSMENTS ONLY
      </footer>
    </main>
  );
}
