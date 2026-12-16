import Link from "next/link";
import { updatePassword } from "@/app/auth/actions";

export default async function UpdatePasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;

  return (
    <main className="mx-auto flex min-h-[70vh] w-full max-w-md items-center justify-center">
      <section className="w-full rounded-2xl border border-white/10 bg-[#0b1729] p-7">
        <p className="text-xs uppercase tracking-[0.2em] text-neutral-400">PFORGE ACCOUNT</p>
        <h1 className="mt-2 text-2xl font-semibold text-white">Choose a new password</h1>
        <p className="mt-2 text-sm leading-6 text-slate-400">Use at least 12 characters and choose a password you do not use elsewhere.</p>
        {error && <p role="alert" className="mt-4 rounded-lg border border-red-400/20 bg-red-400/10 p-3 text-sm text-red-200">{error === "check-password" ? "Passwords must match and contain at least 12 characters." : "The password could not be updated. Request a new recovery link and try again."}</p>}
        <form action={updatePassword} className="mt-6 space-y-4">
          <label className="block text-sm text-slate-300" htmlFor="new-password">New password
            <input id="new-password" name="password" type="password" minLength={12} autoComplete="new-password" required className="mt-1 w-full rounded-lg border border-white/10 bg-[#07101f] px-3 py-3 text-white outline-none focus:border-neutral-400" />
          </label>
          <label className="block text-sm text-slate-300" htmlFor="confirm-new-password">Confirm new password
            <input id="confirm-new-password" name="confirmPassword" type="password" minLength={12} autoComplete="new-password" required className="mt-1 w-full rounded-lg border border-white/10 bg-[#07101f] px-3 py-3 text-white outline-none focus:border-neutral-400" />
          </label>
          <button type="submit" className="w-full rounded-lg bg-neutral-300 px-4 py-3 text-sm font-semibold text-slate-950 hover:bg-white">Update password</button>
        </form>
        <p className="mt-5 text-sm text-slate-400"><Link className="text-white underline" href="/login">Return to sign in</Link></p>
      </section>
    </main>
  );
}
