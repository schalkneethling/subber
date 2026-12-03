import { rollForwardBillingDate } from "./billing-date.js";
import { monthlyEquivalentMinor } from "./cadence.js";
import type { Settings, Subscription, SubscriptionEvent } from "./models.js";
import type { SubscriptionRepository } from "./repository.js";

export interface AddedEventIdentity {
  eventId: string;
  occurredAt: string;
}

/**
 * Saves a subscription with its added event. Phase 1 adds monthly costs into one total without
 * conversion, so the save rejects with a CurrencyMismatchError when active subscriptions already
 * use another currency.
 */
export async function recordAddedSubscription(
  repository: SubscriptionRepository,
  subscription: Subscription,
  identity: AddedEventIdentity,
  settings?: Settings,
): Promise<void> {
  const event: SubscriptionEvent = {
    id: identity.eventId,
    subscriptionId: subscription.id,
    type: "added",
    occurredAt: identity.occurredAt,
    amountMinor: subscription.amountMinor,
    currency: subscription.currency,
    cadence: subscription.cadence,
    monthlyEquivalentMinor: monthlyEquivalentMinor(
      subscription.amountMinor,
      subscription.cadence,
      subscription.customIntervalDays,
    ),
  };

  await repository.commit({
    subscriptions: [subscription],
    events: [event],
    settings,
    requireActiveCurrency: subscription.currency,
  });
}

export async function rollForwardActiveBillingDates(
  repository: SubscriptionRepository,
  today: string,
): Promise<number> {
  const subscriptions = await repository.listSubscriptions("active");
  const changed = subscriptions
    .map((subscription) => rollForwardBillingDate(subscription, today))
    .filter((subscription, index) => subscription !== subscriptions[index]);

  if (changed.length > 0) await repository.commit({ subscriptions: changed });
  return changed.length;
}
