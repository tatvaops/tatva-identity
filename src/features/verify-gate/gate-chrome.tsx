import type { ReactNode } from "react";
import { ScanLine } from "lucide-react";

/**
 * Gate links are plain anchors, so every gate screen is a full document load.
 * Two reasons: the camera Permissions-Policy is fixed per document (a client
 * navigation from a result page would keep that page's policy on the scan
 * screen), and a full load always gives a fresh, uncached check.
 */

/** Big, thumb-reachable primary action used on every gate screen. */
export function GatePrimaryLink({
  href,
  icon = true,
  children,
}: Readonly<{ href: string; icon?: boolean; children: ReactNode }>) {
  return (
    <a
      href={href}
      className="pressable flex min-h-16 w-full items-center justify-center gap-2.5 rounded-2xl bg-brand px-5 text-lg font-semibold text-white shadow-[0_2px_0_color-mix(in_srgb,var(--brand)_70%,black)] outline-none hover:bg-brand-hover focus-visible:ring-4 focus-visible:ring-ring/60 focus-visible:ring-offset-2"
    >
      {icon ? <ScanLine className="size-6" aria-hidden /> : null}
      {children}
    </a>
  );
}

export function GateSecondaryLink({ href, children }: Readonly<{ href: string; children: ReactNode }>) {
  return (
    <a
      href={href}
      className="pressable flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl border-2 border-ink bg-white px-5 text-base font-semibold text-ink outline-none hover:bg-[#f3f4f6] focus-visible:ring-4 focus-visible:ring-ring/50"
    >
      {children}
    </a>
  );
}

/** Every gate address while an operator has the gate check switched off. */
export function GateOffMessage() {
  return (
    <GateMessage
      title="Gate check is switched off"
      body="Scanning passports at a gate is not available right now. A passport still opens from its own link."
    >
      <div className="pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <GateSecondaryLink href="/">Go to IDENTITI</GateSecondaryLink>
      </div>
    </GateMessage>
  );
}

/** Neutral full-screen message: unknown handle, or the check could not run. */
export function GateMessage({
  title,
  body,
  children,
}: Readonly<{ title: string; body: string; children?: ReactNode }>) {
  return (
    <div className="flex flex-1 flex-col">
      <div className="flex flex-1 flex-col justify-center py-10">
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#374151]">Gate check</p>
        <h1 className="type-display mt-2 text-[2.125rem] text-ink">{title}</h1>
        <p className="mt-3 text-lg leading-7 text-[#1f2937]">{body}</p>
      </div>
      <div className="space-y-3">{children}</div>
    </div>
  );
}
