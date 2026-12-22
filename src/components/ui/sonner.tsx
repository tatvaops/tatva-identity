"use client";

import type { CSSProperties } from "react";
import { Toaster as Sonner } from "sonner";

/**
 * Toasts: neutral white plate with a hairline and layered shadow; only the status icon
 * carries colour (no full-bleed green/red rich colours). Sonner's own selectors are
 * attribute-scoped, so overrides use Tailwind's important suffix.
 */
export function Toaster() {
  return (
    <Sonner
      position="top-center"
      closeButton
      duration={4200}
      gap={10}
      style={
        {
          "--normal-bg": "var(--popover)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "var(--border)",
          "--border-radius": "12px",
        } as CSSProperties
      }
      toastOptions={{
        classNames: {
          toast:
            "font-sans! gap-2.5! px-4! py-3.5! shadow-[0_1px_2px_rgb(15_23_42/0.05),0_14px_36px_-10px_rgb(15_23_42/0.2)]!",
          title: "text-[13px]! leading-5! font-semibold! tracking-[-0.01em] text-foreground",
          description: "text-[13px]! leading-5! text-muted-foreground!",
          success: "[&_[data-icon]]:text-success",
          error: "[&_[data-icon]]:text-destructive",
          warning: "[&_[data-icon]]:text-warning",
          info: "[&_[data-icon]]:text-brand",
          actionButton: "h-7! rounded-full! bg-brand! px-3! font-medium! text-white!",
          cancelButton: "h-7! rounded-full! px-3!",
          closeButton:
            "border-border! bg-white! text-muted-foreground! shadow-[0_1px_2px_rgb(15_23_42/0.06)] hover:text-foreground!",
        },
      }}
    />
  );
}
