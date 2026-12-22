import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { getPathMatch } from "next/dist/shared/lib/router/utils/path-match";
import nextConfig from "../../../next.config";

type Rule = { source: string; headers: { key: string; value: string }[] };

async function rules(): Promise<Rule[]> {
  assert.ok(nextConfig.headers);
  return (await nextConfig.headers()) as Rule[];
}

/** The header value a path ends up with: for one key, the last matching rule wins. */
async function effective(path: string, key: string): Promise<string | undefined> {
  let value: string | undefined;
  for (const rule of await rules()) {
    if (getPathMatch(rule.source, { strict: true, removeUnnamedParams: true })(path) === false) continue;
    for (const header of rule.headers) if (header.key === key) value = header.value;
  }
  return value;
}

const FRAMEABLE = ["/embed/person/asha-rao", "/embed/company/acme-interiors"];
const PROTECTED = [
  "/professionals",
  "/embed",
  "/embedded",
  "/embedded/person/asha",
  "/badge/person/asha-rao",
  "/professionals/asha-rao",
  "/passport/asha-rao",
  "/companies/acme",
  "/admin",
  "/auth/sign-in",
  "/api/health",
  "/x/embed/person/asha",
];

describe("framing headers in next.config.ts", () => {
  it("let only /embed/<...> be framed by other origins", async () => {
    for (const path of FRAMEABLE) {
      const csp = await effective(path, "Content-Security-Policy");
      assert.match(csp ?? "", /(^|; )frame-ancestors \*(;|$)/, path);
      assert.doesNotMatch(csp ?? "", /frame-ancestors 'none'/, path);
      assert.notEqual(await effective(path, "X-Frame-Options"), "DENY", path);
    }
  });

  it("keep every other route unframeable", async () => {
    for (const path of PROTECTED) {
      assert.equal(await effective(path, "X-Frame-Options"), "DENY", path);
      assert.match((await effective(path, "Content-Security-Policy")) ?? "", /frame-ancestors 'none'/, path);
    }
  });

  it("change nothing else in the embed content security policy", async () => {
    const site = await effective("/professionals", "Content-Security-Policy");
    const embed = await effective("/embed/person/asha-rao", "Content-Security-Policy");
    assert.equal(embed, site?.replace("frame-ancestors 'none'", "frame-ancestors *"));
    for (const key of ["Strict-Transport-Security", "X-Content-Type-Options", "Referrer-Policy", "Permissions-Policy"]) {
      assert.equal(await effective("/embed/person/asha-rao", key), await effective("/professionals", key), key);
    }
  });

  it("keep embed cards out of search indexes", async () => {
    assert.match((await effective("/embed/company/acme", "X-Robots-Tag")) ?? "", /noindex/);
  });
});
