import Link from "next/link";
import AuthShell from "@/components/AuthShell";
import { signIn, signInWithOAuth } from "@/app/auth/actions";

const messages: Record<string, string> = {
  "missing-fields": "Enter your email and password.",
  "invalid-credentials": "The email or password was not accepted.",
  "confirmation-failed": "The confirmation link could not be verified. Try signing in again.",
  oauth: "That sign-in provider is unavailable or not configured yet. Try email instead.",
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <AuthShell mode="login">
      <div className="pforge-auth-heading">
        <span className="pforge-auth-kicker">YOUR WORKSPACE AWAITS</span>
        <h1>Sign in</h1>
        <p>Continue to your PFORGE security workspace.</p>
      </div>

      {error && (
        <p role="alert" className="pforge-auth-alert">
          {messages[error] || "Sign-in failed. Please try again."}
        </p>
      )}

      <div className="pforge-auth-social">
        <form action={signInWithOAuth}>
          <input type="hidden" name="provider" value="google" />
          <button type="submit" className="pforge-auth-provider">
            <span aria-hidden="true" className="pforge-auth-provider-icon">G</span>
            Continue with Google
          </button>
        </form>
        <form action={signInWithOAuth}>
          <input type="hidden" name="provider" value="github" />
          <button type="submit" className="pforge-auth-provider">
            <svg aria-hidden="true" viewBox="0 0 24 24" width="17" height="17" fill="currentColor"><path d="M12 .9a11.1 11.1 0 0 0-3.51 21.63c.55.1.76-.24.76-.54v-2.1c-3.1.67-3.75-1.32-3.75-1.32-.5-1.28-1.23-1.62-1.23-1.62-1.01-.69.08-.68.08-.68 1.12.08 1.71 1.15 1.71 1.15.99 1.7 2.6 1.21 3.23.93.1-.72.39-1.21.7-1.49-2.48-.28-5.09-1.24-5.09-5.52 0-1.22.44-2.22 1.15-3-.12-.28-.5-1.42.11-2.96 0 0 .94-.3 3.05 1.14a10.6 10.6 0 0 1 5.55 0c2.12-1.44 3.05-1.14 3.05-1.14.61 1.54.23 2.68.11 2.96.72.78 1.15 1.78 1.15 3 0 4.29-2.62 5.23-5.11 5.51.4.35.75 1.03.75 2.08v3.08c0 .3.2.65.77.54A11.1 11.1 0 0 0 12 .9Z"/></svg>
            Continue with GitHub
          </button>
        </form>
      </div>

      <div className="pforge-auth-divider"><span />OR CONTINUE WITH EMAIL<span /></div>

      <form action={signIn} className="pforge-auth-fields">
        <label>Email address
          <input name="email" type="email" autoComplete="email" placeholder="you@company.com" required />
        </label>
        <label>Password
          <input name="password" type="password" autoComplete="current-password" placeholder="Enter your password" required />
        </label>
        <div className="pforge-auth-forgot"><Link href="/forgot-password">Forgot password?</Link></div>
        <button type="submit" className="pforge-auth-submit">Continue with email <span aria-hidden="true">→</span></button>
      </form>

      <p className="pforge-auth-switch">Don&apos;t have an account? <Link href="/signup">Sign up</Link></p>
    </AuthShell>
  );
}
