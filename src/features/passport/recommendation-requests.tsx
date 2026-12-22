"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useMemo, useState, useTransition } from "react";
import { format, formatDistanceToNow } from "date-fns";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ChevronDown, Inbox, PenLine } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { InitialsAvatar } from "@/components/identity/visuals";
import { useFeature } from "@/components/providers/feature-flags-provider";
import { useHydrated } from "@/features/messaging/use-hydrated";
import { dismissRecommendationRequest } from "@/lib/actions/growth";
import { personPublicHref } from "@/lib/domain/identiti-routes";
import { hueFromId, initialsFromName } from "@/lib/domain/passport-strength";
import { isWithinDays } from "@/lib/domain/passport-ui-helpers";
import { cn } from "@/lib/utils";
import type { IncomingRecommendationRequest } from "@/lib/data/workspace";

/** Feature key: passport-recommendation-inbox */
export const PASSPORT_RECOMMENDATION_INBOX_KEY = "passport-recommendation-inbox";

const PREVIEW_COUNT = 3;

/**
 * When a request was sent, in the viewer's own clock and time zone. Null until the page runs in
 * the browser: the server's clock and zone differ from the viewer's, and printing either during
 * the server render made the hydrated text disagree (and showed a server-zone time).
 */
function when(value: string, hydrated: boolean) {
  const date = new Date(value);
  if (!hydrated || Number.isNaN(date.getTime())) return null;
  return {
    iso: date.toISOString(),
    absolute: format(date, "d MMM yyyy, h:mm a"),
    relative: formatDistanceToNow(date, { addSuffix: true }),
  };
}

/**
 * People who asked this person for a recommendation. "Write recommendation"
 * opens the requester's profile, where the recommendation form lives; writing
 * it closes the request automatically.
 */
export function RecommendationRequestsInbox({ requests }: Readonly<{ requests: IncomingRecommendationRequest[] }>) {
  const enhanced = useFeature(PASSPORT_RECOMMENDATION_INBOX_KEY);
  if (requests.length === 0) return null;
  return enhanced ? <EnhancedInbox requests={requests} /> : <BasicInbox requests={requests} />;
}

function EnhancedInbox({ requests }: Readonly<{ requests: IncomingRecommendationRequest[] }>) {
  const router = useRouter();
  const reduce = useReducedMotion();
  const [hidden, setHidden] = useState<Set<string>>(() => new Set());
  const [open, setOpen] = useState(true);
  const [showAll, setShowAll] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [, start] = useTransition();
  const panelId = useId();
  const headingId = useId();
  // "New" and "this week" depend on the viewer's clock, so they appear once the page runs in the browser.
  const hydrated = useHydrated();
  const [now] = useState(() => new Date());

  const live = useMemo(() => requests.filter((r) => !hidden.has(r.id)), [requests, hidden]);
  const fresh = hydrated ? live.filter((r) => isWithinDays(r.createdAt, 7, now)).length : 0;
  const shown = showAll ? live : live.slice(0, PREVIEW_COUNT);

  function dismiss(request: IncomingRecommendationRequest) {
    setHidden((prev) => new Set(prev).add(request.id));
    setErrors((prev) => {
      const next = { ...prev };
      delete next[request.id];
      return next;
    });
    start(async () => {
      const result = await dismissRecommendationRequest(request.id);
      if (!result.ok) {
        setHidden((prev) => {
          const next = new Set(prev);
          next.delete(request.id);
          return next;
        });
        setErrors((prev) => ({ ...prev, [request.id]: result.error }));
        toast.error("Could not dismiss that request", { description: result.error });
        return;
      }
      toast.success("Request dismissed", { description: `From ${request.requester.fullName}` });
      router.refresh();
    });
  }

  return (
    <section aria-labelledby={headingId} className="overflow-hidden rounded-lg border border-border bg-white">
      <div className="flex items-start gap-2.5 p-3.5 sm:gap-3 sm:p-4">
        <span className="grid size-9 shrink-0 place-items-center rounded-md bg-surface-muted text-muted-foreground" aria-hidden>
          <Inbox className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h2 id={headingId} className="type-card">
              Recommendation requests
            </h2>
            <Badge variant="primary" className="tabular-nums">
              {live.length}
              <span className="sr-only"> open</span>
            </Badge>
            {fresh > 0 ? <Badge variant="outline">{fresh} this week</Badge> : null}
          </div>
          <p className="mt-0.5 text-sm leading-6 text-muted-foreground">
            Only write about work you saw first-hand. Recommendations appear on their passport with your name.
          </p>
        </div>
        {live.length > 0 ? (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-11 shrink-0 sm:size-9"
            aria-expanded={open}
            aria-controls={panelId}
            aria-label={open ? "Collapse recommendation requests" : "Expand recommendation requests"}
            onClick={() => setOpen((value) => !value)}
          >
            <ChevronDown
              className={cn("transition-transform duration-200 motion-reduce:transition-none", open ? "rotate-180" : "rotate-0")}
              aria-hidden
            />
          </Button>
        ) : null}
      </div>

      {live.length === 0 ? (
        <p className="border-t border-border px-3.5 py-3 text-sm text-muted-foreground sm:px-4" role="status">
          All caught up. No open requests.
        </p>
      ) : (
        <div id={panelId} hidden={!open}>
          <ul className="divide-y divide-border border-t border-border">
            <AnimatePresence initial={false}>
              {shown.map((request) => (
                <motion.li
                  key={request.id}
                  layout={reduce ? false : "position"}
                  initial={reduce ? false : { opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduce ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, height: 0, transition: { duration: 0.18 } }}
                  transition={{ duration: 0.18, ease: "easeOut" }}
                  className="overflow-hidden"
                >
                  <RequestRow
                    request={request}
                    isNew={hydrated && isWithinDays(request.createdAt, 7, now)}
                    error={errors[request.id] ?? null}
                    onDismiss={() => dismiss(request)}
                  />
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
          {live.length > PREVIEW_COUNT ? (
            <div className="border-t border-border px-3.5 py-2 sm:px-4">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-11 px-2 text-brand sm:h-8"
                aria-expanded={showAll}
                onClick={() => setShowAll((value) => !value)}
              >
                {showAll ? "Show fewer" : `Show all ${live.length} requests`}
              </Button>
            </div>
          ) : null}
        </div>
      )}
    </section>
  );
}

function RequestRow({
  request,
  isNew,
  error,
  onDismiss,
}: Readonly<{
  request: IncomingRecommendationRequest;
  isNew: boolean;
  error: string | null;
  onDismiss: () => void;
}>) {
  const hydrated = useHydrated();
  const person = request.requester;
  const href = personPublicHref(person.handle, person.occupationMode);
  const time = when(request.createdAt, hydrated);
  return (
    <div className="flex flex-wrap items-center gap-2.5 px-3.5 py-3 sm:flex-nowrap sm:gap-3 sm:px-4">
      <Link
        href={href}
        className="shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        aria-label={`${person.fullName} profile`}
      >
        <InitialsAvatar initials={initialsFromName(person.fullName)} hue={hueFromId(person.id)} size={40} src={person.avatarPath} />
      </Link>
      <div className="min-w-0 flex-1">
        <p className="flex min-w-0 items-center gap-1.5">
          <span className="truncate text-sm font-semibold">{person.fullName}</span>
          {isNew ? (
            <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-brand">
              <span className="size-1.5 rounded-full bg-brand" aria-hidden />
              New
            </span>
          ) : null}
        </p>
        <p className="truncate text-xs text-muted-foreground">
          {person.headline ? person.headline : null}
          {person.headline && time ? " · " : null}
          {time ? (
            <time dateTime={time.iso} title={time.absolute} suppressHydrationWarning>
              asked {time.relative}
            </time>
          ) : null}
        </p>
        {error ? (
          <p className="mt-1 text-xs text-destructive" role="alert">
            {error}
          </p>
        ) : null}
      </div>
      <div className="flex w-full gap-2 sm:w-auto">
        <Button asChild size="sm" className="h-11 flex-1 gap-1.5 sm:h-8 sm:flex-none">
          <Link href={`${href}#recommendations`}>
            <PenLine className="size-3.5" aria-hidden />
            Write recommendation
          </Link>
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-11 flex-1 sm:h-8 sm:flex-none"
          onClick={onDismiss}
          aria-label={`Dismiss request from ${person.fullName}`}
        >
          Dismiss
        </Button>
      </div>
    </div>
  );
}

/** Plain list used while passport-recommendation-inbox is switched off. */
function BasicInbox({ requests }: Readonly<{ requests: IncomingRecommendationRequest[] }>) {
  return (
    <section aria-labelledby="rec-requests-heading" className="rounded-lg border border-border bg-white p-3.5 sm:p-4">
      <h2 id="rec-requests-heading" className="type-card">
        Recommendation requests <span className="text-muted-foreground">({requests.length})</span>
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Only write about work you saw first-hand. Recommendations appear on their passport with your name.
      </p>
      <ul className="mt-2.5 divide-y divide-border sm:mt-3">
        {requests.map((request) => (
          <BasicRow key={request.id} request={request} />
        ))}
      </ul>
    </section>
  );
}

function BasicRow({ request }: Readonly<{ request: IncomingRecommendationRequest }>) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const hydrated = useHydrated();
  const person = request.requester;
  const href = personPublicHref(person.handle, person.occupationMode);
  const time = when(request.createdAt, hydrated);
  return (
    <li className="flex flex-wrap items-center gap-2.5 py-2.5 sm:gap-3 sm:py-3">
      <InitialsAvatar initials={initialsFromName(person.fullName)} hue={hueFromId(person.id)} size={36} src={person.avatarPath} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold">{person.fullName}</p>
        <p className="truncate text-xs text-muted-foreground">
          {[person.headline, time ? `asked ${time.relative}` : null].filter(Boolean).join(" · ")}
        </p>
        {error ? (
          <p className="mt-1 text-xs text-destructive" role="alert">
            {error}
          </p>
        ) : null}
      </div>
      <div className="flex w-full gap-2 sm:w-auto">
        <Button asChild size="sm" className="flex-1 sm:flex-none">
          <Link href={`${href}#recommendations`}>Write recommendation</Link>
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="flex-1 sm:flex-none"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const result = await dismissRecommendationRequest(request.id);
              if (!result.ok) setError(result.error);
              else router.refresh();
            })
          }
        >
          {pending ? "Dismissing…" : "Dismiss"}
        </Button>
      </div>
    </li>
  );
}
