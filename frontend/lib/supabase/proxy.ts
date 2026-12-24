import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const PROTECTED_PATHS = [
  "/",
  "/account",
  "/update-password",
  "/dashboard",
  "/ctf-arena",
  "/modules",
  "/pentests",
  "/red-team",
  "/settings",
  "/workspace",
  "/reports",
];

function requiresAuthentication(pathname: string) {
  return PROTECTED_PATHS.some(
    (path) => pathname === path || pathname.startsWith(`${path}/`)
  );
}

function redirectToLogin(request: NextRequest, response: NextResponse) {
  const loginUrl = new URL("/login", request.url);
  const redirect = NextResponse.redirect(loginUrl);
  response.cookies.getAll().forEach((cookie) => {
    redirect.cookies.set(cookie);
  });
  return redirect;
}

export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });
  const pathname = request.nextUrl.pathname;
  const protectedPath = requiresAuthentication(pathname);
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  // Fail closed for protected application routes until Supabase is configured.
  if (!url || !key) {
    return protectedPath ? redirectToLogin(request, response) : response;
  }

  try {
    const supabase = createServerClient(url, key, {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) => {
            response.cookies.set(name, value, options);
          });
        },
      },
    });

    // Verify claims and refresh expiring cookies. Do not use getSession() here.
    const { data, error } = await supabase.auth.getClaims();

    if (protectedPath && (error || !data?.claims?.sub)) {
      return redirectToLogin(request, response);
    }

    return response;
  } catch {
    // Protected routes fail closed if session verification cannot complete.
    return protectedPath ? redirectToLogin(request, response) : response;
  }
}
