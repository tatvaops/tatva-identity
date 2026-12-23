import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
import type { ReactNode } from "react";
import { Bell, BellRing, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { alertEntryState, type AlertEntryState } from "@/features/jobs/alerts/alert-entry";
import { AlertMeButton } from "@/features/jobs/alerts/alert-sheet";
import { ForYouGigCard, ForYouJobCard } from "@/features/jobs/for-you/for-you-card";
import { OPENING_CARD } from "@/features/jobs/opening-ui";
import { loadGigsForYou, loadJobsForYou } from "@/lib/data/jobs-for-you";
import { memberAlertDraft } from "@/lib/data/opening-alerts";
import { alertInviteLine, alertLabel, OPENING_ALERTS_PATH, type OpeningAlertKind } from "@/lib/domain/opening-alerts";
import {
  forYouEmptyLine,
  forYouNudgeLinks,
  forYouShowsEmptyLine,
  type OpeningMatchReadiness,
} from "@/lib/domain/opening-match";
import { passportEditHref } from "@/lib/domain/passport-links";
import { cn } from "@/lib/utils";

/*
 * "For you" at the top of the jobs, careers and gigs boards, for signed-in
 * members on the first, unfiltered page. Each async section renders nothing
 * for visitors, for members without a passport, when a read fails, and when
 * the operator switch is off, so the board below looks exactly as before.
 */

type Noun = "role" | "gig";

const COPY: Record<Noun, { title: string; lead: string; thin: string; nudgeTitle: string; nudgeBody: string }> = {
  role: {
    title: "Roles that match your passport",
    lead: "From the newest open roles, matched with your passport. Each card says why.",
    thin: "Add your skills and the roles you want for closer matches.",
    nudgeTitle: "See the roles that fit you first",
    nudgeBody: "Add your skills and the roles you want. Open roles that name them show up here first, with the reason.",
  },
  gig: {
    title: "Gigs that match your passport",
    lead: "From the newest open gigs, matched with your passport. Each card says why.",
    thin: "Add your skills and the roles you want for closer matches.",
    nudgeTitle: "See the gigs that fit you first",
    nudgeBody: "Add your skills and the roles you want. Open gigs that name them show up here first, with the reason.",
  },
};

const HEADING_ID = "for-you-heading";

/**
 * Scrolls sideways edge to edge on phones and tablets. From lg up it is one row
 * of three (four from xl); the rest stay on the board below.
 */
const STRIP =
  "-mx-4 mt-3 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none] md:-mx-6 md:scroll-px-6 md:px-6 lg:mx-0 lg:grid lg:grid-cols-3 lg:overflow-visible lg:px-0 lg:pb-0 xl:grid-cols-4 [&::-webkit-scrollbar]:hidden";

/** Which cards a wide screen leaves out of its single row. */
function wideRowClass(index: number): string | false {
  if (index >= 4) return "lg:hidden";
  if (index === 3) return "lg:hidden xl:flex";
  return false;
}

const TEXT_LINK =
  "inline-flex min-h-11 items-center text-sm font-medium text-brand underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none sm:min-h-0";

type Card = { id: string; node: ReactNode };

/** The alert the member's passport suggests for this board, once alerts are ready. */
type AlertOffer = { entry: AlertEntryState; kind: OpeningAlertKind };

/**
 * "Get alerts for new Carpenter gigs in Pune" with "Alert me", or, once that
 * alert is saved, "Alerts are on for Carpenter in Pune" and a link to manage it.
 * At the limit of 5 alerts it stays out of the way.
 */
function ForYouAlertRow({ offer, className }: Readonly<{ offer: AlertOffer; className?: string }>) {
  const { entry, kind } = offer;
  if (entry.state === "saved") {
    return (
      <p className={cn("flex flex-wrap items-center gap-x-3 text-[13px] leading-5 text-text-secondary", className)}>
        <span className="inline-flex min-w-0 items-center gap-1.5 py-1">
          <BellRing aria-hidden className="size-4 shrink-0 text-brand" />
          <span className="min-w-0">
            Alerts are on for <span className="font-medium text-foreground">{entry.savedLabel ?? alertLabel(entry.draft)}</span>
          </span>
        </span>
        <Link href={OPENING_ALERTS_PATH} className={TEXT_LINK}>
          Manage alerts
        </Link>
      </p>
    );
  }
  if (entry.state !== "new") return null;
  return (
    <div className={cn("flex flex-wrap items-center justify-between gap-x-4 gap-y-2", className)}>
      <p className="flex min-w-0 items-start gap-1.5 text-[13px] leading-5 text-text-secondary">
        <Bell aria-hidden className="mt-0.5 size-4 shrink-0 text-brand" />
        <span className="min-w-0">{alertInviteLine(entry.draft, kind)}</span>
      </p>
      <AlertMeButton
        state="new"
        draft={entry.draft}
        suggestions={entry.suggestions}
        signInHref={entry.signInHref}
        className="shrink-0"
      />
    </div>
  );
}

/** Brand-new or thin passport, nothing to show: what to add, opening the right edit window. */
function ForYouNudge({ noun, readiness }: Readonly<{ noun: Noun; readiness: OpeningMatchReadiness }>) {
  const copy = COPY[noun];
  const links = forYouNudgeLinks(readiness);
  return (
    <section
      aria-labelledby={HEADING_ID}
      className={cn(
        OPENING_CARD,
        "mb-6 flex flex-col gap-3 p-4 sm:mb-8 sm:flex-row sm:items-center sm:justify-between sm:gap-6 sm:px-5",
      )}
    >
      <div className="min-w-0">
        <p className="type-micro text-brand">For you</p>
        <h2 id={HEADING_ID} className="type-card mt-1 text-foreground">
          {copy.nudgeTitle}
        </h2>
        <p className="mt-1 max-w-xl text-[13px] leading-5 text-text-secondary">{copy.nudgeBody}</p>
      </div>
      {links.length > 0 ? (
        <div className="flex flex-wrap gap-2 sm:shrink-0">
          {links.map((link, index) => (
            <Button
              key={link.editor}
              asChild
              variant={index === 0 ? "default" : "outline"}
              className={cn("h-11 sm:h-9", index > 0 && "bg-white")}
            >
              <Link href={passportEditHref(link.editor)}>
                {index === 0 ? <Plus aria-hidden /> : null}
                {link.label}
              </Link>
            </Button>
          ))}
        </div>
      ) : null}
    </section>
  );
}

/** The member said what they do and nothing open names it: one quiet, honest line, and an alert for when something does. */
function ForYouNothingYet({
  noun,
  readiness,
  alert,
}: Readonly<{ noun: Noun; readiness: OpeningMatchReadiness; alert: AlertOffer | null }>) {
  const link = readiness.missingRoles
    ? { href: passportEditHref("availability"), label: "Add roles you want" }
    : { href: passportEditHref("skill"), label: "Add more skills" };
  return (
    <section
      aria-label="For you"
      className="mb-6 flex flex-wrap items-center justify-between gap-x-4 rounded-xl border border-dashed border-border-strong px-4 py-1.5 sm:mb-8 sm:py-2.5"
    >
      <p className="min-w-0 py-1 text-[13px] leading-5 text-text-secondary">
        <span className="font-semibold text-foreground">For you</span>
        <span aria-hidden className="mx-1.5 opacity-60">
          ·
        </span>
        {forYouEmptyLine(readiness, noun)}
      </p>
      <Link href={link.href} className={TEXT_LINK}>
        {link.label}
      </Link>
      {alert ? <ForYouAlertRow offer={alert} className="basis-full border-t border-dashed border-border-strong py-2" /> : null}
    </section>
  );
}

function ForYouSection({
  noun,
  readiness,
  cards,
  alert = null,
  leftOut = false,
}: Readonly<{
  noun: Noun;
  readiness: OpeningMatchReadiness;
  cards: Card[];
  alert?: AlertOffer | null;
  /** Open listings fit the passport but were all left out (own, applied to, own organisation's, blocked poster). */
  leftOut?: boolean;
}>) {
  if (cards.length === 0) {
    if (readiness.thin) return <ForYouNudge noun={noun} readiness={readiness} />;
    // Saying nothing names their skills would be false here, so only the alert offer stays.
    if (leftOut) {
      return alert ? (
        <ForYouAlertRow
          offer={alert}
          className="mb-6 rounded-xl border border-brand/10 bg-[color-mix(in_srgb,var(--brand)_4%,white)] px-3.5 py-2 sm:mb-8 sm:px-4"
        />
      ) : null;
    }
    return forYouShowsEmptyLine(readiness, noun) ? <ForYouNothingYet noun={noun} readiness={readiness} alert={alert} /> : null;
  }
  const copy = COPY[noun];
  const nudges = readiness.thin ? forYouNudgeLinks(readiness) : [];
  return (
    <section aria-labelledby={HEADING_ID} className="mb-6 sm:mb-8">
      <div className="flex items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="type-micro text-brand">For you</p>
          <h2 id={HEADING_ID} className="type-section mt-1 text-foreground">
            {copy.title}
          </h2>
        </div>
        {nudges.length === 0 ? (
          <Link href={passportEditHref("skill")} className={cn(TEXT_LINK, "shrink-0")}>
            Add skills
          </Link>
        ) : null}
      </div>
      <p className="mt-1 max-w-2xl text-[13px] leading-5 text-text-secondary">{copy.lead}</p>
      <ul className={STRIP}>
        {cards.map((card, index) => (
          <li key={card.id} className={cn("flex w-[17.5rem] shrink-0 snap-start sm:w-[18.5rem] lg:w-auto", wideRowClass(index))}>
            {card.node}
          </li>
        ))}
      </ul>
      {nudges.length > 0 ? (
        <p className="mt-2 flex flex-wrap items-center gap-x-4 text-[13px] leading-5 text-text-secondary">
          <span className="py-1">{copy.thin}</span>
          {nudges.map((link) => (
            <Link key={link.editor} href={passportEditHref(link.editor)} className={TEXT_LINK}>
              {link.label}
            </Link>
          ))}
        </p>
      ) : null}
      {alert ? (
        <ForYouAlertRow
          offer={alert}
          className="mt-3 rounded-xl border border-brand/10 bg-[color-mix(in_srgb,var(--brand)_4%,white)] px-3.5 py-2 sm:px-4"
        />
      ) : null}
    </section>
  );
}

/** Next.js signals pass through; any other failure leaves the board as it was, without the section. */
async function settle<T>(load: () => Promise<T | null>): Promise<T | null> {
  try {
    return await load();
  } catch (error) {
    unstable_rethrow(error);
    return null;
  }
}

/**
 * The member's own trade in their city as an alert offer, read alongside the
 * band so nothing pops in later. Null while alerts are off, before the table
 * exists, when the passport names no trade or skill, or when a read fails.
 */
async function forYouAlertOffer(kind: "job" | "gig", next: string): Promise<AlertOffer | null> {
  return settle(async () => {
    const draft = await memberAlertDraft(kind);
    if (!draft) return null;
    const entry = await alertEntryState(kind, draft, next);
    return entry ? { entry, kind } : null;
  });
}

/** "For you" on /jobs and /careers. */
export async function JobsForYou({ hrefBase = "/jobs" }: Readonly<{ hrefBase?: "/jobs" | "/careers" }>) {
  const [board, offer] = await Promise.all([settle(() => loadJobsForYou()), forYouAlertOffer("job", hrefBase)]);
  if (!board) return null;
  return (
    <ForYouSection
      noun="role"
      readiness={board.readiness}
      alert={offer}
      leftOut={board.leftOut}
      cards={board.items.map((item) => ({
        id: item.opening.id,
        node: <ForYouJobCard job={item.opening} organisation={item.organisation} reasons={item.reasons} hrefBase={hrefBase} />,
      }))}
    />
  );
}

/** "For you" on /gigs. */
export async function GigsForYou() {
  const [board, offer] = await Promise.all([settle(() => loadGigsForYou()), forYouAlertOffer("gig", "/gigs")]);
  if (!board) return null;
  return (
    <ForYouSection
      noun="gig"
      readiness={board.readiness}
      alert={offer}
      leftOut={board.leftOut}
      cards={board.items.map((item) => ({
        id: item.opening.id,
        node: <ForYouGigCard gig={item.opening} organisation={item.organisation} reasons={item.reasons} />,
      }))}
    />
  );
}
