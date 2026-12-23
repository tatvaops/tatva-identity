"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { writeRecommendation } from "@/lib/actions/growth";

/** The word of the section the form sits in: profile pages call these endorsements. */
const WORDS = {
  recommendation: {
    open: "Write a recommendation",
    field: "Your recommendation",
    submit: "Add recommendation",
    sent: "Recommendation added.",
  },
  endorsement: {
    open: "Write an endorsement",
    field: "Your endorsement",
    submit: "Add endorsement",
    sent: "Endorsement added.",
  },
} as const;

const LABEL = "mb-1.5 block text-sm font-medium text-foreground";

/**
 * A written recommendation for another member. Closed, it is one button, so a passport does not end
 * in an open form. Every control is a 44px target on phones.
 */
export function RecommendForm({
  toProfileId,
  noun = "recommendation",
}: {
  toProfileId: string;
  /** The word the surrounding section uses, so its title and these buttons agree. */
  noun?: keyof typeof WORDS;
}) {
  const router = useRouter();
  const id = useId();
  const words = WORDS[noun];
  const [stage, setStage] = useState<"closed" | "open" | "sent">("closed");
  // Cancel brings the button back with focus, so a keyboard user stays where they were.
  const [refocus, setRefocus] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  if (stage === "sent") {
    return (
      <p className="text-sm text-text-secondary" role="status">
        {words.sent}
      </p>
    );
  }

  if (stage === "closed") {
    return (
      <Button type="button" variant="outline" size="touch" autoFocus={refocus} onClick={() => setStage("open")}>
        {words.open}
      </Button>
    );
  }

  return (
    <form
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        start(async () => {
          const result = await writeRecommendation({
            toProfileId,
            relationship: String(form.get("relationship") ?? ""),
            body: String(form.get("body") ?? ""),
          });
          if (!result.ok) setError(result.error);
          else {
            setStage("sent");
            router.refresh();
          }
        });
      }}
    >
      <div>
        <label htmlFor={`${id}-relationship`} className={LABEL}>
          How you worked together
          <span className="ml-1.5 text-xs font-normal text-muted-foreground">Optional</span>
        </label>
        {/* Mounted only when the member opens the form, so focus follows their click. */}
        <Input
          id={`${id}-relationship`}
          name="relationship"
          placeholder="For example, their site supervisor"
          className="h-11 sm:h-9"
          autoFocus
        />
      </div>
      <div>
        <label htmlFor={`${id}-body`} className={LABEL}>
          {words.field}
        </label>
        <Textarea id={`${id}-body`} name="body" rows={3} placeholder="The work you saw them do, and how it went." required />
      </div>
      {error ? (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="touch" disabled={pending}>
          {words.submit}
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="touch"
          disabled={pending}
          onClick={() => {
            setError(null);
            setRefocus(true);
            setStage("closed");
          }}
        >
          Cancel
        </Button>
      </div>
    </form>
  );
}
