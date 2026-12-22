/**
 * Tatva Ecosystem apps for the 9-dot launcher, in the same order as Vantage
 * and Drawn2. IDENTITI is the current app: it is marked "You're here" and is
 * not a link. Ops follows this deployment's TatvaOps stack.
 */

import { TATVA_DEV_APP_ORIGIN, TATVA_PROD_APP_ORIGIN } from "@/lib/tatva-ops/stack";

export const TATVA_HOME_URL = "https://withtatva.ai";
export const TATVA_APPS_LABEL = "Tatva apps";

export type TatvaEcosystemApp = {
  id: string;
  name: string;
  subtitle: string;
  href?: string;
  gradient: string;
  current?: boolean;
  soon?: boolean;
  hidden?: boolean;
};

const ALLOWED_OPS_ORIGINS = new Set([TATVA_DEV_APP_ORIGIN, TATVA_PROD_APP_ORIGIN]);

/** Keep Ops links on the two known TatvaOps web hosts. */
export function safeTatvaOpsOrigin(origin: string | undefined): string {
  const value = origin?.trim() ?? "";
  return ALLOWED_OPS_ORIGINS.has(value) ? value : TATVA_DEV_APP_ORIGIN;
}

export function tatvaOpsAdHref(opsOrigin: string, content: string): string {
  const url = new URL(safeTatvaOpsOrigin(opsOrigin));
  url.searchParams.set("utm_source", "identiti");
  url.searchParams.set("utm_medium", "referral");
  url.searchParams.set("utm_campaign", "platform");
  url.searchParams.set("utm_content", content.slice(0, 80));
  return url.toString();
}

export function tatvaEcosystemApps(opsOrigin: string): readonly TatvaEcosystemApp[] {
  const opsHref = safeTatvaOpsOrigin(opsOrigin);
  return [
    {
      id: "ops",
      name: "Ops",
      subtitle: "Site operations",
      href: opsHref,
      gradient: "linear-gradient(90deg, #f59e0b, #ef4444)",
    },
    {
      id: "direct",
      name: "Direct",
      subtitle: "Procurement",
      href: "https://direct.withtatva.ai",
      gradient: "linear-gradient(90deg, #ea580c, #2563eb)",
    },
    {
      id: "finance",
      name: "Finance",
      subtitle: "Credit & payments",
      href: "https://withtatva.ai/finance",
      gradient: "linear-gradient(90deg, #1d4ed8, #84cc16)",
      soon: true,
    },
    {
      id: "vantage",
      name: "Vantage",
      subtitle: "Knowledge platform",
      href: "https://vantage.withtatva.ai",
      gradient: "linear-gradient(90deg, #6d28d9, #f97316)",
    },
    {
      id: "vision",
      name: "Vision",
      subtitle: "Site monitoring",
      href: "https://vision.withtatva.ai",
      gradient: "linear-gradient(90deg, #0ea5e9, #8b5cf6)",
    },
    {
      id: "compare",
      name: "Compare",
      subtitle: "Quote comparison",
      href: "https://quotesense.withtatva.ai",
      gradient: "linear-gradient(90deg, #0891b2, #4f46e5)",
    },
    {
      id: "connect",
      name: "Connect",
      subtitle: "Network",
      href: "https://connect.withtatva.ai",
      gradient: "linear-gradient(90deg, #0d9488, #2563eb)",
      hidden: true,
    },
    {
      id: "drawn2",
      name: "Drawn2",
      subtitle: "Interior taste",
      href: "https://drawn2.withtatva.ai",
      gradient: "linear-gradient(90deg, #f95700, #c2410c)",
    },
    {
      id: "identiti",
      name: "IDENTITI",
      subtitle: "Professional identity",
      gradient: "linear-gradient(90deg, #1f35d8, #4f63ff)",
      current: true,
    },
  ];
}

export function visibleTatvaEcosystemApps(opsOrigin: string): readonly TatvaEcosystemApp[] {
  return tatvaEcosystemApps(opsOrigin).filter((app) => !app.hidden);
}
