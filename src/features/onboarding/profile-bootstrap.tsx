"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { bootstrapOwnProfile } from "@/lib/actions/profile";

export function ProfileBootstrapRecovery() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  return (
    <div className="mx-auto max-w-xl space-y-3.5 sm:space-y-4">
      <p className="type-micro text-brand">Tatva</p>
      <p className="type-display mt-1 text-[2rem] tracking-[0.02em] text-foreground sm:text-[2.35rem]">IDENTITI</p>
      <h1 className="mt-2 text-base font-semibold tracking-tight text-foreground sm:text-xl">Your session is active</h1>
      <div className="space-y-3 rounded-lg border border-border bg-white p-3.5 motion-safe:animate-in motion-safe:fade-in motion-safe:duration-500 sm:p-4">
        <p className="text-sm leading-6 text-text-secondary">
          You are signed in, but the professional passport row still needs to be created. This is not a sign-out.
          Retry passport setup without leaving this session.
        </p>
        {error ? (
          <p className="text-sm text-destructive" role="alert">
            {error}
          </p>
        ) : null}
        <Button
          type="button"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const result = await bootstrapOwnProfile();
              if (!result.ok) {
                setError(result.error);
                return;
              }
              router.refresh();
            })
          }
        >
          Create passport and continue
        </Button>
      </div>
    </div>
  );
}
