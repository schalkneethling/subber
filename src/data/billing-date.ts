import type { BillingCadence, Subscription } from "./models.js";

interface CalendarDate {
  year: number;
  month: number;
  day: number;
}

export interface BillingAnchor {
  billingAnchorDay?: number;
  billingAnchorIsMonthEnd?: boolean;
}

const MONTH_STEPS = {
  monthly: 1,
  quarterly: 3,
  biannual: 6,
  annual: 12,
} as const;

export function billingAnchorFor(date: string, cadence: BillingCadence): BillingAnchor {
  const parsed = parseIsoDate(date);
  if (!isMonthBased(cadence)) return {};

  return {
    billingAnchorDay: parsed.day,
    billingAnchorIsMonthEnd: parsed.day === daysInMonth(parsed.year, parsed.month),
  };
}

export function advanceBillingDate(subscription: Subscription): string {
  if (!subscription.nextBillingDate) {
    throw new TypeError("A next billing date is required to advance it");
  }

  if (isMonthBased(subscription.cadence)) {
    return advanceMonthBasedDate(subscription, 1);
  }

  return addCalendarDays(subscription.nextBillingDate, intervalDays(subscription));
}

export function rollForwardBillingDate(subscription: Subscription, today: string): Subscription {
  parseIsoDate(today);
  const current = subscription.nextBillingDate;
  if (!current || current >= today) return subscription;
  parseIsoDate(current);

  let nextBillingDate: string;
  if (isMonthBased(subscription.cadence)) {
    const currentDate = parseIsoDate(current);
    const todayDate = parseIsoDate(today);
    const cadenceMonths = MONTH_STEPS[subscription.cadence];
    const elapsedMonths =
      (todayDate.year - currentDate.year) * 12 + (todayDate.month - currentDate.month);
    let intervals = Math.max(1, Math.floor(elapsedMonths / cadenceMonths));
    nextBillingDate = advanceMonthBasedDate(subscription, intervals);
    if (nextBillingDate < today) {
      intervals += 1;
      nextBillingDate = advanceMonthBasedDate(subscription, intervals);
    }
  } else {
    const cadenceDays = intervalDays(subscription);
    const elapsedDays = calendarDaysBetween(current, today);
    const intervals = Math.ceil(elapsedDays / cadenceDays);
    nextBillingDate = addCalendarDays(current, intervals * cadenceDays);
  }

  return { ...subscription, nextBillingDate };
}

export function localDateAt(instant: Date, timeZone?: string): string {
  if (!Number.isFinite(instant.getTime())) throw new TypeError("instant must be a valid Date");

  const parts = new Intl.DateTimeFormat("en-CA", {
    calendar: "gregory",
    numberingSystem: "latn",
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(instant);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  const date = `${values.year}-${values.month}-${values.day}`;
  parseIsoDate(date);
  return date;
}

function advanceMonthBasedDate(subscription: Subscription, intervals: number): string {
  const current = parseIsoDate(subscription.nextBillingDate!);
  const cadence = subscription.cadence;
  const anchorDay = subscription.billingAnchorDay;
  if (!isMonthBased(cadence)) throw new TypeError("A month-based cadence is required");
  if (
    !Number.isSafeInteger(anchorDay) ||
    anchorDay === undefined ||
    anchorDay < 1 ||
    anchorDay > 31 ||
    typeof subscription.billingAnchorIsMonthEnd !== "boolean"
  ) {
    throw new TypeError("Month-based billing dates require valid billing anchor fields");
  }

  const monthIndex = current.year * 12 + current.month - 1 + MONTH_STEPS[cadence] * intervals;
  const year = Math.floor(monthIndex / 12);
  const month = (monthIndex % 12) + 1;
  if (year < 1 || year > 9_999) throw new RangeError("Billing date exceeds the supported range");
  const lastDay = daysInMonth(year, month);
  const day = subscription.billingAnchorIsMonthEnd ? lastDay : Math.min(anchorDay, lastDay);
  return formatIsoDate({ year, month, day });
}

function intervalDays(subscription: Subscription): number {
  if (subscription.cadence === "weekly") return 7;
  const customIntervalDays = subscription.customIntervalDays;
  if (
    subscription.cadence === "custom" &&
    Number.isSafeInteger(customIntervalDays) &&
    customIntervalDays !== undefined &&
    customIntervalDays > 0
  ) {
    return customIntervalDays;
  }
  throw new TypeError("A positive customIntervalDays value is required for custom cadence");
}

function addCalendarDays(date: string, days: number): string {
  if (!Number.isSafeInteger(days))
    throw new RangeError("Calendar day change must be a safe integer");
  const parsed = parseIsoDate(date);
  const value = new Date(0);
  value.setUTCHours(0, 0, 0, 0);
  value.setUTCFullYear(parsed.year, parsed.month - 1, parsed.day + days);
  const result = {
    year: value.getUTCFullYear(),
    month: value.getUTCMonth() + 1,
    day: value.getUTCDate(),
  };
  if (result.year < 1 || result.year > 9_999) {
    throw new RangeError("Billing date exceeds the supported range");
  }
  return formatIsoDate(result);
}

function calendarDaysBetween(from: string, to: string): number {
  return (calendarDayNumber(to) - calendarDayNumber(from)) / 86_400_000;
}

function calendarDayNumber(date: string): number {
  const parsed = parseIsoDate(date);
  const value = new Date(0);
  value.setUTCHours(0, 0, 0, 0);
  value.setUTCFullYear(parsed.year, parsed.month - 1, parsed.day);
  return value.getTime();
}

function parseIsoDate(value: string): CalendarDate {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) throw new TypeError("Date must be an ISO 8601 calendar date");
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1 || month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) {
    throw new TypeError("Date must be a valid ISO 8601 calendar date");
  }
  return { year, month, day };
}

function formatIsoDate({ year, month, day }: CalendarDate): string {
  return `${year.toString().padStart(4, "0")}-${month.toString().padStart(2, "0")}-${day
    .toString()
    .padStart(2, "0")}`;
}

function daysInMonth(year: number, month: number): number {
  if (month === 2) {
    const leapYear = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
    return leapYear ? 29 : 28;
  }
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

function isMonthBased(cadence: BillingCadence): cadence is keyof typeof MONTH_STEPS {
  return cadence in MONTH_STEPS;
}
