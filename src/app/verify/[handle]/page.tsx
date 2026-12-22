import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { GateMessage, GatePrimaryLink, GateSecondaryLink } from "@/features/verify-gate/gate-chrome";
import { GateResult } from "@/features/verify-gate/gate-result";
import { NOINDEX_ROBOTS } from "@/lib/domain/seo";
import { loadGateSubject } from "@/lib/verify-gate/load";
import { gateResultPath, isGateHandle } from "@/lib/verify-gate/scan";
import { isFeatureEnabled } from "@/lib/features/flags";
import { SURFACE_FLAGS } from "@/lib/features/surfaces";

type PageProps = { params: Promise<{ handle: string }> };

/**
 * Rendered per request and read anonymously (see load.ts): the card is the
 * same for every viewer, expiry is computed at request time and nothing is
 * cached. The title stays generic so no name lands in history.
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Gate check result",
  robots: NOINDEX_ROBOTS,
};

export default async function VerifyGateResultPage({ params }: PageProps) {
  if (!(await isFeatureEnabled(SURFACE_FLAGS.gateCheck))) notFound();
  const { handle } = await params;
  const loaded = await loadGateSubject(handle);
  if (loaded.status === "missing") notFound();
  if (loaded.status === "moved") redirect(gateResultPath(loaded.handle));
  if (loaded.status === "unavailable") {
    return (
      <GateMessage
        title="Check not available"
        body="The passport could not be checked right now. Nothing is shown rather than an incomplete result. Try again in a moment."
      >
        {/* Retry the same passport with a full reload; rescanning is the fallback. */}
        <div className="space-y-3 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          {isGateHandle(handle) ? (
            <GatePrimaryLink href={gateResultPath(handle)} icon={false}>
              Try again
            </GatePrimaryLink>
          ) : null}
          <GateSecondaryLink href="/verify">Scan another passport</GateSecondaryLink>
        </div>
      </GateMessage>
    );
  }
  return <GateResult subject={loaded.subject} />;
}
