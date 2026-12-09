import Link from "next/link";
import { BadgeCheck, Camera, HardHat, MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/states/empty-state";
import { InitialsAvatar } from "@/components/identity/visuals";
import { hueFromId, initialsFromName } from "@/lib/domain/passport-strength";
import { IdentitiNetworkBar } from "@/features/identiti/identiti-network-bar";
import { DirectoryList, DirectoryListItem, DirectoryMeta } from "@/components/cards/directory-list";
import {
  ActionRow,
  EvidenceChips,
  EvidenceStrip,
  FactList,
  IdentitiSection,
  IdentityHeader,
  MediaCardImage,
  MetaLine,
  ReadableText,
  visibleAbout,
} from "@/features/identiti/identiti-chrome";
import { RecommendForm } from "@/features/profile/recommend-form";
import { ProfileShareButton } from "@/features/profile/profile-share";
import { availabilityLabel } from "@/lib/domain/availability";
import { showAvailability, viewerFromNetwork } from "@/lib/domain/visibility";
import type { Experience, Post, ProfileService, ProfileSkill, PublicProfile, RecommendationRow } from "@/lib/types/identity";
import { SKILL_LEVEL_LABEL } from "@/lib/domain/verification";

type PortfolioItem = {
  id: string;
  kind: string;
  image_url: string;
  caption: string | null;
  work_category: string | null;
  location: string | null;
  product_used: string | null;
  supervisor_verified: boolean;
  brand_verified: boolean;
  project?: { slug: string; name: string } | null;
};

type SupervisorReview = {
  id: string;
  reviewer_name: string;
  reviewer_designation: string | null;
  company_name: string | null;
  quality_rating: number | null;
  body: string | null;
  verified_relationship: boolean;
};

type SkillFact = {
  id: string;
  skill_name: string;
  proficiency: string | null;
  years_experience: number | null;
  verified_projects: number;
  tools_owned: string[];
};

function formatPostDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

export function GigWorkerView({
  profile,
  portfolio,
  reviews,
  facts,
  experiences,
  posts = [],
  skills = [],
  services = [],
  recommendations = [],
  connectionState = "connect",
  following = false,
  signedIn = false,
  isOwner = false,
  isRecruiter = false,
  saved = false,
  blocked = false,
  muted = false,
}: {
  profile: PublicProfile;
  portfolio: PortfolioItem[];
  reviews: SupervisorReview[];
  facts: SkillFact[];
  experiences: Experience[];
  posts?: Post[];
  skills?: ProfileSkill[];
  services?: ProfileService[];
  recommendations?: RecommendationRow[];
  connectionState?: "connect" | "pending" | "incoming" | "connected";
  following?: boolean;
  signedIn?: boolean;
  isOwner?: boolean;
  isRecruiter?: boolean;
  saved?: boolean;
  blocked?: boolean;
  muted?: boolean;
}) {
  const viewer = viewerFromNetwork({ isOwner, connectionState, isRecruiter });
  const availability = showAvailability(profile, viewer) ? availabilityLabel(profile.availabilityStatus) : null;
  const rated = reviews.filter((item) => item.quality_rating != null);
  const rating = rated.reduce((sum, item) => sum + (item.quality_rating ?? 0), 0) / Math.max(1, rated.length);
  const hasRating = rated.length > 0;
  const [featuredReview, ...otherReviews] = reviews;
  const cover = profile.coverPath || portfolio[0]?.image_url;
  const about = visibleAbout(profile.about);
  const trade = profile.preferredRoles[0] ?? profile.classification ?? null;
  const verifiedPhotos = portfolio.filter((item) => item.supervisor_verified || item.brand_verified).length;

  return (
    <div className="content-wrap space-y-4 pb-10 sm:space-y-5 sm:pb-12">
      <IdentityHeader
        cover={cover}
        demoId={profile.id}
        eyebrow="Gig worker"
        title={profile.fullName}
        avatar={
          <InitialsAvatar
            initials={initialsFromName(profile.fullName)}
            hue={hueFromId(profile.id)}
            size={88}
            src={profile.avatarPath}
            className="ring-4 ring-white shadow-sm"
          />
        }
        headline={profile.headline}
        meta={
          <MetaLine
            items={[
              { key: "trade", icon: <HardHat />, content: trade },
              { key: "city", icon: <MapPin />, content: profile.city },
            ]}
          />
        }
        evidence={
          <EvidenceChips
            emptyLabel="Trade and identity not verified yet"
            items={[
              { key: "trade", label: "Verified trade", show: profile.tradeVerified },
              { key: "identity", label: "Verified identity", show: profile.identityVerified },
            ]}
            extra={availability ? <Badge variant="success" className="px-2 py-1 text-xs">{availability}</Badge> : null}
          />
        }
        actions={
          <ActionRow>
            <IdentitiNetworkBar
              profile={profile}
              connectionState={connectionState}
              following={following}
              signedIn={signedIn}
              isOwner={isOwner}
              saved={saved}
              blocked={blocked}
              muted={muted}
            />
            {isOwner ? (
              <Button asChild className="col-span-2 sm:col-span-1">
                <Link href="/passport">Edit passport</Link>
              </Button>
            ) : null}
            <Button asChild variant="outline">
              <Link href={`/passport/${profile.handle}`}>Skill passport</Link>
            </Button>
            <ProfileShareButton handle={profile.handle} occupationMode={profile.occupationMode} />
          </ActionRow>
        }
        footer={
          <EvidenceStrip
            label="Work evidence"
            items={[
              { label: "Trade", value: trade },
              { label: "Work photos", value: portfolio.length ? String(portfolio.length) : null },
              {
                label: "Verified photos",
                value: verifiedPhotos ? String(verifiedPhotos) : null,
                hint: "Supervisor or brand checked",
              },
              hasRating
                ? {
                    label: "Supervisor rating",
                    value: `${rating.toFixed(1)}/5`,
                    hint: `Average of ${rated.length} rated ${rated.length === 1 ? "review" : "reviews"}`,
                  }
                : { label: "Supervisor reviews", value: reviews.length ? String(reviews.length) : null },
            ]}
          />
        }
      />

      <div className="grid gap-4 sm:gap-5 lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start">
        <div className="min-w-0 space-y-4 sm:space-y-5">
          <IdentitiSection
            boxed
            eyebrow="Portfolio"
            title="Completed work"
            description="Supervisor- and brand-verified photos are labelled. Every other photo is claimed by the worker."
          >
            {portfolio.length === 0 ? (
              <EmptyState
                title="No public work photos yet"
                body={
                  isOwner
                    ? "Add finished-work photos from your passport. They stay claimed until a supervisor or brand verifies them."
                    : "Empty until real work photos are added. Verified and claimed photos are labelled separately."
                }
                action={
                  isOwner ? (
                    <Link href="/passport?section=evidence" className="text-sm font-medium text-brand hover:underline">
                      Upload work photos
                    </Link>
                  ) : undefined
                }
              />
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {portfolio.map((item) => {
                  const verified = item.supervisor_verified || item.brand_verified;
                  const title = item.caption ?? item.work_category;
                  return (
                    <figure key={item.id} className="flex min-w-0 flex-col overflow-hidden rounded-lg border border-border bg-white">
                      <MediaCardImage
                        src={item.image_url}
                        alt={[title ?? "Work photo", item.location].filter(Boolean).join(", ")}
                        ratio="aspect-[4/3]"
                      >
                        <span className="absolute left-2.5 top-2.5">
                          {verified ? (
                            <Badge variant="verify" className="bg-white px-2 py-1 shadow-sm">
                              <BadgeCheck className="size-3.5" aria-hidden />
                              {item.supervisor_verified ? "Supervisor verified" : "Brand verified"}
                            </Badge>
                          ) : (
                            <Badge variant="muted" className="bg-white/95 px-2 py-1 shadow-sm">
                              <Camera className="size-3.5" aria-hidden />
                              Claimed work photo
                            </Badge>
                          )}
                        </span>
                      </MediaCardImage>
                      <figcaption className="flex flex-1 flex-col p-3.5 text-sm">
                        {title ? <p className="type-card break-words">{title}</p> : null}
                        {item.location || item.product_used ? (
                          <p className="mt-0.5 text-muted-foreground">{[item.location, item.product_used].filter(Boolean).join(" · ")}</p>
                        ) : null}
                        {item.project ? (
                          <Link
                            href={`/projects/${item.project.slug}`}
                            className="mt-2 inline-flex min-h-6 items-center text-xs font-medium text-brand hover:underline"
                          >
                            On project: {item.project.name}
                          </Link>
                        ) : null}
                      </figcaption>
                    </figure>
                  );
                })}
              </div>
            )}
          </IdentitiSection>

          {about ? (
            <IdentitiSection boxed eyebrow="About" title={`About ${profile.fullName.split(" ")[0] ?? profile.fullName}`}>
              <ReadableText>{about}</ReadableText>
            </IdentitiSection>
          ) : null}

          {facts.length > 0 ? (
            <IdentitiSection boxed eyebrow="Skill passport" title="What they can do on site">
              <DirectoryList>
                {facts.map((fact) => (
                  <DirectoryListItem key={fact.id}>
                    <div className="flex min-h-[4.25rem] min-w-0 items-start gap-3 px-3.5 py-3 sm:px-4 sm:py-3.5">
                      <div className="min-w-0 flex-1">
                        <p className="type-card break-words">{fact.skill_name}</p>
                        {fact.verified_projects ? (
                          <p className="mt-0.5 text-sm font-medium text-verify">
                            {fact.verified_projects} verified {fact.verified_projects === 1 ? "project" : "projects"}
                          </p>
                        ) : fact.proficiency ? (
                          <p className="mt-0.5 text-sm text-text-secondary">{fact.proficiency}</p>
                        ) : null}
                        {fact.tools_owned.length > 0 ? (
                          <DirectoryMeta items={[`Tools: ${fact.tools_owned.join(", ")}`]} />
                        ) : null}
                      </div>
                      {fact.years_experience != null ? (
                        <span className="shrink-0 text-xs font-medium tabular-nums text-muted-foreground">
                          {fact.years_experience} yrs
                        </span>
                      ) : null}
                    </div>
                  </DirectoryListItem>
                ))}
              </DirectoryList>
            </IdentitiSection>
          ) : null}

          {featuredReview ? (
            <IdentitiSection boxed eyebrow="On-site feedback" title="Supervisor reviews">
              <figure className="rounded-lg border border-border p-4 sm:p-4">
                {featuredReview.body ? (
                  <blockquote className="text-[15px] leading-7 text-text-secondary sm:text-base">“{featuredReview.body}”</blockquote>
                ) : null}
                <figcaption className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1.5">
                  <span className="type-card">{featuredReview.reviewer_name}</span>
                  {featuredReview.reviewer_designation || featuredReview.company_name ? (
                    <span className="text-sm text-muted-foreground">
                      {[featuredReview.reviewer_designation, featuredReview.company_name].filter(Boolean).join(" · ")}
                    </span>
                  ) : null}
                  {featuredReview.quality_rating != null ? (
                    <Badge variant="outline">Quality {featuredReview.quality_rating}/5</Badge>
                  ) : null}
                  {featuredReview.verified_relationship ? <Badge variant="verify">Verified relationship</Badge> : null}
                </figcaption>
              </figure>
              {otherReviews.length > 0 ? (
                <DirectoryList className="mt-3">
                  {otherReviews.map((review) => (
                    <DirectoryListItem key={review.id}>
                      <figure className="flex min-w-0 flex-col gap-2 px-3.5 py-3 sm:px-4 sm:py-3.5">
                        {review.body ? (
                          <blockquote className="line-clamp-3 text-sm leading-6 text-text-secondary">
                            “{review.body}”
                          </blockquote>
                        ) : null}
                        <figcaption className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-foreground">{review.reviewer_name}</span>
                          {review.quality_rating != null ? (
                            <Badge variant="outline">Quality {review.quality_rating}/5</Badge>
                          ) : null}
                          {review.verified_relationship ? <Badge variant="verify">Verified relationship</Badge> : null}
                        </figcaption>
                      </figure>
                    </DirectoryListItem>
                  ))}
                </DirectoryList>
              ) : null}
            </IdentitiSection>
          ) : null}

          {experiences.length > 0 ? (
            <IdentitiSection boxed eyebrow="Career" title="Employment">
              <ol className="relative ml-1.5 space-y-4 border-l border-border pl-5 sm:space-y-5 sm:pl-6">
                {experiences.map((item) => (
                  <li key={item.id} className="relative min-w-0">
                    <span
                      className={
                        item.source === "organisation_verified"
                          ? "absolute -left-[30px] top-1.5 size-2.5 rounded-full bg-verify ring-4 ring-white"
                          : "absolute -left-[30px] top-1.5 size-2.5 rounded-full border-2 border-border-strong bg-white ring-4 ring-white"
                      }
                      aria-hidden
                    />
                    <p className="type-card break-words">{item.title}</p>
                    <p className="text-sm text-text-secondary">{item.organisationNameText}</p>
                    <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                      <span>{[item.startDate, item.endDate ?? "Present"].filter(Boolean).join(" – ")}</span>
                      {item.source === "organisation_verified" ? (
                        <Badge variant="verify">Employer confirmed</Badge>
                      ) : (
                        <Badge variant="muted">Self declared</Badge>
                      )}
                    </p>
                  </li>
                ))}
              </ol>
            </IdentitiSection>
          ) : null}

          {skills.length > 0 ? (
            <IdentitiSection boxed eyebrow="Expertise" title="Listed skills" description="Each skill shows how it was evidenced.">
              <ul className="flex flex-wrap gap-2">
                {skills.map((skill) => (
                  <li key={skill.id} className="rounded-md border border-border bg-white px-3 py-2">
                    <p className="text-sm font-medium text-foreground">{skill.skillName}</p>
                    <p className="text-[11px] text-muted-foreground">{SKILL_LEVEL_LABEL[skill.verificationLevel]}</p>
                  </li>
                ))}
              </ul>
            </IdentitiSection>
          ) : null}

          {services.length > 0 ? (
            <IdentitiSection boxed eyebrow="What they offer" title="Services">
              <DirectoryList>
                {services.map((service) => (
                  <DirectoryListItem key={service.id}>
                    <div className="flex min-h-[4.25rem] min-w-0 flex-col justify-center gap-0.5 px-3.5 py-3 sm:px-4 sm:py-3.5">
                      <p className="type-card break-words">{service.name}</p>
                      {service.description ? (
                        <p className="line-clamp-2 text-sm text-text-secondary">{service.description}</p>
                      ) : null}
                    </div>
                  </DirectoryListItem>
                ))}
              </DirectoryList>
            </IdentitiSection>
          ) : null}

          {recommendations.length > 0 || (signedIn && !isOwner) ? (
            <IdentitiSection id="recommendations" boxed eyebrow="Peers" title="Peer endorsements">
              <div className="space-y-3">
                {recommendations.map((item) => (
                  <figure key={item.id} className="rounded-lg border-l-2 border-l-brand bg-surface-muted px-4 py-4 sm:px-5">
                    <blockquote className="text-[15px] leading-7 text-text-secondary">“{item.body}”</blockquote>
                    <figcaption className="type-micro mt-3 text-brand">{item.relationship ?? "Peer"}</figcaption>
                  </figure>
                ))}
                {recommendations.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No endorsements yet. If you have worked with this person, you can write the first one.</p>
                ) : null}
                {signedIn && !isOwner ? <RecommendForm toProfileId={profile.id} /> : null}
              </div>
            </IdentitiSection>
          ) : null}

          <IdentitiSection boxed eyebrow="Activity" title="Recent posts">
            {posts.length === 0 ? (
              <EmptyState title="No public posts yet" body="Feed updates from this person appear here once published." />
            ) : (
              <ul className="divide-y divide-border">
                {posts.slice(0, 6).map((post) => {
                  const date = formatPostDate(post.createdAt);
                  return (
                    <li key={post.id} className="py-4 first:pt-0 last:pb-0">
                      <p className="whitespace-pre-line break-words text-sm leading-6 text-text-secondary">{post.body}</p>
                      {date ? (
                        <time dateTime={post.createdAt} className="type-meta mt-2 block">
                          {date}
                        </time>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
          </IdentitiSection>
        </div>

        <aside className="min-w-0 space-y-4 sm:space-y-5 lg:sticky lg:top-20">
          {trade || profile.city || availability || profile.languages.length > 0 ? (
            <section className="rounded-lg border border-border bg-white p-4 sm:p-4" aria-labelledby="gig-glance">
              <h2 id="gig-glance" className="type-micro">At a glance</h2>
              <div className="mt-3">
                <FactList
                  rows={[
                    { label: "Trade", value: trade },
                    { label: "Based in", value: profile.city },
                    { label: "Availability", value: availability },
                    { label: "Languages", value: profile.languages.length > 0 ? profile.languages.join(", ") : null },
                  ]}
                />
              </div>
            </section>
          ) : null}
          <section className="rounded-lg border border-border bg-white p-4 sm:p-4" aria-labelledby="gig-proof-guide">
            <h2 id="gig-proof-guide" className="type-card">How to read this passport</h2>
            <ul className="mt-3 space-y-2.5 text-sm leading-6 text-text-secondary">
              <li className="flex gap-2">
                <BadgeCheck className="mt-1 size-4 shrink-0 text-verify" aria-hidden />
                <span>
                  <strong className="font-medium text-foreground">Verified</strong> photos were checked by a site supervisor or the product brand.
                </span>
              </li>
              <li className="flex gap-2">
                <Camera className="mt-1 size-4 shrink-0 text-muted-foreground" aria-hidden />
                <span>
                  <strong className="font-medium text-foreground">Claimed</strong> photos are added by the worker and not yet checked.
                </span>
              </li>
            </ul>
            <Link
              href={`/passport/${profile.handle}`}
              className="mt-3 inline-flex min-h-11 items-center text-sm font-medium text-brand hover:underline sm:min-h-0"
            >
              Open skill passport
            </Link>
          </section>
        </aside>
      </div>
    </div>
  );
}
