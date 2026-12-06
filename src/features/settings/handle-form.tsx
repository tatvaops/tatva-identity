"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { updateProfileHandle } from "@/lib/actions/profile";
import { normalizeHandle } from "@/lib/domain/onboarding";

export function HandleForm({ current }: { current: string }) {
  const router = useRouter();
  const [value, setValue] = useState(current);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, start] = useTransition();
  const id = useId();
  return (
    <form
      className="mt-3 space-y-2"
      onSubmit={(event) => {
        event.preventDefault();
        setSaved(false);
        start(async () => {
          const result = await updateProfileHandle(normalizeHandle(value));
          if (!result.ok) {
            setError(result.error);
            return;
          }
          setError(null);
          setSaved(true);
          router.refresh();
        });
      }}
    >
      <label htmlFor={id} className="block text-sm font-medium text-foreground">
        Public handle
      </label>
      <div className="flex min-w-0 items-center rounded-md border border-input bg-white focus-within:ring-2 focus-within:ring-ring">
        <span className="shrink-0 pl-3 text-sm text-muted-foreground" aria-hidden>
          @
        </span>
        <Input
          id={id}
          value={value}
          onChange={(event) => setValue(normalizeHandle(event.target.value))}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          aria-invalid={Boolean(error)}
          aria-describedby={`${id}-hint${error ? ` ${id}-error` : ""}`}
          className="h-11 min-w-0 border-0 pl-1 focus-visible:ring-0 sm:h-10"
        />
      </div>
      <p id={`${id}-hint`} className="text-xs text-muted-foreground">
        3–64 letters, numbers or hyphens.
      </p>
      {error ? (
        <p id={`${id}-error`} className="text-sm text-destructive" role="alert">
          {error}
        </p>
      ) : saved ? (
        <p className="text-sm text-success" role="status">
          Handle saved.
        </p>
      ) : null}
      <Button type="submit" size="sm" className="h-11 sm:h-9" disabled={pending} aria-busy={pending}>
        {pending ? "Saving…" : "Save handle"}
      </Button>
    </form>
  );
}
