import type { BillingCadence } from "./models.js";
import { bigintToSafeInteger, divideRoundHalfEven } from "./integer-math.js";

export const DAYS_PER_MONTH_NUMERATOR = 243_495n;
export const DAYS_PER_MONTH_DENOMINATOR = 8_000n;

const MONTHS_PER_CADENCE = {
  monthly: 1n,
  quarterly: 3n,
  biannual: 6n,
  annual: 12n,
} as const;

export function monthlyEquivalentMinor(
  amountMinor: number,
  cadence: BillingCadence,
  customIntervalDays?: number,
): number {
  assertSafeInteger(amountMinor, "amountMinor", 0);

  let numerator: bigint;
  let denominator: bigint;

  if (cadence === "weekly" || cadence === "custom") {
    const intervalDays = cadence === "weekly" ? 7 : customIntervalDays;
    assertSafeInteger(intervalDays, "customIntervalDays", 1);
    numerator = BigInt(amountMinor) * DAYS_PER_MONTH_NUMERATOR;
    denominator = BigInt(intervalDays) * DAYS_PER_MONTH_DENOMINATOR;
  } else {
    numerator = BigInt(amountMinor);
    denominator = MONTHS_PER_CADENCE[cadence];
  }

  return bigintToSafeInteger(divideRoundHalfEven(numerator, denominator), "monthlyEquivalentMinor");
}

function assertSafeInteger(
  value: number | undefined,
  field: string,
  minimum: number,
): asserts value is number {
  if (!Number.isSafeInteger(value) || (value as number) < minimum) {
    throw new TypeError(`${field} must be a safe integer greater than or equal to ${minimum}`);
  }
}
