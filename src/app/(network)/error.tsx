"use client";

import Link from "next/link";
import { useEffect } from "react";
import { House, RotateCcw, Search, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StatusPage } from "@/components/ui/status-page";

export default function NetworkError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    // Only the digest: the message can carry server details and is already in the server logs.
    console.error("IDENTITI network route error", error.digest ?? "no-digest");
  }, [error]);

  return (
    // Rendered inside AppShell's <main>, so this is a plain section (no nested main / duplicate id).
    // AppShell keeps the footer at the bottom of the viewport; the min-height here only centres the
    // message between header and footer (same heights as the full-page ErrorState, never taller
    // than the gap, so it cannot add a scrollbar).
    <section
      aria-labelledby="network-error-title"
      className="flex min-h-[max(22rem,calc(100dvh-24.5rem))] flex-col justify-center py-8 md:min-h-[max(24rem,calc(100dvh-18.75rem))]"
    >
      {/* A failed render must never be indexed as an empty page. React moves it into <head> when the client renders. */}
      <meta name="robots" content="noindex" />
      <div role="alert">
        <StatusPage
          icon={TriangleAlert}
          tone="alert"
          eyebrow="Couldn't load"
          titleId="network-error-title"
          title="This section didn't load"
          description="The rest of the network is still available. Try again in a moment, or search for what you need."
          actions={
            <>
              <Button type="button" onClick={reset}>
                <RotateCcw />
                Try again
              </Button>
              <Button variant="outline" asChild>
                <Link href="/search">
                  <Search />
                  Search the network
                </Link>
              </Button>
              <Button variant="ghost" asChild>
                <Link href="/">
                  <House />
                  Go to home
                </Link>
              </Button>
            </>
          }
          footer={
            error.digest ? (
              <>
                Reference{" "}
                <code className="rounded-md border border-border bg-white/80 px-1.5 py-0.5 font-mono text-[11px] text-text-secondary select-all">
                  {error.digest}
                </code>
              </>
            ) : null
          }
        />
      </div>
    </section>
  );
}
