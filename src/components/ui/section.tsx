import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function Eyebrow({ className, ...props }: React.ComponentProps<"p">) {
  return <p className={cn("type-micro text-brand", className)} {...props} />;
}

export function PageHeader({
  eyebrow,
  title,
  body,
  action,
  className,
}: Readonly<{
  eyebrow?: string;
  title: string;
  body?: string;
  action?: ReactNode;
  className?: string;
}>) {
  return (
    <header
      className={cn(
        "mb-5 flex flex-wrap items-end justify-between gap-3 border-b border-border/80 pb-4 sm:mb-6 sm:gap-4 sm:pb-5",
        className,
      )}
    >
      <div className="min-w-0 max-w-3xl">
        {eyebrow ? <Eyebrow className="mb-2 tracking-[0.18em]">{eyebrow}</Eyebrow> : null}
        <h1 className="type-display text-[clamp(1.85rem,3vw,2.55rem)] text-foreground">{title}</h1>
        {body ? <p className="mt-2.5 max-w-2xl text-[15px] leading-7 text-text-secondary">{body}</p> : null}
      </div>
      {action ? <div className="flex flex-wrap items-center gap-2">{action}</div> : null}
    </header>
  );
}

export function Section({
  eyebrow,
  title,
  action,
  children,
  className,
  boxed = false,
}: {
  eyebrow?: string;
  title?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  boxed?: boolean;
}) {
  return (
    <section className={cn(boxed ? "rounded-2xl border border-border bg-white/95 p-3.5 shadow-[var(--shadow-xs)] sm:p-4" : "space-y-3 sm:space-y-3.5", className)}>
      {title || action ? (
        <div className={cn("flex items-end justify-between gap-3 sm:gap-4", boxed && "mb-2.5 sm:mb-3")}>
          <div>
            {eyebrow ? <Eyebrow className="mb-1">{eyebrow}</Eyebrow> : null}
            {title ? <h2 className="type-section">{title}</h2> : null}
          </div>
          {action}
        </div>
      ) : null}
      {children}
    </section>
  );
}

export function Stat({
  value,
  label,
  hint,
}: {
  value: string;
  label: string;
  hint?: string;
}) {
  return (
    <div className="min-w-0">
      <p className="text-lg font-semibold tracking-tight tabular-nums">{value}</p>
      <p className="mt-0.5 text-xs leading-5 text-muted-foreground">{label}</p>
      {hint ? <p className="text-[11px] text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

export function ProofStrip({
  items,
}: {
  items: { label: string; value: string }[];
}) {
  if (items.length === 0) return null;
  return (
    <dl className="grid grid-cols-2 border-y border-border sm:grid-cols-3 lg:grid-cols-5">
      {items.map((item) => (
        <div key={item.label} className="min-w-0 px-3.5 py-3 sm:px-4 sm:py-3.5">
          <dt className="type-micro">{item.label}</dt>
          <dd className="mt-1 text-sm font-semibold tracking-tight">{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function MetaRow({ items, className }: { items: (string | null | undefined)[]; className?: string }) {
  const visible = items.filter(Boolean);
  if (visible.length === 0) return null;
  return <p className={cn("type-meta", className)}>{visible.join(" · ")}</p>;
}
