"use client";

import { useActionState } from "react";
import { grantWorkspaceCredits, type GrantState } from "./actions";

const initialState: GrantState = { status: "idle", message: "" };

export default function GrantCreditsForm({ workspaceId }: { workspaceId: string }) {
  const [state, formAction, pending] = useActionState(grantWorkspaceCredits, initialState);

  return (
    <form action={formAction} className="mt-4 grid gap-3 rounded-lg border border-white/[0.08] bg-black/20 p-3 sm:grid-cols-[120px_minmax(0,1fr)_auto]">
      <input type="hidden" name="workspaceId" value={workspaceId} />
      <label className="block">
        <span className="mb-1.5 block text-[11px] text-neutral-500">Credits</span>
        <input
          required
          type="number"
          name="credits"
          min={1}
          max={100000}
          step={1}
          inputMode="numeric"
          placeholder="e.g. 25"
          className="min-h-10 w-full rounded-md border border-white/10 bg-[#101010] px-3 text-sm text-white outline-none focus:border-white/30"
        />
      </label>
      <label className="block min-w-0">
        <span className="mb-1.5 block text-[11px] text-neutral-500">Payment reference / note</span>
        <input
          required
          type="text"
          name="note"
          minLength={1}
          maxLength={240}
          placeholder="Payment reference"
          className="min-h-10 w-full rounded-md border border-white/10 bg-[#101010] px-3 text-sm text-white outline-none focus:border-white/30"
        />
      </label>
      <div className="flex items-end">
        <button
          type="submit"
          disabled={pending}
          className="min-h-10 w-full rounded-md border border-emerald-500/30 bg-emerald-500/10 px-4 text-sm font-medium text-emerald-300 transition hover:bg-emerald-500/15 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
        >
          {pending ? "Granting…" : "Grant"}
        </button>
      </div>
      {state.message && (
        <p
          role={state.status === "error" ? "alert" : "status"}
          className={`text-xs sm:col-span-3 ${state.status === "error" ? "text-red-300" : "text-emerald-300"}`}
        >
          {state.message}
        </p>
      )}
    </form>
  );
}
