import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  durationLabel,
  ENQUIRY_LIMITS,
  ENQUIRY_MESSAGE_PREFIXES,
  enquiryBlockReason,
  enquiryFacets,
  enquiryFormSchema,
  enquiryNeedLine,
  enquiryNotificationTitle,
  enquirySignInHref,
  enquirySummary,
  formatEnquiryMessage,
  formatMobile,
  maskPhones,
  normaliseMobile,
  noRecipientMessage,
  NOT_A_QUOTE,
  ownerReplyMedian,
  parseEnquiryInput,
  replyDelayLabel,
  replyTimeBucket,
  replyTimeLine,
  withEnquireParam,
  type ReplySample,
} from "@/lib/domain/enquiry";

const ORG = "6b1f0c52-8d3e-4b7a-9c1d-2e3f4a5b6c7d";
const DEMO_ORG = "d0000000-0000-4000-8000-000000000101";
const SERVICE = "1c2d3e4f-5a6b-4c7d-8e9f-0a1b2c3d4e5f";

function input(overrides: Record<string, unknown> = {}) {
  return {
    target: { kind: "organisation", id: ORG },
    serviceId: null,
    productId: null,
    profileServiceId: null,
    ask: "callback",
    need: "Modular kitchen",
    city: "Whitefield, Bengaluru",
    timing: "this_month",
    budget: "",
    replyVia: "call",
    phone: "98450 12345",
    note: "",
    ...overrides,
  };
}

describe("enquiry input", () => {
  it("accepts a complete callback request and normalises the mobile", () => {
    const parsed = parseEnquiryInput(input());
    assert.equal(parsed.ok, true);
    if (parsed.ok) {
      assert.equal(parsed.value.mobile, "+919845012345");
      assert.equal(parsed.value.need, "Modular kitchen");
    }
  });

  it("needs 3 to 160 characters of need", () => {
    assert.equal(parseEnquiryInput(input({ need: "ab" })).ok, false);
    assert.equal(parseEnquiryInput(input({ need: "   abc   " })).ok, true);
    assert.equal(parseEnquiryInput(input({ need: "x".repeat(161) })).ok, false);
  });

  it("needs a place only for a site visit", () => {
    const visit = parseEnquiryInput(input({ ask: "site_visit", city: "" }));
    assert.equal(visit.ok, false);
    if (!visit.ok) assert.match(visit.error, /where the site is/);
    assert.equal(parseEnquiryInput(input({ ask: "details", city: "", replyVia: "identiti", phone: "" })).ok, true);
    assert.equal(parseEnquiryInput(input({ city: "x".repeat(81) })).ok, false);
  });

  it("needs a valid mobile for a call or WhatsApp, and drops it for a message on IDENTITI", () => {
    assert.equal(parseEnquiryInput(input({ replyVia: "call", phone: "" })).ok, false);
    assert.equal(parseEnquiryInput(input({ replyVia: "whatsapp", phone: "12345" })).ok, false);
    const onIdentiti = parseEnquiryInput(input({ replyVia: "identiti", phone: "98450 12345" }));
    assert.equal(onIdentiti.ok, true);
    if (onIdentiti.ok) assert.equal(onIdentiti.value.mobile, null);
  });

  it("limits the note to 1,000 characters", () => {
    assert.equal(parseEnquiryInput(input({ note: "n".repeat(1000) })).ok, true);
    assert.equal(parseEnquiryInput(input({ note: "n".repeat(1001) })).ok, false);
  });

  it("takes uuid targets and context ids only, and says the page is gone otherwise", () => {
    const bad = parseEnquiryInput(input({ target: { kind: "organisation", id: "aurum-habitat" } }));
    assert.deepEqual(bad, { ok: false, error: "That page is no longer available." });
    assert.equal(parseEnquiryInput(input({ serviceId: "not-an-id" })).ok, false);
    assert.equal(parseEnquiryInput(input({ serviceId: SERVICE })).ok, true);
    assert.equal(parseEnquiryInput(input({ target: { kind: "team", id: ORG } })).ok, false);
  });

  it("rejects values outside the fixed choices", () => {
    assert.equal(parseEnquiryInput(input({ ask: "quote" })).ok, false);
    assert.equal(parseEnquiryInput(input({ timing: "tomorrow" })).ok, false);
    assert.equal(parseEnquiryInput(input({ budget: "lots" })).ok, false);
    assert.equal(parseEnquiryInput(input({ budget: "2l_10l" })).ok, true);
  });

  it("the form schema applies the same cross-field rules", () => {
    const result = enquiryFormSchema.safeParse({
      ask: "site_visit",
      need: "Modular kitchen",
      city: "",
      timing: "this_month",
      budget: "",
      replyVia: "call",
      phone: "98450 12345",
      note: "",
    });
    assert.equal(result.success, false);
    assert.deepEqual(result.error?.issues.map((issue) => issue.path.join(".")), ["city"]);
  });
});

describe("normaliseMobile", () => {
  it("reads Indian mobiles written in the usual ways", () => {
    for (const raw of ["9845012345", "09845012345", "+91 98450-12345", "919845012345", "98450.12345", "0091 98450 12345"]) {
      assert.equal(normaliseMobile(raw), "+919845012345", raw);
    }
  });

  it("refuses landlines, short numbers and text", () => {
    for (const raw of ["022 2345 6789", "12345", "", "call me", "+91 2223456789", "5845012345", "+0 123 456 789"]) {
      assert.equal(normaliseMobile(raw), null, raw);
    }
  });

  it("keeps another country's code", () => {
    assert.equal(normaliseMobile("+44 20 7946 0958"), "+442079460958");
    assert.equal(normaliseMobile("+971 50 123 4567"), "+971501234567");
  });

  it("formats an Indian mobile for reading", () => {
    assert.equal(formatMobile("+919845012345"), "+91 98450 12345");
    assert.equal(formatMobile("+442079460958"), "+442079460958");
  });
});

describe("formatEnquiryMessage", () => {
  it("writes the lines in order and leaves out empty ones", () => {
    const message = formatEnquiryMessage({
      ask: "callback",
      need: "  Modular   kitchen ",
      city: "Whitefield, Bengaluru",
      timing: "this_month",
      budget: "2l_10l",
      replyVia: "call",
      mobile: "+919845012345",
      note: "Two-storey villa.",
    });
    assert.deepEqual(message.split("\n"), [
      "Callback request: Modular kitchen",
      "Where: Whitefield, Bengaluru",
      "When: This month",
      "Budget: ₹2–10 lakh",
      "Reach me by: Phone call on +91 98450 12345",
      "Note: Two-storey villa.",
      "Sent as a request on IDENTITI. Not a quote or a booking.",
    ]);
  });

  it("has no number when the reply is on IDENTITI, and no budget or place when not given", () => {
    const message = formatEnquiryMessage({
      ask: "details",
      need: "Wardrobe finishes",
      city: "",
      timing: "flexible",
      budget: "",
      replyVia: "identiti",
      mobile: "+919845012345",
      note: null,
    });
    assert.deepEqual(message.split("\n"), [
      "Details request: Wardrobe finishes",
      "When: Flexible",
      "Reach me by: Message on IDENTITI",
      "Sent as a request on IDENTITI. Not a quote or a booking.",
    ]);
    assert.doesNotMatch(message, /9845/);
  });

  it("starts with a prefix the operators' list knows", () => {
    for (const ask of ["callback", "site_visit", "details"] as const) {
      const first = formatEnquiryMessage({ ask, need: "Roofing", timing: "flexible", replyVia: "identiti" }).split("\n")[0];
      assert.ok(ENQUIRY_MESSAGE_PREFIXES.some((prefix) => first.startsWith(prefix)), first);
    }
  });
});

describe("notifications and previews", () => {
  it("the summary never carries the phone number", () => {
    const summary = enquirySummary({
      senderName: "Rohan Mehta",
      need: "Call 98450 12345 about a kitchen",
      city: "Whitefield +91 98450 12345",
      timing: "this_month",
    });
    assert.doesNotMatch(summary, /98450|12345/);
    assert.match(summary, /^Rohan Mehta: /);
    assert.match(summary, /This month$/);
  });

  it("the need line is one line, clipped, and never carries the phone number", () => {
    assert.equal(enquiryNeedLine("Call me on 98450 12345\nabout the   kitchen"), "Call me on [number hidden] about the kitchen");
    const long = enquiryNeedLine("Modular kitchen ".repeat(10));
    assert.equal(long.length, 80);
    assert.ok(long.endsWith("…"));
    assert.equal(enquiryNeedLine(null), "");
  });

  it("titles name the ask and the page", () => {
    assert.equal(enquiryNotificationTitle("callback", "Aurum Habitat"), "New callback request · Aurum Habitat");
    assert.equal(enquiryNotificationTitle("site_visit", null), "New site visit request");
  });

  it("maskPhones hides mobiles and international numbers but not dates or money", () => {
    assert.equal(maskPhones("Call 98450 12345 today"), "Call [number hidden] today");
    assert.equal(maskPhones("Ring +44 20 7946 0958"), "Ring [number hidden]");
    assert.equal(maskPhones("Visit on 2026-12-22"), "Visit on 2026-12-22");
    assert.equal(maskPhones("Budget ₹50,000 for 1200 sq ft"), "Budget ₹50,000 for 1200 sq ft");
  });

  it("the no-recipient message fits the action error limit for ordinary names", () => {
    assert.ok(noRecipientMessage("Aurum Habitat Interiors").length <= 140);
    assert.match(NOT_A_QUOTE, /not a quote or a booking/);
  });
});

describe("reply time", () => {
  it("buckets a median at the boundaries", () => {
    const minute = 60;
    const hour = 60 * minute;
    assert.equal(replyTimeBucket(59 * minute), "within an hour");
    assert.equal(replyTimeBucket(61 * minute), "within a few hours");
    assert.equal(replyTimeBucket(6 * hour), "within a few hours");
    assert.equal(replyTimeBucket(24 * hour), "within a day");
    assert.equal(replyTimeBucket(72 * hour), "within 3 days");
    assert.equal(replyTimeBucket(7 * 24 * hour), "within a week");
    assert.equal(replyTimeBucket(7 * 24 * hour + 1), null);
    assert.equal(replyTimeBucket(null), null);
    assert.equal(replyTimeBucket(-1), null);
    assert.equal(replyTimeLine(3 * hour), "Usually replies within a few hours");
    assert.equal(replyTimeLine(undefined), null);
  });

  it("labels a reply delay", () => {
    assert.equal(replyDelayLabel("2026-12-20T10:00:00Z", "2026-12-20T13:10:00Z"), "Replied in 3 h");
    assert.equal(replyDelayLabel("2026-12-20T10:00:00Z", "2026-12-20T10:25:00Z"), "Replied in 25 min");
    assert.equal(replyDelayLabel("2026-12-20T10:00:00Z", "2026-12-23T10:00:00Z"), "Replied in 3 days");
    assert.equal(replyDelayLabel("2026-12-20T10:00:00Z", null), null);
    assert.equal(durationLabel(20), "under a minute");
    assert.equal(durationLabel(59.7 * 60), "1 h");
  });

  it("counts statuses from real rows", () => {
    assert.deepEqual(enquiryFacets([{ status: "new" }, { status: "new" }, { status: "replied" }, { status: "closed" }]), {
      all: 4,
      new: 2,
      replied: 1,
      closed: 1,
    });
  });

  describe("ownerReplyMedian", () => {
    const now = Date.parse("2026-12-22T12:00:00Z");
    const day = 24 * 3600 * 1000;
    let serial = 0;
    function sample(ageDays: number, replyHours: number | null, extra: Partial<ReplySample> = {}): ReplySample {
      serial += 1;
      const created = now - ageDays * day;
      return {
        id: `id-${String(serial).padStart(3, "0")}`,
        senderId: `buyer-${serial}`,
        createdAt: new Date(created).toISOString(),
        firstReplyAt: replyHours == null ? null : new Date(created + replyHours * 3600 * 1000).toISOString(),
        closedBy: null,
        ...extra,
      };
    }

    it("needs five eligible requests", () => {
      const four = [1, 2, 3, 30].map((hours) => sample(10, hours));
      assert.equal(ownerReplyMedian(four, now), null);
      assert.equal(ownerReplyMedian([...four, sample(10, 4)], now), 3 * 3600);
    });

    it("counts old unanswered requests as no reply", () => {
      const rows = [sample(10, 1), sample(10, 2), sample(10, 5), sample(10, null), sample(10, null)];
      assert.equal(ownerReplyMedian(rows, now), 5 * 3600);
      const quiet = [sample(10, 1), sample(10, 2), sample(10, null), sample(10, null), sample(10, null)];
      assert.equal(ownerReplyMedian(quiet, now), null);
    });

    it("leaves out fresh unanswered ones, ones the buyer closed, repeat buyers and old ones", () => {
      const regular = sample(20, 1, { closedBy: "buyer-regular", senderId: "buyer-regular" });
      const rows = [
        regular,
        sample(10, 2),
        sample(10, 3),
        sample(10, 4),
        sample(2, null),
        sample(12, null, { senderId: "buyer-gone", closedBy: "buyer-gone" }),
        sample(5, 100, { senderId: "buyer-regular" }),
        sample(120, 1),
      ];
      assert.equal(ownerReplyMedian(rows, now), null);
      assert.equal(ownerReplyMedian([...rows, sample(9, null)], now), 3 * 3600);
    });

    it("an unanswered request the owner closed still counts as no reply", () => {
      const rows = [sample(10, 1), sample(10, 2), sample(10, null, { closedBy: "owner" }), sample(10, null), sample(10, 3)];
      assert.equal(ownerReplyMedian(rows, now), 3 * 3600);
    });
  });
});

describe("who may send a request", () => {
  it("refuses demo pages, one's own page and the organisation's staff", () => {
    assert.equal(enquiryBlockReason({ target: { kind: "organisation", id: DEMO_ORG }, viewerId: null }), "demo");
    assert.equal(enquiryBlockReason({ target: { kind: "profile", id: ORG }, viewerId: ORG }), "self");
    assert.equal(enquiryBlockReason({ target: { kind: "organisation", id: ORG }, viewerId: SERVICE, isStaff: true }), "staff");
    assert.equal(enquiryBlockReason({ target: { kind: "organisation", id: ORG }, viewerId: SERVICE }), null);
    assert.equal(enquiryBlockReason({ target: { kind: "profile", id: ORG }, viewerId: null }), null);
  });

  it("asks only the primary button to reopen the sheet after sign-in", () => {
    assert.equal(withEnquireParam("/service-brands/aurum"), "/service-brands/aurum?enquire=1");
    assert.equal(withEnquireParam("/companies/aurum?tab=services"), "/companies/aurum?tab=services&enquire=1");
    assert.equal(enquirySignInHref("/service-brands/aurum", true), `/auth/sign-in?next=${encodeURIComponent("/service-brands/aurum?enquire=1")}`);
    assert.equal(enquirySignInHref("/service-brands/aurum", false), `/auth/sign-in?next=${encodeURIComponent("/service-brands/aurum")}`);
  });

  it("keeps the limits strict", () => {
    assert.ok(ENQUIRY_LIMITS.send.max <= 5);
    assert.ok(ENQUIRY_LIMITS.perTarget.max <= 3);
    assert.ok(ENQUIRY_LIMITS.daily.max <= 30);
  });
});
