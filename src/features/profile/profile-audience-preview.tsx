"use client";

import Link from "next/link";
import { ArrowUpRight, Eye, EyeOff, LockKeyhole, MapPin } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CoverBand, InitialsAvatar } from "@/components/identity/visuals";
import { useFeature } from "@/components/providers/feature-flags-provider";
import { PREVIEW_AUDIENCES, audienceRows, profileForAudience, type PreviewAudience } from "@/lib/domain/profile-audience";
import { availabilityLabel, isOpenToWork } from "@/lib/domain/availability";
import { hueFromId, initialsFromName } from "@/lib/domain/passport-strength";
import { cn } from "@/lib/utils";
import type { PublicProfile } from "@/lib/types/identity";

function PreviewCard({ profile, audience }: { profile: PublicProfile; audience: PreviewAudience }) {
  const seen = profileForAudience(profile, audience);
  const rows = Object.fromEntries(audienceRows(profile, audience).map((row) => [row.id, row]));
  const place = [seen.locality, seen.city, seen.state].filter(Boolean).join(", ");
  const availability = rows.availability.visible && isOpenToWork(seen.availabilityStatus) ? availabilityLabel(seen.availabilityStatus) : null;
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-white shadow-[var(--shadow-xs)]" aria-hidden>
      <CoverBand tone="office" src={profile.coverPath} className="h-16" />
      <div className="px-3.5 pb-3.5">
        <InitialsAvatar
          initials={initialsFromName(profile.fullName)}
          hue={hueFromId(profile.id)}
          size={52}
          src={profile.avatarPath}
          className="-mt-6 ring-4 ring-white"
        />
        <p className="type-card mt-1.5 truncate">{profile.fullName}</p>
        {profile.headline ? <p className="line-clamp-2 text-xs leading-5 text-text-secondary">{profile.headline}</p> : null}
        <p className="type-meta mt-1.5 flex items-center gap-1">
          <MapPin className="size-3 shrink-0" aria-hidden />
          {rows.location.visible ? place || "No location added" : <span className="italic">Location hidden</span>}
        </p>
        {availability ? (
          <span className="mt-2 inline-flex rounded-full bg-secondary px-2 py-0.5 text-[11px] font-medium text-brand">{availability}</span>
        ) : null}
        <div className="mt-2.5 border-t border-border pt-2.5">
          {rows.about.visible ? (
            seen.about ? (
              <p className="line-clamp-3 text-xs leading-5 text-text-secondary">{seen.about}</p>
            ) : (
              <p className="text-xs text-muted-foreground">No summary written yet.</p>
            )
          ) : (
            <p className="text-xs italic text-muted-foreground">About is hidden from this audience.</p>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * Feature: profile-audience-preview. Owner-only.
 * "View as" Public / Connections / Recruiters, using the same privacy rules the profile
 * route applies, with a live preview card (real avatar and cover) and a shown/hidden list.
 */
export function ProfileAudiencePreview({
  profile,
  isOwner,
  className,
}: {
  /** The owner's unfiltered profile, as the profile route passes it to the owner. */
  profile: PublicProfile;
  isOwner: boolean;
  className?: string;
}) {
  const enabled = useFeature("profile-audience-preview");
  if (!enabled || !isOwner) return null;

  return (
    <section
      aria-labelledby="profile-audience-title"
      className={cn("rounded-2xl border border-border bg-white/95 p-3.5 shadow-[var(--shadow-xs)] sm:p-4", className)}
    >
      <p className="type-micro flex items-center gap-1.5">
        <LockKeyhole className="size-3" aria-hidden />
        Only you see this
      </p>
      <h2 id="profile-audience-title" className="type-section mt-1">
        View your profile as
      </h2>
      <p className="mt-1 max-w-2xl text-sm leading-6 text-muted-foreground">
        The same privacy rules the live page uses. Switch audience to check what each group sees.
      </p>

      <Tabs defaultValue="public" className="mt-3">
        <TabsList aria-label="Audience">
          {PREVIEW_AUDIENCES.map((audience) => (
            <TabsTrigger key={audience.id} value={audience.id}>
              {audience.label}
            </TabsTrigger>
          ))}
        </TabsList>
        {PREVIEW_AUDIENCES.map((audience) => {
          const rows = audienceRows(profile, audience.id);
          const hidden = rows.filter((row) => !row.visible).length;
          return (
            <TabsContent key={audience.id} value={audience.id} className="focus-visible:outline-none">
              <p className="type-meta mb-3">
                {audience.hint}{" "}
                <span className="font-semibold text-foreground">
                  {hidden === 0 ? "Everything below is shown." : `${hidden} of ${rows.length} hidden.`}
                </span>
              </p>
              <div className="grid gap-4 md:grid-cols-[220px_minmax(0,1fr)]">
                <PreviewCard profile={profile} audience={audience.id} />
                <ul className="divide-y divide-border rounded-xl border border-border">
                  {rows.map((row) => (
                    <li key={row.id} className="flex min-h-11 items-center gap-3 px-3 py-2">
                      {row.visible ? (
                        <Eye className="size-4 shrink-0 text-verify" aria-hidden />
                      ) : (
                        <EyeOff className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-foreground">{row.label}</p>
                        <p className="type-meta truncate">Shared with: {row.setting}</p>
                      </div>
                      <span
                        className={cn(
                          "shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold",
                          row.visible ? "bg-[#ecf8f3] text-verify" : "bg-surface-muted text-muted-foreground",
                        )}
                      >
                        {row.visible ? "Shown" : "Hidden"}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </TabsContent>
          );
        })}
      </Tabs>

      <Link
        href="/settings#privacy"
        className="mt-3 inline-flex min-h-11 items-center gap-1 rounded-md text-sm font-medium text-brand hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-8"
      >
        Change who sees what
        <ArrowUpRight className="size-4" aria-hidden />
      </Link>
    </section>
  );
}
