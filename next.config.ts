import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  {
    key: "Content-Security-Policy",
    value: [
      "default-src 'self'",
      `script-src 'self' 'unsafe-inline'${process.env.NODE_ENV === "production" ? "" : " 'unsafe-eval'"}`,
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob: https://images.unsplash.com https://*.supabase.co https://i.ytimg.com https://*.cloudfront.net",
      "media-src 'self' blob: https://*.supabase.co",
      "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://devopsapi.withtatva.ai https://opsapi.withtatva.ai",
      "frame-src https://www.youtube.com https://www.youtube-nocookie.com",
      "worker-src 'self' blob:",
      "manifest-src 'self'",
      "font-src 'self' data:",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'none'",
      "upgrade-insecure-requests",
    ].join("; "),
  },
];

/**
 * Embeddable cards (/embed/person/<handle>, /embed/company/<slug>) are the one
 * place another site may frame: see docs/embed-badges.md.
 *
 * The site-wide rule still matches them, so this rule comes after it and
 * replaces the two framing headers (for one header key the last matching rule
 * wins). A header rule can replace a header but not remove it, so:
 *   - Content-Security-Policy is the site policy with frame-ancestors *; where
 *     frame-ancestors is present, browsers ignore X-Frame-Options;
 *   - X-Frame-Options becomes ALLOWALL, a value older browsers do not recognise
 *     and therefore do not enforce.
 * Every other header, and every other route, is unchanged. /embed itself and
 * paths such as /embedded are not matched.
 */
const EMBED_SOURCE = "/embed/:path+";

const embedHeaders = [
  { key: "X-Frame-Options", value: "ALLOWALL" },
  {
    key: "Content-Security-Policy",
    value: (securityHeaders.find((header) => header.key === "Content-Security-Policy")?.value ?? "").replace(
      "frame-ancestors 'none'",
      "frame-ancestors *",
    ),
  },
  { key: "X-Robots-Tag", value: "noindex" },
];

/**
 * Private and workspace paths get `X-Robots-Tag: noindex, nofollow` on top of
 * the security headers. Keep in step with src/lib/seo/private-paths.ts, which
 * also drives robots.txt; src/lib/seo/private-paths.test.ts checks both agree.
 */
const noindexSources = [
  ...[
    "/admin",
    "/api",
    "/auth",
    "/messages",
    "/enquiries",
    "/notifications",
    "/settings",
    "/saved",
    "/insights",
    "/applications",
    "/onboarding",
    "/passport/documents",
    "/graph",
    "/network",
    "/connections",
    "/followers",
    "/profile",
    "/feed",
    "/search",
    "/forum/new",
    "/verify",
    "/join",
    "/confirm",
    "/offline",
  ].flatMap((section) => [section, `${section}/:path*`]),
  "/passport",
  "/companies/new",
  "/journals/new",
  "/projects/new",
  "/jobs/alerts",
  "/:record+/edit",
  "/:record+/applications",
  "/:record+/create",
];

const noindexHeaders = [{ key: "X-Robots-Tag", value: "noindex, nofollow" }];

/**
 * The site gate check (/verify) scans passport QR codes with the camera. Only
 * that section may ask for it; every other page keeps camera=(). Applied to the
 * whole section because a Permissions-Policy is fixed per loaded document.
 */
const gateScanHeaders = [{ key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=(), payment=()" }];

/**
 * Join links (/join/<token>) and work confirmation links (/confirm/<token>) carry a
 * secret in the path: never pass it on as a Referer. Their layouts say the same in
 * a meta tag; this header also covers the first request's subresources.
 */
const secretLinkHeaders = [{ key: "Referrer-Policy", value: "no-referrer" }];

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "images.unsplash.com" },
      { protocol: "https", hostname: "i.ytimg.com" },
      { protocol: "https", hostname: "*.supabase.co", pathname: "/storage/v1/object/public/**" },
      { protocol: "https", hostname: "*.cloudfront.net" },
    ],
  },
  headers: async () => [
    { source: "/:path*", headers: securityHeaders },
    // Later rules win for the same header key, so these replace camera=() on /verify only.
    { source: "/verify", headers: gateScanHeaders },
    { source: "/verify/:path*", headers: gateScanHeaders },
    // Later rules win for the same header key, so these replace the site-wide Referrer-Policy.
    { source: "/join/:path*", headers: secretLinkHeaders },
    { source: "/confirm/:path*", headers: secretLinkHeaders },
    { source: EMBED_SOURCE, headers: embedHeaders },
    ...noindexSources.map((source) => ({ source, headers: noindexHeaders })),
  ],
  agentRules: false,
};

export default nextConfig;
