import type { FeatureDef } from "@/lib/features/types";

/** Operator-switchable features for this area. Keys are stable: renaming one resets its switch. */
export const POSTING_FEATURES: readonly FeatureDef[] = [
  {
    key: "posting-live-preview",
    area: "posting",
    label: "Live listing preview",
    description:
      "Job and gig create/edit forms show the listing as candidates will see it, updated as the poster types. Side panel on desktop, preview sheet on phones.",
    surface: "/jobs/create",
  },
  {
    key: "posting-draft-autosave",
    area: "posting",
    label: "Posting draft autosave",
    description:
      "Autosaves an in-progress job or gig to the poster's browser, offers to restore it on return and warns before leaving with unsaved changes. Drafts never leave the device.",
    surface: "/gigs/create",
  },
  {
    key: "posting-guided-publish",
    area: "posting",
    label: "Guided publishing",
    description:
      "Readiness checklist with progress and jump-to-field, friendly inline errors that mirror the server limits, live character counters and Ctrl/Cmd+Enter to publish.",
    surface: "/jobs/create",
  },
  {
    key: "posting-pay-helper",
    area: "posting",
    label: "Pay range helper (INR)",
    description:
      "Builds the compensation or pay label from typed amounts in Indian notation, for example ₹4.5–6 L per year or ₹900 per day.",
    surface: "/gigs/create",
  },
  {
    key: "posting-share-sheet",
    area: "posting",
    label: "Job share sheet",
    description:
      "The Share job button on a job page opens a sheet with copy link, WhatsApp, LinkedIn, email, the device share menu and a scannable QR code.",
    surface: "/jobs",
  },
  {
    key: "posting-pro-hire-bar",
    area: "posting",
    label: "Profile sticky contact bar",
    description:
      "On phones, professional and gig-worker profiles show a sticky Message bar with name and availability once the hero actions scroll out of view.",
    surface: "/professionals",
  },
  {
    key: "posting-pro-work-lightbox",
    area: "posting",
    label: "Work photo lightbox",
    description:
      "Gig-worker work photos open full screen with captions, verification labels, keyboard arrows and swipe between photos.",
    surface: "/gig-workers",
  },
  {
    key: "posting-share-posters",
    area: "posting",
    label: "WhatsApp Status posters",
    description:
      "Download buttons in the job, gig, company and person share sheets for a 1080x1920 Status poster and a square post, with a QR code back to the page. Off: the buttons are hidden and /poster/... answers 404.",
    surface: "/jobs",
  },
  {
    key: "posting-job-feeds",
    area: "posting",
    label: "Job feeds (RSS, JSON Feed, Indeed XML)",
    description:
      "Open jobs and gigs at /feeds/jobs.xml, /feeds/jobs.json and /feeds/indeed.xml for aggregators and feed readers, demonstration records left out. Off: the feeds answer 404 and the job pages stop advertising them.",
    surface: "/feeds/jobs.xml",
  },
  {
    key: "posting-hire-pages",
    area: "posting",
    label: "Hire by trade and city pages",
    description:
      "/hire and /hire/<trade>/<city> landing pages built from public passports, with a trade and city search, post-a-gig and invite links. A page is indexed only when a curated trade has at least three live members there; searches are never indexed. Off: the pages are not found and leave the sitemap.",
    surface: "/hire",
  },
  {
    key: "posting-recently-viewed",
    area: "posting",
    label: "Recently viewed openings",
    description:
      "Job and gig pages remember the last six openings a visitor opened, in that browser only (localStorage, nothing is sent to the server), and the jobs, gigs and careers boards show them in a Recently viewed strip (phones) or rail card (desktop). Off: nothing is recorded and the strip and rail are hidden.",
    surface: "/jobs",
  },
  {
    key: "posting-jobs-for-you",
    area: "posting",
    label: "Jobs for you",
    description:
      "Signed-in members see the open roles (/jobs, /careers) or gigs (/gigs) that fit their passport at the top of the first, unfiltered page, each with its reason: a skill or role the listing names, their headline or title, their city or a place they want to work, the kind of work they are open to. Thin passports get links to add skills, roles and city. Openings they posted, applied to or that come from their own organisation are left out. Off: the boards look exactly as before. On /feed's first page, an 'Openings for you' strip (phones and tablets) or rail (wide screens) shows up to 6 openings that name the member's trade, skills or places, each with the matched words. When job alerts are ready, the band also offers an alert for the member's trade in their city. Off: no band, strip or rail.",
    surface: "/jobs",
  },
  {
    key: "posting-hiring-pipeline",
    area: "posting",
    label: "Hiring pipeline",
    description:
      "Applicant lists for a job or gig get stage tabs with real counts, one next-step button per applicant, a Move to menu (Reject last) and a confirmation before Select or Reject. The owner's job or gig page shows a Manage listing panel (applicant counts by stage, Review applicants, Edit, Share, Close behind a confirmation) instead of Apply, Save, Report and the passport comparison. Off: both look as before.",
    surface: "/jobs",
    defaultEnabled: true,
  },
  {
    key: "posting-applications-tracker",
    area: "posting",
    label: "Applications tracker",
    description:
      "A member's applications grouped into In progress and Closed, with the employer's logo and name, a stage stepper labelled at every width, Message employer, and Withdraw in a menu behind a confirmation. With no applications yet, openings that fit the passport follow the empty state. Off: the earlier list.",
    surface: "/applications",
    defaultEnabled: true,
  },
  {
    key: "posting-single-board",
    area: "posting",
    label: "One jobs board",
    description:
      "Careers is the one board for roles: the roles and gigs boards carry a Roles | Gigs switch under their heading, Careers drops its All jobs link and the jobs rail drops its careers link, and /jobs forwards to /careers with the same search. Off by default until the owner decides to merge the boards. Off: no switch, and the boards link to each other as before.",
    surface: "/careers",
    defaultEnabled: false,
  },
  {
    key: "posting-opening-alerts",
    area: "posting",
    label: "Job and gig alerts",
    description:
      "Members keep up to 5 alerts (the work and/or the place; gigs, jobs or both; optional job type) at /jobs/alerts, from a filtered board ('Alert me about new matches'), the For you band, or a closed or full listing. When a new opening names them, the database sends one in-app notification. Limits: 5 alert notifications a day per member, then one summary (every match waits on /jobs/alerts); 3 alerting openings a day per organisation without a checked KYC or GST record, 20 once one is checked; nothing from such an organisation in its first day; never demo, closed, hidden or full openings, the poster, the organisation's creator or staff, or anyone with a block or mute. Needs migration 20261223090000_opening_alerts.sql and shows nothing until it is applied. Off: every alert control and /jobs/alerts disappear and new openings notify nobody; saved alerts are kept.",
    surface: "/jobs/alerts",
    defaultEnabled: true,
  },
  {
    key: "posting-pro-callback",
    area: "posting",
    label: "Request a callback on professional pages",
    description:
      "Request a callback on the public pages of professionals and gig workers who are open to work or list services, with the same request sheet as businesses. Never shown to the person themself or between blocked people. Needs company-enquiries and its migration. Off: no button.",
    surface: "/professionals",
    defaultEnabled: true,
  },
];
