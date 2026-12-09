import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/**
 * Read-only smoke test of every public route. Safe against any deployment: it
 * only navigates and reads. The local server runs with FIRST_PARTY_ANALYTICS=off
 * (see playwright.config.ts) so no analytics rows are written.
 *
 * For each route: the page loads without a server error, has exactly one h1,
 * logs no console errors, does not scroll sideways on a phone, and has no
 * critical accessibility violations.
 */

const PUBLIC_ROUTES = [
  "/",
  "/service-brands",
  "/product-brands",
  "/professionals",
  "/gig-workers",
  "/companies",
  "/projects",
  "/journals",
  "/careers",
  "/jobs",
  "/gigs",
  "/services",
  "/skills",
  "/forums",
  "/search?q=site",
  "/auth/sign-in",
];

/**
 * Console noise that is not an application defect. The CSP sends
 * upgrade-insecure-requests, so a local http:// server sees its own subresources
 * upgraded to https and failing with ERR_SSL_PROTOCOL_ERROR; that cannot happen
 * on the https deployment.
 */
const remoteDeployment = Boolean(process.env.E2E_BASE_URL?.startsWith("https://"));
/** Production keeps long-lived connections; `networkidle` never settles there. */
const GOTO_WAIT = remoteDeployment ? ("domcontentloaded" as const) : ("networkidle" as const);

const IGNORED_CONSOLE = [
  /Download the React DevTools/i,
  /favicon\.ico/i,
  ...(remoteDeployment ? [] : [/ERR_SSL_PROTOCOL_ERROR/]),
];

async function collectConsoleErrors(page: Page) {
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() !== "error") return;
    const text = message.text();
    if (IGNORED_CONSOLE.some((pattern) => pattern.test(text))) return;
    errors.push(text);
  });
  page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
  return errors;
}

for (const route of PUBLIC_ROUTES) {
  test(`public route ${route}`, async ({ page }, testInfo) => {
    const errors = await collectConsoleErrors(page);
    const response = await page.goto(route, { waitUntil: GOTO_WAIT });
    expect(response, `no response for ${route}`).not.toBeNull();
    expect(response!.status(), `${route} status`).toBeLessThan(500);

    await expect(page.locator("h1")).toHaveCount(1);

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, `${route} scrolls sideways by ${overflow}px`).toBeLessThanOrEqual(1);

    const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
    const critical = axe.violations.filter((violation) => violation.impact === "critical");
    await testInfo.attach(`axe-${testInfo.project.name}`, {
      body: JSON.stringify(axe.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length, help: v.help })), null, 2),
      contentType: "application/json",
    });
    expect(critical.map((v) => `${v.id} (${v.nodes.length})`), `${route} critical a11y`).toEqual([]);

    await page.screenshot({ path: testInfo.outputPath(`${testInfo.project.name}.png`), fullPage: false });
    expect(errors, `${route} console errors`).toEqual([]);
  });
}

test("protected pages send signed-out visitors to sign-in and keep the destination", async ({ page }) => {
  await page.goto("/messages?c=abc");
  await expect(page).toHaveURL(/\/auth\/sign-in\?next=%2Fmessages%3Fc%3Dabc/);
  await page.goto("/network");
  await expect(page).toHaveURL(/\/auth\/sign-in\?next=%2Fnetwork/);
});

test("a public company whose slug starts with 'new' is not gated", async ({ page }) => {
  const response = await page.goto("/companies/newbuild-test-slug");
  expect(response!.url()).not.toContain("/auth/sign-in");
});

test("the sign-in form only offers safe redirects", async ({ page }) => {
  await page.goto("/auth/sign-in?next=/.//evil.example");
  await expect(page.locator("h1")).toHaveCount(1);
  expect(page.url()).toContain("/auth/sign-in");
});
