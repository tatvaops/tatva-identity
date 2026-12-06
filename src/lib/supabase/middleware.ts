import { createServerClient } from "@supabase/ssr";
import { type NextRequest, NextResponse } from "next/server";
import { nextFromRequest, safeNextPath } from "@/lib/auth/next-path";
import { requiresSignIn, skipsOnboardingGate } from "@/lib/auth/route-gate";
import { supabaseAnonKey, supabaseUrl } from "@/lib/supabase/env";
import { resilientClientOptions } from "@/lib/supabase/client-options";

/**
 * Runs on every page request (see src/proxy.ts): refreshes the Supabase session
 * cookie, sends signed-out visitors of protected pages to sign-in, and sends
 * signed-in people without a name to onboarding.
 */
export async function updateSession(request: NextRequest) {
  const url = supabaseUrl();
  const key = supabaseAnonKey();
  let response = NextResponse.next({ request });

  if (!url || !key) return response;

  const pathname = request.nextUrl.pathname;
  if (pathname.startsWith("/api/auth/")) return response;

  const supabase = createServerClient(url, key, {
    // The proxy runs on every request: a short timeout keeps an outage from stalling navigation.
    ...resilientClientOptions(6000),
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => {
          response.cookies.set(name, value, options);
        });
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  /** Redirect while keeping any session cookie the refresh above just wrote. */
  const redirectTo = (target: URL) => {
    const redirect = NextResponse.redirect(target);
    response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
    return redirect;
  };

  if (user && pathname.startsWith("/auth/sign-in")) {
    return redirectTo(new URL(safeNextPath(request.nextUrl.searchParams.get("next")), request.url));
  }

  if (pathname.startsWith("/auth/")) return response;

  if (!user && requiresSignIn(pathname)) {
    const signIn = new URL("/auth/sign-in", request.url);
    signIn.searchParams.set("next", nextFromRequest(pathname, request.nextUrl.search));
    return redirectTo(signIn);
  }

  if (user && !skipsOnboardingGate(pathname)) {
    const { data, error } = await supabase.from("public_profiles").select("full_name").eq("id", user.id).maybeSingle();
    if (!error) {
      const unnamed = !data?.full_name?.trim() || data.full_name === "New professional";
      if (unnamed) {
        const setup = new URL("/onboarding", request.url);
        const intended = nextFromRequest(pathname, request.nextUrl.search);
        if (intended !== "/feed" && intended !== "/onboarding") setup.searchParams.set("next", intended);
        return redirectTo(setup);
      }
    }
  }

  return response;
}
