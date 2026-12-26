import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const LEGAL_PAGES = [
  { path: "/privacy-policy", heading: /privacy policy/i },
  { path: "/terms-and-conditions", heading: /terms/i },
  { path: "/cookie-policy", heading: /cookie policy/i },
  { path: "/refund-policy", heading: /refund/i },
  { path: "/privacy-choices", heading: /your data/i },
];

/** Fails the test if the page tries to create/sign in an account. */
async function forbidAuthCalls(page: Page) {
  const authCalls: string[] = [];
  await page.route(/\/auth\/v1\/(signup|token|otp|verify|authorize)/, (route) => {
    authCalls.push(route.request().url());
    return route.abort();
  });
  return authCalls;
}

const seriousViolations = async (page: Page) => {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  return results.violations
    .filter((v) => v.impact === "serious" || v.impact === "critical")
    .map((v) => `${v.id}: ${v.help} → ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`);
};

test.describe("public pages", () => {
  test("home page renders the marketplace", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto("/");
    await expect(page).toHaveTitle(/JugaadHub/);
    await expect(page.getByRole("heading", { level: 1 })).toContainText(/Why buy it\?\s*Just jugaad it\./i);
    await expect(page.locator("#marketplace")).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("on a phone the category tiles are in the first screen", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    const tile = page.locator(".cat-tile").first();
    await expect(tile).toBeVisible();
    const box = await tile.boundingBox();
    expect(box!.y + box!.height).toBeLessThanOrEqual(844);
  });

  test("category tiles filter the feed and toggle off", async ({ page }) => {
    await page.goto("/");
    const books = page.locator(".cat-tile", { hasText: "Books" });
    await books.click();
    await expect(books).toHaveAttribute("aria-pressed", "true");
    await books.click();
    await expect(books).toHaveAttribute("aria-pressed", "false");
  });

  test("tapping a listing opens its preview without revealing the owner", async ({ page }) => {
    await page.goto("/");
    const open = page.getByRole("button", { name: /^View details for / }).first();
    const hasListings = await open.waitFor({ timeout: 15_000 }).then(() => true, () => false);
    test.skip(!hasListings, "no listings in this database");
    await open.click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText("Verified USICT student")).toBeVisible();
    await expect(dialog.getByText(/\d{11}/)).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
  });

  test("picking dates in the calendar changes the prices, by mouse and keyboard", async ({ page }) => {
    await page.goto("/");
    const open = page.getByRole("button", { name: /^Rent for:/ });
    const hasListings = await open.waitFor({ timeout: 15_000 }).then(() => true, () => false);
    test.skip(!hasListings, "no listings in this database");
    await open.click();
    const dialog = page.getByRole("dialog", { name: "Select rental dates" });
    await expect(dialog.getByRole("button", { name: "Pick the first day" })).toBeDisabled();
    await dialog.getByRole("button", { name: /, today/ }).click();
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("Enter");
    await expect(dialog.getByText(/You pay for 2 days/)).toBeVisible();
    // The button fades in from its disabled look; measure contrast once it has settled.
    await expect(dialog.getByRole("button", { name: "Show gear for 2 days" })).toHaveCSS("opacity", "1");
    expect(await seriousViolations(page)).toEqual([]);
    await dialog.getByRole("button", { name: "Show gear for 2 days" }).click();
    await expect(dialog).toBeHidden();
    await expect(open).toContainText("2 days");
    await page.getByRole("button", { name: "Clear dates" }).click();
    await expect(open).toContainText("Select dates");
  });

  test("footer links reach every legal page", async ({ page }) => {
    await page.goto("/");
    const footer = page.getByRole("contentinfo");
    for (const p of LEGAL_PAGES) {
      await expect(footer.locator(`a[href="${p.path}"]`)).toHaveCount(1);
    }
  });

  for (const p of LEGAL_PAGES) {
    test(`${p.path} loads with a heading${p.path === "/privacy-choices" ? "" : " and last-updated date"}`, async ({ page }) => {
      const res = await page.goto(p.path);
      expect(res?.status()).toBe(200);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(p.heading);
      if (p.path !== "/privacy-choices") await expect(page.getByText(/Last updated:/i).first()).toBeVisible();
      await expect(page.getByRole("contentinfo")).toBeVisible();
    });
  }

  test("unknown routes return 404", async ({ page }) => {
    const res = await page.goto("/definitely-not-a-page");
    expect(res?.status()).toBe(404);
  });
});

test.describe("security", () => {
  test("responses carry security headers", async ({ request }) => {
    const res = await request.get("/");
    const h = res.headers();
    expect(h["content-security-policy"]).toContain("frame-ancestors 'none'");
    expect(h["content-security-policy"]).toContain("object-src 'none'");
    expect(h["x-frame-options"]).toBe("DENY");
    expect(h["x-content-type-options"]).toBe("nosniff");
    expect(h["referrer-policy"]).toBe("strict-origin-when-cross-origin");
    expect(h["x-powered-by"]).toBeUndefined();
  });

  test("money and account APIs reject anonymous requests", async ({ request }) => {
    const id = "44444444-4444-4444-8444-444444444444";
    const calls = [
      request.post("/api/rentals/checkout", { data: { itemId: id, days: 1 } }),
      request.post("/api/offers", { data: { itemId: id, days: 1, offeredPrice: 50 } }),
      request.post(`/api/offers/${id}/pay`, { data: {} }),
      request.post(`/api/rentals/${id}/settle`, { data: {} }),
      request.post(`/api/rentals/${id}/verify-otp`, { data: { otp: "1234" } }),
      request.post("/api/payments/razorpay/order", { data: { kind: "topup", amount: 100 } }),
      request.delete(`/api/items/${id}`),
      request.post("/api/notify", { data: { email: "spoof@gmail.com" } }),
      request.post("/api/chat", { data: { userMessage: "hi" } }),
      request.get("/api/account/export"),
      request.get("/api/account/role"),
      request.get("/api/account/limits"),
      request.get(`/api/reviews?user=${id}`),
      request.patch(`/api/items/${id}`, { data: { itemValue: 1, deposit: 0 } }),
      request.post(`/api/rentals/${id}/actions`, { data: { action: "review", stars: 5 } }),
      request.post("/api/profiles", { data: { ids: [id] } }),
    ];
    for (const res of await Promise.all(calls)) expect(res.status(), res.url()).toBe(401);
  });

  test("webhook rejects unsigned events", async ({ request }) => {
    const res = await request.post("/api/payments/razorpay/webhook", { data: { event: "payment.captured" } });
    expect([401, 503]).toContain(res.status());
  });

  test("unknown addresses show the not-found page", async ({ page }) => {
    const res = await page.goto("/no-such-page");
    expect(res?.status()).toBe(404);
    await expect(page.getByRole("heading", { name: /page not found/i })).toBeVisible();
  });

  test("feature flags endpoint exposes no secrets", async ({ request }) => {
    const body = await (await request.get("/api/config")).json();
    expect(Object.keys(body).sort()).toEqual(["demoKyc", "demoWallet", "razorpay", "withdrawals"]);
  });
});

test.describe("login consent", () => {
  test("signing in requires agreeing to the Terms and Privacy Policy", async ({ page }) => {
    const authCalls = await forbidAuthCalls(page);
    await page.goto("/");
    await page.getByRole("button", { name: /^login$/i }).click();
    const dialog = page.locator("form").filter({ has: page.locator("#login-consent") });
    await expect(page.locator("#login-consent")).not.toBeChecked();
    await page.getByLabel(/email/i).first().fill("test.user@std.ggsipu.ac.in");
    await page.locator("#login-password").fill("not-a-real-password");
    await dialog.getByRole("button", { name: /continue/i }).click();
    await expect(page.getByText(/agree to the Terms and Privacy Policy/i)).toBeVisible();
    expect(authCalls).toEqual([]);
  });
});

test.describe("hero motion", () => {
  const transforms = (page: import("@playwright/test").Page) =>
    page.$$eval(".gear", (els) => els.map((e) => getComputedStyle(e).transform));

  test("floating gear keeps moving when motion is allowed", async ({ page, browserName }) => {
    test.skip(browserName === "webkit", "software-rendered WebKit on Windows is too slow for timing checks");
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");
    await page.waitForTimeout(1200);
    const before = await transforms(page);
    await page.waitForTimeout(1500);
    const after = await transforms(page);
    expect(before.length).toBeGreaterThanOrEqual(4);
    expect(after.filter((t, i) => t !== before[i]).length).toBe(before.length);
  });

  test("floating gear stays still with reduced motion", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");
    await page.waitForTimeout(800);
    const before = await transforms(page);
    await page.waitForTimeout(1000);
    expect(await transforms(page)).toEqual(before);
  });
});

test.describe("accessibility (WCAG 2.2 AA, serious/critical)", () => {
  for (const path of ["/", "/credits", ...LEGAL_PAGES.map((p) => p.path)]) {
    test(`no serious violations on ${path}`, async ({ page }) => {
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      expect(await seriousViolations(page)).toEqual([]);
    });
  }

  test("dark home page has no serious violations", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("jh-theme", "dark"));
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    await expect(page.locator("html")).toHaveClass(/dark/);
    expect(await seriousViolations(page)).toEqual([]);
  });

  test("dark theme has no serious violations either", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("jh-theme", "dark"));
    await page.goto("/privacy-policy");
    await expect(page.locator("html")).toHaveClass(/dark/);
    expect(await seriousViolations(page)).toEqual([]);
  });

  test("first Tab reaches the skip link", async ({ page, browserName }) => {
    test.skip(browserName === "webkit", "Safari doesn't Tab to links by default");
    await page.goto("/privacy-policy");
    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: /skip to main content/i })).toBeFocused();
  });
});

test.describe("responsive layout", () => {
  for (const path of ["/", "/privacy-policy", "/refund-policy"]) {
    test(`no horizontal overflow on ${path}`, async ({ page }) => {
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow).toBeLessThanOrEqual(1);
    });
  }
});
