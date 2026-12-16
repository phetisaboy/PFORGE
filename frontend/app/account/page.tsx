import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { updateProfile } from "@/app/auth/actions";
import { createClient } from "@/lib/supabase/server";


type AccountPageProps = {
  searchParams: Promise<{
    saved?: string;
    error?: string;
    "password-updated"?: string;
  }>;
};

export default async function AccountPage({ searchParams }: AccountPageProps) {
  await connection();
  const supabase = await createClient();
  const { data, error: claimsError } = await supabase.auth.getClaims();
  const claims = data?.claims;

  if (claimsError || !claims?.sub) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("display_name")
    .eq("id", claims.sub)
    .maybeSingle();

  const { saved, error, "password-updated": passwordUpdated } = await searchParams;
  const email = typeof claims.email === "string" ? claims.email : "Signed-in account";

  return (
    <main className="mx-auto max-w-3xl space-y-7">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-neutral-400">Account</p>
        <h1 className="mt-2 text-3xl font-bold text-white">Profile & security</h1>
        <p className="mt-3 text-sm leading-6 text-slate-400">
          Manage your profile details and account password.
        </p>
      </header>

      {saved && <p role="status" className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-3 text-sm text-emerald-200">Your profile was saved.</p>}
      {passwordUpdated && <p role="status" className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-3 text-sm text-emerald-200">Your password was updated.</p>}
      {error && <p role="alert" className="rounded-xl border border-red-400/20 bg-red-400/10 p-3 text-sm text-red-200">{error === "invalid-name" ? "Display name must be 80 characters or fewer." : "We could not save your profile. Please try again."}</p>}

      <section className="rounded-2xl border border-white/10 bg-[#10182A] p-5 sm:p-6">
        <h2 className="font-semibold text-white">Profile details</h2>
        <p className="mt-1 text-sm text-slate-400">Your email is managed by the authentication provider.</p>
        <div className="mt-5 space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-400" htmlFor="account-email">Email address</label>
            <input id="account-email" value={email} readOnly className="w-full rounded-lg border border-white/10 bg-[#080F1C] px-3 py-3 text-sm text-slate-400" />
          </div>
          <form action={updateProfile} className="space-y-3">
            <label className="block text-xs font-medium text-slate-400" htmlFor="display-name">Display name</label>
            <input id="display-name" name="displayName" type="text" maxLength={80} defaultValue={profile?.display_name || ""} placeholder="Your name" className="w-full rounded-lg border border-white/10 bg-[#080F1C] px-3 py-3 text-sm text-white outline-none focus:border-neutral-400" />
            <button type="submit" className="rounded-lg bg-neutral-200 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-white">Save profile</button>
          </form>
        </div>
      </section>

      <section className="rounded-2xl border border-white/10 bg-[#10182A] p-5 sm:p-6">
        <h2 className="font-semibold text-white">Password & sign-in</h2>
        <p className="mt-2 text-sm leading-6 text-slate-400">Use a unique password with at least 12 characters. Password changes are handled by Supabase Auth.</p>
        <Link href="/update-password" className="mt-4 inline-flex rounded-lg border border-white/15 px-4 py-2.5 text-sm font-medium text-slate-200 hover:bg-white/[0.05]">Change password</Link>
      </section>
    </main>
  );
}
