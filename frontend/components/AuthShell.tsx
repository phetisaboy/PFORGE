import type { ReactNode } from "react";
import Link from "next/link";

export default function AuthShell({
  children,
  mode,
}: {
  children: ReactNode;
  mode: "login" | "signup";
}) {
  return (
    <main className="pforge-auth min-h-dvh w-full bg-[#080808] text-white">
      <div className="pforge-auth-grid min-h-dvh">
        <section className="pforge-auth-form-side">
          <Link href="/" className="pforge-auth-brand" aria-label="PFORGE home">
            <span className="pforge-auth-mark">P</span>
            <span>PFORGE</span>
          </Link>
          <div className="pforge-auth-form-wrap">
            <div className="pforge-auth-mobile-heading">
              <span className="pforge-auth-kicker">SECURITY WORKSPACE</span>
              <h1>{mode === "login" ? "Welcome back" : "Create your account"}</h1>
              <p>{mode === "login" ? "Sign in to continue to your workspace." : "Start building a safer security workflow."}</p>
            </div>
            {children}
            <p className="pforge-auth-legal">
              By continuing, you agree to use PFORGE responsibly and only for authorized security work.
            </p>
          </div>
          <footer className="pforge-auth-footer">
            <span>© {new Date().getFullYear()} PFORGE</span>
            <span>Built for security teams and builders</span>
          </footer>
        </section>

        <aside className="pforge-auth-visual" aria-label="PFORGE security workspace">
          <div className="pforge-auth-visual-top">
            <span className="pforge-auth-kicker">PFORGE / SECURITY OPERATIONS</span>
            <span className="pforge-auth-live"><i /> WORKSPACE ONLINE</span>
          </div>
          <div className="pforge-auth-visual-center">
            <div className="pforge-auth-emblem" aria-hidden="true">
              <span />
              <span />
              <span />
            </div>
            <p className="pforge-auth-kicker">ASSESS. UNDERSTAND. IMPROVE.</p>
            <h2>Know your security posture.<br />Build with confidence.</h2>
            <p className="pforge-auth-visual-copy">
              Bring assessments, findings and security workflows into one focused workspace.
            </p>
            <div className="pforge-auth-trust-row">
              <span><i /> Workspace isolation</span>
              <span><i /> Access controls</span>
              <span><i /> Security-first</span>
            </div>
          </div>
          <div className="pforge-auth-visual-bottom">
            <span>YOUR SECURITY WORKSPACE</span>
            <span>01 — PFORGE</span>
          </div>
        </aside>
      </div>
    </main>
  );
}
