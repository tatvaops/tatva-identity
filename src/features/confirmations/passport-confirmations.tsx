import { ConfirmationStatus } from "@/features/confirmations/confirmation-status";
import { experienceTarget, photoTarget, type OwnConfirmations } from "@/lib/domain/work-confirmation";
import type { Experience } from "@/lib/types/identity";

/**
 * Mount points for /passport (src/features/passport/passport-view.tsx): the
 * asker's chips, menu and "Ask to confirm" button under one role or work
 * photo. Server-safe (no hooks): they pass plain data to the client
 * component. Both render nothing while confirmations are off or the migration
 * is missing, because the page then passes null.
 */

type WorkPhotoRow = {
  id: string;
  image_url: string;
  caption: string | null;
  work_category: string | null;
  location: string | null;
  supervisor_verified: boolean;
  brand_verified: boolean;
};

/** A role an organisation confirmed keeps its chips but cannot be asked about. */
export function RoleConfirmations({
  confirmations,
  experience,
  className,
}: Readonly<{ confirmations: OwnConfirmations | null | undefined; experience: Experience; className?: string }>) {
  if (!confirmations) return null;
  return (
    <ConfirmationStatus
      target={experienceTarget(experience)}
      confirmations={confirmations.byItem[experience.id] ?? []}
      canAsk={experience.source === "self_declared"}
      className={className}
    />
  );
}

/** A photo checked by a supervisor or a brand keeps its chips but cannot be asked about. */
export function PhotoConfirmations({
  confirmations,
  photo,
  className,
}: Readonly<{ confirmations: OwnConfirmations | null | undefined; photo: WorkPhotoRow; className?: string }>) {
  if (!confirmations) return null;
  return (
    <ConfirmationStatus
      target={photoTarget(photo)}
      confirmations={confirmations.byItem[photo.id] ?? []}
      canAsk={!photo.supervisor_verified && !photo.brand_verified}
      className={className}
    />
  );
}
