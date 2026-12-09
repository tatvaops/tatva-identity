import Link from "next/link";
import { getAuthContext } from "@/lib/data/query";
import { profileNeedsIdentitySetup, profileNeedsPublicHandle } from "@/lib/domain/onboarding";

export async function OnboardingBanner() {
  const session = await getAuthContext();
  if (!session.profile) return null;
  if (profileNeedsIdentitySetup(session.profile)) {
    return (
      <div className="mb-3.5 rounded-lg border border-brand/25 bg-secondary/60 px-3.5 py-2.5 text-sm text-brand sm:mb-4 sm:px-4 sm:py-3">
        Finish your professional identity so people can find you.{" "}
        <Link href="/onboarding" className="font-semibold underline underline-offset-4">
          Continue setup
        </Link>
      </div>
    );
  }
  if (profileNeedsPublicHandle(session.profile)) {
    return (
      <div className="mb-3.5 rounded-lg border border-border bg-white px-3.5 py-2.5 text-sm text-muted-foreground sm:mb-4 sm:px-4 sm:py-3">
        Your public URL still uses a generated handle.{" "}
        <Link href="/onboarding" className="font-semibold text-brand underline underline-offset-4">
          Choose a handle
        </Link>
      </div>
    );
  }
  return null;
}
