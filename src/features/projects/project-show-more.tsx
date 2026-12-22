"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * The rest of a long list, mounted only when the visitor asks for it, so a
 * phone does not render twenty post cards it may never reach. Focus moves to
 * the revealed items, and the button says exactly how many are left.
 */
export function ProjectShowMore({
  count,
  singular,
  plural,
  className,
  children,
}: Readonly<{
  count: number;
  singular: string;
  plural: string;
  /** Spacing for the revealed items, matching the list above them. */
  className?: string;
  children: ReactNode;
}>) {
  const [open, setOpen] = useState(false);
  const revealed = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) revealed.current?.focus({ preventScroll: true });
  }, [open]);

  if (count <= 0) return null;
  if (open) {
    return (
      <div ref={revealed} tabIndex={-1} className={cn("focus:outline-none", className)}>
        {children}
      </div>
    );
  }
  return (
    <Button type="button" variant="outline" size="touch" className="w-full sm:w-auto" onClick={() => setOpen(true)}>
      <ChevronDown aria-hidden />
      Show {count} more {count === 1 ? singular : plural}
    </Button>
  );
}
