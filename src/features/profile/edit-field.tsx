"use client";

import type { FormEventHandler, ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { fieldBase } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/** Shared pieces of the passport edit windows: 44px controls on phones, 40px from sm up. */
export const controlClass = "h-11 sm:h-10";
export const selectClass = cn(fieldBase, "h-11 px-3 sm:h-10");
export const footerButtonClass = "h-11 flex-1 sm:h-10 sm:flex-none sm:px-5";

/** Marks a control as invalid for assistive tech and the red border. */
export function invalid(error: unknown) {
  return error ? ({ "aria-invalid": true } as const) : {};
}

/** A labelled field. The label wraps the control, so the two are tied without ids. */
export function Field({
  label,
  optional = false,
  hint,
  error,
  count,
  className,
  children,
}: {
  label: string;
  optional?: boolean;
  hint?: ReactNode;
  error?: string | null | false;
  /** Live character count, e.g. { used: 42, max: 160 }. */
  count?: { used: number; max: number };
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn("min-w-0", className)}>
      <label className="block text-sm">
        <span className="mb-1.5 flex items-baseline justify-between gap-2">
          <span className="font-medium text-foreground">
            {label}
            {optional ? <span className="ml-1.5 text-xs font-normal text-muted-foreground">Optional</span> : null}
          </span>
          {count ? (
            <span
              className={cn(
                "shrink-0 text-xs font-normal tabular-nums",
                count.used > count.max ? "text-destructive" : "text-muted-foreground",
              )}
            >
              {count.used} / {count.max}
            </span>
          ) : null}
        </span>
        {children}
      </label>
      {error ? (
        <p className="mt-1.5 text-xs leading-5 text-destructive" role="alert">
          {error}
        </p>
      ) : null}
      {hint ? <p className="mt-1.5 text-xs leading-5 text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

/** A titled group of fields. */
export function Group({
  title,
  description,
  icon,
  children,
}: {
  title: string;
  description?: ReactNode;
  icon?: ReactNode;
  children: ReactNode;
}) {
  return (
    <fieldset className="min-w-0 space-y-3.5 border-t border-border pt-5 first:border-t-0 first:pt-0">
      <legend className="sr-only">{title}</legend>
      <div aria-hidden={description ? undefined : true}>
        <p className="type-card flex items-center gap-1.5 text-foreground" aria-hidden>
          {icon}
          {title}
        </p>
        {description ? <p className="mt-0.5 text-xs leading-5 text-muted-foreground">{description}</p> : null}
      </div>
      {children}
    </fieldset>
  );
}

/** Two short fields side by side from the sm breakpoint. */
export function Pair({ children }: { children: ReactNode }) {
  return <div className="grid gap-3.5 sm:grid-cols-2">{children}</div>;
}

/** A checkbox with its label; a full 44px row on phones. */
export function CheckRow({ children, input }: { children: ReactNode; input: ReactNode }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm text-foreground sm:min-h-9 [&>input]:size-4 [&>input]:shrink-0 [&>input]:accent-[var(--brand)]">
      {input}
      <span>{children}</span>
    </label>
  );
}

/**
 * The window itself: the title and the footer stay in view, only the fields scroll.
 * With `onSubmit` the body and footer sit inside one form.
 */
export function EditWindow({
  open,
  onClose,
  title,
  description,
  onSubmit,
  error,
  pending = false,
  submitLabel = "Save",
  pendingLabel = "Saving…",
  submitDisabled = false,
  footer,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description: ReactNode;
  onSubmit?: FormEventHandler<HTMLFormElement>;
  error?: string | null;
  pending?: boolean;
  submitLabel?: string;
  pendingLabel?: string;
  submitDisabled?: boolean;
  /** Replaces the Cancel and save buttons. */
  footer?: ReactNode;
  children: ReactNode;
}) {
  const inner = (
    <>
      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-4 py-4 sm:px-5">{children}</div>
      <div className="shrink-0 border-t border-border bg-white px-4 py-3 sm:px-5">
        {error ? (
          <p className="mb-2.5 text-sm leading-5 text-destructive" role="alert">
            {error}
          </p>
        ) : null}
        <div className="flex gap-2 sm:justify-end">
          {footer ?? (
            <>
              <Button type="button" variant="outline" className={footerButtonClass} onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit" className={footerButtonClass} disabled={pending || submitDisabled}>
                {pending ? pendingLabel : submitLabel}
              </Button>
            </>
          )}
        </div>
      </div>
    </>
  );
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="flex flex-col overflow-hidden p-0 sm:p-0 sm:[&>button]:size-10">
        <div className="shrink-0 border-b border-border px-4 pt-4 pb-3 sm:px-5 sm:pt-5">
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription className="mt-1 pr-8 text-[13px] leading-5">{description}</DialogDescription>
        </div>
        {onSubmit ? (
          <form className="flex min-h-0 flex-1 flex-col" onSubmit={onSubmit} noValidate>
            {inner}
          </form>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col">{inner}</div>
        )}
      </DialogContent>
    </Dialog>
  );
}
