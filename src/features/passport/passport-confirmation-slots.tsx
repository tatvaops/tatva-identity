import { GivenConfirmations } from "@/features/confirmations/given-confirmations";
import { PhotoConfirmations, RoleConfirmations } from "@/features/confirmations/passport-confirmations";
import type { PassportWorkPhoto } from "@/features/passport/passport-entries";
import type { PassportEntrySlots } from "@/features/passport/passport-me-sections";
import { listGivenConfirmations, listOwnConfirmations } from "@/lib/data/work-confirmations";
import { PASSPORT_CONFIRMATION_COPY, type GivenConfirmation, type OwnConfirmations } from "@/lib/domain/work-confirmation";
import type { Experience } from "@/lib/types/identity";

/*
 * Work confirmations (passport-work-confirmations) in the passport's mount points: the chips and
 * "Ask to confirm" under each role and work photo, and the answers this member gave under
 * references. Each is read only for the section that shows it. Both loaders return nothing while
 * the switch is off, the table is missing or the read fails, and then nothing is drawn and the
 * evidence copy keeps its usual wording.
 */

export type PassportConfirmations = { own: OwnConfirmations | null; given: GivenConfirmation[] };

const NONE: PassportConfirmations = { own: null, given: [] };

/** The entry components already space their footer, so the status block adds no margin of its own. */
const FOOTER_CLASS = "mt-0";

/** The confirmations the open section shows. `section` is the resolved section id. */
export async function loadPassportConfirmations(profileId: string, section: string): Promise<PassportConfirmations> {
  if (section !== "employment" && section !== "evidence" && section !== "references") return NONE;
  const [own, given] = await Promise.all([
    section === "references" ? null : listOwnConfirmations(profileId).catch(() => null),
    section === "references" ? listGivenConfirmations(profileId).catch(() => []) : [],
  ]);
  return { own, given };
}

/**
 * A footer only where it shows something: a self-declared role or a claimed photo (it can be
 * asked about), or an item that already has links or answers (its chips). A role an organisation
 * confirmed, or a photo a supervisor or brand checked, with nothing on it gets no empty strip.
 */
function hasFooter(own: OwnConfirmations, id: string, canAsk: boolean): boolean {
  return canAsk || (own.byItem[id]?.length ?? 0) > 0;
}

/** Footers keyed by role and photo id, the "answers you gave" list and the evidence copy, for both /passport layouts. */
export function passportConfirmationSlots(
  confirmations: PassportConfirmations,
  entries: { experiences: Experience[]; photos: PassportWorkPhoto[] },
): PassportEntrySlots {
  const { own, given } = confirmations;
  return {
    roleFooters: own
      ? Object.fromEntries(
          entries.experiences
            .filter((experience) => hasFooter(own, experience.id, experience.source === "self_declared"))
            .map((experience) => [
              experience.id,
              <RoleConfirmations key={experience.id} confirmations={own} experience={experience} className={FOOTER_CLASS} />,
            ]),
        )
      : undefined,
    photoFooters: own
      ? Object.fromEntries(
          entries.photos
            .filter((photo) => hasFooter(own, photo.id, !photo.supervisor_verified && !photo.brand_verified))
            .map((photo) => [
              photo.id,
              <PhotoConfirmations key={photo.id} confirmations={own} photo={photo} className={FOOTER_CLASS} />,
            ]),
        )
      : undefined,
    referencesExtra: given.length > 0 ? <GivenConfirmations items={given} /> : undefined,
    // While confirmations by link are live, the evidence section says a photo can be confirmed by
    // link and still stays claimed. Off or not migrated: undefined, so the usual wording stays.
    evidenceCopy: own ? { intro: PASSPORT_CONFIRMATION_COPY.evidence, empty: PASSPORT_CONFIRMATION_COPY.evidenceEmpty } : undefined,
  };
}
