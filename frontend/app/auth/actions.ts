"use server";

import { redirect } from "next/navigation";
import { createClient, getVerifiedUser } from "@/lib/supabase/server";

function siteUrl(path: string) {
  const base = process.env.NEXT_PUBLIC_SITE_URL || "https://probeforge.vercel.app";
  return new URL(path, base).toString();
}

export async function signIn(formData: FormData) {
  const email = String(formData.get("email") || "").trim();
  const password = String(formData.get("password") || "");
  const nextValue = formData.get("next");
  const next = typeof nextValue === "string" && nextValue.startsWith("/") && !nextValue.startsWith("//") && !nextValue.includes("\\")
    ? nextValue
    : "/";

  if (!email || !password) redirect("/login?error=missing-fields");

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) redirect("/login?error=invalid-credentials");

  redirect(next);
}

export async function signInWithOAuth(formData: FormData) {
  const providerValue = String(formData.get("provider") || "");
  if (providerValue !== "google" && providerValue !== "github") {
    redirect("/login?error=oauth");
  }

  let authorizationUrl: string | null = null;

  try {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: providerValue,
      options: { redirectTo: siteUrl("/auth/callback") },
    });

    if (!error && data.url) authorizationUrl = data.url;
  } catch {
    // Keep provider/configuration failures inside the login flow instead of returning a Next.js 500 page.
  }

  if (!authorizationUrl) redirect("/login?error=oauth");
  redirect(authorizationUrl);
}

export async function signUp(formData: FormData) {
  const email = String(formData.get("email") || "").trim();
  const password = String(formData.get("password") || "");
  const confirmation = String(formData.get("confirmPassword") || "");

  if (!email || password.length < 12 || password !== confirmation) {
    redirect("/signup?error=check-details");
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: siteUrl("/auth/callback"),
    },
  });

  if (error) redirect("/signup?error=signup-failed");
  redirect("/signup?success=check-email");
}

export async function requestPasswordReset(formData: FormData) {
  const email = String(formData.get("email") || "").trim();
  if (!email) redirect("/forgot-password?error=missing-email");

  try {
    const supabase = await createClient();
    await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: siteUrl("/auth/callback?next=/update-password"),
    });
  } catch {
    // Keep the response generic to avoid exposing account existence or provider details.
  }

  redirect("/forgot-password?sent=1");
}

export async function updatePassword(formData: FormData) {
  const password = String(formData.get("password") || "");
  const confirmation = String(formData.get("confirmPassword") || "");

  if (password.length < 12 || password !== confirmation) {
    redirect("/update-password?error=check-password");
  }

  const verifiedUser = await getVerifiedUser();
  if (!verifiedUser) redirect("/login?error=confirmation-failed");

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) redirect("/update-password?error=update-failed");

  redirect("/account?password-updated=1");
}

export async function updateProfile(formData: FormData) {
  const verifiedUser = await getVerifiedUser();
  if (!verifiedUser) redirect("/login");

  const displayName = String(formData.get("displayName") || "").trim();
  if (displayName.length > 80) redirect("/account?error=invalid-name");

  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({ display_name: displayName || null })
    .eq("id", verifiedUser.id);

  if (error) redirect("/account?error=profile-save-failed");
  redirect("/account?saved=1");
}

export async function signOut() {
  try {
    const supabase = await createClient();
    const { error } = await supabase.auth.signOut({ scope: "local" });
    if (error) {
      console.error("[auth] Local sign-out failed.", {
        message: error.message,
        status: error.status,
        code: error.code,
      });
    }
  } catch (error) {
    console.error("[auth] Sign-out action failed.", {
      error: error instanceof Error ? error.message : "Unknown sign-out error.",
    });
  }

  redirect("/login");
}
