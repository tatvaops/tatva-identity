"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { DirectoryList, DirectoryListItem } from "@/components/cards/directory-list";
import { InitialsAvatar } from "@/components/identity/visuals";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { withdrawGivenConfirmation } from "@/lib/actions/work-confirmations";
import { hueFromId, initialsFromName } from "@/lib/domain/passport-strength";
import { firstName, kindWord, type GivenConfirmation } from "@/lib/domain/work-confirmation";
import { cn } from "@/lib/utils";

/**
 * Work this member confirmed or declined for other people, on /passport. Each
 * answer can be taken back. Renders nothing until they have answered a link.
 */

function statusLine(item: GivenConfirmation): string {
  if (item.status === "confirmed") return "You confirmed this";
  if (item.status === "declined") return "You declined this";
  return "Ended after they edited it";
}

export function GivenConfirmations({
  items,
  className,
}: Readonly<{ items: readonly GivenConfirmation[] | null | undefined; className?: string }>) {
  const router = useRouter();
  const [busy, start] = useTransition();
  const [pending, setPending] = useState<GivenConfirmation | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!items || items.length === 0) return null;

  function withdraw() {
    if (!pending) return;
    start(async () => {
      setError(null);
      try {
        const result = await withdrawGivenConfirmation({ id: pending.id });
        if (!result.ok) {
          setError(result.error);
          return;
        }
        setPending(null);
        toast.success(pending.status === "confirmed" ? "Confirmation withdrawn" : "Answer removed");
        router.refresh();
      } catch {
        setError("That didn't go through. Check your connection and try again.");
      }
    });
  }

  const who = pending?.requester ? firstName(pending.requester.name) : "this person";
  return (
    <section aria-labelledby="given-confirmations-title" className={cn("space-y-2", className)}>
      <div>
        <h3 id="given-confirmations-title" className="type-micro">
          Work you answered for others
        </h3>
        <p className="mt-0.5 text-xs leading-5 text-muted-foreground">
          Your confirmations show with your name on their passports. You can take one back at any time.
        </p>
      </div>
      <DirectoryList aria-label="Work you answered for others">
        {items.map((item) => {
          const person = item.requester;
          const action = item.status === "confirmed" ? "Withdraw" : "Remove";
          return (
            <DirectoryListItem key={item.id}>
              <div className="flex min-w-0 items-start gap-3 px-3.5 py-3 sm:items-center sm:px-4">
                {person ? (
                  <InitialsAvatar
                    initials={initialsFromName(person.name)}
                    hue={hueFromId(person.id)}
                    size={36}
                    src={person.avatarPath}
                    className="mt-0.5 sm:mt-0"
                  />
                ) : (
                  <span aria-hidden className="mt-0.5 size-9 shrink-0 rounded-full bg-surface-muted sm:mt-0" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold break-words text-foreground">
                    {person ? (
                      <Link href={person.href} className="underline-offset-2 hover:underline">
                        {person.name}
                      </Link>
                    ) : (
                      "A member who is no longer listed"
                    )}
                  </p>
                  <p className="text-xs leading-5 break-words text-muted-foreground">
                    {[item.itemLabel ?? `A ${kindWord(item.itemKind)}`, statusLine(item), item.answeredDay].filter(Boolean).join(" · ")}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-11 shrink-0 sm:h-8"
                  disabled={busy}
                  aria-label={`${action} your answer${person ? ` for ${person.name}` : ""}`}
                  onClick={() => {
                    setError(null);
                    setPending(item);
                  }}
                >
                  {action}
                </Button>
              </div>
            </DirectoryListItem>
          );
        })}
      </DirectoryList>
      <ConfirmDialog
        open={pending !== null}
        onOpenChange={(open) => {
          if (!open && !busy) setPending(null);
        }}
        title={pending?.status === "confirmed" ? "Withdraw your confirmation?" : "Remove your answer?"}
        body={
          pending?.status === "confirmed"
            ? `It comes off ${who}'s passport at once. To confirm again, ${who} would need to send a new link.`
            : "It is deleted for good."
        }
        confirmLabel={pending?.status === "confirmed" ? "Withdraw" : "Remove"}
        destructive
        pending={busy}
        error={error}
        onConfirm={withdraw}
      />
    </section>
  );
}
