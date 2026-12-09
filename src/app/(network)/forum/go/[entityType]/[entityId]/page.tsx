import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Button } from "@/components/ui/button";
import { InitialsAvatar } from "@/components/identity/visuals";
import { getAuthContext } from "@/lib/data/query";
import { resolveForumTarget } from "@/lib/data/identiti";
import { isForumEntityType } from "@/lib/domain/identiti-routes";
import { hueFromId, initialsFromName } from "@/lib/domain/passport-strength";
import { outboundDiscussionUrl, resolveForumLink } from "@/lib/integrations/vantage-forums";

export default async function ForumGoPage({
  params,
}: Readonly<{
  params: Promise<{ entityType: string; entityId: string }>;
}>) {
  const { entityType, entityId } = await params;
  if (!isForumEntityType(entityType)) notFound();
  const target = await resolveForumTarget(entityType, entityId);
  if (!target) notFound();
  const link = await resolveForumLink(entityType, entityId);
  const existing = outboundDiscussionUrl(link);
  if (existing) redirect(existing);
  const session = await getAuthContext();
  return (
    <div className="mx-auto max-w-xl overflow-hidden rounded-lg border border-border bg-white">
      <div className="flex items-center gap-3 border-b border-border px-3.5 py-3.5 sm:px-5 sm:py-4">
        <InitialsAvatar
          initials={initialsFromName(target.brand.name)}
          hue={hueFromId(target.brand.id)}
          size={40}
          src={target.brand.logoPath}
          className="rounded-md"
        />
        <div className="min-w-0">
          <p className="type-micro text-brand">Vantage Forums</p>
          <p className="truncate text-sm font-semibold text-foreground">{target.brand.name}</p>
        </div>
      </div>
      <div className="p-3.5 sm:p-5">
        <h1 className="type-card text-foreground sm:text-xl">No Vantage thread mapped yet</h1>
        <p className="mt-2 text-sm leading-6 text-text-secondary">
          {target.brand.name} has no linked Vantage thread yet. IDENTITI does not host forum content; once mapped, this
          link goes straight to Vantage. No API key is placed in the URL.
        </p>
        <div className="mt-4 flex flex-wrap gap-2 sm:mt-5">
          <Button asChild className="h-11 sm:h-9">
            <Link
              href={
                session.userId
                  ? `/forum/new/${entityType}/${entityId}`
                  : `/auth/sign-in?next=/forum/go/${entityType}/${entityId}`
              }
            >
              Start a signed discussion
            </Link>
          </Button>
          <Button asChild variant="outline" className="h-11 sm:h-9">
            <Link href={target.returnPath}>Back to {target.brand.name}</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
