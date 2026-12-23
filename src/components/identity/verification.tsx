"use client";

import {
  Award,
  BadgeCheck,
  Building2,
  ClipboardCheck,
  ShieldCheck,
  Shield,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { AVAILABILITY_COPY, isOpenToWork } from "@/lib/domain/availability";
import type { AvailabilityStatus } from "@/lib/types/identity";
import type { VerificationFlag } from "@/lib/domain/verification";
import { cn } from "@/lib/utils";

const icons = {
  identity: ShieldCheck,
  employment: Building2,
  trade: BadgeCheck,
  project: ClipboardCheck,
  skill: BadgeCheck,
  credential: Award,
  tatva: Shield,
};

export function VerificationBadge({
  flag,
  compact = false,
}: {
  flag: VerificationFlag;
  compact?: boolean;
}) {
  const Icon = icons[flag.kind];
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          className={cn(
            "inline-flex items-center gap-1 rounded-sm px-1.5 py-0.5 text-[11px] font-medium",
            // Not-yet-verified flags use a neutral tone instead of faded green (opacity dropped contrast below 4.5:1).
            flag.state === "verified" ? "bg-[#ecf8f3] text-verify" : "bg-surface-muted text-text-secondary",
          )}
        >
          <Icon className="size-3" aria-hidden />
          {/* Compact: icon only on phones (the label stays in the accessible name), labelled from sm up. */}
          {compact ? (
            <>
              <span className="sr-only sm:not-sr-only">{flag.label}</span>
              <span className="sr-only">. </span>
            </>
          ) : (
            flag.label
          )}
          <span className="sr-only">{flag.explanation}</span>
        </span>
      </TooltipTrigger>
      <TooltipContent>
        <p className="font-medium">{flag.label}</p>
        <p className="mt-1 text-white/80">{flag.explanation}</p>
        {flag.verifiedBy ? <p className="mt-1">Verified by {flag.verifiedBy}</p> : null}
      </TooltipContent>
    </Tooltip>
  );
}

export function VerificationTooltip({ flag }: { flag: VerificationFlag }) {
  return <VerificationBadge flag={flag} />;
}

/**
 * Status dot per availability. Availability is never green (green means a completed
 * check) and never amber (amber means a warning): open states are brand, "available
 * immediately" adds a halo, "engaged" is a hollow brand ring, the rest are grey.
 */
const AVAILABILITY_DOT: Record<AvailabilityStatus, string> = {
  open_to_opportunities: "bg-brand",
  open_to_jobs: "bg-brand",
  open_to_gigs: "bg-brand",
  available_immediately: "bg-brand ring-[3px] ring-brand/20",
  engaged: "bg-transparent ring-[1.5px] ring-inset ring-brand",
  not_looking: "bg-[color-mix(in_srgb,var(--foreground)_32%,white)]",
  on_leave: "bg-transparent ring-[1.5px] ring-inset ring-[color-mix(in_srgb,var(--foreground)_38%,white)]",
};

export function AvailabilityBadge({
  status,
  labeled = false,
  size,
}: {
  status: string;
  labeled?: boolean;
  /** Badge size: "sm" (20px, the default) for cards and rows, "md" (24px) beside header chips. */
  size?: "sm" | "md";
}) {
  const known: AvailabilityStatus = Object.prototype.hasOwnProperty.call(AVAILABILITY_COPY, status)
    ? (status as AvailabilityStatus)
    : "not_looking";
  const copy = AVAILABILITY_COPY[known];
  const active = isOpenToWork(known) || known === "engaged";
  return (
    <Badge variant={active ? "brand" : "neutral"} size={size} className="gap-1.5" title={copy.hint}>
      <span aria-hidden className={cn("size-1.5 shrink-0 rounded-full", AVAILABILITY_DOT[known])} />
      {/* One line: where the chip has no room it ends in an ellipsis instead of wrapping inside the pill. */}
      <span className="min-w-0 truncate">{labeled ? `Availability: ${copy.label}` : copy.label}</span>
    </Badge>
  );
}
