"use client";

import { useId, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Flag, Trash2, VolumeX } from "lucide-react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Textarea } from "@/components/ui/textarea";
import { OverflowMenu, type OverflowMenuAction } from "@/features/feed/overflow-menu";
import { deleteOwnPost, reportEntity, toggleMute } from "@/lib/actions/network";
import { normaliseReportReason, REPORT_REASON_MAX, REPORT_REASON_MIN } from "@/lib/domain/reports";

type OpenDialog = "delete" | "report" | null;

type Person = Readonly<{ id: string; name: string }>;

/** Undo for a mute, from the toast. The card is usually gone by then, so nothing here touches its state. */
async function undoMute(person: Person, refresh: () => void) {
  const result = await toggleMute(person.id, true);
  if (!result.ok) {
    toast.error(result.error);
    return;
  }
  toast.success(`${person.name} is unmuted`);
  refresh();
}

/**
 * The ⋯ menu on a post (switch messaging-feed-post-menu):
 * - another person's post: Mute them (with Undo in the toast) and Report…;
 * - an organisation's post: Report…;
 * - your own post: Delete…, which asks first because it cannot be undone.
 * Renders nothing when there is nothing to offer (a signed-out visitor).
 */
export function PostMenu({
  postId,
  own,
  signedIn,
  author,
}: Readonly<{
  postId: string;
  /** The signed-in member wrote this post. */
  own: boolean;
  signedIn: boolean;
  /** The person who wrote it, when it is a person and not the viewer. Mute needs them. */
  author: Person | null;
}>) {
  const router = useRouter();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const reasonId = useId();
  const hintId = useId();
  const [dialog, setDialog] = useState<OpenDialog>(null);
  const [error, setError] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [pending, start] = useTransition();

  if (!signedIn) return null;

  const open = (next: Exclude<OpenDialog, null>) => {
    setError(null);
    setDialog(next);
  };

  // The dialogs have no trigger of their own, so focus goes back to the ⋯ button when one closes.
  const close = () => {
    setDialog(null);
    window.requestAnimationFrame(() => triggerRef.current?.focus());
  };

  const mute = (person: Person) => {
    start(async () => {
      const result = await toggleMute(person.id, false);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(`${person.name} is muted`, {
        description: "Their posts no longer show in your feed.",
        action: { label: "Undo", onClick: () => void undoMute(person, () => router.refresh()) },
      });
      router.refresh();
    });
  };

  const confirmDelete = () => {
    setError(null);
    start(async () => {
      const result = await deleteOwnPost(postId);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setDialog(null);
      toast.success("Post deleted");
      router.refresh();
    });
  };

  const reasonLength = normaliseReportReason(reason).length;
  const sendReport = () => {
    setError(null);
    start(async () => {
      const result = await reportEntity("post", postId, reason);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setDialog(null);
      setReason("");
      toast.success("Report sent to IDENTITI operators");
      window.requestAnimationFrame(() => triggerRef.current?.focus());
    });
  };

  const actions: OverflowMenuAction[] = [];
  if (!own && author) {
    actions.push({
      key: "mute",
      label: `Mute ${author.name}`,
      icon: VolumeX,
      disabled: pending,
      onSelect: () => mute(author),
    });
  }
  if (!own) {
    actions.push({ key: "report", label: "Report post…", icon: Flag, disabled: pending, onSelect: () => open("report") });
  }
  if (own) {
    actions.push({
      key: "delete",
      label: "Delete post…",
      icon: Trash2,
      destructive: true,
      disabled: pending,
      onSelect: () => open("delete"),
    });
  }

  return (
    <>
      <OverflowMenu
        label="More actions for this post"
        actions={actions}
        triggerRef={triggerRef}
        className="-mr-2 -mt-1.5 sm:-mr-1.5 sm:-mt-1"
      />
      {own ? (
        <ConfirmDialog
          open={dialog === "delete"}
          onOpenChange={(next) => {
            if (!next) close();
          }}
          title="Delete this post?"
          body="It comes off the feed and your profile, with its likes and comments. This cannot be undone."
          confirmLabel="Delete post"
          destructive
          pending={pending}
          pendingLabel="Deleting…"
          error={error}
          onConfirm={confirmDelete}
        />
      ) : (
        <ConfirmDialog
          open={dialog === "report"}
          onOpenChange={(next) => {
            if (!next) close();
          }}
          title="Report this post?"
          body="Reports go to IDENTITI operators. Do not include private documents or unverified accusations."
          confirmLabel="Send report"
          pending={pending}
          pendingLabel="Sending…"
          error={error}
          confirmDisabled={reasonLength < REPORT_REASON_MIN || reasonLength > REPORT_REASON_MAX}
          onConfirm={sendReport}
        >
          <div>
            <label htmlFor={reasonId} className="block text-sm font-medium text-foreground">
              What is wrong with it?
            </label>
            <Textarea
              id={reasonId}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              maxLength={REPORT_REASON_MAX}
              rows={3}
              aria-describedby={hintId}
              aria-invalid={Boolean(error) || undefined}
              placeholder="For example: spam, a fake listing, or someone else's photos"
              className="mt-1.5 min-h-24 text-[15px]"
            />
            <p id={hintId} className="mt-1 text-xs leading-5 text-muted-foreground">
              At least {REPORT_REASON_MIN} characters. {Math.max(0, REPORT_REASON_MAX - reason.length)} left.
            </p>
          </div>
        </ConfirmDialog>
      )}
    </>
  );
}
