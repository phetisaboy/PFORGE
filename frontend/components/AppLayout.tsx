import type { ReactNode } from "react";
import WorkspaceFrame from "./WorkspaceFrame";
import { WorkspacePreferencesProvider } from "./WorkspacePreferencesProvider";

export default function AppLayout({
  children
}: {
  children: ReactNode;
}) {
  return (
    <WorkspacePreferencesProvider>
      <WorkspaceFrame>{children}</WorkspaceFrame>
    </WorkspacePreferencesProvider>
  );
}