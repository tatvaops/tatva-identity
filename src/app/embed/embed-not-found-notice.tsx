"use client";

import { useSearchParams } from "next/navigation";
import { EmbedNotice } from "./embed-notice";
import { EMBED_NOT_FOUND, parseEmbedTheme } from "./embed-theme";

/**
 * The not-found boundary gets no searchParams prop, so the theme the host asked
 * for (?theme=dark) is read from the URL here. Rendered inside a Suspense
 * boundary whose fallback is the neutral notice.
 */
export function EmbedNotFoundNotice() {
  const theme = parseEmbedTheme(useSearchParams().get("theme"));
  return <EmbedNotice {...EMBED_NOT_FOUND} theme={theme} />;
}
