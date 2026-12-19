import Link from "next/link";
import { requestPasswordReset } from "@/app/auth/actions";

export default async function ForgotPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ sent?: string; error?: string }>;
}) {
  const { sent, error } = await searchParams;

  return (
    <main className="mx-auto flex min-h-[70vh] w-full max-w-md items-center justify-center">
      <section className="w-full rounded-2xl border border-white/10 bg-[#0b1729] p-7">
        <p className="text-xs uppercase tracking-[0.2em] text-neutral-400">PFORGE ACCOUNT</p>
        <h1 className="mt-2 text-2xl font-semibold text-white">Reset your password</h1>
        <p className="mt-2 text-sm leading-6 text-slate-400">Enter the email address for your account. If an account matches, we&apos;ll send a recovery link.</p>
        {sent && <p role="status" className="mt-4 rounded-lg border border-emerald-400/20 bg-emerald-400/10 p-3 text-sm text-emerald-100">If an account matches that address, a password recovery email will arrive shortly. Check your spam folder too.</p>}
        {error && <p role="alert" className="mt-4 rounded-lg border border-red-400/20 bg-red-400/10 p-3 text-sm text-red-200">Enter a valid email address.</p>}
        <form action={requestPasswordReset} className="mt-6 space-y-4">
          <label className="block text-sm text-slate-300" htmlFor="reset-email">Email address
            <input id="reset-email" name="email" type="email" autoComplete="email" required className="mt-1 w-full rounded-lg border border-white/10 bg-[#07101f] px-3 py-3 text-white outline-none focus:border-neutral-400" />
          </label>
          <button type="submit" className="w-full rounded-lg bg-neutral-300 px-4 py-3 text-sm font-semibold text-slate-950 hover:bg-white">Send recovery link</button>
        </form>
        <p className="mt-5 text-sm text-slate-400"><Link className="text-white underline" href="/login">Back to sign in</Link></p>
      </section>
    </main>
  );
}
