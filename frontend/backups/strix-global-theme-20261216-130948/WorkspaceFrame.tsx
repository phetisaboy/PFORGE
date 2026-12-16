"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import Sidebar from "./Sidebar";
import Topbar from "./Topbar";
import { useWorkspacePreferences } from "./WorkspacePreferencesProvider";

export default function WorkspaceFrame({ children }: { children: ReactNode }) {
  const { preferences, loaded } = useWorkspacePreferences();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const closeMobileMenu = useCallback(() => setMobileMenuOpen(false), []);
  const compact = loaded && preferences.compactLayout;

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const previousOverflow = document.body.style.overflow;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeMobileMenu();
    };
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [mobileMenuOpen, closeMobileMenu]);

  return (
    <div className="min-h-screen overflow-x-clip bg-[#050816] text-white" data-copilot-enabled={preferences.copilotEnabled} data-notifications-enabled={preferences.notifications}>
      {mobileMenuOpen && (
        <button type="button" aria-label="Close navigation menu" onClick={closeMobileMenu} className="fixed inset-0 z-40 bg-black/70 backdrop-blur-sm xl:hidden" />
      )}
      <Sidebar mobileOpen={mobileMenuOpen} onClose={closeMobileMenu} />
      <div className="min-h-screen w-full xl:ml-64 xl:w-[calc(100%-16rem)]">
        <Topbar onMenuClick={() => setMobileMenuOpen(true)} menuOpen={mobileMenuOpen} />
        <main className={`min-h-[calc(100vh-64px)] min-w-0 ${compact ? "p-3 sm:p-4" : "p-3 sm:p-5 lg:p-7"}`}>
          {children}
        </main>
      </div>
    </div>
  );
}
