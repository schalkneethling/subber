import { describe, expect, it } from "vitest";

import { currencyMinorDigits, formatMoney, parseMoneyToMinorUnits } from "./money.js";

describe("money input", () => {
  it("parses complete decimal strings directly into minor units", () => {
    expect(parseMoneyToMinorUnits("149.99", 2)).toBe(14_999);
    expect(parseMoneyToMinorUnits("149", 2)).toBe(14_900);
    expect(parseMoneyToMinorUnits("0.5", 2)).toBe(50);
    expect(parseMoneyToMinorUnits("1500", 0)).toBe(1_500);
    expect(parseMoneyToMinorUnits("1.234", 3)).toBe(1_234);
  });

  it("rejects partial, negative, over-precise, and unsafe values", () => {
    expect(() => parseMoneyToMinorUnits("12abc", 2)).toThrow(/valid amount/);
    expect(() => parseMoneyToMinorUnits("-1", 2)).toThrow(/valid amount/);
    expect(() => parseMoneyToMinorUnits("1.999", 2)).toThrow(/valid amount/);
    expect(() => parseMoneyToMinorUnits("9007199254740992", 2)).toThrow(/safe integer/);
  });

  it("uses currency metadata for zero- and three-decimal currencies", () => {
    expect(currencyMinorDigits("JPY")).toBe(0);
    expect(currencyMinorDigits("KWD")).toBe(3);
    expect(formatMoney(14_999, "ZAR", "en-ZA")).toContain("149,99");
  });
});
