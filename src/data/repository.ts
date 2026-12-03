import type { EventRateEnrichment, Settings, Subscription, SubscriptionEvent } from "./models.js";

export type SubscriptionCollection = "active" | "archived" | "all";

/**
 * A unit of work. Implementations must persist every supplied record atomically.
 * Events are immutable: inserting an existing event ID must reject the entire commit.
 */
export interface RepositoryCommit {
  subscriptions?: readonly Subscription[];
  events?: readonly SubscriptionEvent[];
  eventRateEnrichments?: readonly EventRateEnrichment[];
  settings?: Settings;
  /**
   * When set, the commit rejects with a CurrencyMismatchError, and writes nothing, unless every
   * active subscription uses this currency once the commit is applied. The check runs in the same
   * transaction as the writes, so two tabs cannot each save a different currency.
   */
  requireActiveCurrency?: string;
}

export class CurrencyMismatchError extends Error {
  /** The currency the stored active subscriptions already use. */
  readonly activeCurrency: string;
  /** The currency the rejected commit required. */
  readonly requiredCurrency: string;

  constructor(activeCurrency: string, requiredCurrency: string) {
    super(`Active subscriptions use ${activeCurrency}, not ${requiredCurrency}`);
    this.name = "CurrencyMismatchError";
    this.activeCurrency = activeCurrency;
    this.requiredCurrency = requiredCurrency;
  }
}

export interface SubscriptionRepository {
  getSubscription(id: string): Promise<Subscription | null>;
  /** Active/all records are newest-updated first; archived records are newest-archived first. */
  listSubscriptions(collection?: SubscriptionCollection): Promise<Subscription[]>;
  /** Events are returned in reverse chronological order. */
  listEvents(subscriptionId?: string): Promise<SubscriptionEvent[]>;
  getEventRateEnrichment(eventId: string): Promise<EventRateEnrichment | null>;
  listEventRateEnrichments(): Promise<EventRateEnrichment[]>;
  getSettings(): Promise<Settings | null>;
  commit(unitOfWork: RepositoryCommit): Promise<void>;
  eraseSubscription(id: string): Promise<void>;
  close(): void;
}
