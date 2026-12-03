import {
  CURRENT_SCHEMA_VERSION,
  CurrencyMismatchError,
  IndexedDbSubscriptionRepository,
  bigintToSafeInteger,
  billingAnchorFor,
  currencyMinorDigits,
  formatMoney,
  localDateAt,
  monthlyEquivalentMinor,
  parseMoneyToMinorUnits,
  recordAddedSubscription,
  rollForwardActiveBillingDates,
  rollForwardBillingDate,
  uuidV7,
  type BillingCadence,
  type BillingChannel,
  type Settings,
  type Subscription,
} from "./data/index.js";

const SERVICES = [
  { id: "netflix", name: "Netflix" },
  { id: "spotify", name: "Spotify" },
  { id: "youtube-premium", name: "YouTube Premium" },
  { id: "icloud-plus", name: "iCloud+" },
  { id: "microsoft-365", name: "Microsoft 365" },
] as const;

const CURRENCIES = ["ZAR", "USD", "EUR", "GBP", "JPY"] as const;
const CADENCES: ReadonlyArray<{ value: BillingCadence; label: string }> = [
  { value: "monthly", label: "Monthly" },
  { value: "weekly", label: "Weekly" },
  { value: "quarterly", label: "Quarterly" },
  { value: "biannual", label: "Every six months" },
  { value: "annual", label: "Annual" },
  { value: "custom", label: "Custom interval" },
];
const BILLING_CHANNELS: ReadonlyArray<{ value: BillingChannel; label: string }> = [
  { value: "direct", label: "Directly with the service" },
  { value: "apple", label: "Apple" },
  { value: "google", label: "Google" },
  { value: "paypal", label: "PayPal" },
  { value: "other", label: "Another provider" },
];

const appShellElement = document.querySelector<HTMLElement>("[data-app-shell]");
const appViewElement = document.querySelector<HTMLElement>("[data-app-view]");
if (!appShellElement || !appViewElement) {
  throw new Error("The application shell could not be found.");
}
const appShell = appShellElement;
const appView = appViewElement;

let repository = await openRepository();
let reconnection: Promise<void> = Promise.resolve();
let settings: Settings = {
  displayCurrency: "ZAR",
  hapticsEnabled: true,
  biometricLockEnabled: false,
  remindersEnabled: false,
  schemaVersion: CURRENT_SCHEMA_VERSION,
};

// Closing the connection on pagehide keeps the page eligible for the back/forward cache. A restored
// page does not run this module again, so pageshow opens a new connection.
window.addEventListener("pagehide", () => repository.close());
window.addEventListener("pageshow", (event) => {
  if (event.persisted && repository.connectionState !== "open") reconnection = reconnect();
});

try {
  await rollForwardActiveBillingDates(repository, localDateAt(new Date()));
  await showOverview(false);
  appShell.dataset.state = "ready";
} catch (error) {
  console.error(error);
  showApplicationError();
}

async function showOverview(moveFocus = true): Promise<void> {
  const activeRepository = await connectedRepository();
  // Another tab can change the settings, for example by saving the first subscription in another
  // currency, so read them each time instead of trusting the copy loaded at startup.
  settings = (await activeRepository.getSettings()) ?? settings;
  const subscriptions = await activeRepository.listSubscriptions("active");
  if (subscriptions.length === 0) {
    showEmptyState(moveFocus);
    return;
  }

  const entries = subscriptions
    .map((subscription) => ({
      subscription,
      monthlyEquivalentMinor: monthlyEquivalentMinor(
        subscription.amountMinor,
        subscription.cadence,
        subscription.customIntervalDays,
      ),
    }))
    .sort(
      (left, right) =>
        right.monthlyEquivalentMinor - left.monthlyEquivalentMinor ||
        left.subscription.name.localeCompare(right.subscription.name),
    );
  const total = bigintToSafeInteger(
    entries.reduce((sum, entry) => sum + BigInt(entry.monthlyEquivalentMinor), 0n),
    "monthly total",
  );

  const overview = element("div", "overview");
  const header = element("header", "overview__header");
  const headingCopy = element("div", "overview__heading-copy");
  headingCopy.append(
    element("p", "overview__eyebrow", "A clear view"),
    heading("Your subscriptions", "overview__title"),
  );
  const addButton = actionButton("Add subscription", "button button--secondary", () => {
    showAddForm(entries.map(({ subscription }) => subscription));
  });
  header.append(headingCopy, addButton);

  const totalSection = element("section", "total-card");
  totalSection.setAttribute("aria-labelledby", "monthly-total-label");
  const totalLabel = element("h2", "total-card__label", "Monthly total");
  totalLabel.id = "monthly-total-label";
  const totalAmount = element(
    "p",
    "total-card__amount currency-amount",
    formatMoney(total, settings.displayCurrency, navigator.language),
  );
  totalSection.append(
    totalLabel,
    totalAmount,
    element("p", "total-card__note", "Across every active subscription"),
  );

  const listSection = element("section", "subscription-list");
  listSection.setAttribute("aria-labelledby", "subscription-list-title");
  const listTitle = element("h2", "subscription-list__title", "Where it goes");
  listTitle.id = "subscription-list-title";
  const list = element("ul", "subscription-list__items");
  for (const entry of entries)
    list.append(subscriptionListItem(entry.subscription, entry.monthlyEquivalentMinor));
  listSection.append(listTitle, list);
  overview.append(header, totalSection, listSection);
  replaceView(overview, moveFocus);
}

function showEmptyState(moveFocus: boolean): void {
  const section = element("section", "empty-state");
  section.setAttribute("aria-labelledby", "empty-state-title");
  const copy = element("div", "empty-state__copy");
  const title = heading("Know what leaves your account.", "empty-state__title");
  title.id = "empty-state-title";
  copy.append(
    element("p", "empty-state__eyebrow", "Your subscriptions, made clear"),
    title,
    element(
      "p",
      "empty-state__description",
      "Subber keeps a simple view of recurring costs on this device, so you can decide what is still worth paying for.",
    ),
    actionButton(
      "Add your first subscription",
      "button button--primary empty-state__action",
      () => {
        showAddForm([]);
      },
    ),
  );
  section.append(copy);
  replaceView(section, moveFocus);
}

function showAddForm(existingSubscriptions: readonly Subscription[]): void {
  const view = element("div", "entry-view");
  const intro = element("header", "entry-view__header");
  intro.append(
    element("p", "entry-view__eyebrow", "A clearer total starts here"),
    heading("Add a subscription", "entry-view__title"),
    element(
      "p",
      "entry-view__description",
      "Enter what you pay now. You can refine the details later.",
    ),
  );

  const form = element("form", "subscription-form");
  form.setAttribute("aria-label", "Add subscription");
  form.noValidate = true;
  form.append(
    element("p", "subscription-form__required", "All fields are required unless marked optional."),
  );

  const serviceSelect = selectControl("service", "Service", [
    { value: "", label: "Choose a service" },
    ...SERVICES.map((service) => ({ value: service.id, label: service.name })),
    { value: "custom", label: "Another service" },
  ]);
  serviceSelect.required = true;
  form.append(field("Service", serviceSelect));

  const customName = inputControl("service-name", "text");
  customName.disabled = true;
  customName.maxLength = 200;
  customName.autocomplete = "organization";
  const customNameField = field("Service name", customName);
  customNameField.hidden = true;
  form.append(customNameField);

  const amount = inputControl("amount", "text");
  amount.required = true;
  amount.inputMode = "decimal";
  amount.autocomplete = "off";
  amount.setAttribute("aria-describedby", "amount-hint");
  const amountField = field("Amount", amount);
  const amountHint = element("p", "field__hint", "Use a full amount, for example 149.99.");
  amountHint.id = "amount-hint";
  amountField.append(amountHint);
  form.append(amountField);

  const availableCurrencies =
    existingSubscriptions.length === 0 ? CURRENCIES : [settings.displayCurrency];
  const currency = selectControl(
    "currency",
    "Currency",
    availableCurrencies.map((code) => ({ value: code, label: currencyLabel(code) })),
  );
  currency.value = settings.displayCurrency;
  currency.required = true;
  form.append(field("Currency", currency));

  const cadence = selectControl("cadence", "Billing cadence", CADENCES);
  cadence.required = true;
  cadence.value = "monthly";
  form.append(field("Billing cadence", cadence));

  const customInterval = inputControl("custom-interval", "number");
  customInterval.disabled = true;
  customInterval.min = "1";
  customInterval.max = "36500";
  customInterval.step = "1";
  customInterval.inputMode = "numeric";
  const customIntervalField = field("Days between payments", customInterval);
  customIntervalField.hidden = true;
  form.append(customIntervalField);

  const billingChannel = selectControl("billing-channel", "Billed through", BILLING_CHANNELS);
  billingChannel.required = true;
  form.append(field("Billed through", billingChannel));

  const nextBillingDate = inputControl("next-billing-date", "date");
  form.append(field("Next billing date", nextBillingDate, "Optional"));

  const status = element("p", "subscription-form__status");
  status.setAttribute("aria-live", "polite");
  const actions = element("div", "subscription-form__actions");
  const saveButton = element("button", "button button--primary", "Save subscription");
  saveButton.type = "submit";
  const cancelButton = actionButton("Cancel", "button button--quiet", () => {
    void showOverview();
  });
  actions.append(saveButton, cancelButton);
  form.append(status, actions);

  serviceSelect.addEventListener("change", () => {
    const custom = serviceSelect.value === "custom";
    // A hidden field is disabled so its constraints, and any earlier error, do not block the save.
    customNameField.hidden = !custom;
    customName.disabled = !custom;
    customName.required = custom;
    customName.setCustomValidity("");
    if (custom) customName.focus();
  });
  cadence.addEventListener("change", () => {
    const isCustom = cadence.value === "custom";
    customIntervalField.hidden = !isCustom;
    customInterval.disabled = !isCustom;
    customInterval.required = isCustom;
    if (isCustom) customInterval.focus();
  });
  amount.addEventListener("input", () => amount.setCustomValidity(""));
  customName.addEventListener("input", () => customName.setCustomValidity(""));
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    void saveSubscription({
      form,
      serviceSelect,
      customName,
      amount,
      currency,
      cadence,
      customInterval,
      billingChannel,
      nextBillingDate,
      saveButton,
      status,
      hasExistingSubscriptions: existingSubscriptions.length > 0,
    });
  });

  view.append(intro, form);
  replaceView(view, true);
}

interface FormControls {
  form: HTMLFormElement;
  serviceSelect: HTMLSelectElement;
  customName: HTMLInputElement;
  amount: HTMLInputElement;
  currency: HTMLSelectElement;
  cadence: HTMLSelectElement;
  customInterval: HTMLInputElement;
  billingChannel: HTMLSelectElement;
  nextBillingDate: HTMLInputElement;
  saveButton: HTMLButtonElement;
  status: HTMLParagraphElement;
  hasExistingSubscriptions: boolean;
}

async function saveSubscription(controls: FormControls): Promise<void> {
  if (!controls.form.checkValidity()) {
    controls.form.reportValidity();
    return;
  }

  const selectedService = SERVICES.find(({ id }) => id === controls.serviceSelect.value);
  const name = selectedService?.name ?? controls.customName.value.trim();
  if (name.length === 0 || name.length > 200) {
    controls.customName.setCustomValidity("Enter a service name of no more than 200 characters.");
    controls.customName.reportValidity();
    return;
  }

  let amountMinor: number;
  try {
    amountMinor = parseMoneyToMinorUnits(
      controls.amount.value,
      currencyMinorDigits(controls.currency.value),
    );
  } catch {
    controls.amount.setCustomValidity("Enter a valid amount that fits this currency.");
    controls.amount.reportValidity();
    return;
  }

  controls.saveButton.disabled = true;
  controls.status.textContent = "Saving on this device…";
  const now = new Date();
  const timestamp = now.toISOString();
  const cadence = controls.cadence.value as BillingCadence;
  const nextBillingDate = controls.nextBillingDate.value || undefined;
  const customIntervalDays =
    cadence === "custom" ? Number(controls.customInterval.value) : undefined;
  const anchor = nextBillingDate ? billingAnchorFor(nextBillingDate, cadence) : {};
  const draft: Subscription = {
    id: uuidV7(now.getTime()),
    serviceId: selectedService?.id ?? null,
    name,
    amountMinor,
    currency: controls.currency.value,
    cadence,
    ...(customIntervalDays === undefined ? {} : { customIntervalDays }),
    ...(nextBillingDate === undefined ? {} : { nextBillingDate }),
    ...anchor,
    billingChannel: controls.billingChannel.value as BillingChannel,
    createdAt: timestamp,
    updatedAt: timestamp,
    archivedAt: null,
  };
  const subscription = rollForwardBillingDate(draft, localDateAt(now));
  const nextSettings = {
    ...settings,
    displayCurrency: controls.hasExistingSubscriptions
      ? settings.displayCurrency
      : controls.currency.value,
    schemaVersion: CURRENT_SCHEMA_VERSION,
  };

  try {
    await recordAddedSubscription(
      await connectedRepository(),
      subscription,
      { eventId: uuidV7(now.getTime()), occurredAt: timestamp },
      nextSettings,
    );
  } catch (error) {
    console.error(error);
    controls.status.classList.add("subscription-form__status--error");
    if (error instanceof CurrencyMismatchError) {
      controls.status.textContent = `Subber already tracks subscriptions in ${error.activeCurrency}, added in another tab or window. The monthly total can only add up one currency, so this subscription was not saved. Choose Cancel to see your subscriptions, then add it in ${error.activeCurrency}.`;
      return;
    }
    controls.status.textContent =
      "Subber could not save that subscription. Your existing data is unchanged.";
    controls.saveButton.disabled = false;
    return;
  }

  settings = nextSettings;
  try {
    await showOverview();
  } catch (error) {
    console.error(error);
    showApplicationError();
  }
}

function subscriptionListItem(subscription: Subscription, monthlyMinor: number): HTMLLIElement {
  const item = element("li", "subscription-list__item");
  const identity = element("div", "subscription-list__identity");
  identity.append(
    element("h3", "subscription-list__name", subscription.name),
    element(
      "p",
      "subscription-list__cadence",
      `${formatMoney(subscription.amountMinor, subscription.currency, navigator.language)} · ${cadenceLabel(subscription)}`,
    ),
  );
  const monthly = element(
    "p",
    "subscription-list__amount currency-amount",
    formatMoney(monthlyMinor, subscription.currency, navigator.language),
  );
  const suffix = element("span", "subscription-list__amount-suffix", " / month");
  monthly.append(suffix);
  item.append(identity, monthly);
  return item;
}

function cadenceLabel(subscription: Subscription): string {
  if (subscription.cadence === "custom") return `Every ${subscription.customIntervalDays} days`;
  return (
    CADENCES.find(({ value }) => value === subscription.cadence)?.label ?? subscription.cadence
  );
}

function currencyLabel(currency: string): string {
  const displayNames = new Intl.DisplayNames([navigator.language], { type: "currency" });
  return `${currency} — ${displayNames.of(currency) ?? currency}`;
}

function showApplicationError(): void {
  const section = element("section", "application-error");
  section.append(
    heading("Subber could not open your data.", "application-error__title"),
    element(
      "p",
      "application-error__description",
      "Close other Subber tabs and reload. Anything Subber already saved stays on this device.",
    ),
  );
  replaceView(section, false);
  appShell.dataset.state = "error";
}

async function reconnect(): Promise<void> {
  try {
    repository = await repository.reopen();
  } catch (error) {
    console.error(error);
    showApplicationError();
  }
}

async function connectedRepository(): Promise<IndexedDbSubscriptionRepository> {
  await reconnection;
  return repository;
}

async function openRepository(): Promise<IndexedDbSubscriptionRepository> {
  try {
    return await IndexedDbSubscriptionRepository.open();
  } catch (error) {
    console.error(error);
    showApplicationError();
    throw error;
  }
}

function replaceView(view: HTMLElement, moveFocus: boolean): void {
  appView.replaceChildren(view);
  if (moveFocus) view.querySelector<HTMLElement>("h1")?.focus();
}

function heading(text: string, className: string): HTMLHeadingElement {
  const title = element("h1", className, text);
  title.tabIndex = -1;
  return title;
}

function actionButton(text: string, className: string, action: () => void): HTMLButtonElement {
  const button = element("button", className, text);
  button.type = "button";
  button.addEventListener("click", action);
  return button;
}

function field(
  labelText: string,
  control: HTMLInputElement | HTMLSelectElement,
  qualifier?: string,
): HTMLDivElement {
  const wrapper = element("div", "field");
  const label = element("label", "field__label", labelText);
  label.htmlFor = control.id;
  if (qualifier) label.append(element("span", "field__qualifier", ` — ${qualifier}`));
  wrapper.append(label, control);
  return wrapper;
}

function inputControl(id: string, type: string): HTMLInputElement {
  const input = element("input", "field__control");
  input.id = id;
  input.name = id;
  input.type = type;
  return input;
}

function selectControl(
  id: string,
  accessibleName: string,
  options: ReadonlyArray<{ value: string; label: string }>,
): HTMLSelectElement {
  const select = element("select", "field__control");
  select.id = id;
  select.name = id;
  select.title = accessibleName;
  for (const option of options) select.add(new Option(option.label, option.value));
  return select;
}

function element<K extends keyof HTMLElementTagNameMap>(
  tagName: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tagName);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}
