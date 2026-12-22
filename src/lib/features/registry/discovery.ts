import type { FeatureDef } from "@/lib/features/types";

/** Operator-switchable features for this area. Keys are stable: renaming one resets its switch. */
export const DISCOVERY_FEATURES: readonly FeatureDef[] = [
  {
    key: "discovery-sample-fold",
    area: "discovery",
    label: "Fold sample listings",
    description:
      "Machine-made demonstration filler (\"Demonstration role: …\", \"Demonstration studio N\" and the like) is folded under one collapsed Sample listings band, so real and curated records lead: on the careers, jobs and gigs boards, companies, service and product brands, services, the forum picker, site journals, /hire and the feed. The home page leaves filler out of its shelves and folds it only on a shelf that has nothing else. Off: the filler shows inline as before.",
    surface: "/jobs",
  },
  {
    key: "discovery-home-passport-specimen",
    area: "discovery",
    label: "Passport specimen on the home page",
    description:
      "The visitor home page opens on a labelled passport specimen (a live passport with enough evidence, otherwise a curated demonstration person: uploaded photo or initials, Claimed, Evidence-backed and Verified counts, QR code) with Build your passport, Find work and Hire people, a trade rail and a shorter page with merged people and company shelves. Off: the previous hero and sections. Home counts leave demonstration rows out in both states.",
    surface: "/",
  },
  {
    key: "discovery-people-proof-cards",
    area: "discovery",
    label: "People cards with proof",
    description:
      "Compact cards on /professionals and /gig-workers that lead with real evidence instead of tall cover bands: green chips only for completed checks on live records, trade, city, years of experience, up to three skills, counts of site photos, projects and credentials with how many are verified, site photo thumbnails for gig workers, and availability. Off: the previous cover-band cards.",
    surface: "/professionals",
  },
  {
    key: "discovery-member-nav",
    area: "discovery",
    label: "Member navigation",
    description:
      "Members get an app: a phone tab bar of Home (the Today panel at /feed), Work (gigs for site and gig workers, roles otherwise), Inbox with the unread count, Network with a dot for connection requests and Me (their passport, with their photo); a desktop header with Home, Network, Work, Messages, Notifications, Post, Explore and a grouped Me menu; the logo opens /feed. Visitors get People, Companies, Projects and Work, Sign in and Build your passport, and a Discover / People / Work / Sign in tab bar, with no bell or inbox. Public pages keep the footer, member pages drop it, onboarding gets a minimal bar with no navigation, and an open chat fills a phone screen. Off: the previous header, phone bar and footer.",
    surface: "/feed",
    sensitive: "Changes the header, phone tab bar and footer on every page, for members and visitors.",
  },
  {
    key: "discovery-tatvaops-ads",
    area: "discovery",
    label: "TatvaOps ads",
    description:
      "Ads labelled Ad that open TatvaOps in a new tab, on this deployment's TatvaOps stack (production TatvaOps only on the production site): a panel after the content of network pages (not onboarding or the inbox), the ads on the home page, and a strip and a panel in the operations console. Off: no TatvaOps ad anywhere.",
    surface: "/",
  },
  {
    key: "discovery-tatva-apps-launcher",
    area: "discovery",
    label: "Tatva apps launcher",
    description:
      "The Tatva apps button in the header, which opens a panel of the Tatva apps (IDENTITI marked as the current one, Ops on this deployment's TatvaOps stack), and the Tatva apps links in the site footer, the phone menu and the operations console. Off: no launcher button and no Tatva apps links.",
    surface: "/professionals",
  },
];
