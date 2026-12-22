import type { Metadata } from "next";
import { GrowthView } from "@/features/admin/growth-view";
import { loadGrowthDashboard } from "@/lib/admin/growth-data";
import { requireOperatorPage } from "@/lib/admin/access";

export const metadata: Metadata = { title: "Growth" };
export const dynamic = "force-dynamic";

export default async function AdminGrowthPage() {
  await requireOperatorPage("/admin/growth");
  const dashboard = await loadGrowthDashboard();
  return <GrowthView dashboard={dashboard} />;
}
