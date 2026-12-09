import { defineConfig, devices } from "@playwright/test";

/**
 * Browser tests.
 *
 *   npm run build && npm run test:e2e              public, read-only journeys
 *   E2E_BASE_URL=https://staging.example npm run test:e2e
 *
 * The `public` project only reads. It is safe to point at any deployment and it
 * starts the local production build with first-party analytics switched off so
 * that test traffic never lands in product_events or view counters.
 *
 * The `signed-in` project creates accounts and content. It runs only when
 * E2E_WRITABLE_BACKEND=1 is set, and must only ever be pointed at a disposable
 * Supabase project (never the live one). See e2e/README.md.
 */
const port = Number(process.env.E2E_PORT ?? 3100);
const baseURL = process.env.E2E_BASE_URL ?? `http://127.0.0.1:${port}`;
const writable = process.env.E2E_WRITABLE_BACKEND === "1";
const remoteDeployment = Boolean(process.env.E2E_BASE_URL?.startsWith("https://"));

export default defineConfig({
  testDir: "./e2e",
  outputDir: "./test-results",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI || remoteDeployment ? 2 : 0,
  workers: remoteDeployment ? 1 : Number(process.env.E2E_WORKERS ?? 2),
  timeout: remoteDeployment ? 90_000 : 60_000,
  reporter: [["list"], ["html", { open: "never", outputFolder: "playwright-report" }]],
  timeout: 60_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "off",
  },
  projects: [
    {
      name: "public-desktop",
      testMatch: /public\/.*\.spec\.ts/,
      use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } },
    },
    {
      name: "public-mobile",
      testMatch: /public\/.*\.spec\.ts/,
      use: { ...devices["Pixel 7"] },
    },
    ...(writable
      ? [
          {
            name: "signed-in",
            testMatch: /signed-in\/.*\.spec\.ts/,
            fullyParallel: false,
            use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } },
          },
        ]
      : []),
  ],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: `npm run start -- -p ${port}`,
        url: baseURL,
        reuseExistingServer: true,
        timeout: 180_000,
        env: { FIRST_PARTY_ANALYTICS: "off" },
      },
});
