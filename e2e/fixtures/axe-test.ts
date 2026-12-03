import fs from "node:fs/promises";

import AxeBuilder from "@axe-core/playwright";
import { formatFullReport } from "@schalkneethling/axe-aggregate-reporter";
import { expect, test as base } from "@playwright/test";

type AxeResults = Awaited<ReturnType<AxeBuilder["analyze"]>>;

interface AxeFixtures {
  analyzeAccessibility: () => Promise<AxeResults>;
}

export const test = base.extend<AxeFixtures>({
  analyzeAccessibility: async ({ page }, use, testInfo) => {
    await use(async () => {
      const results = await new AxeBuilder({ page })
        .options({ reporter: "v2" })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
        .analyze();
      const reportPath = testInfo.outputPath("axe.json");

      await fs.writeFile(reportPath, JSON.stringify(formatFullReport(results), null, 2));
      await testInfo.attach("axe.json", {
        contentType: "application/json",
        path: reportPath,
      });

      return results;
    });
  },
});

export { expect };
