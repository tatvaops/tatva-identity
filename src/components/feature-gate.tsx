import type { ReactNode } from "react";
import { isFeatureEnabled } from "@/lib/features/flags";

/** Server-side gate: renders children only while the feature is on (see /admin/features). */
export async function Feature({ flag, children, fallback = null }: { flag: string; children: ReactNode; fallback?: ReactNode }) {
  return (await isFeatureEnabled(flag)) ? <>{children}</> : <>{fallback}</>;
}
