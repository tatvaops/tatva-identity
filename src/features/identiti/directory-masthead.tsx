import type { ReactNode } from "react";

/** Ink masthead used by every public directory so the first band matches the home hero. */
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
    <section className="relative mb-5 overflow-hidden rounded-[20px] bg-[#0b1224] px-5 py-7 text-white shadow-[0_24px_60px_-36px_rgba(11,18,36,0.9)] sm:mb-6 sm:px-8 sm:py-8">
      <div
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,rgba(36,55,212,0.5),transparent_58%)]"
        aria-hidden
      />
      <div className="relative">
        <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-white/55">{micro}</p>
        <h1 className="mt-2 max-w-3xl font-display text-[clamp(1.9rem,3.6vw,2.85rem)] font-medium leading-[1.02] tracking-[-0.035em] text-white">
          {title}
        </h1>
        <p className="mt-3 max-w-xl text-[15px] leading-7 text-white/72">{body}</p>
        {children ? <div className="mt-5">{children}</div> : null}
      </div>
    </section>
  );
}
