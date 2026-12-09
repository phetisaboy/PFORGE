"use client";

import { usePathname } from "next/navigation";

const pageTitles: Record<string, string> = {
  "/": "Dashboard",
  "/offensive-security": "Offensive Security",
  "/ctf-arena": "CTF Arena",
  "/linux-lab": "Linux Lab",
  "/learning-centre": "Learning Centre",
  "/settings": "Settings"
};

export default function Topbar({
  onMenuClick,
  menuOpen
}: {
  onMenuClick: () => void;
  menuOpen: boolean;
}) {
  const pathname = usePathname();

  const title =
    pageTitles[pathname] ||
    (pathname.startsWith("/offensive-security/")
      ? "Offensive Security"
      : "PROBEFORGE Workspace");

  return (
    <header className="sticky top-0 z-30 flex h-[72px] min-w-0 items-center justify-between gap-3 border-b border-white/10 bg-[#080D1B]/95 px-4 backdrop-blur-xl sm:px-5 md:px-8">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onMenuClick}
          aria-label="Open navigation menu"
          aria-controls="workspace-sidebar"
          aria-expanded={menuOpen}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.03] text-slate-200 transition hover:border-blue-500/40 hover:bg-blue-500/10 hover:text-white lg:hidden"
        >
          <svg
            width="21"
            height="21"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <path d="M4 6h16M4 12h16M4 18h16" />
          </svg>
        </button>

        <div className="min-w-0">
          <p className="hidden text-xs text-slate-500 sm:block">
            PROBEFORGE / Workspace
          </p>
          <h2 className="truncate text-base font-semibold text-white sm:mt-1 sm:text-lg">
            {title}
          </h2>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2 sm:gap-4">
        <div className="hidden items-center gap-2 rounded-full border border-emerald-500/20 bg-emerald-500/5 px-3 py-1.5 sm:flex">
          <span className="h-2 w-2 rounded-full bg-emerald-400" />
          <span className="text-xs text-emerald-400">
            Local Environment
          </span>
        </div>

        <div className="flex h-9 w-9 items-center justify-center rounded-full border border-blue-500/30 bg-blue-500/10 text-sm font-semibold text-blue-400">
          P
        </div>
      </div>
    </header>
  );
}