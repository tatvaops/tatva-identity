import Link from "next/link";
import type { ReactNode } from "react";
import { ClipboardPen, IdCard, UserRoundPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { HireInviteButtons } from "@/features/hire/hire-invite";
import { HIRE_TEXT_LINK } from "@/features/hire/hire-ui";
import { passportStartLink } from "@/features/identiti/directory-shared";
import { hireInviteLine } from "@/lib/hire/invite";
import { hireMissingLine, type HireMemberListing } from "@/lib/hire/present";
import { cn } from "@/lib/utils";

function ActionColumn({
  icon,
  title,
  children,
  action,
}: Readonly<{ icon: ReactNode; title: string; children: ReactNode; action: ReactNode }>) {
  return (
    <div className="flex min-w-0 flex-col gap-3.5 p-4 sm:p-5">
      <div className="flex min-w-0 items-start gap-3">
        <span
          aria-hidden
          className="grid size-9 shrink-0 place-items-center rounded-full bg-secondary text-brand ring-1 ring-inset ring-brand/12 [&_svg]:size-4"
        >
          {icon}
        </span>
        <div className="min-w-0">
          <h3 className="type-card text-foreground">{title}</h3>
          <div className="mt-1 text-sm leading-6 text-text-secondary">{children}</div>
        </div>
      </div>
      <div className="mt-auto min-w-0">{action}</div>
    </div>
  );
}

function EditPassport() {
  return (
    <Button asChild size="touch" variant="secondary">
      <Link href="/passport">Edit your passport</Link>
    </Button>
  );
}

/** Where a signed-out visitor goes first: sign-in, then the page they asked for. */
function signInFirst(path: string, signedIn: boolean) {
  return signedIn ? path : `/auth/sign-in?next=${encodeURIComponent(path)}`;
}

/**
 * The third column: for a visitor, how to get listed; for a signed-in member,
 * whether their own passport is on these pages, judged from the same public
 * scan (see hireMemberListing). An unknown answer is never shown as "not listed".
 */
function ListingColumn({ member }: Readonly<{ member: HireMemberListing | null }>) {
  if (!member || member.state === "no-passport") {
    // The same start link the directories use: sign-in then onboarding for a visitor, onboarding for a member.
    const start = passportStartLink({ signedIn: member !== null, hasProfile: false });
    return (
      <ActionColumn
        icon={<IdCard />}
        title="Do this work yourself?"
        action={
          <Button asChild size="touch" variant="secondary">
            <Link href={start.href}>{start.label}</Link>
          </Button>
        }
      >
        Make your free passport and give your trade and city. Passports that show both to everyone are listed here.
      </ActionColumn>
    );
  }
  if (member.state === "listed") {
    return (
      <ActionColumn icon={<IdCard />} title="Your passport is listed" action={<EditPassport />}>
        <span>You are on {member.pages.length === 1 ? "this page" : "these pages"}:</span>
        <ul className="flex flex-wrap gap-x-3">
          {member.pages.map((page) => (
            <li key={page.href}>
              <Link href={page.href} className={HIRE_TEXT_LINK}>
                {page.title}
              </Link>
            </li>
          ))}
        </ul>
      </ActionColumn>
    );
  }
  if (member.state === "not-listed") {
    return (
      <ActionColumn icon={<IdCard />} title="Your passport is not listed here yet" action={<EditPassport />}>
        {hireMissingLine(member.missing)}
      </ActionColumn>
    );
  }
  return (
    <ActionColumn icon={<IdCard />} title="Your passport" action={<EditPassport />}>
      Passports that show a trade and a city to everyone are listed here.
    </ActionColumn>
  );
}

/**
 * What to do when the right person is not listed: post the work, invite people
 * you know, or get listed yourself. "band" lays the three out side by side from
 * `md` (index page); "stack" keeps them in one column (the trade and city page's
 * side panel). Every destination exists; a signed-out visitor (member null)
 * goes through sign-in first and comes back to the page asked for.
 */
export function HireActions({
  heading,
  audience,
  city,
  member,
  layout = "band",
  headingId = "hire-actions",
}: Readonly<{
  heading: string;
  /** "welders", "Revit specialists" (hireAudience), or null when no trade is known. */
  audience: string | null;
  city: string | null;
  /** The signed-in member's own listing; null for a visitor. */
  member: HireMemberListing | null;
  layout?: "band" | "stack";
  headingId?: string;
}>) {
  const signedIn = member !== null;
  return (
    <section aria-labelledby={headingId} className="surface-card min-w-0 overflow-hidden">
      <div className="border-b border-border px-4 py-3.5 sm:px-5 sm:py-4">
        <h2 id={headingId} className={cn("type-title min-w-0 break-words text-foreground", layout === "stack" && "sm:text-[1.5rem]")}>
          {heading}
        </h2>
      </div>
      <div className={cn("grid min-w-0 divide-y divide-border", layout === "band" && "md:grid-cols-3 md:divide-x md:divide-y-0")}>
        <ActionColumn
          icon={<ClipboardPen />}
          title="Post the work"
          action={
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <Button asChild size="touch">
                <Link href={signInFirst("/gigs/create", signedIn)}>Post a gig</Link>
              </Button>
              <Link href={signInFirst("/jobs/create", signedIn)} className={HIRE_TEXT_LINK}>
                Post a job instead
              </Link>
            </div>
          }
        >
          Say what the work is, where, when and the pay. Gigs go out from your company page, and members apply on the gig.
        </ActionColumn>
        <ActionColumn icon={<UserRoundPlus />} title="Invite people you know" action={<HireInviteButtons audience={audience} city={city} />}>
          {hireInviteLine(audience, city)}
        </ActionColumn>
        <ListingColumn member={member} />
      </div>
      <p className="border-t border-border bg-[color-mix(in_srgb,var(--foreground)_2%,white)] px-4 py-2.5 text-[13px] leading-5 text-muted-foreground sm:px-5">
        IDENTITI shows identity and work evidence. Hiring decisions, quotes, attendance and payroll are handled in Tatva Vertex.
      </p>
    </section>
  );
}
