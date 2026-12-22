import Link from "next/link";
import { FlaskConical } from "lucide-react";
import { seedDataEnabled } from "@/lib/data/network";

export async function DemoDataBanner() {
  const enabled = await seedDataEnabled();
  if (!enabled) return null;
  return (
    <p className="mb-4 flex items-start gap-2.5 rounded-xl border border-warning/25 bg-[color-mix(in_srgb,var(--warning)_6%,white)] px-3.5 py-2.5 text-sm leading-6 text-foreground">
      <FlaskConical className="mt-1 size-4 shrink-0 text-warning" strokeWidth={1.75} aria-hidden />
      <span className="min-w-0">
        Demonstration profiles are visible and labelled as demo. Operators can hide them in{" "}
        <Link
          href="/admin/settings"
          className="font-medium text-foreground underline decoration-warning/50 underline-offset-2 hover:decoration-warning"
        >
          Admin → Settings
        </Link>
        .
      </span>
    </p>
  );
}
