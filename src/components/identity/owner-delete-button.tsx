"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";

const TOUCH = "h-11 sm:h-8";

/**
 * Removes one of the member's own records, after asking once.
 * Server components must pass `onDelete` as a bound action (`remove.bind(null, { id })`); an inline function crashes the page.
 */
export function OwnerDeleteButton({
  name,
  onDelete,
  onAskingChange,
}: {
  /** What is being removed, read out with the buttons. */
  name: string;
  onDelete: () => Promise<{ ok: true } | { ok: false; error: string }>;
  /** Told when the "Yes, remove" question opens or closes, so a neighbouring button can make room. */
  onAskingChange?: (asking: boolean) => void;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const remove = () =>
    start(async () => {
      setError(null);
      try {
        const result = await onDelete();
        if (result.ok) router.refresh();
        else setError(result.error);
      } catch {
        setError("That didn't go through. Reload the page to check, then try again.");
      }
    });

  return (
    <span className="relative inline-flex shrink-0 flex-col items-end">
      <span className="inline-flex items-center gap-1">
        {asking ? (
          <Button
            type="button"
            size="sm"
            variant="destructive"
            className={TOUCH}
            disabled={pending}
            aria-label={`Yes, remove ${name}`}
            onClick={remove}
          >
            {pending ? "Removing" : "Yes, remove"}
          </Button>
        ) : null}
        {/* One button for both words, so it keeps the focus and a double click never removes anything. */}
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className={TOUCH}
          disabled={pending}
          aria-label={`${asking ? "Keep" : "Remove"} ${name}`}
          onClick={() => {
            setError(null);
            setAsking(!asking);
            onAskingChange?.(!asking);
          }}
        >
          {asking ? "Keep" : "Remove"}
        </Button>
      </span>
      <span className="sr-only" role="status">
        {asking ? `Remove ${name}? This cannot be undone.` : ""}
      </span>
      {error ? (
        <span className="mt-1 max-w-56 text-right text-xs text-destructive" role="alert">
          {error}
        </span>
      ) : null}
    </span>
  );
}
