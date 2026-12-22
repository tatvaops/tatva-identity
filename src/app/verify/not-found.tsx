import { GateOffMessage } from "@/features/verify-gate/gate-chrome";

/**
 * The scan screen answers 404 only while the gate check is switched off. Without this file the
 * site-wide 404 would draw its own header, footer and <main> inside the gate layout.
 */
export default function VerifyGateOff() {
  return <GateOffMessage />;
}
