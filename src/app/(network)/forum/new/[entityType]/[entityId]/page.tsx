import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Button } from "@/components/ui/button";
import { getAuthContext } from "@/lib/data/query";
import { resolveForumTarget } from "@/lib/data/identiti";
import { appOrigin, isForumEntityType } from "@/lib/domain/identiti-routes";
import { startDiscussionRedirect } from "@/lib/integrations/vantage-forums";

export default async function ForumNewPage({
  params,
}: {
  params: Promise<{ entityType: string; entityId: string }>;
}) {
  const { entityType, entityId } = await params;
  if (!isForumEntityType(entityType)) notFound();
  const session = await getAuthContext();
  if (!session.userId) redirect(`/auth/sign-in?next=/forum/new/${entityType}/${entityId}`);
  const target = await resolveForumTarget(entityType, entityId);
  if (!target) notFound();
  const started = await startDiscussionRedirect({
    userId: session.userId,
    entityType,
    entityId,
    brandId: target.brandId,
    productId: target.productId,
    returnUrl: `${appOrigin()}${target.returnPath}`,
  });
  if ("url" in started) redirect(started.url);
  const missingKey = /signing key is not configured/i.test(started.error);
  return (
    <div className="mx-auto max-w-xl rounded-lg border border-border bg-white p-4 sm:p-5">
      <p className="type-micro text-brand">Vantage Forums</p>
      <h1 className="type-card mt-2 text-foreground sm:text-xl">Cannot start this discussion yet</h1>
      <p className="mt-2 text-sm leading-6 text-text-secondary">
        {started.error} IDENTITI does not host the forum and will not invent a live Vantage thread.
      </p>
      {missingKey ? (
        <p className="mt-3 text-sm leading-6 text-text-secondary">
          Set <code className="rounded bg-surface-muted px-1">IDENTITI_FORUM_PRIVATE_KEY</code> in the Vercel project
          environment (Production), give Vantage the same value as their public HMAC, then redeploy. Status is shown in
          Admin → Settings. This never auto-publishes a post.
        </p>
      ) : (
        <p className="mt-3 text-sm leading-6 text-text-secondary">
          Set the forum signing key, then try again. This never auto-publishes a post.
        </p>
      )}
      <div className="mt-4 flex flex-wrap gap-2.5 sm:mt-5 sm:gap-3">
        <Button variant="outline" asChild>
          <Link href={target.returnPath}>Back to profile</Link>
        </Button>
        <Button variant="outline" asChild>
          <Link href="/admin/settings">Open forum settings</Link>
        </Button>
      </div>
    </div>
  );
}
