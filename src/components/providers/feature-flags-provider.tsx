"use client";

import { createContext, useContext, type ReactNode } from "react";
import { featureEnabled } from "@/lib/features/resolve";
import type { FeatureFlagMap } from "@/lib/features/types";

const FeatureFlagsContext = createContext<FeatureFlagMap>({});

export function FeatureFlagsProvider({ value, children }: { value: FeatureFlagMap; children: ReactNode }) {
  return <FeatureFlagsContext.Provider value={value}>{children}</FeatureFlagsContext.Provider>;
}

/** True unless an operator switched this feature off in /admin/features. */
export function useFeature(key: string): boolean {
  return featureEnabled(useContext(FeatureFlagsContext), key);
}

/** Client-side gate: renders children only while the feature is on. */
export function ClientFeature({ flag, children, fallback = null }: { flag: string; children: ReactNode; fallback?: ReactNode }) {
  return useFeature(flag) ? <>{children}</> : <>{fallback}</>;
}
