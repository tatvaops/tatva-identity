"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { removeConnection, reportEntity, toggleBlock, toggleMute } from "@/lib/actions/network";

/** The quiet safety buttons: a 44px tap target on phones, the compact 32px size from sm up. */
const SAFETY_BUTTON = "h-11 sm:h-8";

export function ReportEntityButton({
  entityKind,
  entityId,
  label = "Report",
}: {
  entityKind: "post" | "profile" | "organisation" | "job" | "gig" | "project";
  entityId: string;
  label?: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  return (
    <>
      <Button type="button" variant="ghost" size="sm" className={SAFETY_BUTTON} onClick={() => setOpen(true)}>
        {label}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogTitle>Report this {entityKind}</DialogTitle>
          <DialogDescription>
            Reports go to the Tatva team. Do not include private documents or unverified accusations.
          </DialogDescription>
          <form
            className="mt-3 space-y-3"
            onSubmit={(event) => {
              event.preventDefault();
              start(async () => {
                const result = await reportEntity(entityKind, entityId, reason);
                if (!result.ok) {
                  setError(result.error);
                  return;
                }
                setOpen(false);
                setReason("");
                router.refresh();
              });
            }}
          >
            <label className="block text-sm">
              <span className="font-medium">Why are you reporting this?</span>
              <Textarea
                className="mt-1"
                required
                minLength={4}
                maxLength={280}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                aria-invalid={Boolean(error)}
              />
            </label>
            {error ? (
              <p className="text-sm text-destructive" role="alert">
                {error}
              </p>
            ) : null}
            <Button type="submit" disabled={pending || reason.trim().length < 4}>
              {pending ? "Sending…" : "Submit report"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function BlockPersonButton({
  personId,
  blocked,
}: {
  personId: string;
  blocked?: boolean;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <span className="inline-flex flex-col items-start">
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className={SAFETY_BUTTON}
        disabled={pending}
        onClick={() =>
          start(async () => {
            const result = await toggleBlock(personId, Boolean(blocked));
            if (!result.ok) setError(result.error);
            else router.refresh();
          })
        }
      >
        {blocked ? "Unblock" : "Block"}
      </Button>
      {error ? (
        <span className="text-xs text-destructive" role="alert">
          {error}
        </span>
      ) : null}
    </span>
  );
}

/** Mute keeps the connection but hides this person's posts from your feed. */
export function MutePersonButton({ personId, muted }: Readonly<{ personId: string; muted?: boolean }>) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <span className="inline-flex flex-col items-start">
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className={SAFETY_BUTTON}
        disabled={pending}
        aria-pressed={Boolean(muted)}
        onClick={() =>
          start(async () => {
            const result = await toggleMute(personId, Boolean(muted));
            if (!result.ok) setError(result.error);
            else router.refresh();
          })
        }
      >
        {muted ? "Unmute" : "Mute posts"}
      </Button>
      {error ? (
        <span className="text-xs text-destructive" role="alert">
          {error}
        </span>
      ) : null}
    </span>
  );
}

/** Remove an accepted connection, after confirming. Either person can do this. */
export function RemoveConnectionButton({ personId, name }: Readonly<{ personId: string; name: string }>) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      <Button type="button" variant="ghost" size="sm" className={SAFETY_BUTTON} onClick={() => setOpen(true)}>
        Remove connection
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogTitle>Remove {name} from your connections?</DialogTitle>
          <DialogDescription>
            You will stop seeing sections they share with connections only, and they will stop seeing yours. They are
            not notified. You can send a new request later.
          </DialogDescription>
          {error ? (
            <p className="text-sm text-destructive" role="alert">
              {error}
            </p>
          ) : null}
          <div className="mt-2 flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={pending}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const result = await removeConnection(personId);
                  if (!result.ok) setError(result.error);
                  else {
                    setOpen(false);
                    router.refresh();
                  }
                })
              }
            >
              {pending ? "Removing…" : "Remove"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
