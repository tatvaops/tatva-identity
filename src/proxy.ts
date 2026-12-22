import { updateSession } from "@/lib/supabase/middleware";
import type { NextRequest } from "next/server";

export async function proxy(request: NextRequest) {
  return updateSession(request);
}

/**
 * Skips static assets and the public, cookie-free surfaces that are fetched from
 * other sites or by crawlers: embed cards and badges (shown in third-party
 * iframes and READMEs), job feeds, share posters and generated preview images.
 * None of them read the session, and an onboarding redirect inside a stranger's
 * iframe would be wrong. Keep this a single string: badge-key.test.ts reads it.
 */
export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|sw\\.js$|manifest\\.webmanifest$|embed/|badge/|feeds/|poster/|.*(?:opengraph|twitter)-image|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
