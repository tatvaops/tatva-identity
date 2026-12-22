import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { hireItemListJsonLd } from "@/lib/hire/structured-data";

const ORIGIN = "https://example.test";
const LIVE = "3f2b8c1e-7d4a-4f6b-9a1c-2e5d8f0b7c3a";
const LIVE_2 = "9a1c2e5d-7d4a-4f6b-9a1c-3f2b8c1e0b7c";
const DEMO = "a0000000-0000-4000-8000-000000000001";

const person = (id: string, handle: string, occupationMode: "white_collar" | "blue_collar" = "blue_collar") => ({
  id,
  handle,
  fullName: `Name ${handle}`,
  headline: handle === "asha" ? "Electrician" : null,
  occupationMode,
});

describe("hireItemListJsonLd", () => {
  it("lists live people in page order with canonical profile URLs", () => {
    const data = hireItemListJsonLd(
      { name: "Electricians in Bengaluru on IDENTITI", path: "/hire/electrician/bengaluru", people: [person(LIVE, "asha"), person(DEMO, "demo"), person(LIVE_2, "ravi", "white_collar")] },
      ORIGIN,
    );
    assert.deepEqual(data, {
      "@context": "https://schema.org",
      "@type": "ItemList",
      name: "Electricians in Bengaluru on IDENTITI",
      url: "https://example.test/hire/electrician/bengaluru",
      numberOfItems: 2,
      itemListElement: [
        {
          "@type": "ListItem",
          position: 1,
          item: { "@type": "Person", name: "Name asha", jobTitle: "Electrician", url: "https://example.test/gig-workers/asha" },
        },
        {
          "@type": "ListItem",
          position: 2,
          item: { "@type": "Person", name: "Name ravi", url: "https://example.test/professionals/ravi" },
        },
      ],
    });
  });

  it("renders nothing when only demonstration records are shown", () => {
    assert.equal(hireItemListJsonLd({ name: "x", path: "/hire/a/b", people: [person(DEMO, "demo")] }, ORIGIN), null);
    assert.equal(hireItemListJsonLd({ name: "x", path: "/hire/a/b", people: [] }, ORIGIN), null);
  });
});
