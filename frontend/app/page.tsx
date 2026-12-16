"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

const steps = [
  { id: "settings", title: "Review workspace settings", detail: "Configure your workspace preferences.", href: "/settings", action: "Review" },
  { id: "repository", title: "Record your first repository", detail: "Keep track of a repository you own or are authorized to assess.", href: "/modules?view=repositories", action: "Add" },
  { id: "domain", title: "Add an authorized domain", detail: "Record a domain and its approved assessment scope.", href: "/modules?view=domains", action: "Add" },
  { id: "integrations", title: "Review integrations", detail: "Explore supported source-control and service providers.", href: "/modules?view=integrations", action: "Connect" },
  { id: "agent", title: "Plan your next pentest", detail: "Plan and document authorized security work.", href: "/red-team", action: "Open" }
];

export default function Home() {
  const [done, setDone] = useState<string[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    try {
      const value = JSON.parse(localStorage.getItem("pforge-home-onboarding-v1") || "[]");
      if (Array.isArray(value)) setDone(value.filter((item): item is string => typeof item === "string"));
    } catch {
      setDone([]);
    } finally {
      setLoaded(true);
    }
  }, []);

  const completed = useMemo(() => steps.filter((step) => done.includes(step.id)).length, [done]);

  function toggle(id: string) {
    const next = done.includes(id) ? done.filter((item) => item !== id) : [...done, id];
    setDone(next);
    try { localStorage.setItem("pforge-home-onboarding-v1", JSON.stringify(next)); } catch {}
  }

  return (
    <div className="mx-auto max-w-[1500px] space-y-7">
      <section className="flex flex-col justify-between gap-5 rounded-2xl border border-white/[0.07] bg-gradient-to-br from-[#111F3B] via-[#0D172B] to-[#0B1020] p-5 sm:p-7 lg:flex-row lg:items-center">
        <div>
          <p className="text-[9px] font-bold uppercase tracking-[0.22em] text-neutral-400">PFORGE / WORKSPACE</p>
          <h2 className="mt-3 text-2xl font-semibold tracking-tight sm:text-3xl">What do you want to secure today?</h2>
          <p className="mt-2 max-w-2xl text-xs leading-6 text-slate-400">Organize authorized security work, review recorded findings and plan your next assessment.</p>
        </div>
        <Link href="/pentests" className="inline-flex min-h-11 items-center justify-center rounded-xl bg-neutral-600 px-5 text-xs font-semibold text-white shadow-lg shadow-neutral-950/30 hover:bg-neutral-500">Start a pentest <span className="ml-3">→</span></Link>
      </section>

      <section className="grid gap-5 xl:grid-cols-[minmax(0,1.5fr)_minmax(280px,0.8fr)]">
        <div className="rounded-2xl border border-white/[0.08] bg-[#0C1322] p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-white">Get started</p>
              <p className="mt-1 text-[11px] text-slate-500">{loaded ? `${completed} of 5 completed` : "Loading setup progress..."}</p>
            </div>
            <div className="text-xl font-semibold tabular-nums text-slate-200">{completed}<span className="text-sm text-slate-600">/5</span></div>
          </div>
          <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-white/[0.06]"><div className="h-full rounded-full bg-neutral-500 transition-all" style={{ width: `${completed / 5 * 100}%` }} /></div>
          <div className="mt-5 divide-y divide-white/[0.06]">
            {steps.map((step) => {
              const checked = done.includes(step.id);
              return (
                <div key={step.id} className="flex items-center gap-3 py-4">
                  <button type="button" aria-label={`${checked ? "Mark incomplete" : "Mark complete"}: ${step.title}`} onClick={() => toggle(step.id)} className={`grid h-6 w-6 shrink-0 place-items-center rounded-full border text-[11px] ${checked ? "border-emerald-500 bg-emerald-500/15 text-emerald-300" : "border-white/15 text-slate-600 hover:border-neutral-400"}`}>{checked ? "✓" : ""}</button>
                  <div className="min-w-0 flex-1">
                    <p className={`text-xs font-medium ${checked ? "text-slate-500 line-through" : "text-slate-200"}`}>{step.title}</p>
                    <p className="mt-1 text-[10px] leading-5 text-slate-500">{step.detail}</p>
                  </div>
                  <Link href={step.href} className="rounded-lg border border-white/10 px-3 py-2 text-[10px] font-semibold text-slate-300 hover:border-neutral-500/40 hover:text-white">{step.action}</Link>
                </div>
              );
            })}
          </div>
        </div>

        <div className="space-y-4">
          <div className="rounded-2xl border border-white/[0.08] bg-[#0C1322] p-5">
            <p className="text-sm font-semibold">Workspace status</p>
            <p className="mt-2 text-[11px] leading-5 text-slate-500">Your local workspace is ready. Connect external providers only through configured, secure server-side integrations.</p>
            <div className="mt-5 flex items-center justify-between border-t border-white/[0.06] pt-4"><span className="text-[11px] text-slate-400">Environment</span><span className="text-[10px] text-emerald-400">Local workspace</span></div>
          </div>
          <div className="rounded-2xl border border-neutral-500/15 bg-neutral-500/[0.045] p-5">
            <p className="text-sm font-semibold">Continue your work</p>
            <div className="mt-4 space-y-2">
              <Link href="/dashboard" className="flex items-center justify-between rounded-lg bg-white/[0.035] px-3 py-3 text-[11px] text-slate-300 hover:bg-white/[0.07]">Open security dashboard <span>→</span></Link>
              <Link href="/pentests" className="flex items-center justify-between rounded-lg bg-white/[0.035] px-3 py-3 text-[11px] text-slate-300 hover:bg-white/[0.07]">Open Pentests <span>→</span></Link>
              <Link href="/ctf-arena" className="flex items-center justify-between rounded-lg bg-white/[0.035] px-3 py-3 text-[11px] text-slate-300 hover:bg-white/[0.07]">Practice in CTF Arena <span>→</span></Link>
            </div>
          </div>
        </div>
      </section>

      <footer className="flex flex-col justify-between gap-2 border-t border-white/[0.06] pt-4 text-[9px] text-slate-600 sm:flex-row"><span>PFORGE SECURITY WORKSPACE</span><span>Local workspace records are not independently verified.</span></footer>
    </div>
  );
}
