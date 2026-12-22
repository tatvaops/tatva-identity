import { useId, type ComponentProps, type ReactNode } from "react";
import { Input, fieldBase } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

/** Two columns from sm; add `adminSpan` to a field that needs the full row. */
export const adminFormGrid = "grid gap-x-3 gap-y-4 sm:grid-cols-2";
export const adminSpan = "sm:col-span-2";
/** Full-width 44px target on phones, normal width from sm. */
export const adminSubmit = "h-11 w-full justify-self-start sm:h-9 sm:w-auto";
export const adminCheckRow = "flex min-h-11 items-center gap-2.5 text-sm sm:min-h-0";

const controlHeight = "h-11 text-base sm:h-9 sm:text-sm";

type FieldChrome = {
  label: string;
  hint?: ReactNode;
  optional?: boolean;
  /** Classes for the wrapper (grid placement), not the control. */
  wrapClassName?: string;
};

function describedBy(id: string, hint: ReactNode, own?: string) {
  return [own, hint ? `${id}-hint` : null].filter(Boolean).join(" ") || undefined;
}

export function AdminFieldShell({
  id,
  label,
  hint,
  optional,
  wrapClassName,
  children,
}: FieldChrome & { id: string; children: ReactNode }) {
  return (
    <div className={cn("grid min-w-0 content-start gap-1.5", wrapClassName)}>
      <label htmlFor={id} className="flex items-baseline justify-between gap-2 text-xs font-medium text-foreground">
        <span>{label}</span>
        {optional ? <span className="font-normal text-muted-foreground">Optional</span> : null}
      </label>
      {children}
      {hint ? (
        <p id={`${id}-hint`} className="text-xs leading-5 text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function AdminInput({
  label,
  hint,
  optional,
  wrapClassName,
  className,
  id: idProp,
  "aria-describedby": ariaDescribedBy,
  ...props
}: FieldChrome & ComponentProps<"input">) {
  const generated = useId();
  const id = idProp ?? generated;
  return (
    <AdminFieldShell id={id} label={label} hint={hint} optional={optional} wrapClassName={wrapClassName}>
      <Input id={id} className={cn(controlHeight, className)} aria-describedby={describedBy(id, hint, ariaDescribedBy)} {...props} />
    </AdminFieldShell>
  );
}

export function AdminTextarea({
  label,
  hint,
  optional,
  wrapClassName,
  className,
  id: idProp,
  "aria-describedby": ariaDescribedBy,
  ...props
}: FieldChrome & ComponentProps<"textarea">) {
  const generated = useId();
  const id = idProp ?? generated;
  return (
    <AdminFieldShell id={id} label={label} hint={hint} optional={optional} wrapClassName={wrapClassName}>
      <Textarea id={id} className={cn("min-h-20", className)} aria-describedby={describedBy(id, hint, ariaDescribedBy)} {...props} />
    </AdminFieldShell>
  );
}

export function AdminSelect({
  label,
  hint,
  optional,
  wrapClassName,
  className,
  id: idProp,
  "aria-describedby": ariaDescribedBy,
  children,
  ...props
}: FieldChrome & ComponentProps<"select">) {
  const generated = useId();
  const id = idProp ?? generated;
  return (
    <AdminFieldShell id={id} label={label} hint={hint} optional={optional} wrapClassName={wrapClassName}>
      <select
        id={id}
        className={cn(fieldBase, controlHeight, "px-2", className)}
        aria-describedby={describedBy(id, hint, ariaDescribedBy)}
        {...props}
      >
        {children}
      </select>
    </AdminFieldShell>
  );
}
