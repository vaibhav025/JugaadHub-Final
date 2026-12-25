import { defineConfig, devices } from "@playwright/test";

const PORT = Number(process.env.E2E_PORT || 3100);
// Playwright's WebKit build on Windows takes ~5 s per click (Chromium: ~0.3 s), so multi-step
// flows need more time there. This is a test-runner limitation, not app performance.
const WEBKIT_TIMEOUT = 150_000;

// Runs against a local production build (`npm run build:e2e` first). The tests behave like an
// anonymous visitor only: they read public pages and never sign up, log in or pay.
export default defineConfig({
  testDir: "tests/e2e",
  timeout: 45_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
    // The home hero loops CSS animations forever; Playwright's software-rendered WebKit on Windows
    // starves its actionability checks while they run. Functional tests run with motion reduced;
    // smoke.spec.ts "hero motion" covers the animation itself with motion allowed.
    reducedMotion: "reduce",
  },
  webServer: {
    command: `npx next start -p ${PORT}`,
    env: { NEXT_DIST_DIR: ".next-e2e" }, // built by `npm run build:e2e`, separate from the dev server's .next
    url: `http://localhost:${PORT}/api/config`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "firefox", use: { ...devices["Desktop Firefox"] } },
    { name: "webkit", use: { ...devices["Desktop Safari"] }, timeout: WEBKIT_TIMEOUT },
    { name: "mobile-chrome", use: { ...devices["Pixel 7"] } },
    { name: "mobile-safari", use: { ...devices["iPhone 14"] }, timeout: WEBKIT_TIMEOUT },
    { name: "tablet", use: { ...devices["iPad (gen 7)"] }, timeout: WEBKIT_TIMEOUT },
  ],
});
