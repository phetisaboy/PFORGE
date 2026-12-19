"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

const sections = [
  { label: "General", href: "/settings", description: "Workspace and interface preferences" },
  { label: "Audit Logs", href: "/settings/audit", description: "Workspace activity history" },
  { label: "Members", href: "/settings/members", description: "People, roles and permissions" },
  { label: "Trust Page", href: "/settings/trust", description: "Security and privacy information" },
  { label: "Billing", href: "/modules?view=billing", description: "Credits, usage and billing" },
  { label: "Help & Support", href: "/modules?view=support", description: "Help and support requests" },
];

export default function SettingsLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  return (
    <div className="mx-auto w-full max-w-[1440px] space-y-6">
      <header className="border-b border-white/[0.08] pb-5">
        <p className="text-xs font-medium uppercase tracking-[0.16em] text-neutral-500">Workspace</p>
        <h1 className="mt-2 text-2xl font-semibold text-white">Settings</h1>
        <p className="mt-1 text-sm text-neutral-400">Manage your workspace, access, billing and preferences.</p>
      </header>
      <div className="grid gap-6 lg:grid-cols-[220px_minmax(0,1fr)]">
        <aside aria-label="Settings navigation" className="h-fit rounded-xl border border-white/[0.08] bg-[#0b0b0b] p-2 lg:sticky lg:top-5">
          <nav className="grid grid-cols-2 gap-1 sm:grid-cols-3 lg:grid-cols-1">
            {sections.map((section) => {
              const [targetPath, targetQuery] = section.href.split("?");
              const targetView = targetQuery ? new URLSearchParams(targetQuery).get("view") : null;
              const active = targetPath === "/settings"
                ? pathname === "/settings"
                : targetView
                  ? pathname === targetPath && searchParams.get("view") === targetView
                  : pathname === targetPath || pathname.startsWith(targetPath + "/");
              return (
                <Link key={section.href} href={section.href}
                  className={`rounded-lg px-3 py-3 transition-colors ${active ? "bg-white/[0.10] text-white" : "text-neutral-400 hover:bg-white/[0.05] hover:text-white"}`}>
                  <span className="block text-sm font-medium">{section.label}</span>
                  <span className="mt-1 hidden text-[11px] leading-4 text-neutral-500 lg:block">{section.description}</span>
                </Link>
              );
            })}
          </nav>
        </aside>
        <div className="min-w-0">{children}</div>
      </div>
    </div>
  );
}
