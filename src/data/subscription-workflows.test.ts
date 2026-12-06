import "fake-indexeddb/auto";

import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";

import { IndexedDbSubscriptionRepository } from "./indexed-db-repository.js";
import type { Subscription } from "./models.js";
import { CurrencyMismatchError, type SubscriptionRepository } from "./repository.js";
import {
  recordAddedSubscription,
  rollForwardActiveBillingDates,
} from "./subscription-workflows.js";

let databaseSequence = 0;

describe("subscription workflows", () => {
  let repository: SubscriptionRepository;

  beforeEach(async () => {
    repository = await IndexedDbSubscriptionRepository.open({
      databaseName: `subber-workflows-${databaseSequence++}`,
    });
  });

  afterEach(() => {
    repository.close();
  });

  it("atomically records a subscription and its immutable native-currency added event", async () => {
    const record = subscription({ amountMinor: 7_000, cadence: "weekly" });

    await recordAddedSubscription(
      repository,
      record,
      {
        eventId: "01911111-1111-7111-8111-111111111111",
        occurredAt: "2026-08-03T10:00:00.000Z",
      },
      {
        displayCurrency: "ZAR",
        hapticsEnabled: true,
        biometricLockEnabled: false,
        remindersEnabled: false,
        schemaVersion: 2,
      },
    );

    expect(await repository.getSubscription(record.id)).toEqual(record);
    expect(await repository.listEvents(record.id)).toEqual([
      {
        id: "01911111-1111-7111-8111-111111111111",
        subscriptionId: record.id,
        type: "added",
        occurredAt: "2026-08-03T10:00:00.000Z",
        amountMinor: 7_000,
        currency: "ZAR",
        cadence: "weekly",
        monthlyEquivalentMinor: 30_437,
      },
    ]);
    expect(await repository.listEventRateEnrichments()).toEqual([]);
    await expect(repository.getSettings()).resolves.toMatchObject({ displayCurrency: "ZAR" });
  });

  it("rejects an added subscription in a second currency and records no event", async () => {
    await repository.commit({ subscriptions: [subscription({ currency: "USD" })] });
    const record = subscription({ id: "01922222-2222-7222-8222-222222222222", currency: "ZAR" });

    await expect(
      recordAddedSubscription(repository, record, {
        eventId: "01933333-3333-7333-8333-333333333333",
        occurredAt: "2026-08-03T10:00:00.000Z",
      }),
    ).rejects.toBeInstanceOf(CurrencyMismatchError);

    expect(await repository.getSubscription(record.id)).toBeNull();
    expect(await repository.listEvents()).toEqual([]);
  });

  it("rolls active dates in one commit without writing user events", async () => {
    const past = subscription({
      id: "01911111-1111-7111-8111-111111111111",
      cadence: "weekly",
      nextBillingDate: "2026-08-02",
    });
    const dueToday = subscription({
      id: "01922222-2222-7222-8222-222222222222",
      cadence: "weekly",
      nextBillingDate: "2026-08-03",
    });
    const archived = subscription({
      id: "01933333-3333-7333-8333-333333333333",
      cadence: "weekly",
      nextBillingDate: "2026-07-01",
      archivedAt: "2026-07-02T00:00:00.000Z",
    });
    await repository.commit({ subscriptions: [past, dueToday, archived] });

    await expect(rollForwardActiveBillingDates(repository, "2026-08-03")).resolves.toBe(1);

    expect((await repository.getSubscription(past.id))?.nextBillingDate).toBe("2026-08-09");
    expect(await repository.getSubscription(dueToday.id)).toEqual(dueToday);
    expect(await repository.getSubscription(archived.id)).toEqual(archived);
    expect(await repository.listEvents()).toEqual([]);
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
