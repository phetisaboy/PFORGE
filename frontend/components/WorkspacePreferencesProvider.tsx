"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode
} from "react";

export const STORAGE_KEY = "probeforge-workspace-settings";

export type Preferences = {
  copilotEnabled: boolean;
  notifications: boolean;
  compactLayout: boolean;
  confirmActions: boolean;
};

export const defaults: Preferences = {
  copilotEnabled: true,
  notifications: false,
  compactLayout: false,
  confirmActions: true
};

type PreferencesContextValue = {
  preferences: Preferences;
  loaded: boolean;
  saved: boolean;
  update: (key: keyof Preferences, value: boolean) => void;
  reset: () => void;
};

const PreferencesContext = createContext<PreferencesContextValue | null>(null);

function validatePreferences(value: unknown): Preferences {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return defaults;
  }

  const stored = value as Record<string, unknown>;

  return {
    copilotEnabled:
      typeof stored.copilotEnabled === "boolean"
        ? stored.copilotEnabled
        : defaults.copilotEnabled,
    notifications:
      typeof stored.notifications === "boolean"
        ? stored.notifications
        : defaults.notifications,
    compactLayout:
      typeof stored.compactLayout === "boolean"
        ? stored.compactLayout
        : defaults.compactLayout,
    confirmActions:
      typeof stored.confirmActions === "boolean"
        ? stored.confirmActions
        : defaults.confirmActions
  };
}

export function WorkspacePreferencesProvider({
  children
}: {
  children: ReactNode;
}) {
  const [preferences, setPreferences] = useState<Preferences>(defaults);
  const [loaded, setLoaded] = useState(false);
  const [saved, setSaved] = useState(false);

  /* eslint-disable react-hooks/set-state-in-effect -- Hydrate browser-specific preferences and cross-tab changes. */
  useEffect(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);

      if (stored) {
        setPreferences(validatePreferences(JSON.parse(stored)));
      }
    } catch {
      setPreferences(defaults);
    } finally {
      setLoaded(true);
    }

    const handleStorage = (event: StorageEvent) => {
      if (event.key !== STORAGE_KEY) return;

      try {
        setPreferences(
          event.newValue ? validatePreferences(JSON.parse(event.newValue)) : defaults
        );
      } catch {
        setPreferences(defaults);
      }
    };

    window.addEventListener("storage", handleStorage);

    return () => window.removeEventListener("storage", handleStorage);
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect */

  const update = (key: keyof Preferences, value: boolean) => {
    const next = { ...preferences, [key]: value };

    setPreferences(next);

    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      setSaved(true);
    } catch {
      setSaved(false);
    }
  };

  const reset = () => {
    setPreferences(defaults);

    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(defaults));
      setSaved(true);
    } catch {
      setSaved(false);
    }
  };

  return (
    <PreferencesContext.Provider
      value={{ preferences, loaded, saved, update, reset }}
    >
      {children}
    </PreferencesContext.Provider>
  );
}

export function useWorkspacePreferences() {
  const context = useContext(PreferencesContext);

  if (!context) {
    throw new Error(
      "useWorkspacePreferences must be used inside WorkspacePreferencesProvider"
    );
  }

  return context;
}