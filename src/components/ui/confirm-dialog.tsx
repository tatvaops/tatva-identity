"use client";

import { LoaderCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition, type ReactElement, type ReactNode } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

/*
 * Confirmation step for anything a member cannot undo: delete a post, withdraw an
 * application, close a job, remove a member. A title that asks the question, one
 * line that says what happens, and the confirming button (red when destructive).
 *
 * Accessibility: an alertdialog; Radix traps focus, closes on Escape and returns
 * focus to the trigger. Focus starts on Cancel (or on the first field when there
 * are fields), so Enter never confirms by accident. While the action runs the
 * dialog stays open and cannot be dismissed, and a failure is announced next to
 * the button that caused it. Buttons are 44px on phones.
 */

const WORKING = "Working…";
const FAILED = "That did not go through. Check your connection and try again.";

type ConfirmContentProps = Readonly<{
  title: string;
  /** One line on what happens. Inline content only (it renders inside a paragraph). */
  body?: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  destructive?: boolean;
  pending: boolean;
  /** Shown on the confirming button while the action runs. Defaults to "Working…". */
  pendingLabel?: string;
  error: string | null;
  confirmDisabled?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  children?: ReactNode;
}>;

function ConfirmContent({
  title,
  body,
  confirmLabel,
  cancelLabel = "Cancel",
  destructive = false,
  pending,
  pendingLabel = WORKING,
  error,
  confirmDisabled = false,
  onConfirm,
  onCancel,
  children,
}: ConfirmContentProps) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  const hasBody = body !== undefined && body !== null && body !== "";
  const hold = (event: Event) => {
    if (pending) event.preventDefault();
  };
  return (
    <DialogContent
      role="alertdialog"
      className="max-w-md"
      // Without a body there is no description to point at (and Radix would warn).
      {...(hasBody ? {} : { "aria-describedby": undefined })}
      onOpenAutoFocus={(event) => {
        if (children) return; // the first field takes focus
        event.preventDefault();
        cancelRef.current?.focus();
      }}
      onEscapeKeyDown={hold}
      onPointerDownOutside={hold}
      onInteractOutside={hold}
    >
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        {hasBody ? <DialogDescription>{body}</DialogDescription> : null}
      </DialogHeader>
      {children ? <div className="mt-4 space-y-3">{children}</div> : null}
      {error ? (
        <p className="mt-3 text-sm leading-6 text-destructive" role="alert">
          {error}
        </p>
      ) : null}
      <DialogFooter>
        <Button
          ref={cancelRef}
          type="button"
          variant="outline"
          size="touch"
          className="w-full sm:w-auto"
          disabled={pending}
          onClick={onCancel}
        >
          {cancelLabel}
        </Button>
        <Button
          type="button"
          variant={destructive ? "destructive" : "default"}
          size="touch"
          className="w-full sm:w-auto"
          disabled={pending || confirmDisabled}
          aria-busy={pending || undefined}
          onClick={onConfirm}
        >
          {pending ? (
            <>
              <LoaderCircle className="animate-spin motion-reduce:animate-none" aria-hidden />
              {pendingLabel}
            </>
          ) : (
            confirmLabel
          )}
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}

/**
 * Controlled confirmation dialog: the caller owns `open`, `pending` and `error`.
 * Use it when the trigger lives elsewhere, for example a menu item.
 */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  body,
  confirmLabel,
  cancelLabel,
  destructive = false,
  pending = false,
  pendingLabel,
  error = null,
  onConfirm,
  confirmDisabled = false,
  children,
}: Readonly<{
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  /** One line on what happens. Inline content only. */
  body?: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  destructive?: boolean;
  pending?: boolean;
  pendingLabel?: string;
  error?: string | null;
  onConfirm: () => void;
  /** Keeps the confirming button disabled, for example until a reason is written. */
  confirmDisabled?: boolean;
  /** Extra fields shown inside the dialog. */
  children?: ReactNode;
}>) {
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (pending) return;
        onOpenChange(next);
      }}
    >
      <ConfirmContent
        title={title}
        body={body}
        confirmLabel={confirmLabel}
        cancelLabel={cancelLabel}
        destructive={destructive}
        pending={pending}
        pendingLabel={pendingLabel}
        error={error}
        confirmDisabled={confirmDisabled}
        onConfirm={onConfirm}
        onCancel={() => onOpenChange(false)}
      >
        {children}
      </ConfirmContent>
    </Dialog>
  );
}

/** Next.js signals (redirect, notFound) travel as errors with a NEXT_ digest; they must not be swallowed. */
function isFrameworkSignal(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "digest" in error &&
    typeof (error as { digest?: unknown }).digest === "string" &&
    (error as { digest: string }).digest.startsWith("NEXT_")
  );
}

/**
 * Wraps a trigger (a Button) and asks before running `onConfirm`.
 *
 *   <ConfirmAction
 *     title="Delete this post?"
 *     body="It disappears from the feed and from your passport. This cannot be undone."
 *     confirmLabel="Delete post"
 *     destructive
 *     successToast="Post deleted"
 *     onConfirm={deletePost.bind(null, post.id)}
 *   >
 *     <Button variant="ghost" size="touch">Delete</Button>
 *   </ConfirmAction>
 *
 * `onConfirm` returns null or nothing on success; a non-empty string is an error
 * that keeps the dialog open and is shown in it. From a server component pass a
 * server action (bound with .bind), never an inline function.
 */
export function ConfirmAction({
  children,
  title,
  body,
  confirmLabel,
  cancelLabel,
  destructive = false,
  successToast,
  pendingLabel,
  refreshOnSuccess = false,
  onConfirm,
}: Readonly<{
  /** The trigger: one element that accepts a ref and onClick, such as a Button. */
  children: ReactElement;
  title: string;
  body?: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  destructive?: boolean;
  /** Toast shown after the action succeeds. */
  successToast?: string;
  pendingLabel?: string;
  /** Re-reads the page's server data after success (for actions that do not revalidate). */
  refreshOnSuccess?: boolean;
  onConfirm: () => Promise<string | null | void>;
}>) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const confirm = () => {
    setError(null);
    startTransition(async () => {
      let failure: string | null = null;
      try {
        const result = await onConfirm();
        failure = typeof result === "string" && result.trim() !== "" ? result : null;
      } catch (thrown) {
        if (isFrameworkSignal(thrown)) throw thrown;
        failure = FAILED;
      }
      if (failure) {
        setError(failure);
        return;
      }
      setOpen(false);
      if (successToast) toast.success(successToast);
      if (refreshOnSuccess) router.refresh();
    });
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (pending) return;
        if (next) setError(null);
        setOpen(next);
      }}
    >
      <DialogTrigger asChild>{children}</DialogTrigger>
      <ConfirmContent
        title={title}
        body={body}
        confirmLabel={confirmLabel}
        cancelLabel={cancelLabel}
        destructive={destructive}
        pending={pending}
        pendingLabel={pendingLabel}
        error={error}
        onConfirm={confirm}
        onCancel={() => setOpen(false)}
      />
    </Dialog>
  );
}
