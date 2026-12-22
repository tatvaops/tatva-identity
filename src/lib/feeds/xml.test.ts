import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { cdata, cdataElement, escapeHtml, escapeXml, rfc822, singleLine, stripInvalidXmlChars, textElement, tidyText } from "@/lib/feeds/xml";

describe("stripInvalidXmlChars", () => {
  it("removes C0 controls but keeps tab, line feed and carriage return", () => {
    assert.equal(stripInvalidXmlChars("a\u0000b\u0001c\u0008d\u000Be\u000Cf\u001Fg"), "abcdefg");
    assert.equal(stripInvalidXmlChars("a\tb\nc\rd"), "a\tb\nc\rd");
  });

  it("removes lone surrogates, U+FFFE and U+FFFF but keeps real astral characters", () => {
    assert.equal(stripInvalidXmlChars("a\uD800b"), "ab");
    assert.equal(stripInvalidXmlChars("a\uDC00b"), "ab");
    assert.equal(stripInvalidXmlChars("a\uFFFEb\uFFFFc"), "abc");
    assert.equal(stripInvalidXmlChars("crew \u{1F477} ok"), "crew \u{1F477} ok");
  });

  it("keeps Indic scripts and the rupee sign", () => {
    assert.equal(stripInvalidXmlChars("राजमिस्त्री ₹900/day தச்சர்"), "राजमिस्त्री ₹900/day தச்சர்");
  });

  it("returns an empty string for null and undefined", () => {
    assert.equal(stripInvalidXmlChars(null), "");
    assert.equal(stripInvalidXmlChars(undefined), "");
  });
});

describe("escapeXml", () => {
  it("escapes the five XML special characters", () => {
    assert.equal(escapeXml(`<a href="x" title='y'>R&D</a>`), "&lt;a href=&quot;x&quot; title=&apos;y&apos;&gt;R&amp;D&lt;/a&gt;");
  });

  it("neutralises an element break-out", () => {
    const out = escapeXml("</title><script>alert(1)</script>");
    assert.ok(!out.includes("<"));
    assert.ok(!out.includes(">"));
    assert.equal(out, "&lt;/title&gt;&lt;script&gt;alert(1)&lt;/script&gt;");
  });

  it("escapes an existing entity again instead of trusting it", () => {
    assert.equal(escapeXml("&lt;b&gt; &amp;"), "&amp;lt;b&amp;gt; &amp;amp;");
  });

  it("drops control characters before escaping", () => {
    assert.equal(escapeXml("a\u0000<\u0007b"), "a&lt;b");
  });
});

/** Text a conforming parser reads back from a run of CDATA sections. */
function readCdata(xml: string): string {
  let out = "";
  let rest = xml;
  while (rest.length > 0) {
    assert.ok(rest.startsWith("<![CDATA["), `unexpected text outside CDATA: ${rest.slice(0, 20)}`);
    const end = rest.indexOf("]]>");
    assert.ok(end >= 0);
    out += rest.slice(9, end);
    rest = rest.slice(end + 3);
  }
  return out;
}

describe("cdata", () => {
  it("wraps plain text", () => {
    assert.equal(cdata("Site engineer"), "<![CDATA[Site engineer]]>");
  });

  it("splits the terminator so the text cannot close the section", () => {
    const out = cdata("a]]>b");
    assert.equal(out, "<![CDATA[a]]]]><![CDATA[>b]]>");
    assert.equal(readCdata(out), "a]]>b");
  });

  it("round-trips hostile terminator runs", () => {
    for (const text of ["]]>", "]]>]]>", "]]]>", "]]]]>>", "x]]>", "]]>x", "]]><script>alert(1)</script>", "]]>]]><![CDATA["]) {
      assert.equal(readCdata(cdata(text)), text, text);
    }
  });

  it("leaves markup inside the section as inert text", () => {
    assert.equal(readCdata(cdata("</description><script>x</script>")), "</description><script>x</script>");
  });

  it("strips control characters", () => {
    assert.equal(cdata("a\u0000b\u000Bc"), "<![CDATA[abc]]>");
  });

  it("handles empty and missing values", () => {
    assert.equal(cdata(""), "<![CDATA[]]>");
    assert.equal(cdata(null), "<![CDATA[]]>");
  });
});

describe("elements", () => {
  it("builds escaped and CDATA elements", () => {
    assert.equal(textElement("title", "A & B"), "<title>A &amp; B</title>");
    assert.equal(cdataElement("title", "A & B"), "<title><![CDATA[A & B]]></title>");
  });
});

describe("singleLine and tidyText", () => {
  it("collapses whitespace to one line", () => {
    assert.equal(singleLine("  Site \n\t engineer  "), "Site engineer");
    assert.equal(singleLine(null), "");
    assert.equal(singleLine(" \u0000 "), "");
  });

  it("keeps paragraphs but trims lines and extra blank lines", () => {
    assert.equal(tidyText("  One  line \r\n\r\n\r\n\r\nTwo\rThree  "), "One line\n\nTwo\nThree");
  });
});

describe("rfc822", () => {
  it("formats in GMT", () => {
    assert.equal(rfc822(new Date("2026-12-14T08:30:00Z")), "Mon, 14 Dec 2026 08:30:00 GMT");
  });
});

describe("escapeHtml", () => {
  it("escapes markup and writes quotes as numeric references", () => {
    assert.equal(escapeHtml(`<a href="x" title='y'>R&D</a>`), "&lt;a href=&#34;x&#34; title=&#39;y&#39;&gt;R&amp;D&lt;/a&gt;");
  });

  it("drops characters XML 1.0 cannot carry", () => {
    assert.equal(escapeHtml("a\u0000b\u0008c"), "abc");
    assert.equal(escapeHtml(null), "");
  });
});
