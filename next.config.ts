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
  ].flatMap((section) => [section, `${section}/:path*`]),
  "/passport",
  "/companies/new",
  "/journals/new",
  "/projects/new",
  "/:record+/edit",
  "/:record+/applications",
  "/:record+/create",
];

const noindexHeaders = [{ key: "X-Robots-Tag", value: "noindex, nofollow" }];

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
    ...noindexSources.map((source) => ({ source, headers: noindexHeaders })),
  ],
  agentRules: false,
};

export default nextConfig;
