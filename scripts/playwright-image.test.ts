import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";

import { describe, expect, it } from "vite-plus/test";

const require = createRequire(import.meta.url);
const installedPlaywrightVersion: string = require("@playwright/test/package.json").version;

const projectRoot = new URL("../", import.meta.url);
const playwrightImagePattern = /mcr\.microsoft\.com\/playwright:v(?<version>[^\s"'-]+)-noble/g;

async function playwrightImageVersionsIn(relativePath: string): Promise<string[]> {
  const source = await readFile(new URL(relativePath, projectRoot), "utf8");

  return [...source.matchAll(playwrightImagePattern)].map((match) => match.groups?.version ?? "");
}

describe("Playwright container image", () => {
  it.each(["scripts/playwright-container.sh", ".github/workflows/ci.yml"])(
    "%s uses the image tag that matches the installed @playwright/test",
    async (relativePath) => {
      const versions = await playwrightImageVersionsIn(relativePath);

      expect(versions.length).toBeGreaterThan(0);
      expect(versions).toEqual(versions.map(() => installedPlaywrightVersion));
    },
  );
});
