import Link from "next/link";
import AuthShell from "@/components/AuthShell";
import { signUp } from "@/app/auth/actions";

export default async function SignupPage({ searchParams }: { searchParams: Promise<{ error?: string; success?: string }> }) {
  const { error, success } = await searchParams;
  return (
    <AuthShell mode="signup">
      <div className="pforge-auth-heading">
        <span className="pforge-auth-kicker">GET STARTED WITH PFORGE</span>
        <h1>Create your account</h1>
        <p>Your account will receive its own private workspace.</p>
      </div>

      {error && <p role="alert" className="pforge-auth-alert">We couldn&apos;t create your account. Check your details and use a password with at least 12 characters.</p>}
      {success && <p role="status" className="pforge-auth-success">Account request received. Check your inbox for the email confirmation link.</p>}

      <form action={signUp} className="pforge-auth-fields">
        <label>Email address
          <input name="email" type="email" autoComplete="email" placeholder="you@company.com" required />
        </label>
        <label>Password <span className="pforge-auth-label-note">12 characters minimum</span>
          <input name="password" type="password" minLength={12} autoComplete="new-password" placeholder="Create a strong password" required />
        </label>
        <label>Confirm password
          <input name="confirmPassword" type="password" minLength={12} autoComplete="new-password" placeholder="Enter your password again" required />
        </label>
        <button type="submit" className="pforge-auth-submit">Create account <span aria-hidden="true">→</span></button>
      </form>

      <p className="pforge-auth-switch">Already have an account? <Link href="/login">Sign in</Link></p>
    </AuthShell>
  );
}
