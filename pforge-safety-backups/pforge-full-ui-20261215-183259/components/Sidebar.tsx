"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";

type SidebarProps = {
  mobileOpen: boolean;
  onClose: () => void;
};

const groups = [
  {
    label: "OVERVIEW",
    items: [
      { label: "Home", href: "/", icon: "⌂", active: true },
    ],
  },
  {
    label: "SECURITY TESTING",
    items: [
      { label: "Pentests", href: "/red-team", icon: "◈", active: true },
      { label: "Issues", href: "/modules?view=issues", icon: "◇" },
      { label: "PR Reviews", href: "/modules?view=pr-reviews", icon: "⑂" },
    ],
  },
  {
    label: "ATTACK SURFACE",
    items: [
      { label: "Supply Chain", href: "/modules?view=supply-chain", icon: "⌘" },
      { label: "Containers", href: "/modules?view=containers", icon: "▣" },
      { label: "Repositories", href: "/modules?view=repositories", icon: "▤" },
      { label: "Domains", href: "/modules?view=domains", icon: "◎" },
      { label: "Perimeter", href: "/modules?view=perimeter", icon: "⌖" },
      { label: "Asset Discovery", href: "/modules?view=asset-discovery", icon: "◉" },
    ],
  },
  {
    label: "INTELLIGENCE",
    items: [
      { label: "Knowledge", href: "/modules?view=knowledge", icon: "▧" },
      { label: "Integrations", href: "/modules?view=integrations", icon: "⌁" },
      { label: "API", href: "/modules?view=api", icon: "〈〉" },
    ],
  },
  {
    label: "LEARNING",
    items: [
      { label: "CTF Arena", href: "/ctf-arena", icon: "⌑", active: true },
    ],
  },
];

export default function Sidebar({ mobileOpen, onClose }: SidebarProps) {
  const pathname = usePathname();

  useEffect(() => {
    if (mobileOpen) onClose();
  }, [pathname]);

  return (
    <>
      {mobileOpen && (
        <button
          type="button"
          aria-label="Close navigation"
          className="sidebar-overlay"
          onClick={onClose}
        />
      )}

      <aside className={`sidebar ${mobileOpen ? "sidebar-open" : ""}`}>
        <Link href="/" className="brand" onClick={onClose}>
          <span className="brand-mark">P</span>
          <span className="brand-copy">
            <strong>PFORGE</strong>
            <small>SECURITY WORKSPACE</small>
          </span>
        </Link>

        <div className="workspace-switcher">
          <span className="workspace-avatar">P</span>
          <span className="workspace-copy">
            <strong>Personal workspace</strong>
            <small>Local environment</small>
          </span>
          <span className="workspace-chevron">⌄</span>
        </div>

        <nav className="sidebar-nav" aria-label="Main navigation">
          {groups.map((group) => (
            <section className="nav-group" key={group.label}>
              <p className="nav-group-label">{group.label}</p>

              {group.items.map((item) => {
                const isActive =
                  item.active &&
                  (item.href === "/"
                    ? pathname === "/"
                    : pathname === item.href ||
                      pathname.startsWith(item.href + "/"));

                return (
                  <Link
                    key={item.label}
                    href={item.href}
                    onClick={onClose}
                    className={`nav-link ${isActive ? "nav-link-active" : ""}`}
                    aria-current={isActive ? "page" : undefined}
                  >
                    <span className="nav-icon" aria-hidden="true">
                      {item.icon}
                    </span>
                    <span>{item.label}</span>
                    {!item.active && (
                      <span className="nav-planned">PLANNED</span>
                    )}
                  </Link>
                );
              })}
            </section>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <Link
            href="/modules?view=billing"
            onClick={onClose}
            className="nav-link"
          >
            <span className="nav-icon">◫</span>
            <span>Billing &amp; Usage</span>
            <span className="nav-planned">PLANNED</span>
          </Link>

          <Link
            href="/settings"
            onClick={onClose}
            className={`nav-link ${
              pathname === "/settings" ? "nav-link-active" : ""
            }`}
          >
            <span className="nav-icon">⚙</span>
            <span>Settings</span>
          </Link>

          <div className="sidebar-footer">
            <span className="status-dot" />
            <span>Local environment</span>
            <span className="version-label">v0.1</span>
          </div>
        </div>
      </aside>
    </>
  );
}