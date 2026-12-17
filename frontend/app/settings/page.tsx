"use client";

import { useWorkspacePreferences, type Preferences } from "../../components/WorkspacePreferencesProvider";
import WorkspaceManager from "../../components/WorkspaceManager";

function PreferenceRow({
  title,
  description,
  checked,
  onChange
}: {
  title: string;
  description: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-5 border-t border-white/10 py-5">
      <div className="min-w-0">
        <p className="text-sm font-semibold text-slate-200">{title}</p>
        <p className="mt-1 max-w-xl text-xs leading-5 text-slate-500">
          {description}
        </p>
      </div>

      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={title}
        onClick={() => onChange(!checked)}
        className={`relative h-6 w-11 shrink-0 rounded-full transition ${
          checked ? "bg-neutral-600" : "bg-slate-700"
        }`}
      >
        <span
          className={`absolute top-1 h-4 w-4 rounded-full bg-white transition-all ${
            checked ? "left-6" : "left-1"
          }`}
        />
      </button>
    </div>
  );
}

function StatusCard({
  label,
  value,
  detail
}: {
  label: string;
  value: string;
  detail: string;
}) {
  return (
    <div className="rounded-xl border border-white/10 bg-[#0B1220] p-4">
      <p className="text-xs text-slate-500">{label}</p>
      <p className="mt-2 text-sm font-semibold text-white">{value}</p>
      <p className="mt-1 text-xs text-slate-500">{detail}</p>
    </div>
  );
}

export default function SettingsPage() {
  const { preferences, loaded, saved, update, reset } =
    useWorkspacePreferences();

  const change = (key: keyof Preferences, value: boolean) => {
    update(key, value);
  };

  const handleReset = () => {
    if (
      preferences.confirmActions &&
      !window.confirm("Reset all PROBEFORGE workspace preferences to their defaults?")
    ) {
      return;
    }

    reset();
  };

  if (!loaded) {
    return (
      <main className="mx-auto max-w-5xl">
        <div className="rounded-2xl border border-white/10 bg-[#10182A] p-6 text-sm text-slate-400">
          Loading workspace preferences...
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-5xl space-y-7">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-neutral-400">
          Workspace configuration
        </p>
        <h1 className="mt-2 text-3xl font-bold text-white">Settings</h1>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-400">
          Configure your PROBEFORGE workspace preferences, review application
          configuration, and understand how your local settings are stored.
        </p>
      </header>

      <WorkspaceManager />

      <section className="rounded-2xl border border-white/10 bg-[#10182A] p-5 sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold text-white">Workspace overview</h2>
            <p className="mt-1 text-sm text-slate-400">
              Current application environment.
            </p>
          </div>
          <span className="rounded-full border border-emerald-500/20 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-300">
            Local environment
          </span>
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          <StatusCard
            label="Application"
            value="PROBEFORGE"
            detail="AI Security Workstation"
          />
          <StatusCard
            label="Preferences"
            value="Browser storage"
            detail="Saved on this device"
          />
        </div>
      </section>

      <section className="rounded-2xl border border-white/10 bg-[#10182A] p-5 sm:p-6">
        <div>
          <h2 className="font-semibold text-white">Interface preferences</h2>
          <p className="mt-1 text-sm text-slate-400">
            Changes are saved automatically in this browser.
          </p>
        </div>

        <div className="mt-3">
          <PreferenceRow
            title="AI Copilot visibility"
            description="Save your preference for showing the Copilot panel in components that support this setting."
            checked={preferences.copilotEnabled}
            onChange={value => change("copilotEnabled", value)}
          />

          <PreferenceRow
            title="Notifications"
            description="Save your preference for in-app notification indicators where notification support is available."
            checked={preferences.notifications}
            onChange={value => change("notifications", value)}
          />

          <PreferenceRow
            title="Compact layout"
            description="Reduce the main workspace content spacing throughout the application."
            checked={preferences.compactLayout}
            onChange={value => change("compactLayout", value)}
          />

          <PreferenceRow
            title="Confirm important actions"
            description="Keep confirmation prompts enabled for important actions in components that support this preference."
            checked={preferences.confirmActions}
            onChange={value => change("confirmActions", value)}
          />
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
          <p aria-live="polite" className="text-xs text-slate-400">
            {saved
              ? "Your preferences have been saved."
              : "Your current preferences are loaded."}
          </p>

          <button
            type="button"
            onClick={handleReset}
            className="rounded-lg border border-white/10 px-4 py-2 text-xs font-semibold text-slate-300 transition hover:border-neutral-500/50 hover:text-white"
          >
            Reset to defaults
          </button>
        </div>
      </section>

      <section className="rounded-2xl border border-white/10 bg-[#10182A] p-5 sm:p-6">
        <h2 className="font-semibold text-white">AI provider configuration</h2>
        <p className="mt-2 text-sm leading-6 text-slate-400">
          AI provider credentials are managed through server-side environment
          configuration. They are not displayed or stored in this browser.
          The Bug Bounty Research assistant uses its server-side configuration.
        </p>

        <div className="mt-4 rounded-xl border border-neutral-500/20 bg-neutral-500/[0.06] p-4">
          <p className="text-xs font-semibold text-neutral-300">
            Credential security
          </p>
          <p className="mt-1 text-xs leading-5 text-slate-400">
            Never paste private API keys into frontend settings, browser
            storage, screenshots, or public source code. Keep provider keys
            in server-only environment variables.
          </p>
        </div>
      </section>

      <section className="rounded-2xl border border-white/10 bg-[#10182A] p-5 sm:p-6">
        <h2 className="font-semibold text-white">Security and privacy</h2>

        <div className="mt-4 space-y-3 text-sm leading-6 text-slate-400">
          <p>
            Only assess systems for which you have explicit permission and a
            clearly defined scope.
          </p>
          <p>
            Keep credentials, API keys, personal information, and sensitive
            evidence out of public repositories and client-side code.
          </p>
          <p>
            Workspace preferences are stored locally in this browser. They
            are not an account-wide profile or cloud synchronization service.
          </p>
          <p>
            Clearing this browser&apos;s site data may remove locally stored
            preferences.
          </p>
        </div>
      </section>

      <p className="pb-3 text-center text-xs text-slate-600">
        PROBEFORGE · Workspace Settings
      </p>
    </main>
  );
}