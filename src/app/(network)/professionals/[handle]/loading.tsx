import { ClientFeature } from "@/components/providers/feature-flags-provider";
import { ProfileSkeleton } from "@/components/states/skeletons";
import { PersonPassportSkeleton } from "@/features/profile/person-passport-skeleton";
import { PROFILE_PASSPORT_SUMMARY_KEY } from "@/features/profile/passport-summary-model";

/** Shaped like the summary layout while profile-passport-summary is on; off, the earlier profile skeleton. */
export default function Loading() {
  return (
    <ClientFeature flag={PROFILE_PASSPORT_SUMMARY_KEY} fallback={<ProfileSkeleton />}>
      <PersonPassportSkeleton />
    </ClientFeature>
  );
}
