import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { JoinInvite } from "@/features/crew/join-invite";
import type { JoinViewer } from "@/features/crew/join-invite-form";
import { crewInvitesAvailable, getCrewInvitePreview, type CrewInvitePreview } from "@/lib/data/crew";
import { getOrganisationsByIds } from "@/lib/data/network";
import { getAuthContext } from "@/lib/data/query";
import { crewJoinPath, startYearChoices } from "@/lib/domain/crew-invites";
import { hueFromId, initialsFromName } from "@/lib/domain/passport-strength";
import { publicHandleLabel } from "@/lib/domain/public-handle";
import { NOINDEX_ROBOTS } from "@/lib/domain/seo";
import { isNamedProfile } from "@/lib/domain/unnamed-profile";
import { absoluteUrl } from "@/lib/seo/site";
import type { AuthContext } from "@/lib/types/identity";

/**
 * /join/<token>: a team invite from an organisation. Public, never indexed,
 * and sent with no Referer so the token never leaves in a header. Opening it
 * never uses it up. Missing entirely (404) until the "company-crew-invites"
 * switch is on and the migration is applied.
 */

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ token: string }> };

const BASE_METADATA: Metadata = {
  title: "Team invite",
  robots: NOINDEX_ROBOTS,
  referrer: "no-referrer",
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  if (!(await crewInvitesAvailable())) return BASE_METADATA;
  const { token } = await params;
  const preview = await getCrewInvitePreview(token);
  // Only a working link names the organisation in a chat preview.
  const organisation = preview?.status === "ok" ? preview.organisation : null;
  if (!preview || !organisation) return BASE_METADATA;
  const title = `Join ${organisation.name} on IDENTITI`;
  const description = preview.roleTitle
    ? `${organisation.name} invites you to join its team as ${preview.roleTitle}.`
    : `${organisation.name} invites you to join its team.`;
  const image = absoluteUrl(`/companies/${organisation.slug}/opengraph-image`);
  return {
    ...BASE_METADATA,
    title: `Join ${organisation.name}`,
    description,
    openGraph: {
      type: "website",
      title,
      description,
      siteName: "IDENTITI",
      images: [{ url: image, width: 1200, height: 630, alt: organisation.name }],
    },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}

/** Plain data about the signed-in person for the join form. */
async function joinViewer(session: AuthContext, organisationId: string): Promise<JoinViewer | null> {
  if (!session.userId) return null;
  const profile = session.profile;
  const name = profile?.fullName?.trim() ?? "";
  const named = isNamedProfile(name);
  let currentWorkplace: string | null = null;
  const currentId = profile?.currentOrganisationId ?? null;
  if (currentId && currentId !== organisationId) {
    const [current] = await getOrganisationsByIds([currentId]);
    currentWorkplace = current?.name ?? null;
  }
  return {
    id: session.userId,
    name: named ? name : "",
    named,
    handleLabel: publicHandleLabel(profile?.handle),
    avatarPath: profile?.avatarPath ?? null,
    hue: hueFromId(session.userId),
    initials: named ? initialsFromName(name) : "?",
    currentWorkplace,
  };
}

function canJoin(preview: CrewInvitePreview | null): preview is CrewInvitePreview & { organisation: NonNullable<CrewInvitePreview["organisation"]> } {
  return Boolean(
    preview?.status === "ok" &&
      preview.organisation &&
      (preview.viewerState === "can_join" || preview.viewerState === "pending"),
  );
}

export default async function JoinPage({ params }: Props) {
  if (!(await crewInvitesAvailable())) notFound();
  const { token } = await params;
  const [preview, session] = await Promise.all([getCrewInvitePreview(token), getAuthContext()]);
  const viewer = canJoin(preview) ? await joinViewer(session, preview.organisation.id) : null;
  return (
    <JoinInvite
      preview={preview}
      path={crewJoinPath(encodeURIComponent(token))}
      token={token}
      viewer={viewer}
      years={startYearChoices()}
    />
  );
}
