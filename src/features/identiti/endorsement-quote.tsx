import Link from "next/link";
import { DemoBadge } from "@/components/identity/demo-badge";
import { InitialsAvatar } from "@/components/identity/visuals";
import { personPublicHref } from "@/lib/domain/identiti-routes";
import { hueFromId, initialsFromName } from "@/lib/domain/passport-strength";
import type { RecommendationRow } from "@/lib/types/identity";

/** One peer endorsement: the quote, then who wrote it and how they know the person. */
export function EndorsementQuote({
  item,
  relationshipFallback = null,
}: Readonly<{ item: RecommendationRow; relationshipFallback?: string | null }>) {
  const author = item.author ?? null;
  const relationship = item.relationship ?? relationshipFallback;
  return (
    <figure className="rounded-lg border-l-2 border-l-brand bg-surface-muted px-4 py-4 sm:px-5">
      <blockquote className="break-words text-[15px] leading-7 text-text-secondary">“{item.body}”</blockquote>
      <figcaption className="mt-3 flex min-w-0 items-center gap-3">
        {author ? (
          <InitialsAvatar
            initials={initialsFromName(author.fullName)}
            hue={hueFromId(author.id)}
            size={40}
            src={author.avatarPath}
          />
        ) : (
          <span aria-hidden className="size-10 shrink-0 rounded-full border border-dashed border-border bg-background" />
        )}
        <div className="min-w-0">
          {author ? (
            <p className="flex min-w-0 flex-wrap items-center gap-x-2">
              <Link
                href={personPublicHref(author.handle, author.occupationMode)}
                className="-my-2.5 inline-flex min-h-11 min-w-0 items-center rounded-sm text-sm font-semibold text-foreground underline-offset-4 outline-none hover:text-brand hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background sm:my-0 sm:min-h-0"
              >
                <span className="break-words">{author.fullName}</span>
              </Link>
              <DemoBadge id={author.id} />
            </p>
          ) : (
            <p className="text-sm font-medium text-muted-foreground">Name not public</p>
          )}
          {author?.headline ? <p className="break-words text-sm leading-5 text-muted-foreground">{author.headline}</p> : null}
          {relationship ? <p className="type-micro mt-1 text-brand">{relationship}</p> : null}
        </div>
      </figcaption>
    </figure>
  );
}
