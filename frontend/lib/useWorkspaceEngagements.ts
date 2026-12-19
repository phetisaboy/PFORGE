"use client";

import { useEffect, useState } from "react";

export type WorkspaceEngagementRecord = {
  id: string;
  name: string;
  status: string;
  created_at: string;
  data: Record<string, unknown>;
};

type Workspace = { id: string; name: string; role: string };
type StorageMode = "loading" | "cloud" | "local";

const LEGACY_KEY = "probeforge-ai-pentest-agent-v1";
const ACTIVE_WORKSPACE_KEY = "pforge-active-workspace-v1";

function readLegacyRecords(): WorkspaceEngagementRecord[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(LEGACY_KEY) || "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is Record<string, unknown> =>
      !!item && typeof item === "object" && !Array.isArray(item)
    ).map((item, index) => {
      const data = item as Record<string, unknown>;
      return {
        id: typeof data.id === "string" ? data.id : `local-${index}`,
        name: typeof data.name === "string" ? data.name : "Untitled engagement",
        status: typeof data.status === "string" ? data.status : "Active",
        created_at: typeof data.createdAt === "string" ? data.createdAt : "",
        data,
      };
    });
  } catch {
    return [];
  }
}

export function useWorkspaceEngagements() {
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [workspaceId, setWorkspaceId] = useState("");
  const [engagements, setEngagements] = useState<WorkspaceEngagementRecord[]>([]);
  const [mode, setMode] = useState<StorageMode>("loading");
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function loadWorkspaces() {
      try {
        const response = await fetch("/api/workspaces", { cache: "no-store" });
        const payload = await response.json() as {
          error?: string;
          workspaces?: Workspace[];
        };
        if (!response.ok) throw new Error(payload.error || "Workspace access is unavailable.");
        const available = Array.isArray(payload.workspaces) ? payload.workspaces : [];
        if (!available.length) throw new Error("No workspace is available for this account.");
        if (cancelled) return;
        const preferredId = localStorage.getItem(ACTIVE_WORKSPACE_KEY);
        const selected = available.find((workspace) => workspace.id === preferredId) || available[0];
        setWorkspaces(available);
        setWorkspaceId(selected.id);
        localStorage.setItem(ACTIVE_WORKSPACE_KEY, selected.id);
        setMode("cloud");
      } catch (cause) {
        if (cancelled) return;
        setEngagements(readLegacyRecords());
        setMode("local");
        setLoaded(true);
        setError(cause instanceof Error
          ? `${cause.message} Showing browser-local records; they are not synced.`
          : "Cloud workspace access is unavailable. Showing browser-local records; they are not synced.");
      }
    }

    void loadWorkspaces();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (mode !== "cloud" || !workspaceId) return;
    let cancelled = false;

    async function loadEngagements() {
      setLoaded(false);
      try {
        const response = await fetch(
          `/api/engagements?workspaceId=${encodeURIComponent(workspaceId)}`,
          { cache: "no-store" }
        );
        const payload = await response.json() as {
          error?: string;
          engagements?: WorkspaceEngagementRecord[];
        };
        if (!response.ok) throw new Error(payload.error || "Engagement records could not be loaded.");
        if (cancelled) return;
        setEngagements(Array.isArray(payload.engagements) ? payload.engagements : []);
        setError("");
      } catch (cause) {
        if (!cancelled) {
          setEngagements([]);
          setError(cause instanceof Error ? cause.message : "Engagement records could not be loaded.");
        }
      } finally {
        if (!cancelled) setLoaded(true);
      }
    }

    void loadEngagements();
    window.addEventListener("focus", loadEngagements);
    return () => {
      cancelled = true;
      window.removeEventListener("focus", loadEngagements);
    };
  }, [mode, workspaceId]);

  useEffect(() => {
    if (mode !== "local") return;
    const refreshLocalRecords = () => setEngagements(readLegacyRecords());
    window.addEventListener("focus", refreshLocalRecords);
    window.addEventListener("storage", refreshLocalRecords);
    return () => {
      window.removeEventListener("focus", refreshLocalRecords);
      window.removeEventListener("storage", refreshLocalRecords);
    };
  }, [mode]);

  function selectWorkspace(nextWorkspaceId: string) {
    if (nextWorkspaceId === workspaceId) return;
    setLoaded(false);
    setEngagements([]);
    setError("");
    setWorkspaceId(nextWorkspaceId);
    try {
      localStorage.setItem(ACTIVE_WORKSPACE_KEY, nextWorkspaceId);
    } catch {
      // Workspace selection remains available for this session.
    }
  }

  return {
    workspaces,
    workspaceId,
    setWorkspaceId: selectWorkspace,
    engagements,
    mode,
    loaded,
    error,
  };
}
