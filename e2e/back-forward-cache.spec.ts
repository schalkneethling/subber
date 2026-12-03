import { expect, test } from "@playwright/test";

test.describe("back/forward cache", () => {
  test("keeps saving subscriptions after the browser restores the page", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("[data-app-shell]")).toHaveAttribute("data-state", "ready");
    // Playwright's Chromium does not restore pages from the back/forward cache, even with
    // --disable-back-forward-cache removed. Fire the events the browser sends when it puts a page in
    // the cache and restores it, so the test covers how the application handles them.
    await page.evaluate(() => {
      window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: true }));
      window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }));
    });

    await page.getByRole("button", { name: "Add your first subscription" }).click();
    const form = page.getByRole("form", { name: "Add subscription" });
    await form.getByLabel("Service", { exact: true }).selectOption({ label: "Netflix" });
    await form.getByLabel("Amount").fill("199.99");
    await form.getByRole("button", { name: "Save subscription" }).click();

    await expect(page.getByRole("heading", { name: "Your subscriptions" })).toBeVisible();
    await expect(page.getByText("Monthly total").locator("..")).toContainText("ZAR 199.99");
  });
});
