import type { MetadataRoute } from "next";
import { product } from "@/lib/config";
import { SITE_SHORT_NAME } from "@/lib/seo/site";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: product.name,
    short_name: SITE_SHORT_NAME,
    description: product.tagline,
    start_url: "/",
    display: "standalone",
    background_color: "#f4f5f8",
    theme_color: "#111a42",
  };
}
