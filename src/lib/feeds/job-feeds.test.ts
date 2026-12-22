import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  FEED_ITEM_LIMIT,
  buildFeedOpenings,
  buildIndeedFeed,
  buildJsonFeed,
  buildRssFeed,
  countryCode,
  descriptionHtml,
  descriptionText,
  isSyndicationDemoId,
  serializeJsonFeed,
  type FeedOrganisation,
} from "@/lib/feeds/job-feeds";
import type { GigPost, JobPost } from "@/lib/types/identity";

const ORIGIN = "https://identiti.example";
const ORG = "3f2b8c1e-7d4a-4f6b-9a1c-2e5d8f0b7c3a";
const ORG_2 = "5a6b7c8d-1e2f-4a3b-9c4d-5e6f7a8b9c0d";
const HIDDEN_ORG = "7e8f9a0b-1c2d-4e3f-8a4b-5c6d7e8f9a0b";
const JOB = "9c1d2e3f-4a5b-4c6d-8e7f-0a1b2c3d4e5f";
const JOB_2 = "1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d";
const GIG = "2b3c4d5e-6f7a-4b8c-9d0e-1f2a3b4c5d6e";
const DEMO_FIRST_SEED = "a0000000-0000-4000-8000-000000000001";
const DEMO_NETWORK_SEED = "a2100000-0000-4000-8000-000000000001";
const DEMO_ORG = "b2100000-0000-4000-8000-000000000004";

const organisations: FeedOrganisation[] = [
  { id: ORG, slug: "kaveri-interiors", name: "Kaveri Interiors", organisationType: "service_provider", city: "Bengaluru", state: "Karnataka", country: "India" },
  { id: ORG_2, slug: "deccan-panels", name: "Deccan Panels", organisationType: "manufacturer", city: "Hyderabad", state: "Telangana", country: "India" },
  { id: DEMO_ORG, slug: "demonstration-studio-4", name: "Demonstration studio 4", organisationType: "service_provider", city: "Mumbai", state: null, country: "India" },
];

function job(overrides: Partial<JobPost> = {}): JobPost {
  return {
    id: JOB,
    organisationId: ORG,
    recruiterProfileId: null,
    title: "Site engineer",
    city: "Bengaluru",
    employmentType: "permanent",
    experienceLabel: "3 to 5 years",
    salaryLabel: "₹6–8 LPA",
    skills: ["Site supervision", "BOQ"],
    description: "Run two interior fit-out sites.\n\nReport to the project head.",
    responsibilities: ["Daily site reports"],
    requirements: ["Diploma in civil engineering"],
    easyApply: true,
    closedAt: null,
    createdAt: "2026-12-10T09:00:00.000Z",
    ...overrides,
  };
}

function gig(overrides: Partial<GigPost> = {}): GigPost {
  return {
    id: GIG,
    organisationId: ORG_2,
    title: "Carpenters for modular install",
    siteName: "Whitefield tower B",
    projectId: null,
    trade: "Carpentry",
    shiftLabel: "Day shift",
    payLabel: "₹900 per day",
    distanceKm: null,
    startLabel: "Monday",
    seats: 4,
    duration: "1_week",
    description: "Wardrobe and kitchen install.",
    closedAt: null,
    createdAt: "2026-12-12T09:00:00.000Z",
    ...overrides,
  };
}

function build(input: { jobs?: JobPost[]; gigs?: GigPost[]; limit?: number } = {}) {
  return buildFeedOpenings({ jobs: input.jobs ?? [], gigs: input.gigs ?? [], organisations, origin: ORIGIN, limit: input.limit });
}

/** Loose well-formedness check: tags balance once CDATA sections are removed, and no raw "&" or "<" is left in text. */
function assertWellFormed(xml: string) {
  assert.ok(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>\n'));
  const body = xml.replace(/^<\?xml[^>]*\?>/, "").replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, "");
  assert.ok(!/&(?!(amp|lt|gt|quot|apos|#34|#39);)/.test(body), "unescaped ampersand");
  assert.ok(!/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/.test(xml), "control character");
  const stack: string[] = [];
  const tag = /<(\/?)([A-Za-z][\w:.-]*)((?:\s+[\w:.-]+="[^"<]*")*)\s*(\/?)>/g;
  let last = 0;
  for (let match = tag.exec(body); match; match = tag.exec(body)) {
    assert.ok(!body.slice(last, match.index).includes("<"), `stray "<" before ${match[0]}`);
    assert.ok(!body.slice(last, match.index).includes(">"), `stray ">" before ${match[0]}`);
    last = match.index + match[0].length;
    if (match[4]) continue;
    if (match[1]) assert.equal(stack.pop(), match[2], `unbalanced </${match[2]}>`);
    else stack.push(match[2]);
  }
  assert.ok(!/[<>]/.test(body.slice(last)), "stray markup at the end");
  assert.deepEqual(stack, []);
}

function count(haystack: string, needle: string) {
  return haystack.split(needle).length - 1;
}

describe("isSyndicationDemoId", () => {
  it("recognises every seed id shape and no live id", () => {
    assert.equal(isSyndicationDemoId(DEMO_FIRST_SEED), true);
    assert.equal(isSyndicationDemoId(DEMO_NETWORK_SEED), true);
    assert.equal(isSyndicationDemoId(DEMO_ORG.toUpperCase()), true);
    assert.equal(isSyndicationDemoId(JOB), false);
    assert.equal(isSyndicationDemoId(null), false);
    assert.equal(isSyndicationDemoId(""), false);
  });
});

describe("countryCode", () => {
  it("only returns a code it can be sure of", () => {
    assert.equal(countryCode("India"), "IN");
    assert.equal(countryCode(" india "), "IN");
    assert.equal(countryCode("ae"), "AE");
    assert.equal(countryCode("United Arab Emirates"), null);
    assert.equal(countryCode(null), null);
  });
});

describe("buildFeedOpenings", () => {
  it("maps a job with canonical URLs and only real fields", () => {
    const [item] = build({ jobs: [job()] });
    assert.equal(item.kind, "job");
    assert.equal(item.url, `${ORIGIN}/jobs/${JOB}`);
    assert.equal(item.company, "Kaveri Interiors");
    assert.equal(item.companyUrl, `${ORIGIN}/service-brands/kaveri-interiors`);
    assert.equal(item.city, "Bengaluru");
    assert.equal(item.state, "Karnataka");
    assert.equal(item.country, "IN");
    assert.equal(item.pay, "₹6–8 LPA");
    assert.equal(item.employmentType, "permanent");
    assert.deepEqual(item.tags, ["Job", "Site supervision", "BOQ"]);
    assert.equal(item.publishedAt.toISOString(), "2026-12-10T09:00:00.000Z");
  });

  it("does not borrow the organisation's state or country for a job in another city", () => {
    const [item] = build({ jobs: [job({ city: "Mysuru" })] });
    assert.equal(item.city, "Mysuru");
    assert.equal(item.state, null);
    assert.equal(item.country, null);
  });

  it("leaves out fields the listing does not have", () => {
    const [item] = build({
      jobs: [job({ city: null, salaryLabel: "  ", experienceLabel: null, skills: [], responsibilities: [], requirements: [], description: null })],
    });
    assert.equal(item.city, null);
    assert.equal(item.pay, null);
    assert.equal(item.description, null);
    assert.deepEqual(item.lists, []);
    assert.deepEqual(item.facts.map((entry) => entry.label), ["Organisation", "Employment type"]);
  });

  it("maps a gig without inventing a city or job type", () => {
    const [item] = build({ gigs: [gig()] });
    assert.equal(item.kind, "gig");
    assert.equal(item.url, `${ORIGIN}/gigs/${GIG}`);
    assert.equal(item.companyUrl, `${ORIGIN}/product-brands/deccan-panels`);
    assert.equal(item.city, null);
    assert.equal(item.employmentType, null);
    assert.equal(item.pay, "₹900 per day");
    assert.deepEqual(item.tags, ["Gig", "Carpentry"]);
    assert.deepEqual(
      item.facts.map((entry) => `${entry.label}=${entry.value}`),
      ["Organisation=Deccan Panels", "Trade=Carpentry", "Site=Whitefield tower B", "Starts=Monday", "Shift=Day shift", "Duration=1 week", "Seats=4", "Pay=₹900 per day"],
    );
  });

  it("excludes closed openings", () => {
    assert.deepEqual(build({ jobs: [job({ closedAt: "2026-12-11T00:00:00Z" })], gigs: [gig({ closedAt: "2026-12-13T00:00:00Z" })] }), []);
  });

  it("excludes a gig with no seats left, and keeps one that states no seat count", () => {
    assert.deepEqual(build({ jobs: [], gigs: [gig({ seats: 0 })] }), []);
    const unlimited = build({ jobs: [], gigs: [gig({ seats: null })] });
    assert.equal(unlimited.length, 1);
    assert.equal(unlimited[0]?.facts.some((item) => item.label === "Seats"), false);
    const some = build({ jobs: [], gigs: [gig({ seats: 2 })] });
    assert.deepEqual(some[0]?.facts.find((item) => item.label === "Seats")?.value, "2");
  });

  it("excludes demonstration openings of every seed id shape", () => {
    const items = build({
      jobs: [job({ id: DEMO_FIRST_SEED }), job({ id: "f2100000-0000-4000-8000-000000000003" })],
      gigs: [gig({ id: DEMO_NETWORK_SEED })],
    });
    assert.deepEqual(items, []);
  });

  it("excludes live-looking openings that belong to a demonstration organisation", () => {
    assert.deepEqual(build({ jobs: [job({ organisationId: DEMO_ORG })], gigs: [gig({ organisationId: DEMO_ORG })] }), []);
  });

  it("excludes openings whose organisation an anonymous visitor cannot read", () => {
    assert.deepEqual(build({ jobs: [job({ organisationId: HIDDEN_ORG })], gigs: [gig({ organisationId: HIDDEN_ORG })] }), []);
  });

  it("excludes untitled and undated openings", () => {
    assert.deepEqual(build({ jobs: [job({ title: " \u0000 " }), job({ id: JOB_2, createdAt: "not a date" })] }), []);
  });

  it("orders newest first across jobs and gigs and drops duplicates", () => {
    const items = build({
      jobs: [job(), job(), job({ id: JOB_2, createdAt: "2026-12-13T09:00:00.000Z" })],
      gigs: [gig()],
    });
    assert.deepEqual(items.map((item) => item.id), [JOB_2, GIG, JOB]);
  });

  it("caps the feed at 500 items, keeping the newest", () => {
    assert.equal(FEED_ITEM_LIMIT, 500);
    const jobs = Array.from({ length: 620 }, (_, index) =>
      job({
        id: `9c1d2e3f-4a5b-4c6d-8e7f-${String(index).padStart(12, "0")}`,
        createdAt: new Date(Date.UTC(2026, 0, 1) + index * 60_000).toISOString(),
      }),
    );
    const items = build({ jobs });
    assert.equal(items.length, 500);
    assert.equal(items[0].id, "9c1d2e3f-4a5b-4c6d-8e7f-000000000619");
    assert.equal(items[499].id, "9c1d2e3f-4a5b-4c6d-8e7f-000000000120");
    assert.equal(build({ jobs, limit: 5000 }).length, 500);
    assert.equal(build({ jobs, limit: 3 }).length, 3);
  });

  it("links an organisation without a slug by name only", () => {
    const items = buildFeedOpenings({
      jobs: [job()],
      gigs: [],
      organisations: [{ id: ORG, slug: null, name: "Kaveri Interiors" }],
      origin: ORIGIN,
    });
    assert.equal(items[0].companyUrl, null);
    assert.equal(items[0].state, null);
  });
});

describe("descriptions", () => {
  it("renders plain text with facts and lists", () => {
    const [item] = build({ jobs: [job()] });
    assert.equal(
      descriptionText(item),
      [
        "Run two interior fit-out sites.\n\nReport to the project head.",
        "Organisation: Kaveri Interiors\nLocation: Bengaluru\nEmployment type: Permanent\nExperience: 3 to 5 years\nPay: ₹6–8 LPA",
        "Responsibilities:\n- Daily site reports",
        "Requirements:\n- Diploma in civil engineering",
        "Skills:\n- Site supervision\n- BOQ",
      ].join("\n\n"),
    );
  });

  it("escapes listing text in the HTML body", () => {
    const [item] = build({
      jobs: [job({ description: '<img src=x onerror="alert(1)">\nR&D', skills: ["<b>bold</b>"], requirements: [], responsibilities: [] })],
    });
    const html = descriptionHtml(item);
    assert.ok(html.startsWith("<p>&lt;img src=x onerror=&#34;alert(1)&#34;&gt;<br/>R&amp;D</p>"));
    assert.ok(html.includes("<li>&lt;b&gt;bold&lt;/b&gt;</li>"));
    assert.ok(!html.includes("<img"));
    assert.ok(!html.includes("<b>"));
  });
});

const HOSTILE = [
  job({
    title: '</title><script>alert("x")</script>',
    city: "Bengaluru ]]> & <city>",
    salaryLabel: "]]><salary>1 & 2</salary>",
    experienceLabel: "5\u0000 years\u000B",
    skills: ["]]>", "A&B", "</category>"],
    description: "Line one ]]> still inside\u0001\n\n]]>]]><script>alert(1)</script> & more",
    requirements: ["<![CDATA[nested]]>"],
  }),
  gig({ title: "]]>", siteName: "</job><job>", trade: "&amp;", payLabel: "\uD800₹900" }),
];

describe("organisation link", () => {
  it("uses the stored passport kind over the kind inferred from the organisation type", () => {
    const stored: FeedOrganisation[] = [
      { id: ORG, slug: "kaveri-interiors", name: "Kaveri Interiors", organisationType: "developer", passportKind: "product_brand" },
    ];
    const [item] = buildFeedOpenings({ jobs: [job()], gigs: [], organisations: stored, origin: ORIGIN });
    assert.equal(item.companyUrl, `${ORIGIN}/product-brands/kaveri-interiors`);
    const [inferred] = buildFeedOpenings({
      jobs: [job()],
      gigs: [],
      organisations: [{ ...stored[0], passportKind: null }],
      origin: ORIGIN,
    });
    assert.equal(inferred.companyUrl, `${ORIGIN}/service-brands/kaveri-interiors`);
  });
});

describe("descriptionHtml", () => {
  it("escapes quotes as numeric references that HTML parsers understand", () => {
    const [item] = build({ jobs: [job({ description: `Don't apply without a "site-safety" card`, requirements: ["Driver's licence"] })] });
    const html = descriptionHtml(item);
    assert.ok(html.includes("<p>Don&#39;t apply without a &#34;site-safety&#34; card</p>"));
    assert.ok(html.includes("<li>Driver&#39;s licence</li>"));
    assert.ok(!html.includes("&apos;") && !html.includes("&quot;"));
  });
});

describe("buildRssFeed", () => {
  it("is a valid empty feed when there are no openings", () => {
    const xml = buildRssFeed([], ORIGIN);
    assertWellFormed(xml);
    assert.ok(xml.includes('<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"'));
    assert.ok(xml.includes(`<atom:link href="${ORIGIN}/feeds/jobs.xml" rel="self" type="application/rss+xml"/>`));
    assert.ok(xml.includes(`<link>${ORIGIN}/jobs</link>`));
    assert.ok(!xml.includes("<item>"));
    assert.ok(!xml.includes("lastBuildDate"));
    assert.ok(xml.trimEnd().endsWith("</channel>\n</rss>"));
  });

  it("writes one item per opening with a permalink guid and RFC 822 date", () => {
    const xml = buildRssFeed(build({ jobs: [job()], gigs: [gig()] }), ORIGIN);
    assertWellFormed(xml);
    assert.equal(count(xml, "<item>"), 2);
    assert.ok(xml.includes("<title>Site engineer</title>"));
    assert.ok(xml.includes(`<link>${ORIGIN}/jobs/${JOB}</link>`));
    assert.ok(xml.includes(`<guid isPermaLink="true">${ORIGIN}/jobs/${JOB}</guid>`));
    assert.ok(xml.includes("<pubDate>Thu, 10 Dec 2026 09:00:00 GMT</pubDate>"));
    assert.ok(xml.includes("<lastBuildDate>Sat, 12 Dec 2026 09:00:00 GMT</lastBuildDate>"));
    assert.ok(xml.includes("<dc:creator>Kaveri Interiors</dc:creator>"));
    assert.ok(xml.includes("<category>Job</category>"));
    assert.ok(xml.includes("<category>Carpentry</category>"));
    assert.ok(xml.indexOf(GIG) < xml.indexOf(JOB), "newest first");
  });

  it("stays well-formed with hostile titles, terminators and control characters", () => {
    const xml = buildRssFeed(build({ jobs: [HOSTILE[0] as JobPost], gigs: [HOSTILE[1] as GigPost] }), ORIGIN);
    assertWellFormed(xml);
    assert.equal(count(xml, "<item>"), 2);
    assert.equal(count(xml, "</item>"), 2);
    assert.equal(count(xml, "<title>"), 3);
    assert.ok(xml.includes("<title>&lt;/title&gt;&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;</title>"));
    assert.ok(xml.includes("<title>]]&gt;</title>"));
    assert.ok(!xml.includes("<script>"));
    assert.ok(xml.includes("<category>]]&gt;</category>"));
    assert.ok(xml.includes("<category>&lt;/category&gt;</category>"));
    // Inside the CDATA description the listing text is entity-escaped HTML, so no terminator survives.
    assert.ok(xml.includes("]]&gt;]]&gt;&lt;script&gt;alert(1)&lt;/script&gt; &amp; more"));
    assert.equal(count(xml, "<![CDATA["), count(xml, "]]>"));
    assert.equal(count(xml, "<![CDATA["), 2);
  });
});

describe("buildIndeedFeed", () => {
  it("is a valid empty feed when there are no openings", () => {
    const xml = buildIndeedFeed([], ORIGIN);
    assertWellFormed(xml);
    assert.ok(xml.includes("<source>\n<publisher>IDENTITI</publisher>"));
    assert.ok(xml.includes(`<publisherurl>${ORIGIN}/</publisherurl>`));
    assert.ok(!xml.includes("<job>"));
    assert.ok(xml.trimEnd().endsWith("</source>"));
  });

  it("writes Indeed fields in order for a job", () => {
    const xml = buildIndeedFeed(build({ jobs: [job()] }), ORIGIN);
    assertWellFormed(xml);
    const block = xml.slice(xml.indexOf("<job>"), xml.indexOf("</job>"));
    assert.deepEqual(
      [...block.matchAll(/^<([a-z]+)>/gm)].map((match) => match[1]),
      ["job", "title", "date", "referencenumber", "url", "company", "city", "state", "country", "description", "salary"],
    );
    assert.ok(block.includes("<title><![CDATA[Site engineer]]></title>"));
    assert.ok(block.includes("<date><![CDATA[Thu, 10 Dec 2026 09:00:00 GMT]]></date>"));
    assert.ok(block.includes(`<referencenumber><![CDATA[job-${JOB}]]></referencenumber>`));
    assert.ok(block.includes(`<url><![CDATA[${ORIGIN}/jobs/${JOB}]]></url>`));
    assert.ok(block.includes("<company><![CDATA[Kaveri Interiors]]></company>"));
    assert.ok(block.includes("<city><![CDATA[Bengaluru]]></city>"));
    assert.ok(block.includes("<state><![CDATA[Karnataka]]></state>"));
    assert.ok(block.includes("<country><![CDATA[IN]]></country>"));
    assert.ok(block.includes("<salary><![CDATA[₹6–8 LPA]]></salary>"));
    assert.ok(!xml.includes("<jobtype>"), "permanent has no documented Indeed job type");
    assert.ok(block.includes("<strong>Employment type:</strong> Permanent"));
    assert.ok(!xml.includes("lastBuildDate"), "not an Indeed element");
  });

  it("sends no job type for types Indeed does not document", () => {
    for (const employmentType of ["permanent", "contract", "temporary", "internship"] as const) {
      const xml = buildIndeedFeed(build({ jobs: [job({ employmentType })] }), ORIGIN);
      assert.ok(!xml.includes("<jobtype>"), employmentType);
    }
  });

  it("maps employment types to Indeed's vocabulary", () => {
    const xml = buildIndeedFeed(build({ jobs: [job({ employmentType: "part_time" })] }), ORIGIN);
    assert.ok(xml.includes("<jobtype><![CDATA[parttime]]></jobtype>"));
  });

  it("omits fields with no data instead of sending empty or guessed values", () => {
    const xml = buildIndeedFeed(build({ jobs: [job({ city: null, salaryLabel: null })], gigs: [gig({ payLabel: null })] }), ORIGIN);
    assertWellFormed(xml);
    for (const name of ["city", "state", "country", "salary"]) assert.ok(!xml.includes(`<${name}>`), name);
    assert.equal(count(xml, "<jobtype>"), 0);
    assert.ok(!xml.includes("<![CDATA[]]>"));
  });

  it("stays well-formed with hostile values in CDATA fields", () => {
    const xml = buildIndeedFeed(build({ jobs: [HOSTILE[0] as JobPost], gigs: [HOSTILE[1] as GigPost] }), ORIGIN);
    assertWellFormed(xml);
    assert.equal(count(xml, "<job>"), 2);
    assert.equal(count(xml, "</job>"), 2);
    // The hostile pay label contains a literal "<salary>", so count real elements at line starts.
    assert.equal(count(xml, "\n<salary><![CDATA["), 2);
    assert.ok(xml.includes('<title><![CDATA[</title><script>alert("x")</script>]]></title>'));
    assert.ok(xml.includes("<title><![CDATA[]]]]><![CDATA[>]]></title>"));
    assert.ok(xml.includes("<city><![CDATA[Bengaluru ]]]]><![CDATA[> & <city>]]></city>"));
    assert.ok(xml.includes("<salary><![CDATA[]]]]><![CDATA[><salary>1 & 2</salary>]]></salary>"));
    assert.ok(xml.includes("<salary><![CDATA[₹900]]></salary>"));
  });
});

describe("buildJsonFeed", () => {
  it("is a valid empty JSON Feed 1.1 document", () => {
    const feed = buildJsonFeed([], ORIGIN);
    assert.equal(feed.version, "https://jsonfeed.org/version/1.1");
    assert.equal(feed.home_page_url, `${ORIGIN}/jobs`);
    assert.equal(feed.feed_url, `${ORIGIN}/feeds/jobs.json`);
    assert.ok(feed.title.length > 0);
    assert.deepEqual(feed.items, []);
    assert.deepEqual(JSON.parse(serializeJsonFeed(feed)), feed);
  });

  it("writes items with ids, dates, authors and only real extension fields", () => {
    const feed = buildJsonFeed(build({ jobs: [job()], gigs: [gig()] }), ORIGIN);
    const [first, second] = feed.items;
    assert.equal(first.id, `${ORIGIN}/gigs/${GIG}`);
    assert.equal(first.date_published, "2026-12-12T09:00:00.000Z");
    assert.deepEqual(first.authors, [{ name: "Deccan Panels", url: `${ORIGIN}/product-brands/deccan-panels` }]);
    assert.deepEqual(first._identiti, { kind: "gig", organisation: "Deccan Panels", pay: "₹900 per day" });
    assert.equal(second.url, `${ORIGIN}/jobs/${JOB}`);
    assert.deepEqual(second._identiti, {
      kind: "job",
      organisation: "Kaveri Interiors",
      city: "Bengaluru",
      state: "Karnataka",
      country: "IN",
      pay: "₹6–8 LPA",
      employment_type: "permanent",
    });
    assert.ok(second.content_text.includes("Run two interior fit-out sites."));
  });

  it("serialises hostile text to inert, parseable JSON", () => {
    const feed = buildJsonFeed(build({ jobs: [HOSTILE[0] as JobPost], gigs: [HOSTILE[1] as GigPost] }), ORIGIN);
    const text = serializeJsonFeed(feed);
    assert.ok(!text.includes("<"));
    assert.ok(!text.includes(">"));
    assert.ok(!text.includes("&"));
    const parsed = JSON.parse(text) as typeof feed;
    assert.deepEqual(parsed, feed);
    assert.equal(parsed.items.find((item) => item._identiti.kind === "job")?.title, '</title><script>alert("x")</script>');
    assert.ok(!/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(JSON.stringify(parsed)));
  });
});
