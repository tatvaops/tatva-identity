export type EmbedCardTheme = "light" | "dark";

export function parseEmbedTheme(raw: string | string[] | null | undefined): EmbedCardTheme {
  return raw === "dark" ? "dark" : "light";
}

/** Says nothing about why: a hidden record and an unknown address read the same. */
export const EMBED_NOT_FOUND = {
  title: "Not available",
  detail: "This profile is not public on IDENTITI, or the address has changed.",
} as const;
