"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Clock, Eye, EyeOff, Link2, MoreHorizontal, Trash2, UserCheck, UserX, type LucideIcon } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { AskConfirmationDialog, type AskTarget, type FreshLink } from "@/features/confirmations/ask-confirmation";
import { renewConfirmationLink, setConfirmationShown, withdrawConfirmationRequest } from "@/lib/actions/work-confirmations";
import { CONFIRMATION_LIMITS, firstName, kindWord, RELATIONSHIP_LINE, type OwnConfirmation } from "@/lib/domain/work-confirmation";
import { cn } from "@/lib/utils";

/**
 * The asker's view of the confirmations for one role or work photo on
 * /passport: a chip per link or answer, a small menu for each, and the
 * "Ask to confirm" button. Plain props only; the actions are imported here.
 */

type Chip = { label: string; icon: LucideIcon; variant: "primary" | "muted" | "warning" };

const NO_LONGER_LISTED = "a member who is no longer listed";

function confirmerName(confirmation: OwnConfirmation) {
  return confirmation.confirmer?.name ?? NO_LONGER_LISTED;
}

function chipFor(confirmation: OwnConfirmation): Chip {
  const { state } = confirmation;
  switch (state.kind) {
    case "waiting":
      return {
        label: `Waiting · ${state.daysLeft} ${state.daysLeft === 1 ? "day" : "days"} left`,
        icon: Clock,
        variant: "muted",
      };
    case "expired":
      return { label: "Link expired", icon: Clock, variant: "muted" };
    case "confirmed":
      return state.shown
        ? { label: `Confirmed by ${confirmerName(confirmation)}`, icon: UserCheck, variant: "primary" }
        : { label: `Confirmed by ${confirmerName(confirmation)} · Hidden`, icon: EyeOff, variant: "muted" };
    case "declined":
      return { label: `Declined by ${confirmerName(confirmation)}`, icon: UserX, variant: "muted" };
    case "lapsed":
      return {
        label: state.wasAnswered ? "Confirmation ended after your edit" : "Link ended after your edit",
        icon: Clock,
        variant: "warning",
      };
  }
}

/** "Site engineer at Shree Builders · Supervised this work · 12 Dec 2026" for the asker. */
function answerDetail(confirmation: OwnConfirmation): string | null {
  if (confirmation.state.kind !== "confirmed" || !confirmation.role) return null;
  const organisation = confirmation.organisation;
  let role = confirmation.role;
  if (organisation) role = `${role} at ${organisation.name}${organisation.href ? "" : " (as stated)"}`;
  return [role, confirmation.relationship ? RELATIONSHIP_LINE[confirmation.relationship] : null, confirmation.answeredDay]
    .filter(Boolean)
    .join(" · ");
}

type Pending = { kind: "withdraw" | "remove"; confirmation: OwnConfirmation } | null;

/** What removing does, in one line. */
function removeBody(pending: Pending): string {
  if (!pending) return "";
  if (pending.kind === "withdraw") return "The link stops working at once. You can make a new one any time.";
  if (pending.confirmation.state.kind === "confirmed") {
    const confirmer = pending.confirmation.confirmer;
    const what = confirmer ? `${firstName(confirmer.name)}'s confirmation` : "This confirmation";
    return `${what} is deleted for good. To show one again, ask again.`;
  }
  return "It is deleted for good.";
}

function StatusRow({
  confirmation,
  itemName,
  busy,
  onRenew,
  onShown,
  onAskRemove,
}: {
  confirmation: OwnConfirmation;
  itemName: string;
  busy: boolean;
  onRenew: (confirmation: OwnConfirmation) => void;
  onShown: (confirmation: OwnConfirmation, shown: boolean) => void;
  onAskRemove: (pending: NonNullable<Pending>) => void;
}) {
  const chip = chipFor(confirmation);
  const Icon = chip.icon;
  const { state } = confirmation;
  const detail = answerDetail(confirmation);
  const waiting = state.kind === "waiting";
  return (
    <div className="min-w-0">
      <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1">
        <Badge variant={chip.variant} className="text-[11.5px]">
          <Icon aria-hidden />
          <span className="truncate">{chip.label}</span>
        </Badge>
        {waiting && confirmation.sentToLabel ? (
          <span className="min-w-0 truncate text-xs text-muted-foreground">Sent to {confirmation.sentToLabel}</span>
        ) : null}
        <DropdownMenu modal={false}>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="size-11 text-muted-foreground sm:size-7"
              disabled={busy}
              aria-label={`Options: ${chip.label}, ${itemName}`}
            >
              <MoreHorizontal aria-hidden />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="min-w-52">
            {state.kind === "waiting" || state.kind === "expired" ? (
              <DropdownMenuItem onSelect={() => onRenew(confirmation)}>
                <Link2 aria-hidden />
                {waiting ? "Copy a new link" : "Make a new link"}
              </DropdownMenuItem>
            ) : null}
            {state.kind === "confirmed" ? (
              <DropdownMenuItem onSelect={() => onShown(confirmation, !state.shown)}>
                {state.shown ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
                {state.shown ? "Hide from passport" : "Show on passport"}
              </DropdownMenuItem>
            ) : null}
            <DropdownMenuItem
              className="text-destructive data-[highlighted]:text-destructive"
              onSelect={() => onAskRemove({ kind: waiting ? "withdraw" : "remove", confirmation })}
            >
              <Trash2 aria-hidden />
              {waiting ? "Withdraw link" : "Remove"}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      {detail ? <p className="mt-0.5 text-xs leading-5 break-words text-muted-foreground">{detail}</p> : null}
      {state.kind === "declined" && confirmation.note ? (
        <p className="mt-0.5 text-xs leading-5 break-words text-muted-foreground">
          &ldquo;{confirmation.note}&rdquo; <span className="sr-only">(only you and {confirmerName(confirmation)} see this note)</span>
        </p>
      ) : null}
    </div>
  );
}

export function ConfirmationStatus({
  target,
  confirmations,
  canAsk = true,
  className,
}: Readonly<{
  target: AskTarget;
  /** This item's links and answers, newest first. */
  confirmations: readonly OwnConfirmation[];
  /** False for a role an organisation confirmed or a photo already checked: chips only. */
  canAsk?: boolean;
  className?: string;
}>) {
  const router = useRouter();
  const [busy, start] = useTransition();
  const [asking, setAsking] = useState(false);
  const [fresh, setFresh] = useState<FreshLink | null>(null);
  const [opening, setOpening] = useState(0);
  const [pending, setPending] = useState<Pending>(null);
  const [removeError, setRemoveError] = useState<string | null>(null);

  const openLinks = confirmations.filter((confirmation) => confirmation.state.kind === "waiting").length;
  const word = kindWord(target.kind);

  function openAsk(link: FreshLink | null) {
    setFresh(link);
    setOpening((count) => count + 1);
    setAsking(true);
  }

  function renew(confirmation: OwnConfirmation) {
    start(async () => {
      try {
        const result = await renewConfirmationLink({ id: confirmation.id });
        if (!result.ok) {
          toast.error(result.error);
          return;
        }
        openAsk({ path: result.path, sentTo: confirmation.sentToLabel });
        router.refresh();
      } catch {
        toast.error("That didn't go through. Check your connection and try again.");
      }
    });
  }

  function changeShown(confirmation: OwnConfirmation, shown: boolean) {
    start(async () => {
      try {
        const result = await setConfirmationShown({ id: confirmation.id, shown });
        if (!result.ok) {
          toast.error(result.error);
          return;
        }
        toast.success(shown ? "Shown on your passport" : "Hidden from your passport");
        router.refresh();
      } catch {
        toast.error("That didn't go through. Check your connection and try again.");
      }
    });
  }

  function remove() {
    if (!pending) return;
    start(async () => {
      setRemoveError(null);
      try {
        const result = await withdrawConfirmationRequest({ id: pending.confirmation.id });
        if (!result.ok) {
          setRemoveError(result.error);
          return;
        }
        setPending(null);
        toast.success(pending.kind === "withdraw" ? "Link withdrawn" : "Removed");
        router.refresh();
      } catch {
        setRemoveError("That didn't go through. Check your connection and try again.");
      }
    });
  }

  return (
    <div className={cn("mt-2 flex min-w-0 flex-col items-start gap-1.5", className)}>
      {confirmations.length > 0 ? (
        <ul className="flex w-full min-w-0 flex-col gap-1.5" aria-label={`Confirmations for ${target.label}`}>
          {confirmations.map((confirmation) => (
            <li key={confirmation.id} className="min-w-0">
              <StatusRow
                confirmation={confirmation}
                itemName={target.label}
                busy={busy}
                onRenew={renew}
                onShown={changeShown}
                onAskRemove={(next) => {
                  setRemoveError(null);
                  setPending(next);
                }}
              />
            </li>
          ))}
        </ul>
      ) : null}
      {canAsk && openLinks < CONFIRMATION_LIMITS.openLinksPerItem ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-11 gap-1.5 bg-white px-3 text-[13px] sm:h-8 [&_svg]:size-4"
          disabled={busy}
          aria-haspopup="dialog"
          aria-label={`Ask someone to confirm ${target.label}`}
          onClick={() => openAsk(null)}
        >
          <UserCheck aria-hidden />
          Ask to confirm
        </Button>
      ) : null}
      {asking ? (
        <AskConfirmationDialog key={opening} target={target} link={fresh} onClose={() => setAsking(false)} />
      ) : null}
      <ConfirmDialog
        open={pending !== null}
        onOpenChange={(open) => {
          if (!open && !busy) setPending(null);
        }}
        title={pending?.kind === "withdraw" ? "Withdraw this link?" : `Remove this from your ${word}?`}
        body={removeBody(pending)}
        confirmLabel={pending?.kind === "withdraw" ? "Withdraw link" : "Remove"}
        destructive
        pending={busy}
        error={removeError}
        onConfirm={remove}
      />
    </div>
  );
}
