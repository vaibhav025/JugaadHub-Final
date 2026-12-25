import { test, expect, type Page } from "@playwright/test";

// Never hits real auth: password grants / sign-ups are blocked; reset-email calls are answered locally.
async function guardAuth(page: Page) {
  const blocked: string[] = [];
  const resetCalls: string[] = [];
  await page.route(/\/auth\/v1\/(signup|token|otp|verify|authorize)/, (route) => {
    blocked.push(route.request().url());
    return route.abort();
  });
  await page.route(/\/auth\/v1\/recover/, (route) => {
    resetCalls.push(route.request().postData() || "");
    return route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
  });
  return { blocked, resetCalls };
}

async function openLogin(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: /^login$/i }).click();
  await expect(page.locator("#login-email")).toBeVisible();
}

test.describe("campus-only sign-in", () => {
  test("a personal email shows the popup and never reaches Supabase", async ({ page }) => {
    const { blocked } = await guardAuth(page);
    await openLogin(page);
    await page.locator("#login-email").fill("someone@gmail.com");
    await page.locator("#login-password").fill("whatever123");
    await page.locator("#login-consent").check();
    await page.getByRole("button", { name: /^continue$/i }).click();

    const dialog = page.getByRole("alertdialog", { name: /college email required/i });
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText("someone@gmail.com");
    await expect(dialog).toContainText("@std.ggsipu.ac.in");
    expect(blocked).toEqual([]);

    await dialog.getByRole("button", { name: /use my college email/i }).click();
    await expect(dialog).toBeHidden();
    await expect(page.locator("#login-email")).toBeVisible();
  });

  test("look-alike domains are rejected too", async ({ page }) => {
    await guardAuth(page);
    await openLogin(page);
    await page.locator("#login-email").fill("x@std.ggsipu.ac.in.evil.com");
    await page.locator("#login-password").fill("whatever123");
    await page.locator("#login-consent").check();
    await page.getByRole("button", { name: /^continue$/i }).click();
    await expect(page.getByRole("alertdialog")).toBeVisible();
  });

  test("a rejected Google sign-in redirect shows the popup", async ({ page }) => {
    await page.goto("/?error=server_error&error_code=unexpected_failure&error_description=Database+error+saving+new+user");
    await expect(page.getByRole("alertdialog", { name: /college email required/i })).toBeVisible();
    await expect(page).toHaveURL(/\/$/); // error params cleaned from the URL
    await page.keyboard.press("Escape");
    await expect(page.getByRole("alertdialog")).toBeHidden();
  });
});

test.describe("forgot password", () => {
  test("sends a reset link for a campus email (no account enumeration)", async ({ page }) => {
    const { resetCalls } = await guardAuth(page);
    await openLogin(page);
    await page.getByRole("button", { name: /forgot password/i }).click();
    await expect(page.getByRole("heading", { name: /reset your password/i })).toBeVisible();
    await page.locator("#reset-email").fill("riya.01@std.ggsipu.ac.in");
    await page.getByRole("button", { name: /send reset link/i }).click();

    await expect(page.getByRole("heading", { name: /check your inbox/i })).toBeVisible();
    await expect(page.getByText(/if an account exists for/i)).toBeVisible();
    await expect(page.getByRole("button", { name: /resend link in \d+s/i })).toBeDisabled();
    expect(resetCalls).toHaveLength(1);
    expect(resetCalls[0]).toContain("riya.01@std.ggsipu.ac.in");
    expect(decodeURIComponent(page.url())).not.toContain("riya"); // email never put in the URL
  });

  test("reset for a personal email shows the popup and sends nothing", async ({ page }) => {
    const { resetCalls } = await guardAuth(page);
    await openLogin(page);
    await page.getByRole("button", { name: /forgot password/i }).click();
    await page.locator("#reset-email").fill("me@yahoo.com");
    await page.getByRole("button", { name: /send reset link/i }).click();
    await expect(page.getByRole("alertdialog", { name: /college email required/i })).toBeVisible();
    expect(resetCalls).toEqual([]);
  });

  test("an expired reset link explains what to do", async ({ page }) => {
    await page.goto("/reset-password#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired");
    await expect(page.getByRole("heading", { name: /link not valid/i })).toBeVisible();
    await expect(page.getByText(/expired or was already used/i)).toBeVisible();
    await page.getByRole("button", { name: /request a new link/i }).click();
    await expect(page.locator("#login-email")).toBeVisible();
  });

  test("opening the reset page without a link doesn't offer a password form", async ({ page }) => {
    await page.goto("/reset-password");
    await expect(page.getByRole("heading", { name: /link not valid/i })).toBeVisible({ timeout: 10_000 });
    await expect(page.locator("#new-password")).toHaveCount(0);
  });
});
