import AxeBuilder from "@axe-core/playwright";
import { expect, test, type APIRequestContext, type Page, type TestInfo } from "@playwright/test";

/**
 * Signed-out, read-only coverage of the newer public surfaces: local sign-in
 * codes, profile and company share sheets, the project photo lightbox, the
 * journal reading progress bar, the 404 page and the admin guards.
 *
 * Nothing here signs in or submits a form. Entities are discovered from the
 * public directories at run time, and a test skips (with a reason) when the
 * backend has nothing to show, so the suite is safe against any deployment.
 */

const remoteDeployment = Boolean(process.env.E2E_BASE_URL?.startsWith("https://"));
/** Production keeps long-lived connections, and a dev server keeps an HMR socket. */
const GOTO_WAIT = "domcontentloaded" as const;
const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const PHONE = { width: 390, height: 844 };
/** How many directory entries to probe when looking for one with a given feature. */
const PROBE_LIMIT = 12;

/** How long to keep probing before settling for "nothing found" and skipping. */
const PROBE_BUDGET_MS = 90_000;

/** A cold dev-server compile of a route can take most of a minute. */
test.describe.configure({ timeout: 300_000 });

const IGNORED_CONSOLE = [
  /Download the React DevTools/i,
  /favicon\.ico/i,
  /\[HMR\]|\[Fast Refresh\]|webpack-hmr|turbopack-hmr/i,
  ...(remoteDeployment ? [] : [/ERR_SSL_PROTOCOL_ERROR/]),
];

/** The shared error notice (components/states/empty-state.tsx), as text or escaped HTML. */
const UNAVAILABLE = /Couldn(?:'|&#x27;|&apos;|\u2019)t load this page/;
/** A query against a busy backend can fail once and succeed on the next request. */
const LOAD_ATTEMPTS = 4;

function unavailableNotice(page: Page) {
  return page.getByRole("alert").filter({ hasText: UNAVAILABLE });
}

function collectConsoleErrors(page: Page) {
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

/** Detail links (`/prefix/<id>`) found in the server-rendered HTML of `path`. */
async function detailLinks(request: APIRequestContext, path: string, prefix: string): Promise<string[]> {
  // An empty directory is a reason to skip; a directory that fails to load is not.
  // The app renders its "Couldn't load this page" notice with a 200 when a query
  // fails, so a passing status alone does not mean the list is really empty.
  let html = "";
  for (let attempt = 1; ; attempt += 1) {
    const response = await request.get(path, { timeout: 120_000 });
    expect(response.status(), `${path} status`).toBe(200);
    html = await response.text();
    if (!UNAVAILABLE.test(html)) break;
    expect(attempt, `${path} kept answering "Couldn't load this page"`).toBeLessThan(LOAD_ATTEMPTS);
    await new Promise((resolve) => setTimeout(resolve, 5_000));
  }
  const pattern = new RegExp(`href="(${prefix}/[^"?#/]+)"`, "g");
  const found = new Set<string>();
  for (const match of html.matchAll(pattern)) {
    const href = match[1];
    if (/\/(new|create|edit)$/.test(href)) continue;
    found.add(href);
  }
  return [...found];
}

async function expectNoCriticalAxe(page: Page, testInfo: TestInfo, label: string) {
  const axe = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  await testInfo.attach(`axe-${label}`, {
    body: JSON.stringify(axe.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length, help: v.help })), null, 2),
    contentType: "application/json",
  });
  const critical = axe.violations.filter((violation) => violation.impact === "critical");
  expect(critical.map((v) => `${v.id} (${v.nodes.length})`), `${label} critical a11y`).toEqual([]);
}

async function expectNoSidewaysScroll(page: Page, label: string) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow, `${label} scrolls sideways by ${overflow}px`).toBeLessThanOrEqual(1);
}

/** Opens `path` and checks the basics every public page owes a visitor. */
async function openPublicPage(page: Page, path: string) {
  for (let attempt = 1; ; attempt += 1) {
    const response = await page.goto(path, { waitUntil: GOTO_WAIT });
    expect(response, `no response for ${path}`).not.toBeNull();
    expect(response!.status(), `${path} status`).toBe(200);
    await expect(page.locator("h1").or(unavailableNotice(page)).first()).toBeVisible({ timeout: 60_000 });
    if ((await unavailableNotice(page).count()) === 0) break;
    expect(attempt, `${path} kept showing "Couldn't load this page"`).toBeLessThan(LOAD_ATTEMPTS);
    await page.waitForTimeout(5_000);
  }
  await expect(page.locator("h1")).toHaveCount(1);
}

/**
 * Clicks the page's Share button and returns the dialog it opens. The button is
 * server-rendered and only responds once React has hydrated it, which on a busy
 * dev server can lag well behind first paint, so the click is retried.
 */
async function openShareDialog(page: Page) {
  const share = page.getByRole("button", { name: "Share", exact: true }).first();
  await expect(share).toBeVisible();
  const dialog = page.getByRole("dialog");
  await expect(async () => {
    // A dev-server refresh can re-render the page into the error notice mid-test.
    if ((await unavailableNotice(page).count()) > 0) await page.reload({ waitUntil: GOTO_WAIT });
    if (!(await dialog.isVisible())) await share.click({ timeout: 5_000 });
    await expect(dialog).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 150_000, intervals: [500, 1_000, 2_000] });
  return dialog;
}

test.describe("sign-in", () => {
  // A server is in one of four states (docs/whatsapp-sign-in.md). With WhatsApp sign-in
  // switched off it either offers on-screen codes (a developer's machine with
  // IDENTITI_LOCAL_OTP=on, reached on loopback) or says mobile sign-in is paused, and in
  // both cases it never promises a WhatsApp code. With the switch on it offers WhatsApp codes.
  // A deployment that cannot start sessions says sign-in isn't set up yet, whatever the switch says.
  test("offers the sign-in channel this server really has", async ({ page }, testInfo) => {
    await openPublicPage(page, "/auth/sign-in");
    const main = page.locator("main, body").first();
    const localCodes = page.getByRole("button", { name: "Get sign-in code" });
    const paused = page.getByText("Mobile sign-in is paused");
    const notSetUp = page.getByText("Sign-in isn't set up on this site yet");
    const whatsapp = page.getByRole("button", { name: "Send WhatsApp code" });
    await expect(localCodes.or(paused).or(notSetUp).or(whatsapp).first()).toBeVisible();
    if (await whatsapp.isVisible()) {
      // WhatsApp sign-in is on: the form names the channel and never the development wording.
      await expect(main).toContainText(/whatsapp/i);
      await expect(main).not.toContainText("This development server shows the 6-digit code on screen");
      await expect(paused).toHaveCount(0);
      await expect(notSetUp).toHaveCount(0);
    } else {
      if (await localCodes.isVisible()) {
        await expect(main).toContainText("This development server shows the 6-digit code on screen");
      } else {
        await expect(page.getByRole("link", { name: "Browse public passports" })).toBeVisible();
      }
      await expect(main).not.toContainText(/whatsapp/i);
    }
    await expectNoCriticalAxe(page, testInfo, "sign-in");
  });

  // An expired or invalid sign-in link lands here with ?error=link. The notice must point at
  // the channel this server really offers: WhatsApp only when that sign-in is switched on.
  test("explains an expired sign-in link in terms of the channel on offer", async ({ page }) => {
    await openPublicPage(page, "/auth/sign-in?error=link");
    const main = page.locator("main, body").first();
    const localCodes = page.getByRole("button", { name: "Get sign-in code" });
    const paused = page.getByText("Mobile sign-in is paused");
    const notSetUp = page.getByText("Sign-in isn't set up on this site yet");
    const whatsapp = page.getByRole("button", { name: "Send WhatsApp code" });
    await expect(localCodes.or(paused).or(notSetUp).or(whatsapp).first()).toBeVisible();
    if (await whatsapp.isVisible()) {
      await expect(main).toContainText(
        "That sign-in link is invalid or expired. Request a WhatsApp code instead.",
      );
      return;
    }
    // The link notice is part of the code form; a paused server shows its panel instead.
    if (await localCodes.isVisible()) {
      await expect(main).toContainText(
        "That sign-in link is invalid or expired. Request a sign-in code instead.",
      );
    }
    await expect(main).not.toContainText(/whatsapp/i);
  });
});

for (const kind of [
  { name: "professional", directory: "/professionals" },
  { name: "gig worker", directory: "/gig-workers" },
] as const) {
  test(`${kind.name} page: share sheet, phone layout, a11y, clean console`, async ({ page, request }, testInfo) => {
    const links = await detailLinks(request, kind.directory, kind.directory);
    test.skip(links.length === 0, `${kind.directory} lists nobody`);
    const path = links[0];
    testInfo.annotations.push({ type: "entity", description: path });

    const errors = collectConsoleErrors(page);
    await openPublicPage(page, path);
    await expectNoCriticalAxe(page, testInfo, `${kind.name}-page`);

    const dialog = await openShareDialog(page);
    await expect(dialog.getByRole("heading", { name: /^Share / })).toBeVisible();
    await expect(dialog.getByRole("button", { name: /^Cop(y|ied)/ })).toBeVisible();
    // The link on offer is this page's own public address.
    await expect(dialog.locator("input[readonly]").first()).toHaveValue(new RegExp(`${path}$`));
    await expectNoCriticalAxe(page, testInfo, `${kind.name}-share-sheet`);
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();

    await page.setViewportSize(PHONE);
    await page.waitForTimeout(300);
    await expectNoSidewaysScroll(page, `${path} at ${PHONE.width}px`);

    expect(errors, `${path} console errors`).toEqual([]);
  });
}

test("company page: share panel opens with a copy control", async ({ page, request }, testInfo) => {
  const links = await detailLinks(request, "/companies", "/companies");
  test.skip(links.length === 0, "/companies lists no organisations");
  const path = links[0];
  testInfo.annotations.push({ type: "entity", description: path });

  await openPublicPage(page, path);
  await expectNoCriticalAxe(page, testInfo, "company-page");

  const dialog = await openShareDialog(page);
  await expect(dialog.getByRole("heading", { name: /^Share / })).toBeVisible();
  await expect(dialog.getByRole("button", { name: /^Cop(y|ied)/ })).toBeVisible();
  await expect(dialog.getByRole("list", { name: "Share options" })).toBeVisible();
  await expectNoCriticalAxe(page, testInfo, "company-share-panel");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
});

test("project page: gallery photo opens a lightbox and Escape closes it", async ({ page, request }, testInfo) => {
  const links = await detailLinks(request, "/projects", "/projects");
  test.skip(links.length === 0, "/projects lists no projects");

  // Find a project whose own page (not a journal it redirects to) carries gallery photos.
  let path: string | null = null;
  let probed = 0;
  const deadline = Date.now() + PROBE_BUDGET_MS;
  for (const candidate of links.slice(0, PROBE_LIMIT)) {
    if (Date.now() > deadline) break;
    probed += 1;
    const response = await request.get(candidate, { timeout: 120_000 });
    if (!response.ok() || !new URL(response.url()).pathname.startsWith("/projects/")) continue;
    if (/aria-label="Open photo \d+ of \d+/.test(await response.text())) {
      path = candidate;
      break;
    }
  }
  test.skip(path === null, `none of the ${probed} projects probed has gallery photos`);
  testInfo.annotations.push({ type: "entity", description: path! });

  await openPublicPage(page, path!);
  const firstPhoto = page.getByRole("button", { name: /^Open photo 1 of \d+/ }).first();
  await firstPhoto.scrollIntoViewIfNeeded();
  await firstPhoto.click();
  const lightbox = page.getByRole("dialog");
  await expect(lightbox).toBeVisible();
  await expect(lightbox.locator("img").first()).toBeVisible();
  await expectNoCriticalAxe(page, testInfo, "project-lightbox");
  await page.keyboard.press("Escape");
  await expect(lightbox).toBeHidden();
  // Focus returns to the page rather than being lost with the dialog.
  await expect(firstPhoto).toBeVisible();
});

test("journal page: reading progress bar is present", async ({ page, request }, testInfo) => {
  // Journals are linked from /journals, and a project with a journal redirects to it.
  const candidates = new Set(await detailLinks(request, "/journals", "/journals"));
  if (candidates.size === 0) {
    const projects = await detailLinks(request, "/projects", "/projects");
    const deadline = Date.now() + PROBE_BUDGET_MS;
    for (const project of projects.slice(0, PROBE_LIMIT)) {
      if (Date.now() > deadline) break;
      const response = await request.get(project, { timeout: 120_000 });
      const landed = new URL(response.url()).pathname;
      if (response.ok() && /^\/journals\/[^/]+$/.test(landed) && !landed.endsWith("/new")) {
        candidates.add(landed);
        break;
      }
    }
  }
  test.skip(candidates.size === 0, "no public site journal is listed or linked from a project");
  const path = [...candidates][0];
  testInfo.annotations.push({ type: "entity", description: path });

  await openPublicPage(page, path);
  await expect(page.locator("#journal-reading-root")).toHaveCount(1);
  // Decorative bar pinned to the top of the viewport; hidden from assistive tech.
  const bar = page.locator('div[aria-hidden="true"][data-visible] > div.origin-left');
  await expect(bar).toHaveCount(1);
  await expect(bar).toHaveCSS("transform", /matrix|none/);
});

test("404 page: one h1 and a search box", async ({ page }, testInfo) => {
  const response = await page.goto("/this-page-does-not-exist-e2e", { waitUntil: GOTO_WAIT });
  expect(response?.status()).toBe(404);
  await expect(page.locator("h1")).toHaveCount(1);
  await expect(page.locator("h1")).toHaveText("Page not found");
  const search = page.getByRole("search", { name: "Search the network" });
  await expect(search).toBeVisible();
  await expect(search.getByRole("searchbox")).toBeVisible();
  await expect(search).toHaveAttribute("action", "/search");
  await expectNoCriticalAxe(page, testInfo, "not-found");
});

for (const path of ["/admin/features", "/admin/growth"]) {
  test(`${path} sends a signed-out visitor to sign-in`, async ({ page }) => {
    await page.goto(path, { waitUntil: GOTO_WAIT });
    await expect(page).toHaveURL(new RegExp(`/auth/sign-in\\?next=${encodeURIComponent(path)}$`));
    await expect(page.locator("h1")).toHaveCount(1);
  });
}
