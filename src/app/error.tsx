"use client";

import { useEffect } from "react";
import { ErrorState } from "@/components/states/empty-state";

export default function RootError({ error, reset }: Readonly<{ error: Error & { digest?: string }; reset: () => void }>) {
  useEffect(() => {
    console.error("IDENTITI root route error", error);
  }, [error]);

  return (
    <main id="main-content" tabIndex={-1} className="w-full px-4 py-6 focus:outline-none sm:px-6 sm:py-8 lg:px-8">
      <ErrorState onRetry={reset} />
    </main>
  );
}
