"use client";

import { usePathname } from "next/navigation";

type TopbarProps = {
  onMenuClick: () => void;
  menuOpen: boolean;
};

const pageTitles: Record<string, string> = {
  "/": "Home",
  "/red-team": "Pentests",
  "/ctf-arena": "CTF Arena",
  "/settings": "Settings",
  "/modules": "Workspace module",
};

export default function Topbar({ onMenuClick, menuOpen }: TopbarProps) {
  const pathname = usePathname();
  const title = pageTitles[pathname] || "Security workspace";

  return (
    <header className="topbar">
      <div className="topbar-left">
        <button
          type="button"
          className="mobile-menu-button"
          onClick={onMenuClick}
          aria-label={menuOpen ? "Navigation open" : "Open navigation"}
          aria-expanded={menuOpen}
        >
          <span />
          <span />
          <span />
        </button>

        <div className="breadcrumb">
          <span className="breadcrumb-root">PFORGE</span>
          <span className="breadcrumb-separator">/</span>
          <span className="breadcrumb-current">{title}</span>
        </div>
      </div>

      <div className="topbar-right">
        <span className="environment-pill">
          <span className="status-dot" />
          LOCAL
        </span>
        <div className="topbar-avatar" title="Personal workspace">P</div>
      </div>
    </header>
  );
}