import { PageSkeleton } from "@/components/states/skeletons";

/** Route-level fallback for every network page: a neutral masthead + list, not a profile. */
export default function Loading() {
  return <PageSkeleton />;
}
