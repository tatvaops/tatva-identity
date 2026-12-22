"use client";

import { useId, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { AdminConfirmDialog } from "@/features/admin/admin-confirm";
import { EVIDENCE_NOTE_MAX, EVIDENCE_NOTE_MIN } from "@/features/admin/admin-trust";
import type { ActionResult } from "@/lib/actions/shared";

/**
 * One operator action. With `confirm` it opens an accessible confirmation
 * dialog first; without it the action runs on click. With `evidenceLabel` the
 * dialog also asks for an evidence note, which is passed to the action and kept
 * in the audit log (required for anything that sets or removes a trust mark).
 * Shows a pending label, a toast on success and the error inline on failure.
 */
export function AdminActionButton({
  label,
  action,
  confirm,
  confirmBody,
  confirmLabel,
  successMessage,
  evidenceLabel,
  evidenceHint,
  disabled = false,
  variant = "outline",
}: Readonly<{
  label: string;
  action: (evidenceNote?: string) => Promise<ActionResult>;
  /** Question shown as the dialog title. Pass it for anything that hides, closes, revokes, publishes or archives. */
  confirm?: string;
  /** What happens if the operator confirms. Defaults to a note that the change is immediate and audited. */
  confirmBody?: string;
  /** Label of the confirming button. Defaults to `label`. */
  confirmLabel?: string;
  /** Toast text after success. Defaults to "<label>: done". */
  successMessage?: string;
  /** Asks for an evidence note in the dialog (implies a confirmation step). */
  evidenceLabel?: string;
  /** Helper text under the evidence field. */
  evidenceHint?: string;
  disabled?: boolean;
  variant?: "outline" | "default" | "ghost" | "destructive";
}>) {
  const router = useRouter();
  const fieldId = useId();
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [pending, start] = useTransition();
  const needsDialog = Boolean(confirm || evidenceLabel);
  const noteTooShort = Boolean(evidenceLabel) && note.trim().length < EVIDENCE_NOTE_MIN;

  const run = () => {
    start(async () => {
      const result = evidenceLabel ? await action(note) : await action();
      if (!result.ok) {
        setError(result.error);
        toast.error(result.error);
        return;
      }
      setError(null);
      setOpen(false);
      setNote("");
      toast.success(successMessage ?? `${label}: done`);
      router.refresh();
    });
  };

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <Button
        type="button"
        size="sm"
        variant={variant}
        className="h-11 sm:h-8"
        disabled={pending || disabled}
        aria-busy={pending}
        aria-haspopup={needsDialog ? "dialog" : undefined}
        onClick={() => {
          if (needsDialog) {
            setError(null);
            setOpen(true);
            return;
          }
          run();
        }}
      >
        {pending ? "Working…" : label}
      </Button>
      {needsDialog ? (
        <AdminConfirmDialog
          open={open}
          onOpenChange={setOpen}
          title={confirm ?? `${label}?`}
          body={confirmBody}
          confirmLabel={confirmLabel ?? label}
          destructive={variant === "destructive"}
          pending={pending}
          error={error}
          onConfirm={run}
          confirmDisabled={noteTooShort}
        >
          {evidenceLabel ? (
            <div className="space-y-1">
              <label htmlFor={fieldId} className="text-sm font-medium">
                {evidenceLabel}
              </label>
              <Textarea
                id={fieldId}
                value={note}
                onChange={(event) => setNote(event.target.value)}
                maxLength={EVIDENCE_NOTE_MAX}
                className="min-h-20"
                aria-describedby={`${fieldId}-hint`}
                required
              />
              <p id={`${fieldId}-hint`} className="text-xs text-muted-foreground">
                {evidenceHint ??
                  `What you checked and against which record (at least ${EVIDENCE_NOTE_MIN} characters). Kept in the operator audit log, never shown publicly. No Aadhaar, bank or medical details.`}
              </p>
            </div>
          ) : null}
        </AdminConfirmDialog>
      ) : null}
      {error && !open ? (
        <span className="text-xs text-rose-700" role="alert">
          {error}
        </span>
      ) : null}
    </span>
  );
}
