import type { ReactNode } from "react";

/**
 * Directory intro. A white panel with editorial type so listing pages feel
 * composed, without repeating the home hero on every route.
 */
export function DirectoryMasthead({
  micro,
  title,
  body,
  children,
}: Readonly<{
  micro: string;
  title: string;
  body: string;
  children?: ReactNode;
}>) {
  return (
    <header className="mb-5 overflow-hidden rounded-2xl border border-border bg-white px-5 py-6 shadow-[var(--shadow-card)] sm:mb-6 sm:px-7 sm:py-7">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0 max-w-3xl">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-brand">{micro}</p>
          <h1 className="mt-2 font-display text-[clamp(1.9rem,3.2vw,2.7rem)] font-medium leading-[1.05] tracking-[-0.03em] text-foreground">
            {title}
          </h1>
          <p className="mt-2.5 max-w-2xl text-[15px] leading-7 text-text-secondary">{body}</p>
        </div>
        {children ? <div className="flex flex-wrap items-center gap-2">{children}</div> : null}
      </div>
    </header>
  );
}
