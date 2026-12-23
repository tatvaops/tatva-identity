import type { FeatureDef } from "@/lib/features/types";

/** Operator-switchable features for this area. Keys are stable: renaming one resets its switch. */
export const PROFILE_FEATURES: readonly FeatureDef[] = [
  {
    key: "profile-share-qr",
    area: "profile",
    label: "Share sheet with QR quick-view",
    description:
      "The profile Share button opens a sheet with a scannable QR code, QR PNG download, copy link and device share. Off: one-tap share or copy.",
    surface: "/profile",
  },
  {
    key: "profile-vcard-download",
    area: "profile",
    label: "Save contact (vCard)",
    description: "Downloads a .vcf contact card built only from public profile fields: name, headline, organisation, city and links.",
    surface: "/profile",
  },
  {
    key: "profile-completeness-meter",
    area: "profile",
    label: "Owner profile checklist",
    description: "Owner-only checklist of real profile fields with a progress ring and the next best step linked to the right editor.",
    surface: "/profile",
  },
  {
    key: "profile-audience-preview",
    area: "profile",
    label: "View profile as public, connections or recruiters",
    description: "Owner-only preview that applies the live privacy rules per audience and lists which sections are shown or hidden.",
    surface: "/profile",
  },
  {
    key: "profile-experience-timeline",
    area: "profile",
    label: "Experience timeline with durations",
    description:
      "Work history ordered current-first with durations computed from role dates, total time with overlaps counted once, and roles grouped by organisation.",
    surface: "/profile",
  },
  {
    key: "profile-skills-grouped",
    area: "profile",
    label: "Skills grouped by evidence",
    description: "Skills grouped from Tatva verified to self declared with a distribution bar from real counts, years per skill and Endorse.",
    surface: "/profile",
  },
  {
    key: "profile-print-one-pager",
    area: "profile",
    label: "Printable profile one-pager",
    description: "Print or save as PDF a one-page A4 summary with a QR to the live profile, durations and evidence labels.",
    surface: "/profile",
  },
  {
    key: "profile-member-home",
    area: "profile",
    label: "Member home (Today)",
    description:
      "A Today panel at the top of /feed for signed-in members: passport progress, the next three steps, and only real items waiting for them (connection requests, unread conversations, recommendation requests, projects to confirm, team invites, new applicants, application updates and check results), plus quick actions. A brand-new member sees a three-step Build your passport card. Off: the feed looks as before.",
    surface: "/feed",
  },
  {
    key: "profile-passport-summary",
    area: "profile",
    label: "Passport summary on person pages",
    description:
      "Professional, gig worker and /passport/[handle] pages lead with a slim header (photo, name, role or trade, experience from listed roles, city, availability), Message / Connect / Share actions with a More menu, and a Verified / Evidence-backed / Claimed summary counted from the member's public records, the same on the profile and the passport, saying who checked what. On desktop a right-hand rail carries the summary, in-page links and At a glance. Off: the earlier header with trust chips, evidence strip and action row.",
    surface: "/profile",
    defaultEnabled: true,
  },
];
