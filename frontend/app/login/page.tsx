import Link from "next/link";
import { signIn } from "@/app/auth/actions";

const messages: Record<string, string> = {
  "missing-fields": "Enter your email and password.",
  "invalid-credentials": "The email or password was not accepted.",
  "confirmation-failed": "The confirmation link could not be verified. Try signing in again.",
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <main className="mx-auto flex min-h-[70vh] w-full max-w-md items-center justify-center">
      <section className="w-full rounded-2xl border border-white/10 bg-[#0b1729] p-7">
        <p className="text-xs uppercase tracking-[0.2em] text-neutral-400">PFORGE ACCOUNT</p>
        <h1 className="mt-2 text-2xl font-semibold text-white">Sign in</h1>
        <p className="mt-2 text-sm text-slate-400">Access your security workspace.</p>
        {error && <p role="alert" className="mt-4 rounded-lg border border-red-400/20 bg-red-400/10 p-3 text-sm text-red-200">{messages[error] || "Sign-in failed."}</p>}
        <form action={signIn} className="mt-6 space-y-4">
          <label className="block text-sm text-slate-300">Email
            <input name="email" type="email" autoComplete="email" required className="mt-1 w-full rounded-lg border border-white/10 bg-[#07101f] px-3 py-3 text-white outline-none focus:border-neutral-400" />
          </label>
          <label className="block text-sm text-slate-300">Password
            <input name="password" type="password" autoComplete="current-password" required className="mt-1 w-full rounded-lg border border-white/10 bg-[#07101f] px-3 py-3 text-white outline-none focus:border-neutral-400" />
          </label>
          <button className="w-full rounded-lg bg-neutral-300 px-4 py-3 text-sm font-semibold text-slate-950 hover:bg-white">Sign in</button>
        </form>
        <p className="mt-4 text-sm"><Link className="text-neutral-300 underline" href="/forgot-password">Forgot your password?</Link></p>
        <p className="mt-5 text-sm text-slate-400">New to PFORGE? <Link className="text-white underline" href="/signup">Create an account</Link></p>
        <p className="mt-5 text-xs leading-5 text-slate-500">Use a unique password. Account security and workspace access will be enforced by the connected Supabase project and database policies.</p>
      </section>
    </main>
  );
}
