import { bigintToSafeInteger } from "./integer-math.js";

const MAX_MONEY_INPUT_LENGTH = 32;

export function currencyMinorDigits(currency: string, locale = "en"): number {
  const digits = new Intl.NumberFormat(locale, { style: "currency", currency }).resolvedOptions()
    .maximumFractionDigits;
  if (digits === undefined || !Number.isSafeInteger(digits) || digits < 0 || digits > 20) {
    throw new RangeError("Currency minor digits are outside the supported range");
  }
  return digits;
}

export function parseMoneyToMinorUnits(input: string, minorDigits: number): number {
  if (!Number.isSafeInteger(minorDigits) || minorDigits < 0 || minorDigits > 20) {
    throw new RangeError("minorDigits must be between zero and twenty");
  }
  if (input.length > MAX_MONEY_INPUT_LENGTH) {
    throw new RangeError("Amount must remain within the safe integer range");
  }

  const fractionPattern = minorDigits === 0 ? "" : `(?:\\.(\\d{1,${minorDigits}}))?`;
  const match = new RegExp(`^(0|[1-9]\\d*)${fractionPattern}$`).exec(input);
  if (!match) throw new TypeError("Enter a valid amount with no more than the supported decimals");

  const major = BigInt(match[1]!);
  const fraction = (match[2] ?? "").padEnd(minorDigits, "0");
  const scale = 10n ** BigInt(minorDigits);
  return bigintToSafeInteger(major * scale + BigInt(fraction || "0"), "amountMinor");
}

export function formatMoney(amountMinor: number, currency: string, locale?: string): string {
  if (!Number.isSafeInteger(amountMinor) || amountMinor < 0) {
    throw new TypeError("amountMinor must be a non-negative safe integer");
  }
  const minorDigits = currencyMinorDigits(currency, locale);
  const scale = 10n ** BigInt(minorDigits);
  const amount = BigInt(amountMinor);
  const major = amount / scale;
  const fraction = (amount % scale).toString().padStart(minorDigits, "0");
  const formatter = new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    minimumFractionDigits: minorDigits,
    maximumFractionDigits: minorDigits,
  });

  // Intl.NumberFormat formats a decimal string exactly, so no precision is lost to floating point,
  // and the locale's numbering system applies to every digit. The string is built from a bigint
  // and a digit string, so it is always a valid decimal.
  const exactDecimal = (minorDigits === 0 ? `${major}` : `${major}.${fraction}`) as `${number}`;
  return formatter.format(exactDecimal);
}
