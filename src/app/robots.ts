import type { MetadataRoute } from "next";
import { robotsDisallowRules } from "@/lib/seo/private-paths";
import { absoluteUrl, siteOrigin } from "@/lib/seo/site";

export default function robots(): MetadataRoute.Robots {
  const origin = siteOrigin();
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: robotsDisallowRules() }],
    sitemap: absoluteUrl("/sitemap.xml", origin),
    host: origin,
  };
}
