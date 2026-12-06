import { describe, expect, it } from "vite-plus/test";

import type { Subscription } from "./models.js";
import {
  advanceBillingDate,
  billingAnchorFor,
  localDateAt,
  rollForwardBillingDate,
} from "./billing-date.js";

describe("billing-date anchors", () => {
  it("clamps a day-30 anchor in February and recovers it in March", () => {
    const january = subscription({
      nextBillingDate: "2026-01-30",
      billingAnchorDay: 30,
      billingAnchorIsMonthEnd: false,
    });

    const february = advanceBillingDate(january);
    const march = advanceBillingDate({ ...january, nextBillingDate: february });

    expect(february).toBe("2026-02-28");
    expect(march).toBe("2026-03-30");
  });

  it("keeps a month-end anchor at the end of each target month", () => {
    const january = subscription({
      nextBillingDate: "2026-01-31",
      billingAnchorDay: 31,
      billingAnchorIsMonthEnd: true,
    });

    const february = advanceBillingDate(january);
    const march = advanceBillingDate({ ...january, nextBillingDate: february });

    expect(february).toBe("2026-02-28");
    expect(march).toBe("2026-03-31");
  });

  it("recovers leap-day annual anchors in leap years", () => {
    let record = subscription({
      cadence: "annual",
      nextBillingDate: "2024-02-29",
      billingAnchorDay: 29,
      billingAnchorIsMonthEnd: true,
    });

    const dates = Array.from({ length: 4 }, () => {
      const nextBillingDate = advanceBillingDate(record);
      record = { ...record, nextBillingDate };
      return nextBillingDate;
    });

    expect(dates).toEqual(["2025-02-28", "2026-02-28", "2027-02-28", "2028-02-29"]);
  });

  it("advances quarterly and biannual cadences by calendar months", () => {
    expect(
      advanceBillingDate(
        subscription({
          cadence: "quarterly",
          nextBillingDate: "2026-09-30",
          billingAnchorDay: 30,
          billingAnchorIsMonthEnd: true,
        }),
      ),
    ).toBe("2026-12-31");
    expect(
      advanceBillingDate(
        subscription({
          cadence: "biannual",
          nextBillingDate: "2026-08-31",
          billingAnchorDay: 31,
          billingAnchorIsMonthEnd: true,
        }),
      ),
    ).toBe("2027-02-28");
  });

  it("derives anchors only for month-based billing dates", () => {
    expect(billingAnchorFor("2026-01-30", "monthly")).toEqual({
      billingAnchorDay: 30,
      billingAnchorIsMonthEnd: false,
    });
    expect(billingAnchorFor("2026-01-31", "monthly")).toEqual({
      billingAnchorDay: 31,
      billingAnchorIsMonthEnd: true,
    });
    expect(billingAnchorFor("2026-01-31", "weekly")).toEqual({});
  });
});

describe("billing-date roll-forward", () => {
  it("leaves today and future dates unchanged", () => {
    const dueToday = subscription({
      cadence: "weekly",
      nextBillingDate: "2026-08-03",
    });
    const dueTomorrow = { ...dueToday, nextBillingDate: "2026-08-04" };

    expect(rollForwardBillingDate(dueToday, "2026-08-03")).toBe(dueToday);
    expect(rollForwardBillingDate(dueTomorrow, "2026-08-03")).toBe(dueTomorrow);
  });

  it("rolls one or many missed intervals to the first date that is not in the past", () => {
    expect(
      rollForwardBillingDate(
        subscription({ cadence: "weekly", nextBillingDate: "2026-08-02" }),
        "2026-08-03",
      ).nextBillingDate,
    ).toBe("2026-08-09");
    expect(
      rollForwardBillingDate(
        subscription({ cadence: "weekly", nextBillingDate: "2026-01-01" }),
        "2026-02-01",
      ).nextBillingDate,
    ).toBe("2026-02-05");
  });

  it("uses date transitions for custom intervals across daylight-saving changes", () => {
    expect(
      advanceBillingDate(
        subscription({ cadence: "custom", customIntervalDays: 7, nextBillingDate: "2026-03-07" }),
      ),
    ).toBe("2026-03-14");
    expect(
      advanceBillingDate(
        subscription({ cadence: "custom", customIntervalDays: 7, nextBillingDate: "2026-10-31" }),
      ),
    ).toBe("2026-11-07");
  });

  it("derives today from the requested local time zone instead of UTC", () => {
    const instant = new Date("2026-03-01T00:30:00.000Z");

    expect(localDateAt(instant, "America/Los_Angeles")).toBe("2026-02-28");
    expect(localDateAt(instant, "Pacific/Auckland")).toBe("2026-03-01");
  });
});

function subscription(overrides: Partial<Subscription> = {}): Subscription {
  return {
    id: "01900000-0000-7000-8000-000000000000",
    serviceId: null,
    name: "Example",
    amountMinor: 1_000,
    currency: "ZAR",
    cadence: "monthly",
    billingChannel: "direct",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    archivedAt: null,
    ...overrides,
  };
}
