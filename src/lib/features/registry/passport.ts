import type { FeatureDef } from "@/lib/features/types";

/** Operator-switchable features for this area. Keys are stable: renaming one resets its switch. */
export const PASSPORT_FEATURES: readonly FeatureDef[] = [
  {
    key: "passport-share-panel",
    area: "passport",
    label: "Passport share actions",
    description:
      "Copy link, device share sheet, WhatsApp, LinkedIn and email share, plus print / save as PDF on the public passport and the owner workspace.",
    surface: "/passport",
  },
  {
    key: "passport-section-scrollspy",
    area: "passport",
    label: "Public passport section nav",
    description: "Sticky jump links on the public passport that highlight the section in view and keep the URL hash in sync.",
    surface: "/passport",
  },
  {
    key: "passport-credential-expiry-alerts",
    area: "passport",
    label: "Credential renewal alerts",
    description:
      "Warns the owner about credentials that have expired or expire within 90 days, from the expiry dates they entered, with inline expiry chips.",
    surface: "/passport?section=credentials",
  },
  {
    key: "passport-verification-tracker",
    area: "passport",
    label: "Verification status tracker",
    description:
      "Step-by-step status for identity, employment, credentials and skills, derived from stored verification states, with a link to fix each gap.",
    surface: "/passport",
  },
  {
    key: "passport-vault-dropzone",
    area: "passport",
    label: "Document vault drag-and-drop upload",
    description:
      "Drag-and-drop upload zone with instant type and size checks, file preview (image thumbnail or type icon, size) and a label suggested from the file name.",
    surface: "/passport/documents",
  },
  {
    key: "passport-vault-browser",
    area: "passport",
    label: "Document vault search and sort",
    description: "Search documents by label (press / to focus), highlight matches, and sort by newest, oldest or name.",
    surface: "/passport/documents",
  },
  {
    key: "passport-recommendation-inbox",
    area: "passport",
    label: "Recommendation requests inbox",
    description:
      "Collapsible inbox for incoming recommendation requests with new-this-week markers, exact dates, optimistic dismiss with toasts and show-all.",
    surface: "/passport",
  },
  {
    key: "passport-gate-check",
    area: "passport",
    label: "Site gate check",
    description:
      "/verify: a site guard scans a worker's passport QR code (or types the handle) and sees identity, employment and credential checks in large, outdoor-readable type. It writes nothing. Off: /verify is not found.",
    surface: "/verify",
  },
  {
    key: "passport-embed-badges",
    area: "passport",
    label: "Website badges and embed cards",
    description:
      "SVG badges (/badge/...) and iframe cards (/embed/...) that people and companies can put on their own websites and READMEs. Off: both answer 404, so badges already placed elsewhere stop showing.",
    surface: "/trust",
  },
  {
    key: "passport-offline-card",
    area: "passport",
    label: "Offline passport card",
    description:
      "Save card for this phone on the owner's passport keeps their public card (name, trade, public city, photo, handle and a QR code to the live check page) in this browser only. /offline shows it full screen with the time it was saved, even with no signal. Off: the save action is hidden and /offline shows no card.",
    surface: "/offline",
  },
  {
    key: "passport-work-confirmations",
    area: "passport",
    label: "Work confirmations by link",
    description:
      "Members ask a supervisor or client to confirm one self-declared role or work photo through a single-use WhatsApp link that lasts 14 days. Confirmed answers show as Confirmed by <name> on public pages, apart from operator checks. Stays hidden until 20261222200000_work_confirmations.sql is applied. Off: no ask buttons, /confirm links answer 404 and the lines are hidden.",
    surface: "/passport?section=employment",
  },
  {
    key: "passport-me-layout",
    area: "passport",
    label: "Passport identity-first layout",
    description:
      "The member's own passport page leads with their identity card and one progress reading (the next step, why it matters and a button that opens the right edit window), then a Needs you tray for project mentions, recommendation requests and credential renewals, and section tiles with real counts that open drill-in pages; a sticky section rail from large screens. Share opens a QR code sheet; copying and sharing the link wait until a public link is chosen. Off: the previous order and section tabs.",
    surface: "/passport",
  },
];
