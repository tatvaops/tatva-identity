"use client";

import { forwardRef, useImperativeHandle, useRef, type KeyboardEvent } from "react";
import { cn } from "@/lib/utils";
import {
  OTP_LENGTH,
  applyOtpChange,
  applyOtpInput,
  backspaceOtp,
  isCompleteOtp,
  toSlots,
} from "@/features/auth/otp-boxes-logic";

export type OtpBoxesHandle = { focus: (index?: number) => void };

/**
 * Six-box WhatsApp code input (feature: signin-otp-boxes). Typing advances,
 * Backspace steps back, arrows move, and a pasted or autofilled code fills
 * every box at once. Calls onComplete when the sixth digit lands.
 */
export const OtpBoxes = forwardRef<
  OtpBoxesHandle,
  {
    value: string;
    onChange: (value: string) => void;
    onComplete?: (code: string) => void;
    label: string;
    describedBy?: string;
    invalid?: boolean;
    disabled?: boolean;
  }
>(function OtpBoxes({ value, onChange, onComplete, label, describedBy, invalid, disabled }, ref) {
  const inputs = useRef<(HTMLInputElement | null)[]>([]);
  const slots = toSlots(value);

  function focusBox(index: number) {
    const target = inputs.current[Math.max(0, Math.min(OTP_LENGTH - 1, index))];
    target?.focus();
    target?.select();
  }

  useImperativeHandle(
    ref,
    () => ({
      focus(index = 0) {
        const target = inputs.current[Math.max(0, Math.min(OTP_LENGTH - 1, index))];
        target?.focus();
        target?.select();
      },
    }),
    [],
  );

  function commit(next: { value: string; focus: number }) {
    onChange(next.value);
    focusBox(next.focus);
    if (isCompleteOtp(next.value) && !isCompleteOtp(value)) onComplete?.(next.value);
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>, index: number) {
    if (event.key === "Backspace") {
      event.preventDefault();
      commit(backspaceOtp(value, index));
    } else if (event.key === "Delete") {
      event.preventDefault();
      const next = toSlots(value);
      next[index] = " ";
      onChange(next.join("").replace(/\s+$/, ""));
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      focusBox(index - 1);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      focusBox(index + 1);
    } else if (event.key === "Home") {
      event.preventDefault();
      focusBox(0);
    } else if (event.key === "End") {
      event.preventDefault();
      focusBox(OTP_LENGTH - 1);
    }
  }

  return (
    <div role="group" aria-label={label} className="grid grid-cols-6 gap-1.5 sm:gap-2">
      {slots.map((slot, index) => {
        const digit = slot.trim();
        return (
          <input
            key={index}
            ref={(node) => {
              inputs.current[index] = node;
            }}
            id={index === 0 ? "otp-code" : undefined}
            name={index === 0 ? "otp" : undefined}
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            autoComplete={index === 0 ? "one-time-code" : "off"}
            enterKeyHint={index === OTP_LENGTH - 1 ? "done" : "next"}
            aria-label={`Digit ${index + 1} of ${OTP_LENGTH}`}
            aria-describedby={describedBy}
            aria-invalid={invalid || undefined}
            disabled={disabled}
            value={digit}
            onFocus={(event) => event.currentTarget.select()}
            onKeyDown={(event) => onKeyDown(event, index)}
            onPaste={(event) => {
              event.preventDefault();
              commit(applyOtpInput(value, index, event.clipboardData.getData("text")));
            }}
            onChange={(event) => {
              // A typed digit replaces the box; iOS / Android autofill drops the whole code here,
              // and an emptied box clears it when the keyboard sends no Backspace keydown.
              const data = (event.nativeEvent as Partial<InputEvent>).data;
              commit(applyOtpChange(value, index, event.target.value, typeof data === "string" ? data : null));
            }}
            className={cn(
              "h-12 w-full min-w-0 rounded-md border bg-white text-center text-xl font-semibold tabular-nums text-foreground caret-brand shadow-[0_1px_2px_rgb(15_23_42/0.04)] outline-none transition-[box-shadow,border-color] duration-150 motion-reduce:transition-none",
              "focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/25",
              "disabled:bg-[color-mix(in_srgb,var(--foreground)_3%,white)] disabled:text-muted-foreground sm:h-[3.25rem]",
              invalid ? "border-destructive/70 ring-1 ring-destructive/40" : digit ? "border-brand/50" : "border-input hover:border-border-strong",
            )}
          />
        );
      })}
    </div>
  );
});
