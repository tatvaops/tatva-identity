import type { Metadata } from "next";
import { AdminHeader } from "@/features/admin/admin-chrome";
import { FeatureFlagsPanel } from "@/features/admin/feature-flags-panel";
import { loadAdminFeatureState } from "@/lib/admin/feature-flag-data";
import { requireOperatorPage } from "@/lib/admin/access";
import { FEATURE_AREAS } from "@/lib/features/types";

export const metadata: Metadata = { title: "Features" };

export default async function AdminFeaturesPage() {
  await requireOperatorPage("/admin/features");
  const state = await loadAdminFeatureState();
  return (
    <div>
      <AdminHeader
        title="Features"
        body="Switch platform features on or off for every visitor. A feature with no saved switch uses its default: on, unless its row says Default (off). Changes reach live pages within 30 seconds and every change is audited."
      />
      <FeatureFlagsPanel
        installed={state.installed}
        error={state.error}
        areas={Object.entries(FEATURE_AREAS).map(([id, label]) => ({ id, label }))}
        features={state.features}
      />
    </div>
  );
}
