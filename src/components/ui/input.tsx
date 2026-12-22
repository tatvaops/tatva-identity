import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * Shared field chrome for Input / Textarea: hairline border that firms on hover,
 * brand border + soft 3px halo on keyboard focus, clear invalid and disabled states.
 */
export const fieldBase = [
  "w-full rounded-md border border-input bg-white text-sm text-foreground shadow-[0_1px_2px_rgb(15_23_42/0.04)] outline-none",
  "transition-[border-color,box-shadow,background-color] duration-150 ease-out motion-reduce:transition-none",
  "placeholder:text-muted-foreground/80 hover:border-border-strong",
  "focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/25 focus-visible:ring-offset-0",
  "aria-[invalid=true]:border-destructive/70 aria-[invalid=true]:focus-visible:ring-destructive/20",
  "disabled:cursor-not-allowed disabled:bg-[color-mix(in_srgb,var(--foreground)_3%,white)] disabled:text-muted-foreground disabled:opacity-70 disabled:shadow-none",
  "[&[readonly]]:bg-[color-mix(in_srgb,var(--foreground)_2%,white)]",
].join(" ");

export function Input({ className, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      className={cn(
        fieldBase,
        "h-9 px-3 file:mr-3 file:h-full file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground",
        className,
      )}
      {...props}
    />
  );
}
