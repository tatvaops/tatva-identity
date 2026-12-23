"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Check, Copy } from "lucide-react";
import { CoverBand, InitialsAvatar } from "@/components/identity/visuals";
import { Button } from "@/components/ui/button";
import { hueFromId, initialsFromName } from "@/lib/domain/passport-strength";
import { handleIsGenerated, personPublicHref } from "@/lib/domain/onboarding";
import type { PublicProfile } from "@/lib/types/identity";
import { cn } from "@/lib/utils";
import { copyText, usePublicHost } from "@/features/settings/public-host";

type HeaderProfile = Pick<
  PublicProfile,
  "id" | "fullName" | "handle" | "headline" | "avatarPath" | "coverPath" | "occupationMode"
>;

/**
 * Feature settings-identity-header: who these settings belong to, with the
 * person's real cover and photo (monogram and plain cover band when absent)
 * and the public link they control.
 */
export function SettingsIdentityHeader({ profile }: Readonly<{ profile: HeaderProfile }>) {
  const host = usePublicHost();
  const [copied, setCopied] = useState<"idle" | "copied" | "failed">("idle");
  const generated = handleIsGenerated(profile.handle);
  const path = personPublicHref(profile.handle, profile.occupationMode);

  useEffect(() => {
    if (copied === "idle") return;
    const timer = window.setTimeout(() => setCopied("idle"), 2400);
    return () => window.clearTimeout(timer);
  }, [copied]);

  return (
    <section
      aria-labelledby="settings-identity-name"
      className="overflow-hidden rounded-lg border border-border bg-white shadow-[var(--shadow-xs)]"
    >
      <CoverBand tone="office" src={profile.coverPath} className="h-20 sm:h-24" />
      <div className="relative px-3.5 pb-4 sm:px-5 sm:pb-5">
        <div className="-mt-8 flex flex-wrap items-end justify-between gap-3 sm:-mt-9">
          <InitialsAvatar
            initials={initialsFromName(profile.fullName)}
            hue={hueFromId(profile.id)}
            size={72}
            src={profile.avatarPath}
            className="ring-4 shadow-sm"
          />
          {/* Phones: two actions share a full-width row under the photo, and a lone "Open passport" sits beside the
              photo, just below the cover. From sm they sit beside it, below the cover. */}
          <div className={cn("flex flex-wrap gap-2 sm:w-auto sm:pt-10", generated ? "pt-8" : "w-full")}>
            {generated ? null : (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-11 flex-1 px-3.5 sm:h-8 sm:flex-none"
                onClick={async () => {
                  const ok = await copyText(`${window.location.origin}${path}`);
                  setCopied(ok ? "copied" : "failed");
                }}
              >
                {copied === "copied" ? <Check aria-hidden /> : <Copy aria-hidden />}
                {copied === "copied" ? "Link copied" : "Copy link"}
              </Button>
            )}
            <Button asChild variant="outline" size="sm" className={cn("h-11 px-3.5 sm:h-8 sm:flex-none", !generated && "flex-1")}>
              <Link href={generated ? "/passport" : path}>
                {generated ? "Open passport" : "View public passport"}
                <ArrowUpRight aria-hidden />
              </Link>
            </Button>
          </div>
        </div>
        <div className="mt-3 min-w-0">
          <p id="settings-identity-name" className="type-card truncate text-[1.05rem] text-foreground">
            {profile.fullName}
          </p>
          {profile.headline ? (
            <p className="mt-0.5 line-clamp-2 text-sm leading-6 text-text-secondary">{profile.headline}</p>
          ) : null}
          <div className="mt-2.5 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-sm">
            {generated ? (
              <a
                href="#profile"
                className="inline-flex min-h-11 items-center font-medium text-brand underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none sm:min-h-0"
              >
                Choose a public handle to get a shareable link
              </a>
            ) : (
              <>
                <span className="font-medium text-foreground">@{profile.handle}</span>
                <span aria-hidden className="text-border-strong">
                  /
                </span>
                <span className="min-w-0 break-all text-muted-foreground">
                  {host}
                  {path}
                </span>
              </>
            )}
          </div>
        </div>
        <p className="sr-only" role="status" aria-live="polite">
          {copied === "copied" ? "Public link copied" : copied === "failed" ? "Could not copy the link" : ""}
        </p>
        {copied === "failed" ? (
          <p className="mt-2 text-sm text-destructive">Copy was blocked by the browser. Select the link above instead.</p>
        ) : null}
      </div>
    </section>
  );
}
