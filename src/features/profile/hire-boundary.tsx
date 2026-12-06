"use client";

import { useState } from "react";
import { PlugZap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { vertexHireAvailable } from "@/lib/integrations/vertex";
import { cn } from "@/lib/utils";

export function HireBoundary({ label, fullWidth }: { label: string; fullWidth?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button className={cn(fullWidth && "w-full")} variant="success" onClick={() => setOpen(true)}>
        {label}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogTitle>{label}</DialogTitle>
          <DialogDescription>
            Hiring should create a Vertex engagement, then site assignment, task allocation, attendance, DPR and
            payroll — writing back verified work history. That operational system is not connected in this application.
          </DialogDescription>
          {!vertexHireAvailable ? (
            <p className="mt-4 flex items-start gap-2 rounded-md border border-border bg-surface-muted px-3 py-2.5 text-sm leading-6 text-text-secondary">
              <PlugZap className="mt-1 size-4 shrink-0 text-muted-foreground" aria-hidden />
              <span>Hiring is unavailable here for now. You can still message or connect with this person.</span>
            </p>
          ) : null}
          <Button className="mt-4 h-11 sm:h-9" disabled={!vertexHireAvailable}>
            {vertexHireAvailable ? "Create engagement" : "Vertex engagement is not connected"}
          </Button>
        </DialogContent>
      </Dialog>
    </>
  );
}
