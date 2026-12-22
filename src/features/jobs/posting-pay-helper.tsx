"use client";

import { useId, useRef, useState } from "react";
import { Calculator, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import {
  buildPayLabel,
  formatInrFull,
  parseInrAmount,
  PAY_PERIODS,
  type PayPeriod,
} from "@/lib/domain/posting-ui-pay";

const SELECT_CLASS =
  "h-11 w-full rounded-md border border-input bg-white px-3 text-base text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring sm:h-10 sm:text-sm";

/**
 * posting-pay-helper: builds the public pay label from amounts typed in
 * Indian notation. The poster sees what each amount was read as before
 * the label is applied to the field.
 */
export function PostingPayHelper({
  defaultPeriod,
  onApply,
  targetId,
}: Readonly<{
  defaultPeriod: PayPeriod;
  onApply: (label: string) => void;
  /** Id of the field the label is written to; it receives focus after applying. */
  targetId?: string;
}>) {
  const [open, setOpen] = useState(false);
  const [min, setMin] = useState("");
  const [max, setMax] = useState("");
  const [period, setPeriod] = useState<PayPeriod>(defaultPeriod);
  const [applied, setApplied] = useState("");
  const toggleRef = useRef<HTMLButtonElement>(null);
  const id = useId();
  const minValue = parseInrAmount(min);
  const maxValue = parseInrAmount(max);
  const minInvalid = min.trim() !== "" && minValue == null;
  const maxInvalid = max.trim() !== "" && maxValue == null;
  const label = minInvalid || maxInvalid ? "" : buildPayLabel({ min: minValue, max: maxValue, period });
  const readAs = [minValue, maxValue].filter((value): value is number => value != null).map(formatInrFull);

  function apply() {
    if (!label) return;
    onApply(label);
    setApplied(label);
    setOpen(false);
    // The panel (and the control holding focus) unmounts: hand focus to the
    // field that just changed, or back to the toggle.
    const target = targetId ? document.getElementById(targetId) : null;
    (target ?? toggleRef.current)?.focus();
  }

  return (
    <div className="mt-2">
      <button
        ref={toggleRef}
        type="button"
        aria-expanded={open}
        aria-controls={open ? `${id}-panel` : undefined}
        onClick={() => {
          setApplied("");
          setOpen((value) => !value);
        }}
        className="-ml-2 inline-flex min-h-11 items-center gap-1.5 rounded-md px-2 text-sm font-medium text-brand outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring sm:min-h-9"
      >
        <Calculator className="size-4" aria-hidden />
        Build from amounts
        <ChevronDown className={cn("size-4 motion-safe:transition-transform", open && "rotate-180")} aria-hidden />
      </button>
      <p className="sr-only" role="status">
        {applied ? `Label applied: ${applied}` : ""}
      </p>
      {open ? (
        <div
          id={`${id}-panel`}
          className="mt-2 space-y-3 rounded-lg border border-border bg-surface-muted/60 p-3.5"
          onKeyDown={(event) => {
            // The helper sits inside the posting form: Enter applies, it never submits.
            if (event.key === "Enter" && !(event.metaKey || event.ctrlKey)) {
              event.preventDefault();
              apply();
            }
          }}
        >
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor={`${id}-min`} className="text-xs font-medium text-foreground">
                From
              </label>
              <Input
                id={`${id}-min`}
                value={min}
                onChange={(event) => setMin(event.target.value)}
                inputMode="text"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                autoComplete="off"
                placeholder={defaultPeriod === "year" ? "4.5L" : "800"}
                aria-invalid={minInvalid || undefined}
                aria-describedby={`${id}-read`}
                className="mt-1 h-11 text-base sm:h-10 sm:text-sm"
              />
            </div>
            <div>
              <label htmlFor={`${id}-max`} className="text-xs font-medium text-foreground">
                To <span className="font-normal text-muted-foreground">(optional)</span>
              </label>
              <Input
                id={`${id}-max`}
                value={max}
                onChange={(event) => setMax(event.target.value)}
                inputMode="text"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                autoComplete="off"
                placeholder={defaultPeriod === "year" ? "6L" : "1,000"}
                aria-invalid={maxInvalid || undefined}
                aria-describedby={`${id}-read`}
                className="mt-1 h-11 text-base sm:h-10 sm:text-sm"
              />
            </div>
            <div className="col-span-2 sm:col-span-1">
              <label htmlFor={`${id}-period`} className="text-xs font-medium text-foreground">
                Paid
              </label>
              <select
                id={`${id}-period`}
                value={period}
                onChange={(event) => setPeriod(event.target.value as PayPeriod)}
                className={cn(SELECT_CLASS, "mt-1")}
              >
                {PAY_PERIODS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <p id={`${id}-read`} className="text-xs leading-5 text-muted-foreground" aria-live="polite">
            {minInvalid || maxInvalid
              ? "Use a number such as 45000, 45k, 4.5L or 1.2Cr."
              : readAs.length > 0
                ? `Read as ${readAs.join(" to ")}.`
                : "Type amounts like 45000, 45k, 4.5L or 1.2Cr."}
          </p>
          <div className="flex flex-col gap-2 border-t border-border pt-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="min-w-0 text-sm">
              <span className="text-muted-foreground">Label: </span>
              <span className={cn("font-semibold", label ? "text-foreground" : "text-muted-foreground")}>
                {label || "Add an amount"}
              </span>
            </p>
            <Button type="button" onClick={apply} disabled={!label} className="h-11 shrink-0 sm:h-9">
              Use this label
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
