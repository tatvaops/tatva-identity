"use client";

import { useId, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CircleAlert, Info, Loader2, Plus, Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { useFeature } from "@/components/providers/feature-flags-provider";
import { submitVendorContact } from "@/lib/actions/messaging";
import {
  appendPromptLine,
  VENDOR_NOTE_MAX,
  VENDOR_NOTE_MIN,
  vendorNotePrompts,
  vendorNoteState,
} from "@/lib/domain/company-ui-profile";
import { cn } from "@/lib/utils";

/**
 * Vendor / company contact dialog. Feature "company-vendor-contact-ux": structured prompt
 * chips, live character count against the server limits, inline validation, Ctrl/Cmd+Enter
 * to send, a draft that survives closing the dialog, and a confirmation toast on success.
 */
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
  // Operator switch: off restores the plain textarea with native validation only.
  const enhanced = useFeature("company-vendor-contact-ux");
  const [open, setOpen] = useState(false);
  const [body, setBody] = useState("");
  const [touched, setTouched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const uid = useId();
  const fieldId = `vendor-contact-${uid.replaceAll(":", "")}`;
  const note = vendorNoteState(body);
  const showInvalid = enhanced && touched && !note.valid;
  const prompts = vendorNotePrompts(intent);

  if (!signedIn) {
    return (
      <Button className={cn(fullWidth && "w-full", className)} variant={variant} asChild>
        <Link href={signInHref}>{label}</Link>
      </Button>
    );
  }

  function insertPrompt(line: string) {
    const next = appendPromptLine(body, line);
    setBody(next);
    requestAnimationFrame(() => {
      const el = textareaRef.current;
      if (!el) return;
      el.focus();
      // Land the caret at the end of the inserted (or already present) line.
      const from = next.indexOf(line.trim());
      const lineEnd = from === -1 ? -1 : next.indexOf("\n", from);
      const position = lineEnd === -1 ? next.length : lineEnd;
      el.setSelectionRange(position, position);
    });
  }

  function send() {
    setTouched(true);
    if (pending) return;
    // Flag off: no client gate, the server validates and its message shows in the alert line.
    if (enhanced && !note.valid) {
      textareaRef.current?.focus();
      return;
    }
    start(async () => {
      const result = await submitVendorContact({ organisationId, body, intent });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setError(null);
      setBody("");
      setTouched(false);
      setOpen(false);
      if (enhanced) toast.success(`Message sent to ${organisationName}`, {
        description: "Opening the conversation. Replies arrive in your inbox.",
      });
      router.push(result.id ? `/messages?c=${result.id}` : "/messages");
    });
  }

  const counterTone = note.tooLong ? "text-destructive" : note.remaining < 200 ? "text-warning" : "text-muted-foreground";
  const missing = VENDOR_NOTE_MIN - note.length;
  const validationMessage = note.tooLong
    ? `Shorten the note by ${(note.length - VENDOR_NOTE_MAX).toLocaleString("en-IN")} characters.`
    : `Add ${missing} more ${missing === 1 ? "character" : "characters"} so ${organisationName} has something to reply to.`;
  const describedBy = [enhanced ? `${fieldId}-count` : null, showInvalid ? `${fieldId}-error` : null, `${fieldId}-note`]
    .filter(Boolean)
    .join(" ");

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
            className="mt-4 grid gap-2.5"
            noValidate={enhanced}
            onSubmit={(event) => {
              event.preventDefault();
              send();
            }}
          >
            <div className="flex flex-wrap items-end justify-between gap-x-2 gap-y-1">
              <label htmlFor={fieldId} className="text-sm font-medium text-foreground">
                {intent === "request" ? "What do you need?" : "Your message"}
              </label>
              {enhanced && body.trim() && !pending ? <span className="text-xs text-muted-foreground">Draft kept if you close this</span> : null}
            </div>
            {enhanced ? (
            <div role="group" aria-label="Add a detail to your message" className="flex flex-wrap gap-1.5">
              {prompts.map((prompt) => (
                <button
                  key={prompt.id}
                  type="button"
                  onClick={() => insertPrompt(prompt.line)}
                  className="pressable inline-flex min-h-11 items-center gap-1 rounded-full border border-border bg-white px-3 text-xs font-medium text-text-secondary transition-colors hover:border-border-strong hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-8"
                >
                  <Plus className="size-3" aria-hidden />
                  {prompt.label}
                </button>
              ))}
            </div>
            ) : null}
            <Textarea
              ref={textareaRef}
              id={fieldId}
              name="body"
              value={body}
              onChange={(event) => {
                setBody(event.target.value);
                if (error) setError(null);
              }}
              onBlur={() => {
                if (body.trim()) setTouched(true);
              }}
              onKeyDown={(event) => {
                if (enhanced && event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
                  event.preventDefault();
                  send();
                }
              }}
              required
              minLength={enhanced ? undefined : VENDOR_NOTE_MIN}
              maxLength={enhanced ? undefined : VENDOR_NOTE_MAX}
              rows={enhanced ? 6 : 5}
              placeholder={`Scope, site location and timeline help ${organisationName} reply properly.`}
              aria-invalid={showInvalid || undefined}
              aria-describedby={describedBy}
              className={cn(showInvalid && "border-destructive focus-visible:ring-destructive")}
            />
            {enhanced ? (
            <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1 text-xs">
              {showInvalid ? (
                <p id={`${fieldId}-error`} className="inline-flex items-start gap-1.5 text-destructive">
                  <CircleAlert className="mt-px size-3.5 shrink-0" aria-hidden />
                  {validationMessage}
                </p>
              ) : (
                <p className="hidden text-muted-foreground sm:block">
                  <kbd className="rounded border border-border bg-surface-muted px-1 font-sans text-[11px]">Ctrl</kbd> +{" "}
                  <kbd className="rounded border border-border bg-surface-muted px-1 font-sans text-[11px]">Enter</kbd> to send
                </p>
              )}
              <p id={`${fieldId}-count`} className={cn("ml-auto tabular-nums", counterTone)}>
                <span className="sr-only">Characters used: </span>
                {note.length.toLocaleString("en-IN")} / {VENDOR_NOTE_MAX.toLocaleString("en-IN")}
              </p>
            </div>
            ) : null}
            <p id={`${fieldId}-note`} className="flex gap-2 rounded-md bg-surface-muted px-3 py-2.5 text-xs leading-5 text-muted-foreground">
              <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              <span>
                This message stays on IDENTITI, where the Tatva team can see it to keep the network safe. It is not a quote or a booking.
              </span>
            </p>
            <Button type="submit" disabled={pending} className="h-11 sm:h-9">
              {pending ? <Loader2 className="motion-safe:animate-spin" aria-hidden /> : <Send aria-hidden />}
              {pending ? "Sending…" : intent === "request" ? "Send request" : "Send message"}
            </Button>
            {error ? (
              <p className="flex items-start gap-1.5 text-xs text-destructive" role="alert">
                <CircleAlert className="mt-px size-3.5 shrink-0" aria-hidden />
                {error}
              </p>
            ) : null}
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
