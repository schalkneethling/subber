import { defineConfig, devices } from "@playwright/test";

const isContinuousIntegration = Boolean(process.env.CI);
// Screenshot baselines are made in the official Playwright image (see scripts/playwright-container.sh),
// so tests tagged @visual run only there. Every other assertion, ARIA snapshots included, runs anywhere.
const runsInPlaywrightContainer = process.env.PLAYWRIGHT_CONTAINER === "1";

export default defineConfig({
  testDir: "./e2e",
  outputDir: "test-results",
  snapshotPathTemplate: "{testDir}/__screenshots__/{testFilePath}/{arg}{ext}",
  expect: {
    toHaveScreenshot: {
      animations: "disabled",
      caret: "hide",
      maxDiffPixelRatio: 0.005,
      scale: "css",
    },
  },
  grepInvert: runsInPlaywrightContainer ? undefined : /@visual/,
  fullyParallel: true,
  forbidOnly: isContinuousIntegration,
  retries: isContinuousIntegration ? 2 : 0,
  workers: isContinuousIntegration ? 1 : undefined,
  reporter: isContinuousIntegration
    ? [
        ["line"],
        ["html", { open: "never", outputFolder: "playwright-report" }],
        ["@schalkneethling/axe-aggregate-reporter/reporter"],
      ]
    : [["list"], ["@schalkneethling/axe-aggregate-reporter/reporter"]],
  use: {
    baseURL: "http://127.0.0.1:4173",
    colorScheme: "light",
    locale: "en-US",
    screenshot: "only-on-failure",
    timezoneId: "UTC",
    trace: "on-first-retry",
    video: "retain-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: {
    command: "pnpm build && pnpm preview --host 127.0.0.1 --port 4173 --strictPort",
    url: "http://127.0.0.1:4173",
    reuseExistingServer: !isContinuousIntegration,
    timeout: 120_000,
  },
});
