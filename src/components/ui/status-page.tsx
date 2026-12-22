import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * StatusPage: centred, calm layout for 404 / error / gated screens.
 * Renders the page's single h1. Server-safe (no hooks), so not-found and
 * client error boundaries can share it.
 */
export function StatusPage({
  icon: Icon,
  eyebrow,
  title,
  description,
  actions,
  children,
  footer,
  tone = "neutral",
  titleId,
  className,
}: Readonly<{
  icon?: LucideIcon;
  eyebrow?: ReactNode;
  title: string;
  description: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  tone?: "neutral" | "alert";
  /** id for the h1, so a wrapping landmark can use aria-labelledby. */
  titleId?: string;
  className?: string;
}>) {
  return (
    <div
      className={cn(
        "mx-auto flex w-full max-w-lg flex-col items-center text-center motion-safe:animate-in motion-safe:fade-in-0 motion-safe:duration-200",
        className,
      )}
    >
      {Icon ? (
        <span
          aria-hidden
          className={cn(
            "grid size-12 place-items-center rounded-2xl border bg-[linear-gradient(180deg,#ffffff_0%,color-mix(in_srgb,var(--foreground)_3%,white)_100%)] shadow-[0_1px_2px_rgb(15_23_42/0.05),0_8px_20px_-10px_rgb(15_23_42/0.18),inset_0_1px_0_rgb(255_255_255/0.9)]",
            tone === "alert" ? "border-warning/25 text-warning" : "border-border text-brand",
          )}
        >
          <Icon className="size-5" strokeWidth={1.75} />
        </span>
      ) : null}
      {eyebrow ? (
        <p className="mt-5 inline-flex items-center rounded-full border border-border bg-white/80 px-2.5 py-0.5 text-[11px] font-semibold tracking-[0.14em] text-muted-foreground uppercase tabular-nums">
          {eyebrow}
        </p>
      ) : null}
      <h1 id={titleId} className={cn("type-display text-[2rem] text-foreground sm:text-[2.5rem]", eyebrow ? "mt-3" : "mt-5")}>
        {title}
      </h1>
      <div className="mt-3 max-w-md text-[15px] leading-7 text-text-secondary">{description}</div>
      {actions ? <div className="mt-6 flex w-full flex-wrap items-center justify-center gap-2">{actions}</div> : null}
      {children ? <div className="mt-8 w-full">{children}</div> : null}
      {footer ? <div className="mt-8 text-xs text-muted-foreground">{footer}</div> : null}
    </div>
  );
}
