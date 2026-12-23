import type { FeatureDef } from "@/lib/features/types";

/** Stable keys for this area's switches, so components and the registry never drift. */
export const PROJECT_FLAGS = {
  mediaLightbox: "projects-media-lightbox",
  shareLink: "projects-share-link",
  journalReadingProgress: "projects-journal-reading-progress",
  journalWeekNavigator: "projects-journal-week-navigator",
  journalEntryDraft: "projects-journal-entry-draft",
  journalCreatePreview: "projects-journal-create-preview",
  insightsPassportBreakdown: "projects-insights-passport-breakdown",
  graphExplorer: "projects-graph-explorer",
  singleScroll: "projects-single-scroll",
  pendingMentions: "projects-pending-mentions",
} as const;

/** Operator-switchable features for this area. Keys are stable: renaming one resets its switch. */
export const PROJECTS_FEATURES: readonly FeatureDef[] = [
  {
    key: PROJECT_FLAGS.mediaLightbox,
    area: "projects",
    label: "Project photo lightbox",
    description:
      "Project gallery photos open in a full-screen viewer with previous/next, arrow keys, swipe and a thumbnail rail. Off: a static photo grid.",
    surface: "/projects",
  },
  {
    key: PROJECT_FLAGS.shareLink,
    area: "projects",
    label: "Project share link",
    description: "Copy link and device share-sheet buttons in the project header, for signed-in and signed-out visitors.",
    surface: "/projects",
  },
  {
    key: PROJECT_FLAGS.journalReadingProgress,
    area: "projects",
    label: "Journal reading progress",
    description: "A thin progress bar at the top of a site journal that fills as the reader moves through the diary.",
    surface: "/journals",
  },
  {
    key: PROJECT_FLAGS.journalWeekNavigator,
    area: "projects",
    label: "Journal week navigator",
    description:
      "Table of contents for weekly entries: sticky side list on desktop, swipeable rail on phones, tracks the week in view and shows risk.",
    surface: "/journals",
  },
  {
    key: PROJECT_FLAGS.journalEntryDraft,
    area: "projects",
    label: "Journal entry autosave and character count",
    description:
      "Unpublished weekly entries are kept on the member's device and restored when they return (a kept draft opens the folded composer); the detail field shows characters against the limit.",
    surface: "/journals",
  },
  {
    key: PROJECT_FLAGS.journalCreatePreview,
    area: "projects",
    label: "New journal live preview",
    description: "The start-a-journal form is paired with a live preview card built from what the member types and uploads.",
    surface: "/journals/new",
  },
  {
    key: PROJECT_FLAGS.insightsPassportBreakdown,
    area: "projects",
    label: "Insights passport breakdown",
    description: "Passport items counted by status (verified, added, missing) as a labelled bar, with the next missing item as a link.",
    surface: "/insights",
  },
  {
    key: PROJECT_FLAGS.graphExplorer,
    area: "projects",
    label: "Work graph explorer",
    description:
      "Radial work graph with real avatars and logos, a legend that filters by link type, name search with highlight, minimap and fit-to-view. Off: the basic map.",
    surface: "/graph",
  },
  {
    key: PROJECT_FLAGS.singleScroll,
    area: "projects",
    label: "Project page single scroll",
    description:
      "Project pages read as one scroll with no tabs: photos first (cover, mosaic and See all photos), the client and main contractor named once with their roles merged, the summary once, a record strip whose counts jump to their sections and sticky On this page chips, then Team, Materials used, Evidence, Walkthrough and a dated Timeline. Only sections with content show. Off: the previous tabbed layout.",
    surface: "/projects",
  },
  {
    key: PROJECT_FLAGS.pendingMentions,
    area: "projects",
    label: "Pending project mentions",
    description:
      "Shows members the projects that named them and are waiting for their answer, with Accept or Decline on their passport and on the project page, a Projects to confirm row on their Today panel, and Respond on the mention notification. Off: all of these are hidden and not read (the notification just opens the project); mentions stay pending.",
    surface: "/passport",
  },
];
