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
        <Button type="button" variant="outline" className="h-11 w-full" onClick={() => setOpen(true)}>
          <SlidersHorizontal />
          {title}
        </Button>
        <Drawer open={open} onOpenChange={setOpen}>
          <DrawerContent>
            <div className="flex items-center justify-between gap-3">
              <DrawerTitle className="min-w-0 text-base font-semibold break-words">{title}</DrawerTitle>
              <DrawerClose className="-mr-2 grid size-11 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground">
                <X className="size-4" aria-hidden />
                <span className="sr-only">Close</span>
              </DrawerClose>
            </div>
            <div className="mt-3 sm:mt-4">{children}</div>
          </DrawerContent>
        </Drawer>
      </div>
    </div>
  );
}
