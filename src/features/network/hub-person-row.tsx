import Link from "next/link";
import type { ReactNode } from "react";
import { HardHat } from "lucide-react";
import { publicCardFacts } from "@/components/cards/entity-cards";
import {
  DIRECTORY_ABOVE,
  DIRECTORY_STRETCH,
  DIRECTORY_TITLE,
  DirectoryMeta,
} from "@/components/cards/directory-list";
import { DemoBadge } from "@/components/identity/demo-badge";
import { AvailabilityBadge, VerificationBadge } from "@/components/identity/verification";
import { InitialsAvatar } from "@/components/identity/visuals";
import { showsRealChecks } from "@/features/identiti/directory-shared";
import { personPublicHref } from "@/lib/domain/identiti-routes";
import { hueFromId, initialsFromName } from "@/lib/domain/passport-strength";
import { flagsFromProfile, headerFlags } from "@/lib/domain/verification";
import { cn } from "@/lib/utils";
import type { PublicProfile } from "@/lib/types/identity";

/**
 * A person row for the network hub, where the row exists to be acted on:
 * people you have worked with and suggestions. On a phone the action sits
 * under the text at full label width (like the Accept / Decline rows above it)
 * and an optional corner control (Hide) sits top right; from sm up everything
 * is one line. The whole row opens the person's passport.
 *
 * Plain component: renders on the server or inside a client list.
 */
export function HubPersonRow({
  person,
  reason,
  reasonKind = "match",
  action,
  corner,
}: Readonly<{
  person: PublicProfile;
  /** Why this person is listed, built from real rows ("Both on Courtyard Villa"). */
  reason?: string | null;
  reasonKind?: "project" | "match";
  /** The connection action, usually <PersonRowAction />. */
  action?: ReactNode;
  /** A small control in the top-right corner on phones (for example Hide). */
  corner?: ReactNode;
}>) {
  const facts = publicCardFacts(person);
  // A demonstration record is fictional: no verification chip beside its Demo label.
  const flag = showsRealChecks(person.id) ? headerFlags(flagsFromProfile(person))[0] : undefined;
  const headline = person.headline?.trim();
  return (
    <article
      className={cn(
        "group relative grid min-w-0 grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-3 px-3.5 py-3.5 transition-colors duration-150 ease-out motion-reduce:transition-none",
        "hover:bg-[color-mix(in_srgb,var(--foreground)_2.5%,white)] has-[:focus-visible]:bg-[color-mix(in_srgb,var(--brand)_4%,white)]",
        "sm:items-center sm:gap-x-3.5 sm:px-4",
        corner ? "sm:grid-cols-[auto_minmax(0,1fr)_auto_auto]" : "sm:grid-cols-[auto_minmax(0,1fr)_auto]",
      )}
    >
      <InitialsAvatar initials={initialsFromName(person.fullName)} hue={hueFromId(person.id)} size={44} src={person.avatarPath} />
      <div className={cn("min-w-0", corner && "pr-10 sm:pr-0")}>
        <Link href={personPublicHref(person.handle, person.occupationMode)} className={cn(DIRECTORY_TITLE, DIRECTORY_STRETCH)}>
          {person.fullName}
        </Link>
        {headline ? <p className="mt-0.5 line-clamp-1 text-sm leading-5 text-text-secondary">{headline}</p> : null}
        <DirectoryMeta items={[facts.city, facts.trade]} />
        {reason ? (
          <p className="mt-1.5 flex items-start gap-1.5 text-[13px] font-medium leading-5 text-foreground">
            {reasonKind === "project" ? <HardHat className="mt-[3px] size-3.5 shrink-0 text-brand" aria-hidden /> : null}
            <span className="min-w-0">{reason}</span>
          </p>
        ) : null}
        <div className={cn("mt-1.5 flex flex-wrap items-center gap-1.5 empty:hidden", DIRECTORY_ABOVE)}>
          <DemoBadge id={person.id} />
          {facts.availability ? <AvailabilityBadge status={facts.availability} /> : null}
          {flag ? <VerificationBadge flag={flag} /> : null}
        </div>
      </div>
      {action ? (
        <div className={cn("col-start-2 flex min-w-0 items-center gap-2 sm:col-start-3 sm:row-start-1", DIRECTORY_ABOVE)}>{action}</div>
      ) : null}
      {corner ? (
        <div className="absolute right-1.5 top-1.5 z-10 sm:static sm:col-start-4 sm:row-start-1">{corner}</div>
      ) : null}
    </article>
  );
}
