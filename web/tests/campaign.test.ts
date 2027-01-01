import { test } from "node:test";
import assert from "node:assert/strict";
import { campaignCopy, parseAmount, recordSimulation, simulatedTotal, validateCampaign } from "../src/campaign.ts";
import type { Campaign } from "../src/campaign.ts";

const fixture = (): Campaign => ({
  id: "demo1", shelterName: "Example Shelter", petName: "Example Cat",
  storyFacts: "Needs food and a warm bed.", category: "Food", currency: "MYR",
  goalMinorUnits: 50000, photoIds: ["photo1", "photo2"], chosenPhotoId: "photo2",
  factsConfirmed: true,
});
const stamp = "2026-12-26T12:00:00Z";
test("amount conversion is exact in minor units", () => {
  assert.equal(parseAmount("12.35"), 1235);
  assert.equal(parseAmount("0.01"), 1);
  assert.equal(parseAmount(" 12 "), 1200);
});
test("reject invalid amounts", () => {
  for (const input of ["", "0", "-1", "2.001", "1e3", "Infinity", "1000001", "1,000"])
    assert.throws(() => parseAmount(input));
});
test("fresh factual campaign and selected photo", () => {
  assert.deepEqual(validateCampaign(fixture()), []);
  assert.deepEqual(campaignCopy(fixture()), {
    title: "Support Example Cat", body: "Example Shelter — Food.\nNeeds food and a warm bed.",
    goal: "MYR 500.00 fundraising goal",
  });
});
test("confirmation required and no duplicate or missing photo selection", () => {
  for (const edit of [{factsConfirmed: false}, {photoIds: ["photo1", "photo1"]},
    {chosenPhotoId: "unknown"}, {photoIds: []}, {storyFacts: ""}, {goalMinorUnits: NaN}]) {
    assert.notEqual(validateCampaign({...fixture(), ...edit}).length, 0);
    assert.throws(() => campaignCopy({...fixture(), ...edit}));
  }
});
test("simulation receipt never implies a payment and replay is idempotent", () => {
  const c = fixture();
  const a = recordSimulation(c, [], "event1", 2500, "simulated-success", stamp);
  assert.equal(a[0].mode, "simulation");
  assert.equal(simulatedTotal(c, a), 2500);
  assert.equal(recordSimulation(c, a, "event1", 2500, "simulated-success", stamp), a);
  assert.throws(() => recordSimulation(c, a, "event1", 2600, "simulated-success", stamp));
});
test("cancelled, failed and other campaign events do not increase total", () => {
  const c = fixture();
  const a = recordSimulation(c, [], "event1", 2500, "simulated-cancelled", stamp);
  const b = recordSimulation(c, a, "event2", 3000, "simulated-failure", stamp);
  const d = recordSimulation({...c, id: "demo2"}, b, "event3", 1000, "simulated-success", stamp);
  assert.equal(simulatedTotal(c, d), 0);
  assert.equal(simulatedTotal({...c, id: "demo2"}, d), 1000);
});
test("invalid simulations cannot be recorded", () => {
  assert.throws(() => recordSimulation(fixture(), [], "invalid id", 100, "simulated-success", stamp));
  assert.throws(() => recordSimulation(fixture(), [], "event", -100, "simulated-success", stamp));
  assert.throws(() => recordSimulation({...fixture(), factsConfirmed: false}, [], "event", 100, "simulated-success", stamp));
});
