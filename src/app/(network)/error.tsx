"use client";

import { ErrorState } from "@/components/states/empty-state";

export default function Error({ reset }: { error: Error; reset: () => void }) {
  return (
    <main id="main-content" tabIndex={-1} className="w-full px-4 py-6 focus:outline-none sm:px-6 sm:py-8 lg:px-8">
      <ErrorState onRetry={reset} />
    </main>
  );
}
