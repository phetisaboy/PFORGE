import Link from "next/link";
import { signUp } from "@/app/auth/actions";

export default async function SignupPage({ searchParams }: { searchParams: Promise<{ error?: string; success?: string }> }) {
  const { error, success } = await searchParams;
  return (
    <main className="mx-auto flex min-h-[70vh] w-full max-w-md items-center justify-center">
      <section className="w-full rounded-2xl border border-white/10 bg-[#0b1729] p-7">
        <p className="text-xs uppercase tracking-[0.2em] text-neutral-400">PFORGE ACCOUNT</p>
        <h1 className="mt-2 text-2xl font-semibold text-white">Create your account</h1>
        <p className="mt-2 text-sm text-slate-400">Your account will receive its own workspace.</p>
        {error && <p role="alert" className="mt-4 rounded-lg border border-red-400/20 bg-red-400/10 p-3 text-sm text-red-200">Check your details and try again. Use a password with at least 12 characters.</p>}
        {success && <p role="status" className="mt-4 rounded-lg border border-emerald-400/20 bg-emerald-400/10 p-3 text-sm text-emerald-100">Check your email for the confirmation link before signing in.</p>}
        <form action={signUp} className="mt-6 space-y-4">
          <label className="block text-sm text-slate-300">Email
            <input name="email" type="email" autoComplete="email" required className="mt-1 w-full rounded-lg border border-white/10 bg-[#07101f] px-3 py-3 text-white outline-none focus:border-neutral-400" />
          </label>
          <label className="block text-sm text-slate-300">Password (minimum 12 characters)
            <input name="password" type="password" minLength={12} autoComplete="new-password" required className="mt-1 w-full rounded-lg border border-white/10 bg-[#07101f] px-3 py-3 text-white outline-none focus:border-neutral-400" />
          </label>
          <label className="block text-sm text-slate-300">Confirm password
            <input name="confirmPassword" type="password" minLength={12} autoComplete="new-password" required className="mt-1 w-full rounded-lg border border-white/10 bg-[#07101f] px-3 py-3 text-white outline-none focus:border-neutral-400" />
          </label>
          <button className="w-full rounded-lg bg-neutral-300 px-4 py-3 text-sm font-semibold text-slate-950 hover:bg-white">Create account</button>
        </form>
        <p className="mt-5 text-sm text-slate-400">Already registered? <Link className="text-white underline" href="/login">Sign in</Link></p>
      </section>
    </main>
  );
}
