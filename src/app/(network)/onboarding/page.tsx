import { redirect } from "next/navigation";
import { OnboardingWizard } from "@/features/onboarding/onboarding-wizard";
import { ProfileBootstrapRecovery } from "@/features/onboarding/profile-bootstrap";
import { getAuthContext } from "@/lib/data/query";
import { getOnboardingProgress } from "@/lib/data/workspace";
import { clampOnboardingStep, profileNeedsIdentitySetup } from "@/lib/domain/onboarding";
import { safeNextPath } from "@/lib/auth/next-path";

export default async function OnboardingPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  const session = await getAuthContext();
  if (!session.userId) redirect("/auth/sign-in?next=/onboarding");
  if (!session.profile) return <ProfileBootstrapRecovery />;
  const next = safeNextPath((await searchParams).next);
  const progress = await getOnboardingProgress(session.profile.id);
  if (progress.completed && !profileNeedsIdentitySetup(session.profile)) {
    redirect(next);
  }
  const savedStep = clampOnboardingStep(progress.step);
  // Came from a team invite link (/join/<token>): the wizard says so and "Finish later" returns there.
  const joinInvite = next.startsWith("/join/");
  return <OnboardingWizard profile={session.profile} initialStep={savedStep} nextPath={next} joinInvite={joinInvite} />;
}
