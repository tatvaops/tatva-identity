import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, it } from "node:test";

/**
 * admin-console-security-16: every operator page refuses on its own, before any
 * loader runs, instead of relying on the layout (the App Router renders a page
 * segment independently of what its layout returns).
 */

const ADMIN_APP = join(process.cwd(), "src", "app", "admin");

function pages(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return pages(path);
    return name === "page.tsx" ? [path] : [];
  });
}

const FIRST_STATEMENT = /export default async function \w+\([\s\S]*?\)\s*\{\s*?\r?\n\s*([^\r\n]*)/;

describe("operator page gate", () => {
  const files = pages(ADMIN_APP);

  it("covers every admin page", () => {
    assert.ok(files.length >= 15, `expected at least 15 admin pages, found ${files.length}`);
  });

  for (const file of files) {
    it(`${relative(process.cwd(), file)} calls requireOperatorPage() first`, () => {
      const source = readFileSync(file, "utf8");
      assert.match(source, /import \{ requireOperatorPage \} from "@\/lib\/admin\/access";/);
      // The first statement inside the component body is the gate.
      const match = FIRST_STATEMENT.exec(source);
      assert.ok(match, "no async default export");
      assert.match(match[1], /^await requireOperatorPage\("\/admin[a-z/-]*"\);$/);
    });
  }
});
