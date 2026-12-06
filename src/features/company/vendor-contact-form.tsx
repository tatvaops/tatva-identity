"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { submitVendorContact } from "@/lib/actions/messaging";
import { cn } from "@/lib/utils";

export function VendorContactForm({
  organisationId,
  organisationName,
  signedIn,
  signInHref,
  label = "Contact this vendor",
  intent = "contact",
  variant = "default",
  fullWidth,
  className,
}: {
  organisationId: string;
  organisationName: string;
  signedIn: boolean;
  signInHref: string;
  label?: string;
  intent?: "contact" | "request";
  variant?: "default" | "outline" | "secondary";
  fullWidth?: boolean;
  className?: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const fieldId = `vendor-contact-${organisationId}`;
  if (!signedIn) {
    return (
      <Button className={cn(fullWidth && "w-full", className)} variant={variant} asChild>
        <Link href={signInHref}>{label}</Link>
      </Button>
    );
  }
  return (
    <>
      <Button className={cn(fullWidth && "w-full", className)} variant={variant} onClick={() => setOpen(true)}>
        {label}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogTitle>{label}</DialogTitle>
          <DialogDescription>Write to {organisationName}. Replies arrive in your IDENTITI inbox.</DialogDescription>
          <form
            className="mt-4 grid gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              const form = new FormData(event.currentTarget);
              const body = String(form.get("body") ?? "");
              start(async () => {
                const result = await submitVendorContact({
                  organisationId,
                  body,
                  intent,
                });
                if (!result.ok) setError(result.error);
                else {
                  setError(null);
                  setOpen(false);
                  router.push(result.id ? `/messages?c=${result.id}` : "/messages");
                }
              });
            }}
          >
            <label htmlFor={fieldId} className="text-sm font-medium text-foreground">
              What do you need?
            </label>
            <Textarea
              id={fieldId}
              name="body"
              required
              minLength={8}
              rows={5}
              placeholder={`Scope, site location and timeline help ${organisationName} reply properly.`}
              aria-describedby={`${fieldId}-note`}
            />
            <p id={`${fieldId}-note`} className="flex gap-2 rounded-md bg-surface-muted px-3 py-2.5 text-xs leading-5 text-muted-foreground">
              <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              <span>
                This message stays on IDENTITI. Operators see it in Admin → Contacts. It does not create a Vertex quote or hire.
              </span>
            </p>
            <Button type="submit" disabled={pending} className="h-11 sm:h-9">
              {pending ? "Sending…" : "Send to vendor"}
            </Button>
            {error ? (
              <p className="text-xs text-destructive" role="alert">
                {error}
              </p>
            ) : null}
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
