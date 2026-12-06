import { describe, expect, it } from "vite-plus/test";

import { monthlyEquivalentMinor } from "./cadence.js";

describe("monthly subscription normalisation", () => {
  it("normalises weekly and custom seven-day subscriptions through the same path", () => {
    expect(monthlyEquivalentMinor(7_000, "weekly")).toBe(30_437);
    expect(monthlyEquivalentMinor(7_000, "custom", 7)).toBe(30_437);
  });

  it("normalises month-based cadences at the single half-even rounding boundary", () => {
    expect(monthlyEquivalentMinor(1_001, "monthly")).toBe(1_001);
    expect(monthlyEquivalentMinor(3_002, "quarterly")).toBe(1_001);
    expect(monthlyEquivalentMinor(6_003, "biannual")).toBe(1_000);
    expect(monthlyEquivalentMinor(12_006, "annual")).toBe(1_000);
    expect(monthlyEquivalentMinor(12_018, "annual")).toBe(1_002);
  });

  it("rejects invalid inputs and results outside the safe-integer boundary", () => {
    expect(() => monthlyEquivalentMinor(10.5, "monthly")).toThrow(/safe integer/);
    expect(() => monthlyEquivalentMinor(100, "custom")).toThrow(/customIntervalDays/);
    expect(() => monthlyEquivalentMinor(100, "custom", 0)).toThrow(/customIntervalDays/);
    expect(() => monthlyEquivalentMinor(Number.MAX_SAFE_INTEGER, "weekly")).toThrow(/safe integer/);
  });
});
