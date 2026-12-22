import type { FeatureDef } from "@/lib/features/types";

/** Operator-switchable features for this area. Keys are stable: renaming one resets its switch. */
export const MESSAGING_FEATURES: readonly FeatureDef[] = [
  {
    key: "messaging-inbox-filter",
    area: "messaging",
    label: "Inbox search and filters",
    description:
      "Search conversations by name or last message, filter by Unread or thread kind with real counts. \"/\" focuses search, Esc clears.",
    surface: "/messages",
  },
  {
    key: "messaging-smart-composer",
    area: "messaging",
    label: "Smart message composer",
    description:
      "Auto-growing message box: Enter sends and Shift+Enter adds a line on keyboards, with a live counter near the 4,000 character limit.",
    surface: "/messages",
  },
  {
    key: "messaging-draft-autosave",
    area: "messaging",
    label: "Per-thread draft autosave",
    description:
      "Unsent text is kept per conversation in this browser (scoped to the signed-in account) and marked as Draft in the inbox.",
    surface: "/messages",
  },
  {
    key: "messaging-thread-timeline",
    area: "messaging",
    label: "Thread timeline",
    description:
      "Day separators, grouped consecutive bubbles, a new-messages divider for unread messages, exact time on hover and safe clickable links.",
    surface: "/messages",
  },
  {
    key: "messaging-immersive-thread",
    area: "messaging",
    label: "Full-screen conversations on phones",
    description:
      "On phones and small tablets an open conversation fills the screen like a chat app: back button, photo and name on top, and the composer kept above the keyboard with notch and home-indicator padding. Back returns to the inbox. Off: the thread sits in a fixed-height box inside the page, under the site header and above the bottom bar.",
    surface: "/messages",
    defaultEnabled: true,
  },
  {
    key: "messaging-thread-context",
    area: "messaging",
    label: "Thread context and safety menu",
    description:
      "The thread header shows the other person's headline and one completed check, with a menu to view their passport, report them or block them (both ask first). Job, gig and vendor threads get a card naming the listing or organisation, whether it still takes applications and the application stage, with View job or Applicants. Inbox rows carry a chip such as 'Job · Junior site engineer', and inbox search covers it. Off: the plain explanatory banner and a Profile button.",
    surface: "/messages",
    defaultEnabled: true,
  },
  {
    key: "messaging-network-list-tools",
    area: "messaging",
    label: "Network list search and A–Z",
    description:
      "Search within connections, followers, following, worked-with and colleagues, sort by name and browse in A–Z groups.",
    surface: "/network",
  },
  {
    key: "messaging-network-bulk-requests",
    area: "messaging",
    label: "Bulk connection requests",
    description:
      "Select several incoming connection requests and accept or decline them together, with a summary of what happened.",
    surface: "/network?tab=pending",
  },
  {
    key: "messaging-network-hub",
    area: "messaging",
    label: "Network hub",
    description:
      "My network opens on an overview: connection requests and team invitations first, with Accept and Decline in place; people you have worked with, with the project you share; suggestions with the reason and a Hide; count tiles and a list picker on phones; a rail with counts and Invite a colleague on desktop. Off: the tabbed page.",
    surface: "/network",
  },
  {
    key: "messaging-connection-row-actions",
    area: "messaging",
    label: "Message from people rows",
    description:
      "People rows show Message for your connections instead of a greyed Connected pill. On your connections list a menu adds Remove connection, after a confirmation. Off: the greyed pill.",
    surface: "/network?tab=connections",
  },
  {
    key: "messaging-saved-board",
    area: "messaging",
    label: "Saved items board",
    description:
      "Everything saved in one list, newest first, with type filter chips, search, when each item was saved and remove with undo.",
    surface: "/saved",
  },
  {
    key: "messaging-actionable-notifications",
    area: "messaging",
    label: "Actionable notifications",
    description:
      "Notification rows show the real person behind them (photo, name and a kind badge; system and operator rows keep an icon), grouped by day under filter chips, and can be acted on in place: accept or ignore a connection request, follow back, and named links to review an applicant, reply to a message, write a requested recommendation, respond to a project mention or view the passport. Off: the previous plain list.",
    surface: "/notifications",
  },
  {
    key: "messaging-feed-post-menu",
    area: "messaging",
    label: "Post menu on the feed",
    description:
      "Each post (feed, search, profiles, organisations, projects) gets a ⋯ menu: Mute the author (with Undo), Report…, and Delete… on your own posts behind a confirmation. Off: Report and Delete sit in the action row as before (Delete still asks to confirm).",
    surface: "/feed",
    defaultEnabled: true,
  },
  {
    key: "messaging-feed-following",
    area: "messaging",
    label: "Following view on the feed",
    description:
      "An All · Following switch at the top of /feed for signed-in members. Following shows posts from your connections, people you follow and organisations you follow, newest first, leaving out anyone you blocked or muted. Off: one feed for everyone, as before.",
    surface: "/feed?view=following",
    defaultEnabled: true,
  },
  {
    key: "messaging-bell-preview",
    area: "messaging",
    label: "Notification preview under the bell",
    description:
      "On tablets and desktops the header bell opens the newest 8 notifications in place (same rows, people and Demo labels as the Notifications page), with Mark all read and See all notifications. Nothing is read until the bell opens. Needs Member navigation. Off: the bell links to /notifications.",
    surface: "/feed",
  },
];
