"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { signOut } from "@/app/auth/actions";
import WorkspaceCreditBalance from "./WorkspaceCreditBalance";

const titles: Record<string, string> = {
  "/": "Home",
  "/dashboard": "Dashboard",
  "/pentests": "Pentests",
  "/workspace": "AI Workspace",
  "/red-team": "AI Pentest Agent",
  "/ctf-arena": "CTF Arena",
  "/settings": "Settings"
};

const moduleTitles: Record<string, string> = {
  issues: "Issues",
  "pr-reviews": "PR Reviews",
  "supply-chain": "Supply Chain",
  containers: "Containers",
  repositories: "Repositories",
  domains: "Domains",
  perimeter: "Perimeter",
  "asset-discovery": "Asset Discovery",
  knowledge: "Knowledge",
  integrations: "Integrations",
  api: "API",
  billing: "Billing & Usage",
  support: "Support",
  onboarding: "Workspace onboarding"
};

export default function Topbar({
  onMenuClick,
  menuOpen
}: {
  onMenuClick: () => void;
  menuOpen: boolean;
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [searchOpen, setSearchOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const accountMenuRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");

  const title = useMemo(() => {
    if (pathname === "/modules") return moduleTitles[searchParams.get("view") || ""] || "Workspace";
    return titles[pathname] || (pathname.startsWith("/ctf-arena/") ? "CTF Arena" : "PFORGE Workspace");
  }, [pathname, searchParams]);

  useEffect(() => {
    const open = () => setSearchOpen(true);
    const keydown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSearchOpen(true);
      }
      if (event.key === "Escape") {
        setSearchOpen(false);
        setAccountOpen(false);
      }
    };
    window.addEventListener("pforge:open-search", open);
    window.addEventListener("keydown", keydown);
    return () => {
      window.removeEventListener("pforge:open-search", open);
      window.removeEventListener("keydown", keydown);
    };
  }, []);

  useEffect(() => {
    if (!accountOpen) return;

    const handlePointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !accountMenuRef.current?.contains(event.target)) {
        setAccountOpen(false);
      }
    };

    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [accountOpen]);

  const destinations = [
    { label: "Home", href: "/" },
    { label: "Dashboard", href: "/dashboard" },
    { label: "AI Workspace", href: "/workspace" },
    { label: "Pentests", href: "/pentests" },
    { label: "Issues", href: "/modules?view=issues" },
    { label: "PR Reviews", href: "/modules?view=pr-reviews" },
    { label: "Integrations", href: "/modules?view=integrations" },
    
    { label: "CTF Arena", href: "/ctf-arena" },
    { label: "Settings", href: "/settings" }
  ];
  const filtered = destinations.filter((item) => item.label.toLowerCase().includes(query.toLowerCase()));

  return (
    <>
      <header className="sticky top-0 z-30 flex h-16 min-w-0 items-center justify-between gap-3 border-b border-white/10 bg-[#080808]/95 px-3 backdrop-blur-xl sm:px-5 xl:px-7">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={onMenuClick}
            aria-label="Open workspace navigation"
            aria-controls="workspace-sidebar"
            aria-expanded={menuOpen}
            className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-white/10 bg-white/[0.03] text-slate-200 hover:border-white/20 hover:bg-white/[0.06] xl:hidden"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>
          <div className="min-w-0">
            <p className="hidden text-[9px] font-semibold uppercase tracking-[0.18em] text-slate-600 sm:block">PFORGE / Workspace</p>
            <h1 className="truncate text-sm font-semibold text-white sm:mt-1 sm:text-base">{title}</h1>
            <div className="mt-1"><WorkspaceCreditBalance /></div>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            className="flex h-9 items-center gap-2 rounded-lg border border-white/10 bg-white/[0.025] px-3 text-[11px] text-slate-400 hover:border-neutral-500/40 hover:text-white"
          >
            <span>⌕</span><span className="hidden sm:inline">Find</span><kbd className="hidden rounded border border-white/10 px-1.5 py-0.5 text-[9px] sm:inline">Ctrl K</kbd>
          </button>
          <span className="hidden items-center gap-2 rounded-full border border-emerald-500/20 bg-emerald-500/5 px-3 py-1.5 text-[10px] text-emerald-400 md:flex">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> Local workspace
          </span>
          <div className="relative" ref={accountMenuRef}>
            <button
              type="button"
              aria-label="Workspace account menu"
              aria-haspopup="menu"
              aria-expanded={accountOpen}
              aria-controls="pforge-account-menu"
              onClick={() => setAccountOpen((open) => !open)}
              className="grid h-9 w-9 place-items-center rounded-full border border-neutral-500/30 bg-neutral-500/10 text-xs font-bold text-neutral-300 hover:border-neutral-400/60 hover:text-white"
            >
              P
            </button>
            {accountOpen && (
              <div
                id="pforge-account-menu"
                role="menu"
                aria-label="Account actions"
                className="absolute right-0 top-12 z-[90] w-[min(18rem,calc(100vw-1.5rem))] rounded-xl border border-white/10 bg-[#0D1424] p-2 shadow-2xl"
              >
                <div className="border-b border-white/10 px-3 py-2">
                  <p className="text-xs font-semibold text-white">PROBEFORGE account</p>
                  <p className="mt-1 text-[11px] text-slate-500">Manage your signed-in session</p>
                </div>
                <a
                  href="/account"
                  role="menuitem"
                  onClick={() => setAccountOpen(false)}
                  className="block rounded-lg px-3 py-2.5 text-xs text-slate-300 hover:bg-white/[0.06] hover:text-white"
                >
                  Profile & security
                </a>
                <a
                  href="/settings"
                  role="menuitem"
                  onClick={() => setAccountOpen(false)}
                  className="mt-1 block rounded-lg px-3 py-2.5 text-xs text-slate-300 hover:bg-white/[0.06] hover:text-white"
                >
                  Settings
                </a>
                <form action={signOut}>
                  <button
                    type="submit"
                    role="menuitem"
                    className="w-full rounded-lg px-3 py-2.5 text-left text-xs font-medium text-red-300 hover:bg-red-400/10"
                  >
                    Sign out
                  </button>
                </form>
              </div>
            )}
          </div>
        </div>
      </header>

      {searchOpen && (
        <div className="fixed inset-0 z-[80] flex items-start justify-center bg-black/70 px-3 pt-[12vh] backdrop-blur-sm" onMouseDown={(event) => { if (event.target === event.currentTarget) setSearchOpen(false); }}>
          <div role="dialog" aria-modal="true" aria-label="Search workspace" className="w-full max-w-xl overflow-hidden rounded-2xl border border-white/10 bg-[#0D1424] shadow-2xl">
            <div className="flex items-center gap-3 border-b border-white/10 px-4">
              <span className="text-lg text-slate-500">⌕</span>
              <input autoFocus value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search workspace pages..." className="h-14 min-w-0 flex-1 bg-transparent text-sm text-white outline-none placeholder:text-slate-600" />
              <kbd className="rounded border border-white/10 px-2 py-1 text-[9px] text-slate-500">ESC</kbd>
            </div>
            <div className="max-h-[55vh] overflow-y-auto p-2">
              {filtered.map((item) => (
                <a key={item.href} href={item.href} onClick={() => setSearchOpen(false)} className="flex items-center justify-between rounded-lg px-3 py-3 text-xs text-slate-300 hover:bg-neutral-500/10 hover:text-white">
                  {item.label}<span className="text-slate-600">↗</span>
                </a>
              ))}
              {filtered.length === 0 && <p className="p-5 text-center text-xs text-slate-500">No matching workspace pages.</p>}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
