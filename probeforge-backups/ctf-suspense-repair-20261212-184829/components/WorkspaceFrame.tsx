"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import Sidebar from "./Sidebar";
import Topbar from "./Topbar";
import { useWorkspacePreferences } from "./WorkspacePreferencesProvider";

export default function WorkspaceFrame({
  children
}: {
  children: ReactNode;
}) {
  const { preferences, loaded } = useWorkspacePreferences();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const closeMobileMenu = useCallback(() => setMobileMenuOpen(false), []);

  const compact = loaded && preferences.compactLayout;

  useEffect(() => {
    if (!mobileMenuOpen) return;

    const previousOverflow = document.body.style.overflow;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMobileMenuOpen(false);
      }
    };

    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [mobileMenuOpen]);

  return (
    <div
      className="pf-app-shell min-h-screen overflow-x-clip bg-[#050816] text-white"
      data-copilot-enabled={preferences.copilotEnabled}
      data-notifications-enabled={preferences.notifications}
    >
      {mobileMenuOpen && (
        <button
          type="button"
          aria-label="Close navigation menu"
          onClick={closeMobileMenu}
          className="fixed inset-0 z-40 bg-black/70 backdrop-blur-sm lg:hidden"
        />
      )}

      <Sidebar
        mobileOpen={mobileMenuOpen}
        onClose={closeMobileMenu}
      />

      <div className="pf-main-shell min-h-screen w-full lg:ml-64 lg:w-[calc(100%-16rem)]">
        <Topbar onMenuClick={() => setMobileMenuOpen(true)} menuOpen={mobileMenuOpen} />

        <main
          className={`pf-main-content min-h-[calc(100vh-72px)] min-w-0 transition-all ${
            compact ? "p-3 sm:p-5" : "p-4 sm:p-5 md:p-8"
          }`}
        >
          {children}
        </main>
      </div>
    </div>
  );
}
