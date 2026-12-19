"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

const steps = [
  { id: "settings", title: "Review workspace settings", detail: "Configure your workspace preferences.", href: "/settings", action: "Review", icon: "⚙" },
  { id: "repository", title: "Record your first repository", detail: "Add a repository you own or are authorized to assess.", href: "/modules?view=repositories", action: "Add", icon: "⌘" },
  { id: "domain", title: "Add an authorized domain", detail: "Record approved assets and assessment scope.", href: "/modules?view=domains", action: "Add", icon: "◎" },
  { id: "integrations", title: "Review integrations", detail: "Explore supported source-control and service providers.", href: "/modules?view=integrations", action: "Connect", icon: "↗" },
  { id: "agent", title: "Plan your next pentest", detail: "Create a scoped assessment plan with human review.", href: "/pentests", action: "Open", icon: "⬡" }
];

export default function Home() {
  const router = useRouter();
  const [done, setDone] = useState<string[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [prompt, setPrompt] = useState("");
  /* eslint-disable react-hooks/set-state-in-effect -- Restore browser-only onboarding progress after hydration. */
  useEffect(() => {
    try {
      const value = JSON.parse(localStorage.getItem("pforge-home-onboarding-v1") || "[]");
      if (Array.isArray(value)) setDone(value.filter((item): item is string => typeof item === "string"));
    } catch { setDone([]); }
    finally { setLoaded(true); }
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect */
  const completed = useMemo(() => steps.filter((step) => done.includes(step.id)).length, [done]);
  function toggle(id: string) {
    const next = done.includes(id) ? done.filter((item) => item !== id) : [...done, id];
    setDone(next);
    try { localStorage.setItem("pforge-home-onboarding-v1", JSON.stringify(next)); } catch {}
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = prompt.trim();
    if (value) router.push(`/workspace?prompt=${encodeURIComponent(value)}`);
  }
  return (
    <div className="pforge-home mx-auto w-full max-w-[1080px]">
      <section className="pforge-home-hero">
        <div className="pforge-home-mark">P</div>
        <p className="pforge-kicker">YOUR SECURITY WORKSPACE</p>
        <h2>What are we working on?</h2>
        <p className="pforge-home-subtitle">Ask the PFORGE AI assistant, organize an assessment, or continue your security work.</p>
        <form onSubmit={submit} className="pforge-prompt-box">
          <textarea value={prompt} onChange={(event) => setPrompt(event.target.value)} rows={2} maxLength={4000} placeholder="Ask a security question or describe what you want to plan..." aria-label="Message PFORGE AI" />
          <div className="pforge-prompt-footer">
            <span>AI guidance · Planning only · No live target interaction</span>
            <button type="submit" disabled={!prompt.trim()}>Start chat <span aria-hidden="true">↗</span></button>
          </div>
        </form>
        <div className="pforge-home-actions">
          <Link href="/pentests">＋ Start a pentest</Link>
          <Link href="/dashboard">Open dashboard <span>→</span></Link>
        </div>
      </section>

      <section className="pforge-get-started">
        <div className="pforge-get-started-heading">
          <div><h3>Get started</h3><p>{loaded ? `${completed} of 5 steps completed` : "Loading setup progress..."}</p></div>
          <span className="pforge-progress-count">{completed}<small> / 5</small></span>
        </div>
        <div className="pforge-progress-track"><span style={{ width: `${completed / 5 * 100}%` }} /></div>
        <div className="pforge-setup-list">
          {steps.map((step) => {
            const checked = done.includes(step.id);
            return <div className="pforge-setup-row" key={step.id}>
              <span className="pforge-setup-icon" aria-hidden="true">{step.icon}</span>
              <div className="pforge-setup-copy"><strong className={checked ? "is-complete" : ""}>{step.title}</strong><p>{step.detail}</p></div>
              <button type="button" className="pforge-step-check" onClick={() => toggle(step.id)} aria-label={checked ? `Mark ${step.title} incomplete` : `Mark ${step.title} complete`}>{checked ? "✓" : "＋"}</button>
              <Link href={step.href}>{step.action} <span>→</span></Link>
            </div>;
          })}
        </div>
      </section>
      <footer className="pforge-home-footer"><span>PFORGE SECURITY WORKSPACE</span><span>Local records · Human approval checkpoints · Planning and documentation</span></footer>
    </div>
  );
}
