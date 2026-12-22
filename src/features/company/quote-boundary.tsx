"use client";

import { useState } from "react";
import { PlugZap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { vertexQuoteAvailable } from "@/lib/integrations/vertex";
import { cn } from "@/lib/utils";

export function QuoteBoundary({
  label = "Request quote",
  variant = "default",
  fullWidth,
}: {
  label?: string;
  variant?: "default" | "outline" | "secondary";
  fullWidth?: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button className={cn("h-11 sm:h-9", fullWidth && "w-full")} variant={variant} onClick={() => setOpen(true)}>
        {label}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogTitle>{label}</DialogTitle>
          <DialogDescription>
            A quote should become an opportunity, project and work package in Vertex, then a verified portfolio entry.
            That path is not connected in this application.
          </DialogDescription>
          {!vertexQuoteAvailable ? (
            <p className="mt-4 flex items-start gap-2 rounded-md border border-border bg-surface-muted px-3 py-2.5 text-sm leading-6 text-text-secondary">
              <PlugZap className="mt-1 size-4 shrink-0 text-muted-foreground" aria-hidden />
              <span>Quotes are unavailable here for now. Use the contact option on this page to message the vendor directly.</span>
            </p>
          ) : null}
          <Button className="mt-4 h-11 sm:h-9" disabled={!vertexQuoteAvailable}>
            {vertexQuoteAvailable ? "Send enquiry" : "Vertex opportunities are not connected"}
          </Button>
        </DialogContent>
      </Dialog>
    </>
  );
}
