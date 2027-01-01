/** Pure campaign rules: no network, persistence, payment or model dependencies. */
export const currencies = ["MYR", "INR", "USD"] as const;
export const categories = ["Medical care", "Food", "Shelter", "Recovery", "Other"] as const;
export type Currency = typeof currencies[number];
export type Category = typeof categories[number];
export type Campaign = {
  id: string; shelterName: string; petName: string; storyFacts: string;
  category: Category; currency: Currency; goalMinorUnits: number;
  photoIds: string[]; chosenPhotoId: string; factsConfirmed: boolean;
};
export type DonationStatus = "simulated-success" | "simulated-cancelled" | "simulated-failure";
export type DemoDonation = Readonly<{
  eventId: string; campaignId: string; currency: Currency; amountMinorUnits: number;
  createdAt: string; mode: "simulation"; status: DonationStatus;
}>;
const MAX_AMOUNT = 100_000_000;
const clean = (s: string, max: number): boolean =>
  typeof s === "string" && s.trim().length > 0 && s.length <= max && !/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(s);
const validId = (s: string) => typeof s === "string" && /^[A-Za-z0-9_-]{1,80}$/.test(s);
const validAmount = (n: number) => Number.isSafeInteger(n) && n > 0 && n <= MAX_AMOUNT;

export function parseAmount(input: string): number {
  if (!/^\d{1,7}(?:\.\d{1,2})?$/.test(input.trim())) throw new Error("Enter a positive amount with up to two decimal places.");
  const [whole, cents = ""] = input.trim().split(".");
  const value = Number(whole) * 100 + Number(cents.padEnd(2, "0"));
  if (!validAmount(value)) throw new Error("Amount is out of range.");
  return value;
}

export function validateCampaign(c: Campaign): string[] {
  const errors: string[] = [];
  if (!validId(c.id)) errors.push("Invalid campaign ID.");
  if (!clean(c.shelterName, 80)) errors.push("Enter a shelter name (up to 80 characters).");
  if (!clean(c.petName, 60)) errors.push("Enter a pet name (up to 60 characters).");
  if (!clean(c.storyFacts, 600)) errors.push("Enter verified facts (up to 600 characters).");
  if (!categories.includes(c.category)) errors.push("Choose a care category.");
  if (!currencies.includes(c.currency)) errors.push("Choose a supported currency.");
  if (!validAmount(c.goalMinorUnits)) errors.push("Enter a positive fundraising goal.");
  if (!Array.isArray(c.photoIds) || c.photoIds.length < 2 || c.photoIds.length > 6 ||
      !c.photoIds.every(validId) || new Set(c.photoIds).size !== c.photoIds.length)
    errors.push("Add 2–6 distinct consented photos.");
  if (!Array.isArray(c.photoIds) || !c.photoIds.includes(c.chosenPhotoId)) errors.push("Choose a campaign photo.");
  if (c.factsConfirmed !== true) errors.push("Confirm that the facts are accurate and photos are consented.");
  return errors;
}

export function campaignCopy(c: Campaign): { title: string; body: string; goal: string } {
  const errors = validateCampaign(c);
  if (errors.length) throw new Error(errors.join(" "));
  return {
    title: `Support ${c.petName.trim()}`,
    body: `${c.shelterName.trim()} — ${c.category}.\n${c.storyFacts.trim()}`,
    goal: `${c.currency} ${(c.goalMinorUnits / 100).toFixed(2)} fundraising goal`,
  };
}

export function recordSimulation(
  c: Campaign, events: readonly DemoDonation[], eventId: string,
  amountMinorUnits: number, status: DonationStatus, createdAt: string,
): readonly DemoDonation[] {
  if (validateCampaign(c).length) throw new Error("Confirm a valid campaign first.");
  if (!validId(eventId) || !validAmount(amountMinorUnits) ||
      !["simulated-success", "simulated-cancelled", "simulated-failure"].includes(status) ||
      !Number.isFinite(Date.parse(createdAt))) throw new Error("Invalid simulation.");
  const event: DemoDonation = { eventId, campaignId: c.id, currency: c.currency,
    amountMinorUnits, status, createdAt, mode: "simulation" };
  const existing = events.find(e => e.eventId === eventId);
  if (existing) {
    if (JSON.stringify(existing) !== JSON.stringify(event)) throw new Error("Conflicting simulation ID.");
    return events;
  }
  if (events.length >= 1000) throw new Error("Simulation history limit reached.");
  return [...events, Object.freeze(event)];
}

export function simulatedTotal(c: Campaign, events: readonly DemoDonation[]): number {
  const seen = new Set<string>();
  let total = 0;
  for (const e of events) {
    if (e.campaignId === c.id && e.currency === c.currency && e.mode === "simulation" &&
        e.status === "simulated-success" && validAmount(e.amountMinorUnits) &&
        validId(e.eventId) && !seen.has(e.eventId)) {
      seen.add(e.eventId);
      total += e.amountMinorUnits;
      if (!Number.isSafeInteger(total)) throw new Error("Simulation total out of range.");
    }
  }
  return total;
}
