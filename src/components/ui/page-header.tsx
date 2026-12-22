import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * PageHeader: eyebrow, title, one-line description and trailing actions with a
 * hairline base. Renders the page h1 by default; pass `as="h2"` inside shells that own the h1.
 */
export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
  meta,
  as: Heading = "h1",
  className,
}: Readonly<{
  eyebrow?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  meta?: ReactNode;
  as?: "h1" | "h2";
  className?: string;
}>) {
  return (
    <header
      className={cn(
        "mb-5 flex flex-col gap-3 border-b border-border pb-4 sm:mb-6 sm:flex-row sm:items-end sm:justify-between sm:gap-6 sm:pb-5",
        className,
      )}
    >
      <div className="min-w-0">
        {eyebrow ? <p className="type-micro mb-1.5">{eyebrow}</p> : null}
        <Heading className="type-page text-foreground">{title}</Heading>
        {description ? <p className="mt-1.5 max-w-2xl text-sm leading-6 text-text-secondary">{description}</p> : null}
        {meta ? <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">{meta}</div> : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  );
}
