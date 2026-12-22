import type { FeatureDef } from "@/lib/features/types";

/** Operator-switchable features for this area. Keys are stable: renaming one resets its switch. */
export const COMPANY_FEATURES: readonly FeatureDef[] = [
  {
    key: "company-trust-badges",
    area: "company",
    label: "Named trust badges",
    description:
      "Company hero shows one label per verified business credential (GST verified, Registered business, PAN verified), the checks-verified count and any lapsed credentials. Off: a single generic chip.",
    surface: "/companies",
  },
  {
    key: "company-completeness-checklist",
    area: "company",
    label: "Owner completeness checklist",
    description:
      "Owners and admins see a checklist of missing business passport facts on their company page, each linking straight to the field on the edit page. Also controls the edit page's section bar and its \"View public page\" action.",
    surface: "/companies",
  },
  {
    key: "company-contact-card",
    area: "company",
    label: "Actionable contact card",
    description:
      "Sidebar contact card with call, email, copy, WhatsApp, Google Maps search, website and service areas, built only from published contact fields.",
    surface: "/companies",
  },
  {
    key: "company-open-roles",
    area: "company",
    label: "Open roles spotlight",
    description:
      "Overview highlights the newest open jobs and gigs; the Jobs tab separates open roles from closed ones so visitors never apply to a filled post.",
    surface: "/companies",
  },
  {
    key: "company-share-panel",
    area: "company",
    label: "Share panel",
    description:
      "Share button on company pages: copy link, device share sheet, WhatsApp, LinkedIn, email and a link to the QR business passport.",
    surface: "/companies",
  },
  {
    key: "company-vendor-contact-ux",
    area: "company",
    label: "Guided vendor contact",
    description:
      "Contact and request dialogs get detail prompts (scope, site, timeline, budget), a live character count, inline validation, Ctrl+Enter to send and a sent confirmation.",
    surface: "/companies",
  },
  {
    key: "company-live-preview",
    area: "company",
    label: "Live page preview while editing",
    description:
      "Create and edit organisation pages show a live preview of the company header (real logo and cover) that updates as the form is typed.",
    surface: "/companies/new",
  },
  {
    key: "company-crew-invites",
    area: "company",
    label: "Crew invites and team page",
    description:
      "Owners and admins invite their crew with join links shared on WhatsApp or as a QR code (one person, 14 days; or a crew link with 5 to 50 uses for up to 30 days), run a Team page (members, access, invite links, roles waiting for them) and, once the business has a checked GST or KYC record, confirm members' roles as Employer confirmed. Joiners' roles are saved as self declared. Stays hidden until 20261222170000_crew_invites.sql is applied. Off: no invite entry points, and /join links and the team page answer 404.",
    surface: "/companies",
  },
  {
    key: "company-brand-contact-bar",
    area: "company",
    label: "Sticky contact bar on brand pages",
    description:
      "On phones, once the header's contact button scrolls away, a slim bar keeps the brand's name and its Contact this brand / Request this vendor button one tap away, above the bottom navigation. Never shown to the brand's own staff. Off: no bar.",
    surface: "/service-brands",
  },
  {
    key: "company-enquiries",
    area: "company",
    label: "Structured enquiries",
    description:
      "Request a callback on company, service brand and product brand pages: a short request sheet (what, where, when, budget band, how to reply) sent into Messages with a status (New, Replied, Closed), a request card in the thread, /enquiries for sent and received requests, an owner strip, and business names and logos for buyers in the inbox. Never offered to the page's own team, blocked pairs or demonstration pages; every request says it is not a quote or a booking. Stays hidden until 20261223100000_enquiries.sql is applied. Off: the earlier contact and request dialogs, as before.",
    surface: "/companies",
    defaultEnabled: true,
  },
  {
    key: "company-reply-time",
    area: "company",
    label: "Reply time on pages",
    description:
      "\"Usually replies within …\" on business and professional pages once at least 5 people asked in the last 90 days and at least half got a reply: the median of real first replies on IDENTITI (calls outside IDENTITI are not counted). Needs company-enquiries and its migration. Off: no reply-time line.",
    surface: "/service-brands",
    defaultEnabled: true,
  },
];
