"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { AdminConfirmDialog } from "@/features/admin/admin-confirm";
import type { ActionResult } from "@/lib/actions/shared";

/**
 * One operator action. With `confirm` it opens an accessible confirmation
 * dialog first; without it the action runs on click. Shows a pending label,
 * a toast on success and the error inline on failure.
 */
export function AdminActionButton({
  label,
  action,
  confirm,
  confirmBody,
  confirmLabel,
  successMessage,
  disabled = false,
  variant = "outline",
}: Readonly<{
  label: string;
  action: () => Promise<ActionResult>;
  /** Question shown as the dialog title. Pass it for anything that hides, closes, revokes, publishes or archives. */
  confirm?: string;
  /** What happens if the operator confirms. Defaults to a note that the change is immediate and audited. */
  confirmBody?: string;
  /** Label of the confirming button. Defaults to `label`. */
  confirmLabel?: string;
  /** Toast text after success. Defaults to "<label>: done". */
  successMessage?: string;
  disabled?: boolean;
  variant?: "outline" | "default" | "ghost" | "destructive";
}>) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();

  const run = () => {
    start(async () => {
      const result = await action();
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setError(null);
      setOpen(false);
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
        disabled={pending || disabled}
        aria-busy={pending}
        aria-haspopup={confirm ? "dialog" : undefined}
        onClick={() => {
          if (confirm) {
            setError(null);
            setOpen(true);
            return;
          }
          run();
        }}
      >
        {pending ? "Working…" : label}
      </Button>
      {confirm ? (
        <AdminConfirmDialog
          open={open}
          onOpenChange={setOpen}
          title={confirm}
          body={confirmBody}
          confirmLabel={confirmLabel ?? label}
          destructive={variant === "destructive"}
          pending={pending}
          error={error}
          onConfirm={run}
        />
      ) : null}
      {error && !open ? (
        <span className="text-xs text-rose-700" role="alert">
          {error}
        </span>
      ) : null}
    </span>
  );
}
