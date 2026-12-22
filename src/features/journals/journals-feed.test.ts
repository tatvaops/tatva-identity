import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { HealthChip, JournalsFeedView, entryDate } from "@/features/journals/journals-feed";
import {
  liveJournalPulse,
  toSiteJournalProject,
  type SiteJournalEntryRow,
  type SiteJournalProject,
  type SiteJournalRow,
} from "@/lib/domain/site-journal";

const OWNER = "6f1c1b7e-1111-4a2b-9c3d-000000000001";
const LIVE_ID = "6f1c1b7e-aaaa-4a2b-9c3d-0000000000a1";

const router = {
  back() {},
  forward() {},
  refresh() {},
  push() {},
  replace() {},
  prefetch() {},
  hmrRefresh() {},
};

function render(element: ReactNode) {
  return renderToStaticMarkup(createElement(AppRouterContext.Provider, { value: router as never }, element));
}

function journalRow(overrides: Partial<SiteJournalRow> = {}): SiteJournalRow {
  return {
    id: LIVE_ID,
    slug: "villa-fit-out-whitefield",
    title: "Villa fit-out, Whitefield",
    description: "Ground-up villa with a basement.",
    cover_media: null,
    project_type: "Residential",
    city: "Bengaluru",
    region: "Karnataka",
    budget_range: null,
    timeline_start_date: "2026-01-05",
    status: "published",
    health_status: "watch_procurement",
    owner_id: OWNER,
    tags: [],
    visibility: "public",
    ai_summary: null,
    featured: false,
    moderation_status: "clean",
    created_at: "2026-01-05T04:00:00.000Z",
    updated_at: "2026-03-01T04:00:00.000Z",
    ...overrides,
  };
}

function entryRow(id: string, week: number, overrides: Partial<SiteJournalEntryRow> = {}): SiteJournalEntryRow {
  return {
    id,
    journal_id: LIVE_ID,
    week_number: week,
    entry_type: "procurement_update",
    title: `Week ${week} update`,
    content: `What changed on site in week ${week}.`,
    media: [],
    location_city: null,
    location_region: null,
    location_area: null,
    risk_level: "low",
    tags: [],
    ai_insight: null,
    related_discussion_ids: [],
    created_by: OWNER,
    moderation_status: "clean",
    created_at: "2026-04-01T04:00:00.000Z",
    ...overrides,
  };
}

const live: SiteJournalProject = toSiteJournalProject({
  journal: journalRow(),
  entries: [
    entryRow("e1", 1),
    entryRow("e3", 3, {
      risk_level: "high",
      title: "Shuttering supplier pulled out",
      media: [
        { type: "image", url: "https://images.example.com/slab.jpg", caption: "Level 2 slab" },
        { type: "image", url: "https://images.example.com/rebar.jpg" },
      ],
    }),
  ],
  noteCounts: { e3: 2 },
  people: { [OWNER]: { name: "Asha Rao", avatarPath: null } },
});

function sample(index: number): SiteJournalProject {
  const id = `d2100000-0000-4000-8000-00000000000${index}`;
  return toSiteJournalProject({
    journal: journalRow({
      id,
      slug: `demo-net-journal-${index}`,
      title: `Demonstration journal ${index} — Chennai`,
      description: "Demonstration site journal. Fictional weekly diary.",
      city: "Chennai",
      health_status: "stable",
    }),
    entries: [1, 2, 3, 4].map((week) => entryRow(`${id}-${week}`, week, { journal_id: id, title: `Demonstration week ${week}` })),
    noteCounts: {},
    people: {},
  });
}

const filters = { q: undefined, city: undefined, projectType: undefined, risk: undefined };

function view(props: Partial<Parameters<typeof JournalsFeedView>[0]> = {}) {
  return render(
    createElement(JournalsFeedView, {
      journals: [],
      samples: [],
      cities: [],
      types: [],
      pulse: null,
      signedIn: false,
      filters,
      ...props,
    }),
  );
}

describe("JournalsFeedView", () => {
  it("explains what a journal is and opens the sample fold while no member journal is listed", () => {
    const samples = [sample(1), sample(2)];
    const html = view({ samples, pulse: liveJournalPulse(samples) });
    assert.match(html, /No member has published a site journal yet/);
    assert.match(html, /A site journal is a weekly record of one site/);
    assert.match(html, /<details open=""/);
    assert.match(html, /Sample journals/);
    assert.match(html, /2 fictional site journals that show how IDENTITI works/);
    assert.match(html, /Demonstration journal 1/);
    // Samples are never network size: no count line, and no zero anywhere.
    assert.doesNotMatch(html, /live journal/);
    assert.doesNotMatch(html, /\b0 (?:journals|on procurement|flagged)/);
    // A visitor starts a journal through sign-in, and comes back to the form.
    assert.match(html, /href="\/auth\/sign-in\?next=%2Fjournals%2Fnew"[^>]*>Start a site journal/);
  });

  it("shows a live journal as a timeline: photos, health, weeks, latest entry and owner", () => {
    const html = view({ journals: [live], samples: [sample(1)], pulse: liveJournalPulse([live, sample(1)]), signedIn: true });
    assert.match(html, /1 live journal(?!s)/);
    assert.match(html, /src="https:\/\/images\.example\.com\/slab\.jpg"/);
    assert.match(html, /alt="Level 2 slab"/);
    assert.match(html, /Site health: <\/span>Procurement watch/);
    assert.match(html, /Week 3\. 2 of 3 weeks logged\. 1 high-risk week\./);
    assert.match(html, /Latest · Procurement update/);
    assert.match(html, /Shuttering supplier pulled out/);
    assert.match(html, /Asha Rao/);
    assert.match(html, /2<span class="sr-only"> field notes<\/span>/);
    // The fold stays closed when member journals lead the page.
    assert.match(html, /<details class=/);
    assert.doesNotMatch(html, /<details open/);
    assert.match(html, /href="\/journals\/new"/);
  });

  it("prints a fixed date on the server and leaves relative words to the browser (JRN-2)", () => {
    const html = view({ journals: [live] });
    const time = /<time\b[^>]*>.*?<\/time>/.exec(html)?.[0];
    assert.equal(time, '<time dateTime="2026-04-01T04:00:00.000Z" title="1 Apr 2026">Updated 1 Apr 2026</time>');
    assert.doesNotMatch(html, /ago|just now/i);
  });

  it("never prints a raw entry type key", () => {
    const html = view({ journals: [live] });
    assert.doesNotMatch(html, /procurement_update/);
  });

  it("says plainly when only samples match the filters", () => {
    const html = view({ samples: [sample(1)], filters: { ...filters, city: "Chennai" } });
    assert.match(html, /No live journal matches these filters/);
    assert.match(html, /<details open=""/);
    assert.doesNotMatch(html, /No member has published/);
  });

  it("offers to clear the filters when nothing matches", () => {
    const html = view({ filters: { ...filters, q: "nothing" } });
    assert.match(html, /No journals match/);
    assert.match(html, /Show all journals/);
    assert.doesNotMatch(html, /<details/);
  });
});

describe("HealthChip", () => {
  it("never paints a stable site in verification green", () => {
    const html = render(createElement(HealthChip, { health: "stable" }));
    assert.match(html, /Stable/);
    assert.doesNotMatch(html, /verify|success/);
  });

  it("marks procurement watch as a warning and delay risk as danger", () => {
    assert.match(render(createElement(HealthChip, { health: "watch" })), /text-warning/);
    assert.match(render(createElement(HealthChip, { health: "risk" })), /text-destructive/);
  });
});

describe("entryDate", () => {
  it("still writes India-time dates for existing importers", () => {
    assert.equal(entryDate("2026-12-31T20:00:00Z"), "1 Jan 2027");
    assert.equal(entryDate(undefined), null);
  });
});
