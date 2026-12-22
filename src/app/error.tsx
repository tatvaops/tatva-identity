"use client";

import Link from "next/link";
import { useEffect } from "react";
import { House, RotateCcw, TriangleAlert } from "lucide-react";
import { Wordmark } from "@/components/brand/identiti-mark";
import { Button } from "@/components/ui/button";
import { StatusPage } from "@/components/ui/status-page";

export default function RootError({ error, reset }: Readonly<{ error: Error & { digest?: string }; reset: () => void }>) {
  useEffect(() => {
    console.error("IDENTITI root route error", error);
  }, [error]);

  return (
    <main id="main-content" tabIndex={-1} className="flex min-h-[100dvh] w-full flex-col px-4 py-4 focus:outline-none sm:px-6 sm:py-5 lg:px-8">
      {/* A failed render must never be indexed as an empty page. React moves it into <head> when the client renders. */}
      <meta name="robots" content="noindex" />
      <div className="flex w-full items-center">
        <Wordmark />
      </div>
      <div className="flex flex-1 items-center justify-center py-10 sm:py-16" role="alert">
        <StatusPage
          icon={TriangleAlert}
          tone="alert"
          eyebrow="Something went wrong"
          title="This page didn't load"
          description="It's usually temporary. Try again, or head back to Discover and pick up where you left off."
          actions={
            <>
              <Button type="button" onClick={reset}>
                <RotateCcw />
                Try again
              </Button>
              <Button variant="outline" asChild>
                <Link href="/">
                  <House />
                  Go to Discover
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
    </main>
  );
}
