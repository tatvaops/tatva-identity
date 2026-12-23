import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowUpRight, Inbox, MessageSquareText } from "lucide-react";
import { InitialsAvatar, orgInitials } from "@/components/identity/visuals";
import { EmptyState, QueryNotice } from "@/components/states/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EnquiryCloseButton } from "@/features/enquiries/enquiry-close-button";
import { askTitle, enquiryFacts, enquiryProgress, enquiryReachNote, enquiryStatusLabel, STATUS_BADGE } from "@/features/enquiries/enquiry-format";
import { EnquiryReachAction } from "@/features/enquiries/enquiry-thread-card";
import { DirectoryTabs } from "@/features/identiti/directory-kit";
import { FOCUS_RING, PillNav, SURFACE, SignInGate, UtilityHead } from "@/features/search/utility-kit";
import {
  countReceivedByStatus,
  enquiriesReady,
  getOwnerEnquiryStats,
  listReceivedEnquiries,
  listSentEnquiries,
  receivedOrganisations,
  type EnquiryListLoad,
  type EnquiryListRow,
  type EnquiryOwnerStats,
} from "@/lib/data/enquiries";
import { getAuthContext, isUuidSyntax } from "@/lib/data/query";
import {
  durationLabel,
  ENQUIRIES_PATH,
  isEnquiryStatus,
  NOT_A_QUOTE,
  REPLY_MIN_SAMPLE,
  REPLY_WINDOW_DAYS,
  STATUS_LABELS,
  type EnquiryStatus,
} from "@/lib/domain/enquiry";
import { hueFromId, initialsFromName } from "@/lib/domain/passport-strength";
import { postedAgo } from "@/lib/domain/posted-ago";
import { cn } from "@/lib/utils";

/** Until requests are switched on and their table exists the page is a 404, and its tab title says so too. */
export async function generateMetadata(): Promise<Metadata> {
  const title = (await enquiriesReady()) ? "Enquiries" : "Page not found";
  return { title, robots: { index: false, follow: false } };
}

type Search = { view?: string; status?: string; org?: string };

/** Every link names its view: a bare /enquiries opens on Sent for members who have only sent requests. */
function listHref(view: "received" | "sent", status: EnquiryStatus | null, org: string | null) {
  const params = new URLSearchParams({ view });
  if (status) params.set("status", status);
  if (org) params.set("org", org);
  const query = params.toString();
  return query ? `${ENQUIRIES_PATH}?${query}` : ENQUIRIES_PATH;
}

function lower(text: string) {
  return text.charAt(0).toLowerCase() + text.slice(1);
}

/** " · " with a no-break space before the dot, so a wrapped line ends with the dot and never starts with one. */
const DOT = "\u00a0· ";

function EnquiryRow({ row, showOrganisation }: Readonly<{ row: EnquiryListRow; showOrganisation: boolean }>) {
  const sent = postedAgo(row.createdAt);
  const facts = [...enquiryFacts(row), enquiryReachNote(row)].filter(Boolean).join(DOT);
  const nameLabel = row.party.href ? (
    <Link href={row.party.href} className={cn("rounded-sm hover:underline", FOCUS_RING)}>
      {row.party.name}
    </Link>
  ) : (
    row.party.name
  );
  return (
    <li className="flex min-w-0 items-start gap-3 px-3.5 py-3.5 sm:gap-3.5 sm:px-5 sm:py-4">
      <InitialsAvatar
        initials={row.party.square ? orgInitials(row.party.name) : initialsFromName(row.party.name)}
        hue={hueFromId(row.party.id)}
        src={row.party.avatarPath}
        shape={row.party.square ? "square" : "round"}
        size={40}
        loading="lazy"
      />
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <h2 className="min-w-0 text-[15px] leading-snug font-semibold tracking-[-0.01em] break-words text-foreground">{nameLabel}</h2>
          <Badge variant={STATUS_BADGE[row.status]}>{enquiryStatusLabel(row)}</Badge>
        </div>
        {/* Phones: what was asked and when, then where it stands, each on its own line with no dot at the break. One line from sm up. */}
        <p className="mt-0.5 text-[13px] leading-5 text-muted-foreground tabular-nums">
          <span className="block sm:inline">{[askTitle(row), sent].filter(Boolean).join(DOT)}</span>
          <span className="max-sm:hidden">{DOT}</span>
          <span className="block sm:inline">{enquiryProgress(row)}</span>
        </p>
        <p className="mt-1.5 text-sm font-medium break-words text-foreground">{row.need}</p>
        {facts ? <p className="mt-0.5 text-[13px] leading-5 break-words text-text-secondary">{facts}</p> : null}
        {showOrganisation && row.organisation ? (
          <p className="mt-0.5 text-[13px] leading-5 text-muted-foreground">To {row.organisation.name}</p>
        ) : null}
        {row.note ? (
          <p className="mt-1.5 line-clamp-3 text-[13px] leading-5 break-words whitespace-pre-line text-text-secondary">
            <span className="sr-only">Note: </span>
            {row.note}
          </p>
        ) : null}
        <div className="mt-3 flex flex-wrap gap-2">
          <Button asChild size="touch" variant={row.side === "received" && row.status === "new" ? "default" : "outline"} className="gap-1.5">
            <Link href={`/messages?c=${row.conversationId}`}>
              <MessageSquareText aria-hidden />
              {row.side === "received" && row.status === "new" ? "Reply" : "Open conversation"}
            </Link>
          </Button>
          <EnquiryReachAction row={row} />
          {row.status === "closed" ? null : <EnquiryCloseButton enquiryId={row.id} otherName={row.party.name} />}
        </div>
      </div>
    </li>
  );
}

function Rows({ rows, label, showOrganisation }: Readonly<{ rows: EnquiryListRow[]; label: string; showOrganisation: boolean }>) {
  return (
    <ul aria-label={label} className={cn(SURFACE, "divide-y divide-border/70 overflow-hidden")}>
      {rows.map((row) => (
        <EnquiryRow key={row.id} row={row} showOrganisation={showOrganisation} />
      ))}
    </ul>
  );
}

const FAILED = "Couldn't load your enquiries just now. They are still in Messages. Try again in a moment.";

/**
 * The owner's median first reply, as one quiet line above the status filters: the one figure the
 * filters' counts do not already give. A failed read says so; it is never shown as a figure.
 */
function ReplyTimeLine({ stats }: Readonly<{ stats: EnquiryOwnerStats | null }>) {
  const className = "text-[13px] leading-5 text-muted-foreground";
  if (!stats) return <p className={className}>Your reply time is not known right now.</p>;
  if (stats.medianSeconds === null) {
    // No figure: too few people asked, or fewer than half of them have had a reply (ownerReplyMedian).
    return (
      <p className={className}>
        Your reply time shows once at least {REPLY_MIN_SAMPLE} people have asked in the last {REPLY_WINDOW_DAYS} days and you have
        replied to at least half of them.
      </p>
    );
  }
  return (
    <p className={className}>
      Your median first reply: <span className="font-medium tabular-nums text-foreground">{durationLabel(stats.medianSeconds)}</span>{" "}
      (last {REPLY_WINDOW_DAYS} days).
    </p>
  );
}

async function ReceivedView({ userId, status, org }: Readonly<{ userId: string; status: EnquiryStatus | null; org: string | null }>) {
  const [load, counts, stats, organisations] = await Promise.all([
    listReceivedEnquiries(userId, { status, organisationId: org }),
    countReceivedByStatus(userId, org),
    getOwnerEnquiryStats(userId, null),
    receivedOrganisations(userId),
  ]);
  const total = counts ? counts.new + counts.replied + counts.closed : null;
  // Nothing received at all: the empty state alone, without filters that would only repeat 0.
  // A failed count leaves total null, so the filters stay and no 0 is claimed.
  const nothingYet = total === 0 && status === null && org === null && !load.failed && load.rows.length === 0;
  const statusItems = [
    { href: listHref("received", null, org), label: "All", count: total, active: status === null },
    ...(["new", "replied", "closed"] as const).map((value) => ({
      href: listHref("received", value, org),
      label: STATUS_LABELS[value],
      count: counts ? counts[value] : null,
      active: status === value,
    })),
  ];
  const orgItems =
    organisations.length > 1
      ? [
          { href: listHref("received", status, null), label: "All pages", active: org === null },
          ...organisations.map((organisation) => ({
            href: listHref("received", status, organisation.id),
            label: organisation.name,
            active: org === organisation.id,
          })),
        ]
      : [];
  return (
    <div className="space-y-4">
      {nothingYet ? null : (
        <div className="space-y-2">
          <ReplyTimeLine stats={stats} />
          <PillNav items={statusItems} label="Filter by status" />
          {orgItems.length > 0 ? <PillNav items={orgItems} label="Filter by page" /> : null}
        </div>
      )}
      {load.failed ? (
        <QueryNotice configured error={FAILED} variant="inline" title="Couldn't load your enquiries" />
      ) : load.rows.length === 0 ? (
        status || org ? (
          <EmptyState
            icon={Inbox}
            title={status ? `No ${lower(STATUS_LABELS[status])} enquiries` : "No enquiries for this page"}
            body="Try another filter, or see them all."
            action={
              <Link href={ENQUIRIES_PATH} className={cn("inline-flex min-h-11 items-center text-sm font-medium text-brand hover:underline sm:min-h-0", FOCUS_RING)}>
                Show all enquiries
              </Link>
            }
          />
        ) : (
          <EmptyState
            icon={Inbox}
            title="No enquiries yet"
            body="When someone asks for a callback, a site visit or details from your business page or your passport, it arrives here and in Messages."
          />
        )
      ) : (
        <Rows rows={load.rows} label="Enquiries you received" showOrganisation={organisations.length > 1 && org === null} />
      )}
    </div>
  );
}

async function SentView({ userId, preloaded = null }: Readonly<{ userId: string; preloaded?: EnquiryListLoad | null }>) {
  const load = preloaded ?? (await listSentEnquiries(userId));
  if (load.failed) return <QueryNotice configured error={FAILED} variant="inline" title="Couldn't load your requests" />;
  if (load.rows.length === 0) {
    return (
      <EmptyState
        icon={Inbox}
        title="You have not sent a request"
        body="Tap “Request a callback” on a business or a person's page. Their replies arrive in Messages."
        action={
          <Link href="/service-brands" className={cn("inline-flex min-h-11 items-center gap-1 text-sm font-medium text-brand hover:underline sm:min-h-0", FOCUS_RING)}>
            Browse service brands
            <ArrowUpRight className="size-3.5" aria-hidden />
          </Link>
        }
      />
    );
  }
  return <Rows rows={load.rows} label="Requests you sent" showOrganisation={false} />;
}

export default async function EnquiriesPage({ searchParams }: Readonly<{ searchParams: Promise<Search> }>) {
  // Switched off, or the table is not there yet: the page does not exist, signed in or not.
  if (!(await enquiriesReady())) notFound();
  const session = await getAuthContext();
  if (!session.userId) {
    return (
      <SignInGate
        eyebrow="Messages"
        title="Enquiries"
        body="Callback, site visit and details requests from your pages, and the ones you sent."
        next={ENQUIRIES_PATH}
        icon={Inbox}
        points={[
          "Requests people sent to your business page or your passport",
          "Whether each one is new, replied or closed",
          "Requests you sent, and whether they have replied",
        ]}
        browse={{ href: "/service-brands", label: "Browse service brands" }}
      />
    );
  }

  const params = await searchParams;
  const status = isEnquiryStatus(params.status) ? params.status : null;
  const org = params.org && isUuidSyntax(params.org) ? params.org : null;
  let view: "received" | "sent" = params.view === "sent" ? "sent" : "received";
  let sentLoad: EnquiryListLoad | null = null;
  if (params.view !== "sent" && params.view !== "received" && !status && !org) {
    // No view asked for: a member who has received nothing but has sent requests starts on Sent.
    const counts = await countReceivedByStatus(session.userId);
    if (counts && counts.new + counts.replied + counts.closed === 0) {
      const sent = await listSentEnquiries(session.userId);
      if (!sent.failed && sent.rows.length > 0) {
        view = "sent";
        sentLoad = sent;
      }
    }
  }

  return (
    <div className="mx-auto w-full min-w-0 max-w-3xl">
      <UtilityHead
        eyebrow="Messages"
        title="Enquiries"
        body="Requests for a callback, a site visit or details. Reply in Messages and the status updates by itself."
      >
        {/* Underlined view tabs, so the view switch never reads as one more row of status filters. */}
        <DirectoryTabs
          label="Enquiries"
          current={listHref(view, null, null)}
          tabs={[
            { href: listHref("received", null, null), label: "Received" },
            { href: listHref("sent", null, null), label: "Sent" },
          ]}
        />
      </UtilityHead>
      {view === "sent" ? (
        <SentView userId={session.userId} preloaded={sentLoad} />
      ) : (
        <ReceivedView userId={session.userId} status={status} org={org} />
      )}
      <p className="mt-6 text-xs leading-5 text-muted-foreground">{NOT_A_QUOTE}</p>
    </div>
  );
}
