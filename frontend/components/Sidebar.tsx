"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect } from "react";

const groups = [
  {
    label: "Overview",
    items: [
      { name: "Home", href: "/", icon: "house", shortcut: "G H" },
      { name: "Dashboard", href: "/dashboard", icon: "layout-dashboard", shortcut: "G O" }
    ]
  },
  {
    label: "Security Testing",
    items: [
      { name: "AI Workspace", href: "/workspace", icon: "sparkles", shortcut: "G W" },
      { name: "Pentests", href: "/pentests", icon: "shield-check", shortcut: "G P" },
      { name: "Issues", href: "/modules?view=issues", icon: "bug", shortcut: "G I" },
      { name: "PR Reviews", href: "/modules?view=pr-reviews", icon: "git-pull-request", shortcut: "G R" }
    ]
  },
  {
    label: "Attack Surface",
    items: [
      { name: "Supply Chain", href: "/modules?view=supply-chain", icon: "package", shortcut: "G S" },
      { name: "Containers", href: "/modules?view=containers", icon: "container", shortcut: "G T" },
      { name: "Repositories", href: "/modules?view=repositories", icon: "folder-git-2", shortcut: "G E" },
      { name: "Domains", href: "/modules?view=domains", icon: "globe", shortcut: "G D" },
      { name: "Perimeter", href: "/modules?view=perimeter", icon: "shield", shortcut: "G V" },
      { name: "Asset Discovery", href: "/modules?view=asset-discovery", icon: "scan-search", shortcut: "G A" }
    ]
  },
  {
    label: "Intelligence",
    items: [
      { name: "Knowledge", href: "/modules?view=knowledge", icon: "book-open", shortcut: "G K" },
      { name: "Integrations", href: "/modules?view=integrations", icon: "plug", shortcut: "G G" },
      { name: "API", href: "/modules?view=api", icon: "code", shortcut: "G Y" }
    ]
  },
  {
    label: "Workspace",
    items: [
      { name: "Past Runs", href: "/workspace/history", icon: "history", shortcut: "" },
      { name: "Reports", href: "/reports", icon: "file-text", shortcut: "" },
      { name: "Members", href: "/workspace/members", icon: "users", shortcut: "" },
      { name: "Audit Logs", href: "/workspace/audit", icon: "history", shortcut: "" }
    ]
  },
  {
    label: "Learning & Research",
    items: [
      { name: "CTF Arena", href: "/ctf-arena", icon: "flag", shortcut: "" }
    ]
  }
];

const iconPaths: Record<string, string[]> = {
  house: ["M3 10.5 12 3l9 7.5", "M5 9v11h14V9", "M9 20v-6h6v6"],
  "layout-dashboard": ["M3 3h8v8H3z", "M13 3h8v5h-8z", "M13 10h8v11h-8z", "M3 13h8v8H3z"],
  "shield-check": ["M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11z", "m9 12 2 2 4-4"],
  sparkles: ["m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3z", "m19 14 .9 2.1L22 17l-2.1.9L19 20l-.9-2.1L16 17l2.1-.9L19 14z"],
  bug: ["M8 8h8v10a4 4 0 0 1-8 0z", "M12 8V5", "M9 5l3 3 3-3", "M4 13h4", "M16 13h4", "M4 18h4", "M16 18h4", "m5 7 3 2", "m19 7-3 2"],
  "git-pull-request": ["M6 3v12", "M18 9v12", "M6 7a2 2 0 1 0 0-4 2 2 0 0 0 0 4z", "M18 13a2 2 0 1 0 0-4 2 2 0 0 0 0 4z", "M6 15a2 2 0 1 0 0 4 2 2 0 0 0 0-4z", "M18 9a6 6 0 0 0-6-6h-2", "m13 1-3 2 3 2"],
  package: ["m12 3 9 5-9 5-9-5 9-5z", "M3 8v9l9 5 9-5V8", "M12 13v9", "m7.5 5.5 9 5"],
  container: ["M3 7h18v13H3z", "M7 7V4h10v3", "M7 11v2", "M12 11v2", "M17 11v2", "M3 16h18"],
  "folder-git-2": ["M3 5h7l2 2h9v12H3z", "M8 10v7", "M8 12h5", "M13 12v5", "M8 10a1 1 0 1 0 0-2 1 1 0 0 0 0 2z", "M13 18a1 1 0 1 0 0-2 1 1 0 0 0 0 2z"],
  globe: ["M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z", "M2 12h20", "M12 2a15 15 0 0 1 0 20", "M12 2a15 15 0 0 0 0 20"],
  shield: ["M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11z"],
  "scan-search": ["M3 7V5a2 2 0 0 1 2-2h2", "M17 3h2a2 2 0 0 1 2 2v2", "M21 17v2a2 2 0 0 1-2 2h-2", "M7 21H5a2 2 0 0 1-2-2v-2", "M8 11a3 3 0 1 0 6 0 3 3 0 0 0-6 0z", "m13 13 4 4"],
  "book-open": ["M2 4.5A2.5 2.5 0 0 1 4.5 2H12v19H4.5A2.5 2.5 0 0 0 2 23z", "M22 4.5A2.5 2.5 0 0 0 19.5 2H12v19h7.5A2.5 2.5 0 0 1 22 23z"],
  plug: ["M12 22v-5", "M9 8V2", "M15 8V2", "M6 8h12v4a6 6 0 0 1-12 0z"],
  code: ["m8 17-5-5 5-5", "m16 7 5 5-5 5", "m14 4-4 16"],
  flag: ["M4 22V4", "M4 4c5-4 10 4 16 0v12c-6 4-11-4-16 0"],
  users: ["M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2", "M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z", "M20 21v-2a4 4 0 0 0-3-3.87", "M16 3.13a4 4 0 0 1 0 7.75"],
  history: ["M3 12a9 9 0 1 0 2.6-6.4L3 8", "M3 3v5h5", "M12 7v5l3 2"],
  "file-text": ["M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z", "M14 2v6h6", "M8 13h8", "M8 17h8"],
  "credit-card": ["M2 5h20v14H2z", "M2 10h20", "M6 15h4"],
  "life-buoy": ["M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z", "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z", "m5 5 4 4", "m15 15 4 4", "m19 5-4 4", "m9 15-4 4"],
  settings: ["M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z", "M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-1.7 2.9-.2-.1a1.7 1.7 0 0 0-1.8.1l-.2.1h-3.4l-.1-.2a1.7 1.7 0 0 0-1.5-1l-.2-.1-1.7-2.9.1-.2a1.7 1.7 0 0 0-.3-1.8l-.1-.2v-3.4l.2-.1a1.7 1.7 0 0 0 1-1.5l.1-.2 2.9-1.7.2.1a1.7 1.7 0 0 0 1.8-.3l.2-.1h3.4l.1.2a1.7 1.7 0 0 0 1.5 1l.2.1 1.7 2.9-.1.2a1.7 1.7 0 0 0 .3 1.8l.1.2v3.4z"],
  search: ["M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16z", "m21 21-4.3-4.3"],
  "chevrons-up-down": ["m7 15 5 5 5-5", "m7 9 5-5 5 5"]
};

function SidebarIcon({ name, size = 16 }: { name: string; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="shrink-0"
    >
      {(iconPaths[name] || iconPaths.code).map((path, index) => (
        <path key={index} d={path} />
      ))}
    </svg>
  );
}

function isActive(pathname: string, search: string, href: string) {
  const [targetPath, targetQuery] = href.split("?");
  if (
    pathname !== targetPath &&
    !(targetPath !== "/" && pathname.startsWith(targetPath + "/"))
  ) return false;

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
      className={`fixed inset-y-0 left-0 z-50 flex h-[100dvh] w-[min(19rem,88vw)] flex-col overflow-hidden border-r border-white/[0.08] bg-black px-2 py-3 shadow-2xl transition-transform duration-300 ease-out xl:sticky xl:top-0 xl:z-40 xl:h-screen xl:w-44 xl:translate-x-0 xl:shadow-none ${
        mobileOpen ? "translate-x-0" : "-translate-x-full"
      }`}
    >
      <header className="mb-3 flex h-11 shrink-0 items-center px-1">
        <Link
          href="/"
          onClick={onClose}
          className="flex min-w-0 flex-1 items-center gap-2 rounded-md px-2 py-2 transition-colors hover:bg-white/[0.06]"
        >
          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-emerald-400 to-neutral-500 text-[10px] font-bold text-white">
            P
          </span>
          <span className="truncate text-sm font-medium text-[#ededed]">PFORGE</span>
          <span className="flex h-5 shrink-0 items-center rounded bg-white/[0.08] px-2 text-[11px] font-medium text-[#888]">
            Local
          </span>
        </Link>
        <span className="px-1.5 text-[#666]">
          <SidebarIcon name="chevrons-up-down" size={15} />
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close navigation"
          className="ml-1 grid h-8 w-8 shrink-0 place-items-center rounded-md text-lg text-[#888] transition-colors hover:bg-white/[0.06] hover:text-white xl:hidden"
        >
          ×
        </button>
      </header>

      <button
        type="button"
        onClick={() => window.dispatchEvent(new CustomEvent("pforge:open-search"))}
        className="mb-4 flex h-9 w-full shrink-0 items-center gap-3 rounded-md border border-white/[0.08] bg-white/[0.025] px-3 text-left text-xs text-[#888] transition-colors hover:bg-white/[0.06] hover:text-[#ededed]"
      >
        <SidebarIcon name="search" size={15} />
        <span className="flex-1">Find anything...</span>
        <kbd className="rounded border border-white/[0.1] px-1.5 py-0.5 text-[9px] text-[#666]">Ctrl K</kbd>
      </button>

      <nav className="min-h-0 flex-1 space-y-4 overflow-y-auto overflow-x-hidden pb-5">
        {groups.map((group) => (
          <section key={group.label}>
            <h2 className="mb-1.5 px-3 text-[10px] font-medium uppercase tracking-[0.13em] text-[#666]">
              {group.label}
            </h2>
            <div className="flex flex-col gap-px">
              {group.items.map((item) => {
                const active = isActive(pathname, search, item.href);

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={onClose}
                    aria-current={active ? "page" : undefined}
                    className={`group flex h-9 w-full items-center rounded-md transition-colors ${
                      active
                        ? "bg-white/[0.12] text-white"
                        : "text-[#888] hover:bg-white/[0.06] hover:text-[#ededed]"
                    }`}
                  >
                    <span className="grid h-9 w-9 shrink-0 place-items-center">
                      <SidebarIcon name={item.icon} size={16} />
                    </span>
                    <span className="min-w-0 flex-1 truncate pr-2 text-left text-[13px] font-medium">
                      {item.name}
                    </span>
                    {item.shortcut && (
                      <kbd className="mr-2 hidden rounded border border-white/[0.08] px-1 py-0.5 text-[9px] text-[#666] 2xl:inline">
                        {item.shortcut}
                      </kbd>
                    )}
                    {active && (
                      <span className="mr-2 h-1.5 w-1.5 shrink-0 rounded-full bg-white/80" />
                    )}
                  </Link>
                );
              })}
            </div>
          </section>
        ))}
      </nav>

      <footer className="mt-2 shrink-0 border-t border-white/[0.08] pt-2">
        <Link
          href="/modules?view=billing"
          onClick={onClose}
          aria-current={isActive(pathname, search, "/modules?view=billing") ? "page" : undefined}
          className={`mb-px flex h-9 items-center rounded-md transition-colors ${
            isActive(pathname, search, "/modules?view=billing")
              ? "bg-white/[0.12] text-white"
              : "text-[#888] hover:bg-white/[0.06] hover:text-[#ededed]"
          }`}
        >
          <span className="grid h-9 w-9 shrink-0 place-items-center">
            <SidebarIcon name="credit-card" />
          </span>
          <span className="text-[13px] font-medium">Billing & Usage</span>
        </Link>

        <Link
          href="/modules?view=support"
          onClick={onClose}
          aria-current={isActive(pathname, search, "/modules?view=support") ? "page" : undefined}
          className={`mb-px flex h-9 items-center rounded-md transition-colors ${
            isActive(pathname, search, "/modules?view=support")
              ? "bg-white/[0.12] text-white"
              : "text-[#888] hover:bg-white/[0.06] hover:text-[#ededed]"
          }`}
        >
          <span className="grid h-9 w-9 shrink-0 place-items-center">
            <SidebarIcon name="life-buoy" />
          </span>
          <span className="text-[13px] font-medium">Support</span>
        </Link>

        <Link
          href="/settings"
          onClick={onClose}
          aria-current={pathname.startsWith("/settings") ? "page" : undefined}
          className={`flex h-9 items-center rounded-md transition-colors ${
            pathname.startsWith("/settings")
              ? "bg-white/[0.12] text-white"
              : "text-[#888] hover:bg-white/[0.06] hover:text-[#ededed]"
          }`}
        >
          <span className="grid h-9 w-9 shrink-0 place-items-center">
            <SidebarIcon name="settings" />
          </span>
          <span className="text-[13px] font-medium">Settings</span>
        </Link>

        <div className="mt-3 flex items-center gap-2 rounded-md px-2 py-2 transition-colors hover:bg-white/[0.04]">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-emerald-400 to-neutral-500 text-xs font-semibold text-white">
            P
          </span>
          <div className="min-w-0">
            <p className="truncate text-[12px] font-medium text-[#ededed]">PFORGE Workspace</p>
            <p className="text-[11px] text-[#666]">Local environment</p>
          </div>
          <span className="ml-auto h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
        </div>
      </footer>
    </aside>
  );
}