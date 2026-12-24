import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const ALLOWED_PROVIDERS = new Set(["google", "github"]);

export async function GET(request: NextRequest) {
  const provider = request.nextUrl.searchParams.get("provider") || "";

  if (!ALLOWED_PROVIDERS.has(provider)) {
    return NextResponse.redirect(new URL("/login?error=oauth", request.url));
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!supabaseUrl || !supabaseKey) {
    console.error("[auth] OAuth cannot start: Supabase URL or publishable key is missing.", {
      hasUrl: Boolean(supabaseUrl),
      hasPublishableKey: Boolean(supabaseKey),
    });
    return NextResponse.redirect(new URL("/login?error=oauth", request.url));
  }

  try {
    const pendingCookies: Array<{
      name: string;
      value: string;
      options?: unknown;
    }> = [];

    const supabase = createServerClient(supabaseUrl, supabaseKey, {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          pendingCookies.push(...cookiesToSet);
        },
      },
    });

    const configuredSiteUrl = process.env.NEXT_PUBLIC_SITE_URL;
    const callbackBase = configuredSiteUrl || request.nextUrl.origin;
    const redirectTo = new URL("/auth/callback", callbackBase).toString();

    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: provider as "google" | "github",
      options: { redirectTo },
    });

    if (error || !data.url) {
      console.error("[auth] OAuth initiation failed.", {
        provider,
        error: error?.message || "Supabase returned no authorization URL.",
        status: error?.status,
        code: error?.code,
      });
      return NextResponse.redirect(new URL("/login?error=oauth", request.url));
    }

    const response = NextResponse.redirect(data.url);
    pendingCookies.forEach(({ name, value, options }) => {
      response.cookies.set(name, value, options as Parameters<typeof response.cookies.set>[2]);
    });
    return response;
  } catch (error) {
    console.error("[auth] OAuth route failed.", {
      provider,
      error: error instanceof Error ? error.message : "Unknown OAuth error.",
      stack: error instanceof Error ? error.stack : undefined,
    });
    return NextResponse.redirect(new URL("/login?error=oauth", request.url));
  }
}
