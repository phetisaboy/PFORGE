import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

function safeNextPath(value: string | null) {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("\\")) {
    return "/";
  }
  return value;
}

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const providerError = request.nextUrl.searchParams.get("error");
  const next = safeNextPath(request.nextUrl.searchParams.get("next"));

  if (providerError) {
    console.error("[auth] OAuth provider returned an error.", {
      error: providerError,
      description: request.nextUrl.searchParams.get("error_description"),
    });
    return NextResponse.redirect(new URL("/login?error=oauth", request.url));
  }

  if (!code) {
    return NextResponse.redirect(new URL("/login?error=confirmation-failed", request.url));
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!supabaseUrl || !supabaseKey) {
    console.error("[auth] OAuth callback cannot exchange code: Supabase configuration is missing.", {
      hasUrl: Boolean(supabaseUrl),
      hasPublishableKey: Boolean(supabaseKey),
    });
    return NextResponse.redirect(new URL("/login?error=confirmation-failed", request.url));
  }

  try {
    const response = NextResponse.redirect(new URL(next, request.url));
    const supabase = createServerClient(supabaseUrl, supabaseKey, {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          cookiesToSet.forEach(({ name, value, options }) => {
            response.cookies.set(name, value, options as Parameters<typeof response.cookies.set>[2]);
          });
        },
      },
    });

    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) {
      console.error("[auth] OAuth callback code exchange failed.", {
        message: error.message,
        status: error.status,
        code: error.code,
      });
      return NextResponse.redirect(new URL("/login?error=confirmation-failed", request.url));
    }
    return response;
  } catch (error) {
    console.error("[auth] OAuth callback failed.", {
      error: error instanceof Error ? error.message : "Unknown callback error.",
      stack: error instanceof Error ? error.stack : undefined,
    });
    return NextResponse.redirect(new URL("/login?error=confirmation-failed", request.url));
  }
}
