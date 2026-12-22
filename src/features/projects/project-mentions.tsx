"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { useFeature } from "@/components/providers/feature-flags-provider";
import { Button } from "@/components/ui/button";
import { PROJECT_PENDING_MENTIONS_KEY } from "@/features/projects/project-flags";
import { respondToProjectMention } from "@/lib/actions/organisation";
import type { PendingProjectMention } from "@/lib/domain/project-mentions";

/**
 * Feature: projects-pending-mentions.
 * One project an organisation named the member on, with the answer buttons.
 * Renders nothing while the switch is off. Callers should also skip
 * listPendingProjectMentions then (isFeatureEnabled(PROJECT_PENDING_MENTIONS_KEY)).
 */
export function ProjectMentionCard({ mention }: { mention: PendingProjectMention }) {
  const enabled = useFeature(PROJECT_PENDING_MENTIONS_KEY);
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [saving, setSaving] = useState<"accept" | "decline" | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function respond(accept: boolean) {
    setError(null);
    setSaving(accept ? "accept" : "decline");
    startTransition(async () => {
      try {
        const result = await respondToProjectMention({ contributorId: mention.id, accept });
        if (!result.ok) {
          setError(result.error ?? "That did not save. Try again.");
          return;
        }
        toast.success(accept ? "Project added to your passport" : "Your name was removed from the project");
        setConfirming(false);
        router.refresh();
      } catch {
        setError("That did not save. Check your connection and try again.");
      } finally {
        setSaving(null);
      }
    });
  }

  if (!enabled) return null;
  const organisation = mention.organisation?.name ?? "An organisation";
  const place = mention.project.city;

  return (
    <section
      className="rounded-lg border border-brand/25 bg-white p-4 sm:p-5"
      aria-label={`Answer needed for ${mention.project.name}`}
    >
      <h3 className="text-[15px] font-semibold leading-6 text-foreground">
        {organisation} named you on{" "}
        <Link href={`/projects/${mention.project.slug}`} className="text-brand underline-offset-4 hover:underline">
          {mention.project.name}
        </Link>
      </h3>
      {mention.roleTitle || place ? (
        <p className="mt-0.5 text-sm text-muted-foreground">
          {[mention.roleTitle ? `Role: ${mention.roleTitle}` : null, place].filter(Boolean).join(" · ")}
        </p>
      ) : null}
      <p className="mt-2 text-sm leading-6 text-text-secondary">
        Accept to show this project on your passport. Decline to remove your name.
      </p>
      {confirming ? (
        <div className="mt-3">
          <p className="text-sm font-medium text-foreground">Remove your name from this project?</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Button
              type="button"
              variant="destructive"
              className="h-11 flex-1 sm:h-9 sm:flex-none"
              disabled={pending}
              onClick={() => respond(false)}
            >
              {saving === "decline" ? "Removing..." : "Remove"}
            </Button>
            <Button
              type="button"
              variant="outline"
              className="h-11 flex-1 sm:h-9 sm:flex-none"
              disabled={pending}
              onClick={() => setConfirming(false)}
            >
              Keep
            </Button>
          </div>
        </div>
      ) : (
        <div className="mt-3 flex flex-wrap gap-2">
          <Button
            type="button"
            className="h-11 flex-1 sm:h-9 sm:flex-none"
            disabled={pending}
            onClick={() => respond(true)}
          >
            {saving === "accept" ? "Saving..." : "Accept"}
          </Button>
          <Button
            type="button"
            variant="outline"
            className="h-11 flex-1 sm:h-9 sm:flex-none"
            disabled={pending}
            onClick={() => {
              setError(null);
              setConfirming(true);
            }}
          >
            Decline
          </Button>
        </div>
      )}
      {error ? (
        <p role="alert" className="mt-2 text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </section>
  );
}

/**
 * Feature: projects-pending-mentions.
 * Every project that waits for the member's answer. Renders nothing when there
 * are none, and nothing while the switch is off.
 */
export function PendingProjectMentions({ mentions }: { mentions: PendingProjectMention[] }) {
  const enabled = useFeature(PROJECT_PENDING_MENTIONS_KEY);
  if (!enabled || !mentions.length) return null;
  return (
    <section aria-labelledby="pending-project-mentions" className="space-y-3">
      <h2 id="pending-project-mentions" className="text-base font-semibold text-foreground">
        Waiting for your answer
      </h2>
      <ul className="space-y-3">
        {mentions.map((mention) => (
          <li key={mention.id}>
            <ProjectMentionCard mention={mention} />
          </li>
        ))}
      </ul>
    </section>
  );
}
