import { describe, expect, it } from "vite-plus/test";

import { divideRoundHalfEven } from "./integer-math.js";

describe("half-even integer division", () => {
  it("keeps an even retained digit and increments an odd retained digit at exact halves", () => {
    expect(divideRoundHalfEven(24n, 10n)).toBe(2n);
    expect(divideRoundHalfEven(25n, 10n)).toBe(2n);
    expect(divideRoundHalfEven(35n, 10n)).toBe(4n);
    expect(divideRoundHalfEven(36n, 10n)).toBe(4n);
  });

  it("applies the same tie-breaking rule to negative values", () => {
    expect(divideRoundHalfEven(-25n, 10n)).toBe(-2n);
    expect(divideRoundHalfEven(-35n, 10n)).toBe(-4n);
  });

  it("normalises a negative denominator and rejects division by zero", () => {
    expect(divideRoundHalfEven(35n, -10n)).toBe(-4n);
    expect(() => divideRoundHalfEven(1n, 0n)).toThrow(/zero/);
  });
});
