"use client";

import { useState } from "react";
import { SlidersHorizontal, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Drawer, DrawerClose, DrawerContent, DrawerTitle } from "@/components/ui/drawer";

export function FilterDrawer({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <div className="hidden lg:block">{children}</div>
      <div className="lg:hidden">
        {/* Compact toolbar trigger, never a full-width bar. */}
        <Button
          type="button"
          variant="secondary"
          className="h-11 gap-2 px-4 sm:h-10"
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={() => setOpen(true)}
        >
          <SlidersHorizontal className="text-muted-foreground" />
          {title}
        </Button>
        <Drawer open={open} onOpenChange={setOpen}>
          <DrawerContent>
            <div className="-mx-3.5 flex items-center justify-between gap-3 border-b border-border px-3.5 pb-2.5 sm:-mx-4 sm:px-4">
              <DrawerTitle className="min-w-0 text-base font-semibold tracking-[-0.015em] break-words text-foreground">
                {title}
              </DrawerTitle>
              <DrawerClose className="-mr-2 grid size-11 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors duration-150 hover:bg-[color-mix(in_srgb,var(--foreground)_6%,transparent)] hover:text-foreground motion-reduce:transition-none">
                <X className="size-4" aria-hidden />
                <span className="sr-only">Close</span>
              </DrawerClose>
            </div>
            <div className="mt-3.5 sm:mt-4">{children}</div>
          </DrawerContent>
        </Drawer>
      </div>
    </div>
  );
}
