"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect } from "react";

const groups = [
  {
    label: "Overview",
    items: [
      { name: "Home", href: "/", icon: "⌂", shortcut: "G H" },
      { name: "Dashboard", href: "/dashboard", icon: "▦", shortcut: "G O" }
    ]
  },
  {
    label: "Security Testing",
    items: [
      { name: "Pentests", href: "/pentests", icon: "◎", shortcut: "G P" },
      { name: "Issues", href: "/modules?view=issues", icon: "◇", shortcut: "G I" },
      { name: "PR Reviews", href: "/modules?view=pr-reviews", icon: "⌘", shortcut: "G R" }
    ]
  },
  {
    label: "Attack Surface",
    items: [
      { name: "Supply Chain", href: "/modules?view=supply-chain", icon: "⌁", shortcut: "G S" },
      { name: "Containers", href: "/modules?view=containers", icon: "▣", shortcut: "G T" },
      { name: "Repositories", href: "/modules?view=repositories", icon: "⌥", shortcut: "G E" },
      { name: "Domains", href: "/modules?view=domains", icon: "◎", shortcut: "G D" },
      { name: "Perimeter", href: "/modules?view=perimeter", icon: "◉", shortcut: "G V" },
      { name: "Asset Discovery", href: "/modules?view=asset-discovery", icon: "⌖", shortcut: "G A" }
    ]
  },
  {
    label: "Intelligence",
    items: [
      { name: "Knowledge", href: "/modules?view=knowledge", icon: "▤", shortcut: "G K" },
      { name: "Integrations", href: "/modules?view=integrations", icon: "⧉", shortcut: "G G" },
      { name: "API", href: "/modules?view=api", icon: "⌘", shortcut: "G Y" }
    ]
  },
  {
    label: "Learning & Research",
    items: [
      { name: "AI Pentest Agent", href: "/red-team", icon: "✳", shortcut: "" },
      { name: "CTF Arena", href: "/ctf-arena", icon: "⚑", shortcut: "" }
    ]
  }
];

function isActive(pathname: string, search: string, href: string) {
  const [targetPath, targetQuery] = href.split("?");
  if (pathname !== targetPath && !(targetPath !== "/" && pathname.startsWith(targetPath + "/"))) return false;
  if (!targetQuery) return pathname === targetPath;
  const targetView = new URLSearchParams(targetQuery).get("view");
  return new URLSearchParams(search).get("view") === targetView;
}

export default function Sidebar({
  mobileOpen,
  onClose
}: {
  mobileOpen: boolean;
  onClose: () => void;
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const search = searchParams.toString();

  useEffect(() => {
    onClose();
  }, [pathname, search, onClose]);

  return (
    <aside
      id="workspace-sidebar"
      aria-label="Main navigation"
      className={`fixed inset-y-0 left-0 z-50 flex h-[100dvh] w-[min(19rem,88vw)] flex-col border-r border-white/10 bg-[#080D1B] px-4 py-4 shadow-2xl transition-transform duration-300 ease-out xl:z-40 xl:w-64 xl:translate-x-0 xl:shadow-none ${
        mobileOpen ? "translate-x-0" : "-translate-x-full"
      }`}
    >
      <div className="mb-5 flex items-center justify-between gap-3 px-2">
        <Link href="/" onClick={onClose} className="min-w-0">
          <div className="text-[21px] font-black tracking-[0.12em] text-white">
            P<span className="text-blue-500">FORGE</span>
          </div>
          <div className="mt-1 text-[9px] font-semibold tracking-[0.22em] text-slate-500">
            SECURITY WORKSPACE
          </div>
        </Link>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close navigation"
          className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-white/10 text-xl text-slate-300 hover:bg-white/10 xl:hidden"
        >
          ×
        </button>
      </div>

      <button
        type="button"
        onClick={() => window.dispatchEvent(new CustomEvent("pforge:open-search"))}
        className="mb-5 flex w-full items-center gap-3 rounded-xl border border-white/10 bg-white/[0.035] px-3 py-2.5 text-left text-xs text-slate-400 hover:border-blue-500/40 hover:text-white"
      >
        <span className="text-base">⌕</span>
        <span className="flex-1">Find anything...</span>
        <kbd className="rounded border border-white/10 px-1.5 py-0.5 text-[9px]">Ctrl K</kbd>
      </button>

      <nav className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain pr-1">
        {groups.map((group) => (
          <section key={group.label}>
            <h2 className="mb-2 px-3 text-[9px] font-bold uppercase tracking-[0.2em] text-slate-600">
              {group.label}
            </h2>
            <div className="space-y-1">
              {group.items.map((item) => {
                const active = isActive(pathname, search, item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={onClose}
                    aria-current={active ? "page" : undefined}
                    className={`group flex min-h-10 items-center gap-3 rounded-lg px-3 py-2 text-[12px] transition ${
                      active
                        ? "border border-blue-500/20 bg-blue-500/10 text-blue-300"
                        : "text-slate-400 hover:bg-white/[0.05] hover:text-white"
                    }`}
                  >
                    <span className="w-5 text-center text-base">{item.icon}</span>
                    <span className="min-w-0 flex-1 truncate font-medium">{item.name}</span>
                    {item.shortcut && (
                      <kbd className="hidden rounded border border-white/[0.07] px-1 py-0.5 text-[8px] text-slate-600 2xl:inline">
                        {item.shortcut}
                      </kbd>
                    )}
                    {active && <span className="h-1.5 w-1.5 rounded-full bg-blue-400" />}
                  </Link>
                );
              })}
            </div>
          </section>
        ))}
      </nav>

      <div className="mt-4 border-t border-white/10 pt-3">
        <Link
          href="/modules?view=billing"
          onClick={onClose}
          className={`mb-1 flex items-center gap-3 rounded-lg px-3 py-2.5 text-xs ${
            isActive(pathname, search, "/modules?view=billing")
              ? "bg-blue-500/10 text-blue-300"
              : "text-slate-400 hover:bg-white/5 hover:text-white"
          }`}
        >
          <span className="w-5 text-center">◈</span>
          Billing & Usage
        </Link>
        <Link
          href="/modules?view=support"
          onClick={onClose}
          className="mb-1 flex items-center gap-3 rounded-lg px-3 py-2.5 text-xs text-slate-400 hover:bg-white/5 hover:text-white"
        >
          <span className="w-5 text-center">?</span>
          Support
        </Link>
        <Link
          href="/settings"
          onClick={onClose}
          className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-xs ${
            pathname.startsWith("/settings")
              ? "bg-blue-500/10 text-blue-300"
              : "text-slate-400 hover:bg-white/5 hover:text-white"
          }`}
        >
          <span className="w-5 text-center">⚙</span>
          Settings
        </Link>
        <div className="mt-3 flex items-center gap-2 rounded-xl border border-white/[0.07] bg-white/[0.025] p-3">
          <div className="grid h-8 w-8 place-items-center rounded-lg bg-blue-500/15 text-xs font-bold text-blue-300">P</div>
          <div className="min-w-0">
            <p className="truncate text-[11px] font-semibold text-slate-200">PFORGE Workspace</p>
            <p className="text-[9px] text-slate-500">Local environment</p>
          </div>
          <span className="ml-auto h-2 w-2 rounded-full bg-emerald-400" />
        </div>
      </div>
    </aside>
  );
}
