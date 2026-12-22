import { ArrowRight, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EditorLink } from "@/features/passport/passport-me-client";
import {
  PASSPORT_OPTIONAL_ITEMS,
  passportProgress,
  type PassportStrength,
} from "@/lib/domain/passport-strength";
import { cn } from "@/lib/utils";

/*
 * The one progress reading for a passport, drawn from calculatePassportStrength through
 * passportProgress: /passport shows it, and /insights and the profile can mount the same card.
 * It counts what is filled in, never checks: a verified identity with no photo still reads as a
 * gap, and nothing here is called verified.
 */

const lowerFirst = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);

/** A ring that fills with the share of passport sections that count and are filled in. */
export function PassportProgressRing({
  percent,
  size = 64,
  className,
}: Readonly<{ percent: number; size?: number; className?: string }>) {
  const value = Math.max(0, Math.min(100, Math.round(percent)));
  const stroke = Math.max(4, Math.round(size / 11));
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const complete = value === 100;
  return (
    <span className={cn("relative inline-grid shrink-0 place-items-center", className)} style={{ width: size, height: size }} aria-hidden>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="var(--border)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={complete ? "var(--verify)" : "var(--brand)"}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - value / 100)}
          className="transition-[stroke-dashoffset] duration-700 ease-out motion-reduce:transition-none"
        />
      </svg>
      <span className="absolute inset-0 grid place-items-center">
        {complete ? (
          <Check className="size-[38%] text-verify" strokeWidth={2.5} />
        ) : (
          <span className="font-semibold tabular-nums tracking-[-0.01em] text-foreground" style={{ fontSize: Math.max(11, Math.round(size / 4.6)) }}>
            {value}%
          </span>
        )}
      </span>
    </span>
  );
}

/**
 * Progress, the one next step that moves it, and the other gaps. `bare` drops the card edge so it
 * can sit inside another card (the identity card on /passport). `unavailable` is for a page where a
 * section that counts could not be read: no number is shown then, since it would be a guess.
 */
export function PassportProgressCard({
  strength,
  unavailable = false,
  bare = false,
  className,
}: Readonly<{
  strength: PassportStrength;
  unavailable?: boolean;
  bare?: boolean;
  className?: string;
}>) {
  const progress = passportProgress(strength);
  const frame = bare ? "" : "rounded-xl border border-border bg-white p-3.5 shadow-[var(--shadow-xs)] sm:p-4";

  if (unavailable) {
    return (
      <section aria-label="Passport progress" className={cn(frame, className)}>
        <p className="type-micro">Passport progress</p>
        <p className="mt-1 text-sm leading-6 text-text-secondary" role="status">
          Some of your sections could not be loaded just now, so progress is not shown. Refresh the page to try again.
        </p>
      </section>
    );
  }

  const next = progress.next;
  const others = progress.missing.slice(1, 4);
  const optional = strength.components.filter((item) => PASSPORT_OPTIONAL_ITEMS.has(item.id) && !item.complete && item.action);

  return (
    <section aria-label="Passport progress" className={cn(frame, className)}>
      <div className="flex items-center gap-3.5">
        <PassportProgressRing percent={progress.percent} />
        <div className="min-w-0 flex-1">
          <p className="type-micro">Passport progress</p>
          <p className="mt-0.5 text-[15px] font-semibold leading-6 tracking-[-0.01em] text-foreground">
            {progress.complete ? "Every section that counts is filled in" : `${progress.done} of ${progress.total} sections filled in`}
            <span className="sr-only"> ({progress.percent}%)</span>
          </p>
          {next ? (
            <p className="text-sm leading-5 text-muted-foreground">
              <span className="font-medium text-text-secondary">{next.label}</span>: {lowerFirst(next.detail)}
            </p>
          ) : (
            <p className="text-sm leading-5 text-muted-foreground">Keep it current as your work changes.</p>
          )}
        </div>
      </div>
      {next?.action ? (
        <div className="mt-3 rounded-lg bg-[color-mix(in_srgb,var(--brand)_5%,white)] p-3 ring-1 ring-brand/10 ring-inset">
          <p className="text-sm leading-6 text-text-secondary">{next.action.why}</p>
          <Button asChild size="touch" className="mt-2.5 w-full gap-1.5 sm:w-auto">
            <EditorLink href={next.action.href}>
              {next.action.label}
              <ArrowRight aria-hidden />
            </EditorLink>
          </Button>
        </div>
      ) : null}
      {others.length > 0 ? (
        <div className="mt-2 flex flex-wrap items-center gap-x-1">
          <p className="text-sm text-muted-foreground">Also missing:</p>
          <ul className="flex flex-wrap gap-x-0.5">
            {others.map((item) =>
              item.action ? (
                <li key={item.id}>
                  <EditorLink
                    href={item.action.href}
                    className="inline-flex min-h-11 items-center rounded-md px-1.5 text-sm font-medium text-brand underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none sm:min-h-8"
                  >
                    {item.action.label}
                  </EditorLink>
                </li>
              ) : null,
            )}
          </ul>
        </div>
      ) : null}
      {progress.complete && optional.length > 0 ? (
        <p className="mt-2.5 text-sm leading-6 text-muted-foreground">
          Optional:{" "}
          {optional.map((item, index) => (
            <span key={item.id}>
              {index > 0 ? " · " : null}
              <EditorLink
                href={item.action?.href ?? "/passport"}
                className="font-medium text-brand underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none"
              >
                {item.action?.label}
              </EditorLink>
            </span>
          ))}
        </p>
      ) : null}
    </section>
  );
}
