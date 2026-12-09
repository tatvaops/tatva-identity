"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { formatDistanceToNow } from "date-fns";
import { Button } from "@/components/ui/button";
import { InitialsAvatar } from "@/components/identity/visuals";
import { dismissRecommendationRequest } from "@/lib/actions/growth";
import { personPublicHref } from "@/lib/domain/identiti-routes";
import { hueFromId, initialsFromName } from "@/lib/domain/passport-strength";
import type { IncomingRecommendationRequest } from "@/lib/data/workspace";

/**
 * People who asked this person for a recommendation. "Write recommendation"
 * opens the requester's profile, where the recommendation form lives; writing
 * it closes the request automatically.
 */
export function RecommendationRequestsInbox({ requests }: Readonly<{ requests: IncomingRecommendationRequest[] }>) {
  if (requests.length === 0) return null;
  return (
    <section
      aria-labelledby="rec-requests-heading"
      className="rounded-lg border border-border bg-white p-3.5 sm:p-4"
    >
      <h2 id="rec-requests-heading" className="type-card">
        Recommendation requests <span className="text-muted-foreground">({requests.length})</span>
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Only write about work you saw first-hand. Recommendations appear on their passport with your name.
      </p>
      <ul className="mt-2.5 divide-y divide-border sm:mt-3">
        {requests.map((request) => (
          <RequestRow key={request.id} request={request} />
        ))}
      </ul>
    </section>
  );
}

function RequestRow({ request }: Readonly<{ request: IncomingRecommendationRequest }>) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const person = request.requester;
  const href = personPublicHref(person.handle, person.occupationMode);
  return (
    <li className="flex flex-wrap items-center gap-2.5 py-2.5 sm:gap-3 sm:py-3">
      <InitialsAvatar initials={initialsFromName(person.fullName)} hue={hueFromId(person.id)} size={36} src={person.avatarPath} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold">{person.fullName}</p>
        <p className="truncate text-xs text-muted-foreground">
          {[person.headline, `asked ${formatDistanceToNow(new Date(request.createdAt), { addSuffix: true })}`]
            .filter(Boolean)
            .join(" · ")}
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
