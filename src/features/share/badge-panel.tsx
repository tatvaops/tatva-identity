"use client";

import { useState, useSyncExternalStore } from "react";
import { Check, Code2, Copy } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useFeature } from "@/components/providers/feature-flags-provider";
import { SURFACE_FLAGS } from "@/lib/features/surfaces";
import { buildEmbedSnippets, EMBED_CARD_SIZE, type EmbedTarget, type EmbedTheme } from "@/lib/embed/snippets";
import { cn } from "@/lib/utils";

type SnippetKind = "html" | "markdown" | "iframe";

const SNIPPET_TABS: ReadonlyArray<{ id: SnippetKind; label: string; hint: string }> = [
  { id: "html", label: "Website", hint: "Paste into any web page. The badge links to the public page." },
  { id: "markdown", label: "README", hint: "For GitHub, Notion or any page written in Markdown." },
  { id: "iframe", label: "Card", hint: `A live card with checks, ${EMBED_CARD_SIZE.width} x ${EMBED_CARD_SIZE.height} px. Needs a page that allows iframes.` },
];

const noopSubscribe = () => () => {};

/** This site's origin once in the browser; empty during server render. */
function useOrigin(): string {
  return useSyncExternalStore(
    noopSubscribe,
    () => window.location.origin,
    () => "",
  );
}

/**
 * "Badge for your website": a live preview of the SVG badge (/badge/...) and
 * copyable snippets for a web page, a README and the iframe card (/embed/...).
 * For the owner of a profile or the staff of an organisation. Hidden while the
 * passport-embed-badges switch is off. The badge only ever says what the public
 * page says; see docs/embed-badges.md.
 */
export function BadgePanel({ target, className }: Readonly<{ target: EmbedTarget; className?: string }>) {
  const enabled = useFeature(SURFACE_FLAGS.embedBadges);
  const origin = useOrigin();
  const [theme, setTheme] = useState<EmbedTheme>("light");
  const [kind, setKind] = useState<SnippetKind>("html");
  const [copied, setCopied] = useState<SnippetKind | null>(null);

  if (!enabled || !origin) return null;

  const snippets = buildEmbedSnippets(target, { origin, theme });
  const value = kind === "html" ? snippets.badgeHtml : kind === "markdown" ? snippets.badgeMarkdown : snippets.iframeHtml;
  const tab = SNIPPET_TABS.find((item) => item.id === kind) ?? SNIPPET_TABS[0];
  const fieldId = `badge-snippet-${target.kind}`;

  async function copy() {
    const ok = await navigator.clipboard
      ?.writeText(value)
      .then(() => true)
      .catch(() => false);
    if (ok) {
      setCopied(kind);
      toast.success("Snippet copied");
      window.setTimeout(() => setCopied((current) => (current === kind ? null : current)), 2000);
    } else {
      (document.getElementById(fieldId) as HTMLTextAreaElement | null)?.select();
      toast.error("Copy is blocked here. The snippet is selected; copy it manually.");
    }
  }

  return (
    <details className={cn("group rounded-xl border border-border bg-surface-muted/40", className)}>
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-xl px-3 text-sm font-medium text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
        <Code2 aria-hidden className="size-4 text-brand" />
        Badge for your website
        <span className="ml-auto text-xs font-normal text-muted-foreground group-open:hidden">Show</span>
        <span className="ml-auto hidden text-xs font-normal text-muted-foreground group-open:inline">Hide</span>
      </summary>
      <div className="space-y-3 border-t border-border p-3">
        <div
          className={cn(
            "grid min-h-24 place-items-center rounded-lg border p-4",
            theme === "dark" ? "border-ink bg-ink" : "border-border bg-white",
          )}
        >
          {/* An SVG from this site's own badge route; next/image would need SVG enabled site-wide. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img key={snippets.badgeUrl} src={snippets.badgeUrl} alt={snippets.altText} className="h-16 w-auto max-w-full" />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div role="group" aria-label="Badge colour" className="flex gap-1">
            {(["light", "dark"] as const).map((value) => (
              <button
                key={value}
                type="button"
                aria-pressed={theme === value}
                onClick={() => setTheme(value)}
                className={cn(
                  "h-9 rounded-full border px-3 text-xs font-medium capitalize focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  theme === value ? "border-ink bg-ink text-white" : "border-border bg-white text-text-secondary hover:border-border-strong",
                )}
              >
                {value}
              </button>
            ))}
          </div>
          <div role="group" aria-label="Snippet for" className="flex gap-1 sm:ml-auto">
            {SNIPPET_TABS.map((item) => (
              <button
                key={item.id}
                type="button"
                aria-pressed={kind === item.id}
                onClick={() => setKind(item.id)}
                className={cn(
                  "h-9 rounded-full border px-3 text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  kind === item.id ? "border-brand bg-brand/10 text-brand" : "border-border bg-white text-text-secondary hover:border-border-strong",
                )}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <label htmlFor={fieldId} className="block text-xs text-muted-foreground">
          {tab.hint}
        </label>
        <textarea
          id={fieldId}
          readOnly
          value={value}
          rows={4}
          spellCheck={false}
          onFocus={(event) => event.currentTarget.select()}
          className="w-full resize-none rounded-lg border border-border bg-white p-2.5 font-mono text-xs leading-5 text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
        <Button type="button" variant="outline" className="h-11 w-full gap-1.5 sm:h-10" onClick={copy}>
          {copied === kind ? <Check aria-hidden /> : <Copy aria-hidden />}
          {copied === kind ? "Copied" : `Copy ${tab.label.toLowerCase()} snippet`}
        </Button>
      </div>
    </details>
  );
}
