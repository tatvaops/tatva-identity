import { GateMessage, GateOffMessage, GatePrimaryLink } from "@/features/verify-gate/gate-chrome";
import { isFeatureEnabled } from "@/lib/features/flags";
import { SURFACE_FLAGS } from "@/lib/features/surfaces";

/**
 * Unknown, hidden, blocked and unpublished handles all land here: same words, no data. While the
 * gate check is switched off nothing was looked up, so the page says that instead.
 */
export default async function VerifyGateNotFound() {
  if (!(await isFeatureEnabled(SURFACE_FLAGS.gateCheck))) return <GateOffMessage />;
  return (
    <GateMessage
      title="No public passport found"
      body="There is no public IDENTITI passport for this code or handle. Check the spelling, or scan the QR code again."
    >
      <div className="pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <GatePrimaryLink href="/verify">Scan again</GatePrimaryLink>
      </div>
    </GateMessage>
  );
}
