"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Clock, MessageCircle, MoreHorizontal, UserMinus, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ConnectionButton } from "@/components/identity/network-buttons";
import { useFeature } from "@/components/providers/feature-flags-provider";
import { useSession } from "@/components/providers/session-provider";
import { useViewerConnections } from "@/components/providers/viewer-connections-provider";
import { removeConnection, requestConnection, withdrawConnection } from "@/lib/actions/network";
import { CONNECTION_ROW_ACTIONS_KEY, type ConnectionStateLike } from "@/features/network/network-hub-model";
import { personMessageHref } from "@/lib/domain/identiti-routes";
import { cn } from "@/lib/utils";

/** Row buttons: a 44px touch target on phones, the compact directory height from sm up. */
const ROW_BUTTON = "h-11 shrink-0 sm:h-8";
const ICON_BUTTON = "size-11 shrink-0 rounded-full sm:size-8";

type ConfirmKind = "withdraw" | "remove";

const FAILED = "That did not go through. Check your connection and try again.";

/** Next.js redirect and not-found signals must keep travelling up. */
function isFrameworkSignal(error: unknown) {
  const digest = (error as { digest?: unknown } | null)?.digest;
  return typeof digest === "string" && digest.startsWith("NEXT_");
}

/** Runs a server action and returns its error message, or null when it went through. A dropped connection is an error too. */
async function settle(run: () => Promise<{ ok: true } | { ok: false; error: string }>): Promise<string | null> {
  try {
    const result = await run();
    return result.ok ? null : result.error;
  } catch (thrown) {
    if (isFrameworkSignal(thrown)) throw thrown;
    return FAILED;
  }
}

function confirmCopy(kind: ConfirmKind, name: string) {
  if (kind === "remove") {
    return {
      title: `Remove ${name} from your connections?`,
      body: "They won't be notified. Details either of you shares only with connections stop being visible to the other.",
      confirmLabel: "Remove connection",
      cancelLabel: "Cancel",
      destructive: true,
      done: `${name} is no longer a connection`,
    };
  }
  return {
    title: `Withdraw your request to ${name}?`,
    body: "It leaves their requests. You can send a new one later.",
    confirmLabel: "Withdraw request",
    cancelLabel: "Keep request",
    destructive: false,
    done: "Request withdrawn",
  };
}

/**
 * The action at the end of a person row, by connection state:
 * - not connected: Connect (failures arrive as a toast, so a long message never overflows the row);
 * - request sent: Withdraw, after a confirmation;
 * - request received: Respond, which opens the requests list;
 * - connected: Message, plus a menu with Remove connection (after a confirmation) on the
 *   member's own connection list. With "messaging-connection-row-actions" switched off,
 *   connected rows show the earlier greyed "Connected" pill instead.
 *
 * Signed-out visitors and the member's own row get nothing, as before.
 */
export function PersonRowAction({
  profileId,
  name,
  initialState,
  manage = false,
  compactMessage = false,
}: Readonly<{
  profileId: string;
  /** The person's name, for button labels and confirmations. */
  name: string;
  /** Leave out to use what the page shell knows about the signed-in person's connections. */
  initialState?: ConnectionStateLike;
  /** On the member's own connection list: adds the menu with Remove connection. */
  manage?: boolean;
  /**
   * Message is icon-only on phones (its name stays "Message {name}"). For rows where the
   * action sits beside the text, so the text column keeps room for its chips.
   */
  compactMessage?: boolean;
}>) {
  const { userId } = useSession();
  const known = useViewerConnections()[profileId];
  const rowActionsOn = useFeature(CONNECTION_ROW_ACTIONS_KEY);
  const router = useRouter();
  const [pending, start] = useTransition();
  const base: ConnectionStateLike = initialState ?? known ?? "connect";
  // What this row just did, until the refreshed page agrees (or says otherwise).
  const [local, setLocal] = useState<{ from: ConnectionStateLike; to: ConnectionStateLike } | null>(null);
  const state = local?.from === base ? local.to : base;
  const [confirming, setConfirming] = useState<ConfirmKind | null>(null);
  // The last confirmation asked, so its words stay put while the dialog closes.
  const [asked, setAsked] = useState<ConfirmKind>("withdraw");
  const [confirmError, setConfirmError] = useState<string | null>(null);

  if (!userId || userId === profileId) return null;

  function connect() {
    start(async () => {
      const failure = await settle(() => requestConnection(profileId));
      if (failure) {
        toast.error(failure);
        return;
      }
      setLocal({ from: base, to: "pending" });
      toast.success(`Request sent to ${name}`);
      router.refresh();
    });
  }

  function ask(kind: ConfirmKind) {
    setConfirmError(null);
    setAsked(kind);
    setConfirming(kind);
  }

  function confirm() {
    const kind = confirming;
    if (!kind) return;
    setConfirmError(null);
    start(async () => {
      const failure = await settle(() => (kind === "withdraw" ? withdrawConnection(profileId) : removeConnection(profileId)));
      if (failure) {
        setConfirmError(failure);
        return;
      }
      setConfirming(null);
      setLocal({ from: base, to: "connect" });
      toast.success(confirmCopy(kind, name).done);
      router.refresh();
    });
  }

  const copy = confirmCopy(asked, name);
  const dialog = (
    <ConfirmDialog
      open={confirming !== null}
      onOpenChange={(open) => {
        if (!open) setConfirming(null);
      }}
      title={copy.title}
      body={copy.body}
      confirmLabel={copy.confirmLabel}
      cancelLabel={copy.cancelLabel}
      destructive={copy.destructive}
      pending={pending}
      error={confirmError}
      onConfirm={confirm}
    />
  );

  if (state === "connected") {
    if (!rowActionsOn) {
      return <ConnectionButton profileId={profileId} initialState="connected" size="sm" className={ROW_BUTTON} />;
    }
    return (
      <div className="flex shrink-0 items-center gap-1.5">
        <MessageLink profileId={profileId} name={name} compact={manage || compactMessage} />
        {manage ? <ConnectionMenu name={name} disabled={pending} onRemove={() => ask("remove")} /> : null}
        {manage ? dialog : null}
      </div>
    );
  }

  if (state === "incoming") {
    return (
      <Button asChild size="sm" variant="outline" className={ROW_BUTTON}>
        <Link href="/network?tab=pending" aria-label={`Respond to ${name}'s request`}>
          Respond
        </Link>
      </Button>
    );
  }

  if (state === "pending") {
    return (
      <>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className={ROW_BUTTON}
          disabled={pending}
          aria-label={`Withdraw your request to ${name}`}
          onClick={() => ask("withdraw")}
        >
          <Clock aria-hidden />
          Withdraw
        </Button>
        {dialog}
      </>
    );
  }

  return (
    <Button
      type="button"
      size="sm"
      className={ROW_BUTTON}
      disabled={pending}
      aria-busy={pending || undefined}
      aria-label={`Connect with ${name}`}
      onClick={connect}
    >
      <UserPlus aria-hidden />
      Connect
    </Button>
  );
}

/** Opens (or starts) the conversation. Icon-only on phones when a menu sits beside it or the row's text needs the room. */
function MessageLink({ profileId, name, compact }: Readonly<{ profileId: string; name: string; compact: boolean }>) {
  return (
    <Button asChild size="sm" variant="outline" className={cn(ROW_BUTTON, compact && "max-sm:w-11 max-sm:px-0")}>
      {/* No prefetch: opening this link starts or finds the conversation. */}
      <Link href={personMessageHref(profileId, true, "/network")} prefetch={false} aria-label={`Message ${name}`}>
        <MessageCircle aria-hidden />
        <span className={cn(compact && "max-sm:sr-only")}>Message</span>
      </Link>
    </Button>
  );
}

function ConnectionMenu({ name, disabled, onRemove }: Readonly<{ name: string; disabled: boolean; onRemove: () => void }>) {
  return (
    // Not modal, so the confirmation can take focus as the menu closes (as in confirmation-status).
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="ghost" size="icon-sm" className={ICON_BUTTON} aria-label={`More actions for ${name}`}>
          <MoreHorizontal aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuItem className="text-destructive data-[highlighted]:text-destructive" disabled={disabled} onSelect={onRemove}>
          <UserMinus aria-hidden />
          Remove connection
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
