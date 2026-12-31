"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect } from "react";

type SidebarProps = {
  mobileOpen: boolean;
  onClose: () => void;
};

const groups = [
  {
    label: "OVERVIEW",
    items: [
      { label: "Home", href: "/" },
      { label: "Dashboard", href: "/dashboard" },
    ],
  },
  {
    label: "SECURITY TESTING",
    items: [
      { label: "Pentests", href: "/pentests" },
      { label: "Issues", href: "/modules?view=issues" },
      { label: "PR Reviews", href: "/modules?view=pr-reviews" },
    ],
  },
  {
    label: "ATTACK SURFACE",
    items: [
      { label: "Supply Chain", href: "/modules?view=supply-chain" },
      { label: "Containers", href: "/modules?view=containers" },
      { label: "Repositories", href: "/modules?view=repositories" },
      { label: "Domains", href: "/modules?view=domains" },
      { label: "Perimeter", href: "/modules?view=perimeter" },
      { label: "Asset Discovery", href: "/modules?view=asset-discovery" },
    ],
  },
  {
    label: "INTELLIGENCE",
    items: [
      { label: "Knowledge", href: "/modules?view=knowledge" },
      { label: "Integrations", href: "/modules?view=integrations" },
      { label: "API", href: "/modules?view=api" },
    ],
  },
  {
    label: "LEARNING",
    items: [
      { label: "CTF Arena", href: "/ctf-arena" },
    ],
  },
];

export default function Sidebar({ mobileOpen, onClose }: SidebarProps) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const view = searchParams.get("view");

  useEffect(() => {
    if (mobileOpen) onClose();
  }, [pathname, searchParams, mobileOpen, onClose]);

  function isActive(href: string) {
    const [path, query] = href.split("?");
    if (pathname !== path) return false;
    if (!query) return pathname === path && !view;
    return new URLSearchParams(query).get("view") === view;
  }

  return (
    <aside
      className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-white/[0.08] bg-[#090e1b] transition-transform duration-200 lg:translate-x-0 ${
        mobileOpen ? "translate-x-0" : "-translate-x-full"
      }`}
    >
      <Link href="/" onClick={onClose} className="flex h-[72px] items-center gap-3 border-b border-white/[0.07] px-5">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-lg font-black text-white">P</span>
        <span>
          <strong className="block text-sm tracking-[0.18em] text-white">PFORGE</strong>
          <small className="text-[9px] tracking-[0.16em] text-slate-500">SECURITY WORKSPACE</small>
        </span>
      </Link>

      <div className="mx-3 mt-4 flex items-center gap-3 rounded-xl border border-white/[0.08] bg-white/[0.025] p-3">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-800 text-xs font-bold">P</span>
        <span className="min-w-0 flex-1">
          <strong className="block truncate text-xs text-slate-200">Personal workspace</strong>
          <small className="text-[10px] text-slate-500">Local environment</small>
        </span>
        <span className="text-xs text-slate-500">âŒ„</span>
      </div>

      <nav className="min-h-0 flex-1 space-y-6 overflow-y-auto px-3 py-5" aria-label="Main navigation">
        {groups.map((group) => (
          <section key={group.label}>
            <p className="mb-2 px-3 text-[9px] font-bold tracking-[0.18em] text-slate-600">{group.label}</p>
            <div className="space-y-1">
              {group.items.map((item) => {
                const active = isActive(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={onClose}
                    aria-current={active ? "page" : undefined}
                    className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-[12px] transition ${
                      active
                        ? "border border-blue-400/15 bg-blue-500/10 font-semibold text-blue-300"
                        : "text-slate-400 hover:bg-white/[0.045] hover:text-white"
                    }`}
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${active ? "bg-blue-400" : "bg-slate-700"}`} />
                    {item.label}
                  </Link>
                );
              })}
            </div>
          </section>
        ))}
      </nav>

      <div className="space-y-1 border-t border-white/[0.07] p-3">
        <Link
          href="/modules?view=billing"
          onClick={onClose}
          className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-xs ${
            view === "billing" ? "bg-blue-500/10 text-blue-300" : "text-slate-400 hover:bg-white/[0.04]"
          }`}
        >
          <span>â—ˆ</span> Billing &amp; Usage
        </Link>
        <Link
          href="/settings"
          onClick={onClose}
          className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-xs ${
            pathname === "/settings" ? "bg-blue-500/10 text-blue-300" : "text-slate-400 hover:bg-white/[0.04]"
          }`}
        >
          <span>âš™</span> Settings
        </Link>
        <div className="flex items-center gap-2 px-3 pb-1 pt-3 text-[10px] text-slate-600">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
          Local environment
          <span className="ml-auto">v0.2</span>
        </div>
      </div>
    </aside>
  );
}
