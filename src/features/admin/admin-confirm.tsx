"use client";

import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

/**
 * Accessible confirmation step for operator actions that hide, close, revoke,
 * publish or archive something. Radix handles focus trapping, Escape and
 * restoring focus to the trigger. The dialog stays open while the action runs
 * so a failure can be read next to the button that caused it.
 */
export function AdminConfirmDialog({
  open,
  onOpenChange,
  title,
  body,
  confirmLabel,
  destructive = false,
  pending,
  error,
  onConfirm,
  confirmDisabled = false,
  children,
}: Readonly<{
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  body?: string;
  confirmLabel: string;
  destructive?: boolean;
  pending: boolean;
  error: string | null;
  onConfirm: () => void;
  /** Keeps the confirming button disabled, for example until an evidence note is written. */
  confirmDisabled?: boolean;
  /** Extra fields shown inside the dialog (an evidence note, a GSTIN). */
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
      <DialogContent className="max-w-md">
        <DialogTitle className="pr-8">{title}</DialogTitle>
        <DialogDescription className="mt-2">
          {body ?? "This change is applied immediately and written to the audit log."}
        </DialogDescription>
        {children ? <div className="mt-4 space-y-3">{children}</div> : null}
        {error ? (
          <p className="mt-3 text-sm text-rose-700" role="alert">
            {error}
          </p>
        ) : null}
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <Button type="button" size="touch" variant="outline" disabled={pending} onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            type="button"
            size="touch"
            variant={destructive ? "destructive" : "default"}
            disabled={pending || confirmDisabled}
            aria-busy={pending}
            onClick={onConfirm}
          >
            {pending ? "Working…" : confirmLabel}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
