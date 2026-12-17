"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode
} from "react";
import { usePathname } from "next/navigation";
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
  const workspaceRef = useRef<HTMLDivElement>(null);
  const pathname = usePathname();

  const compact = loaded && preferences.compactLayout;
  const isAuthPage = pathname === "/login" || pathname === "/signup" || pathname === "/forgot-password";

  useEffect(() => {
    if (isAuthPage || !mobileMenuOpen) return;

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
  }, [mobileMenuOpen, isAuthPage]);

  useEffect(() => {
    if (isAuthPage) return;
    if (workspaceRef.current) {
      workspaceRef.current.scrollTop = 0;
    }
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }, [pathname, isAuthPage]);

  if (isAuthPage) {
    return <div className="min-h-dvh w-full overflow-y-auto bg-[#080808]">{children}</div>;
  }

  return (
    <div
      id="pforge-workspace-shell"
      className="flex h-dvh w-full overflow-hidden bg-[#080808] text-white"
      data-copilot-enabled={preferences.copilotEnabled}
      data-notifications-enabled={preferences.notifications}
    >
      {mobileMenuOpen && (
        <button
          type="button"
          aria-label="Close navigation menu"
          onClick={closeMobileMenu}
          className="fixed inset-0 z-40 bg-black/70 backdrop-blur-sm xl:hidden"
        />
      )}

      <Sidebar
        mobileOpen={mobileMenuOpen}
        onClose={closeMobileMenu}
      />

      <div
        ref={workspaceRef}
        className="relative flex h-dvh min-h-0 min-w-0 flex-1 flex-col overflow-x-hidden overflow-y-auto overscroll-y-contain"
      >
        <Topbar
          onMenuClick={() => setMobileMenuOpen(true)}
          menuOpen={mobileMenuOpen}
        />

        <main
          className={`min-h-[calc(100dvh-72px)] min-w-0 flex-1 ${
            compact ? "p-3 sm:p-5" : "p-4 sm:p-5 md:p-8"
          }`}
        >
          {children}
        </main>
      </div>
    </div>
  );
}