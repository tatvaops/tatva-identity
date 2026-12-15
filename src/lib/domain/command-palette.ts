export type CommandDestination = {
  href: string;
  label: string;
  group: "Find" | "Work" | "Network" | "You";
};

export const COMMAND_DESTINATIONS: readonly CommandDestination[] = [
  { href: "/search", label: "Search the network", group: "Find" },
  { href: "/jobs", label: "Jobs", group: "Work" },
  { href: "/gigs", label: "Gigs", group: "Work" },
  { href: "/careers", label: "Careers", group: "Work" },
  { href: "/companies", label: "Companies", group: "Network" },
  { href: "/service-brands", label: "Service brands", group: "Network" },
  { href: "/product-brands", label: "Product brands", group: "Network" },
  { href: "/services", label: "Services", group: "Network" },
  { href: "/professionals", label: "Professionals", group: "Network" },
  { href: "/gig-workers", label: "Gig workers", group: "Network" },
  { href: "/projects", label: "Projects", group: "Network" },
  { href: "/journals", label: "Site journals", group: "Network" },
  { href: "/forums", label: "Brand forum", group: "Network" },
  { href: "/feed", label: "Feed", group: "You" },
  { href: "/messages", label: "Messages", group: "You" },
  { href: "/notifications", label: "Notifications", group: "You" },
  { href: "/applications", label: "Applications", group: "You" },
  { href: "/saved", label: "Saved", group: "You" },
  { href: "/insights", label: "Insights", group: "You" },
  { href: "/network", label: "My network", group: "You" },
  { href: "/passport", label: "Edit passport", group: "You" },
  { href: "/settings", label: "Settings", group: "You" },
  { href: "/reports", label: "Reports you filed", group: "You" },
];

export function filterCommands(query: string) {
  const needle = query.trim().toLowerCase();
  if (!needle) return COMMAND_DESTINATIONS;
  return COMMAND_DESTINATIONS.filter((item) =>
    `${item.label} ${item.group} ${item.href}`.toLowerCase().includes(needle),
  );
}

/** A network search, only when the typed text is long enough to be a query. */
export function commandSearchHref(query: string) {
  const needle = query.trim().slice(0, 80);
  if (needle.length < 2) return null;
  return `/search?q=${encodeURIComponent(needle)}`;
}
