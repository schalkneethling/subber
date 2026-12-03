import { expect, test } from "./fixtures/axe-test.js";

test.describe("first subscription", () => {
  test("shows a true empty state with one primary add action", async ({ page }) => {
    await page.goto("/");

    await expect(
      page.getByRole("heading", { name: "Know what leaves your account." }),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "Add your first subscription" })).toHaveCount(1);
    await expect(page.getByText(/R\s?0[.,]00/)).toHaveCount(0);
    await expect(page.getByText(/loading/i)).toHaveCount(0);
  });

  test("saves a catalogue subscription before showing the overview", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Add your first subscription" }).click();

    const form = page.getByRole("form", { name: "Add subscription" });
    await expect(form).toMatchAriaSnapshot(`
      - form "Add subscription":
        - combobox "Service"
        - textbox "Amount"
        - combobox "Currency"
        - combobox "Billing cadence"
        - combobox "Billed through"
        - textbox "Next billing date — Optional"
        - button "Save subscription"
        - button "Cancel"
    `);
    await expect(form.getByLabel("Currency")).toHaveValue("ZAR");

    await form.getByLabel("Service", { exact: true }).selectOption({ label: "Netflix" });
    await form.getByLabel("Amount").fill("199.99");
    await form.getByLabel("Billing cadence").selectOption("monthly");
    await form.getByLabel("Next billing date").fill("2026-08-31");
    await form.getByRole("button", { name: "Save subscription" }).click();

    await expect(page.getByRole("heading", { name: "Your subscriptions" })).toBeVisible();
    await expect(page.getByRole("listitem").filter({ hasText: "Netflix" })).toContainText(
      "ZAR 199.99",
    );
    await expect(page.getByText("Monthly total")).toBeVisible();
    await page.reload();
    await expect(page.getByRole("listitem").filter({ hasText: "Netflix" })).toBeVisible();
  });

  test("saves a custom service as text and never interprets its name as markup", async ({
    page,
  }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Add your first subscription" }).click();
    const form = page.getByRole("form", { name: "Add subscription" });

    await form.getByLabel("Service", { exact: true }).selectOption("custom");
    await form.getByLabel("Service name").fill('<img src=x onerror="window.hacked=true">');
    await form.getByLabel("Amount").fill("80");
    await form.getByRole("button", { name: "Save subscription" }).click();

    await expect(
      page.getByText('<img src=x onerror="window.hacked=true">', { exact: true }),
    ).toBeVisible();
    await expect(page.locator("img")).toHaveCount(0);
    await expect(page.evaluate(() => Reflect.get(window, "hacked"))).resolves.toBeUndefined();
  });

  test("sorts subscriptions by monthly cost and shows exactly one total", async ({ page }) => {
    await page.goto("/");
    await addSubscription(page, "Netflix", "100", "monthly");
    await page.getByRole("button", { name: "Add subscription" }).click();
    await fillAndSave(page, "Spotify", "70", "weekly");

    const items = page.getByRole("listitem");
    await expect(items).toHaveCount(2);
    await expect(items.first()).toContainText("Spotify");
    await expect(page.getByText("Monthly total").locator("..")).toContainText("ZAR 404.37");
    await expect(page.getByText(/exchange rate|United States dollar|USD/i)).toHaveCount(0);
  });

  test("uses the first subscription currency as the Phase 1 primary currency", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Add your first subscription" }).click();
    const firstForm = page.getByRole("form", { name: "Add subscription" });
    await firstForm.getByLabel("Service", { exact: true }).selectOption({ label: "Netflix" });
    await firstForm.getByLabel("Amount").fill("10");
    await firstForm.getByLabel("Currency").selectOption("USD");
    await firstForm.getByRole("button", { name: "Save subscription" }).click();

    await expect(page.getByText("Monthly total").locator("..")).toContainText("$10.00");
    await page.getByRole("button", { name: "Add subscription" }).click();
    const currency = page.getByRole("form", { name: "Add subscription" }).getByLabel("Currency");
    await expect(currency).toHaveValue("USD");
    await expect(currency.getByRole("option")).toHaveCount(1);
  });

  test("rejects a second currency saved from another tab and explains why", async ({
    context,
    page,
  }) => {
    const otherTab = await context.newPage();
    for (const tab of [page, otherTab]) {
      await tab.goto("/");
      await tab.getByRole("button", { name: "Add your first subscription" }).click();
    }

    const otherForm = otherTab.getByRole("form", { name: "Add subscription" });
    await otherForm.getByLabel("Service", { exact: true }).selectOption({ label: "Spotify" });
    await otherForm.getByLabel("Amount").fill("10");
    await otherForm.getByLabel("Currency").selectOption("USD");
    await otherForm.getByRole("button", { name: "Save subscription" }).click();
    await expect(otherTab.getByRole("heading", { name: "Your subscriptions" })).toBeVisible();

    const form = page.getByRole("form", { name: "Add subscription" });
    await form.getByLabel("Service", { exact: true }).selectOption({ label: "Netflix" });
    await form.getByLabel("Amount").fill("199.99");
    await form.getByRole("button", { name: "Save subscription" }).click();

    await expect(form.getByText(/already tracks subscriptions in USD/)).toBeVisible();
    await form.getByRole("button", { name: "Cancel" }).click();
    await expect(page.getByText("Monthly total").locator("..")).toContainText("$10.00");
    await expect(page.getByRole("listitem")).toHaveCount(1);

    await page.getByRole("button", { name: "Add subscription" }).click();
    await expect(form.getByLabel("Currency")).toHaveValue("USD");
  });

  test(
    "matches the reviewed single-subscription overview",
    { tag: "@visual" },
    async ({ page }) => {
      await page.goto("/");
      await addSubscription(page, "Netflix", "199.99", "monthly");
      await page.evaluate(() => document.fonts.ready);

      await expect(page.getByRole("main")).toHaveScreenshot("single-subscription-overview.png");
    },
  );

  test("ignores an abandoned custom interval after switching back to a fixed cadence", async ({
    page,
  }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Add your first subscription" }).click();
    const form = page.getByRole("form", { name: "Add subscription" });
    await form.getByLabel("Service", { exact: true }).selectOption({ label: "Netflix" });
    await form.getByLabel("Amount").fill("100");
    await form.getByLabel("Billing cadence").selectOption("custom");
    await form.getByLabel("Days between payments").fill("0");
    await form.getByLabel("Billing cadence").selectOption("monthly");
    await form.getByRole("button", { name: "Save subscription" }).click();

    await expect(page.getByRole("heading", { name: "Your subscriptions" })).toBeVisible();
  });

  test("accepts a corrected service name after rejecting a blank one", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Add your first subscription" }).click();
    const form = page.getByRole("form", { name: "Add subscription" });
    await form.getByLabel("Service", { exact: true }).selectOption("custom");
    await form.getByLabel("Service name").fill("   ");
    await form.getByLabel("Amount").fill("100");
    await form.getByRole("button", { name: "Save subscription" }).click();
    await expect(form.getByLabel("Service name")).toHaveJSProperty("validity.customError", true);

    await form.getByLabel("Service name").fill("Local gym");
    await form.getByRole("button", { name: "Save subscription" }).click();

    await expect(page.getByRole("heading", { name: "Your subscriptions" })).toBeVisible();
    await expect(page.getByRole("listitem")).toContainText("Local gym");
  });

  test("keeps the add flow usable at a phone-sized viewport", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await page.getByRole("button", { name: "Add your first subscription" }).click();

    const form = page.getByRole("form", { name: "Add subscription" });
    await expect(form.getByLabel("Service", { exact: true })).toBeInViewport();
    await expect(form.getByLabel("Amount")).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  });

  test("@a11y add-subscription form has no automatically detectable WCAG 2.2 AA violations", async ({
    page,
    analyzeAccessibility,
  }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Add your first subscription" }).click();

    const results = await analyzeAccessibility();

    expect(results.violations).toEqual([]);
  });

  test("@a11y subscription overview has no automatically detectable WCAG 2.2 AA violations", async ({
    page,
    analyzeAccessibility,
  }) => {
    await page.goto("/");
    await addSubscription(page, "Netflix", "199.99", "monthly");

    const results = await analyzeAccessibility();

    expect(results.violations).toEqual([]);
  });
});

async function addSubscription(
  page: import("@playwright/test").Page,
  service: string,
  amount: string,
  cadence: string,
): Promise<void> {
  await page.getByRole("button", { name: "Add your first subscription" }).click();
  await fillAndSave(page, service, amount, cadence);
}

async function fillAndSave(
  page: import("@playwright/test").Page,
  service: string,
  amount: string,
  cadence: string,
): Promise<void> {
  const form = page.getByRole("form", { name: "Add subscription" });
  await form.getByLabel("Service", { exact: true }).selectOption({ label: service });
  await form.getByLabel("Amount").fill(amount);
  await form.getByLabel("Billing cadence").selectOption(cadence);
  await form.getByRole("button", { name: "Save subscription" }).click();
  // Saving is asynchronous, so wait until the overview replaces the form before returning.
  await expect(page.getByRole("heading", { name: "Your subscriptions" })).toBeVisible();
}
