import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/** Keyboard key hint, e.g. <Kbd>/</Kbd> or <Kbd>⌘K</Kbd>. Hairline keycap with a 1px base. */
export function Kbd({ className, ...props }: ComponentProps<"kbd">) {
  return (
    <kbd
      className={cn(
        "inline-flex h-5 min-w-5 items-center justify-center rounded-[5px] border border-border border-b-border-strong bg-white px-1 font-mono text-[10.5px] leading-none font-medium text-muted-foreground shadow-[0_1px_0_rgb(15_23_42/0.06)]",
        className,
      )}
      {...props}
    />
  );
}
