"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useFeature } from "@/components/providers/feature-flags-provider";
import { cn } from "@/lib/utils";

/**
 * While mounted, printing (button or Ctrl+P) outputs only the one-pager: the app chrome,
 * toasts and dialogs are hidden. The sheet is display:none on screen, so it never shows twice.
 */
const PRINT_CSS = `
@media print {
  @page { size: A4; margin: 13mm 14mm 15mm; }
  html, body { background: #fff !important; }
  body > *:not([data-profile-print-root]) { display: none !important; }
  [data-profile-print-root] { display: block !important; }
}
`;

const subscribe = () => () => undefined;

export function ProfilePrintPortal({ children }: { children: ReactNode }) {
  const mounted = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  if (!mounted) return null;
  return createPortal(
    <div data-profile-print-root className="hidden print:block">
      <style>{PRINT_CSS}</style>
      {children}
    </div>,
    document.body,
  );
}

/** Feature: profile-print-one-pager. Opens the browser print dialog (print or save as PDF). */
export function ProfilePrintButton({ className, label = "Print or PDF" }: { className?: string; label?: string }) {
  const enabled = useFeature("profile-print-one-pager");
  if (!enabled) return null;
  return (
    <Button type="button" variant="outline" size="sm" className={cn("gap-1.5", className)} onClick={() => window.print()}>
      <Printer aria-hidden />
      <span>{label}</span>
      <span className="sr-only"> a one-page summary of this profile</span>
    </Button>
  );
}
