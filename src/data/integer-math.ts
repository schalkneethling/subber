/** Divides signed integers and resolves exact halves toward the nearest even integer. */
export function divideRoundHalfEven(numerator: bigint, denominator: bigint): bigint {
  if (denominator === 0n) throw new RangeError("Cannot divide by zero");

  const negative = numerator < 0n !== denominator < 0n;
  const absoluteNumerator = numerator < 0n ? -numerator : numerator;
  const absoluteDenominator = denominator < 0n ? -denominator : denominator;
  const quotient = absoluteNumerator / absoluteDenominator;
  const remainder = absoluteNumerator % absoluteDenominator;
  const twiceRemainder = remainder * 2n;

  let rounded = quotient;
  if (
    twiceRemainder > absoluteDenominator ||
    (twiceRemainder === absoluteDenominator && quotient % 2n !== 0n)
  ) {
    rounded += 1n;
  }

  return negative ? -rounded : rounded;
}

export function bigintToSafeInteger(value: bigint, field: string): number {
  const converted = Number(value);
  if (!Number.isSafeInteger(converted)) {
    throw new RangeError(`${field} must remain within the safe integer range`);
  }
  return converted;
}
