import {test} from "node:test";
import assert from "node:assert/strict";
import {supporterText, demoBeneficiary} from "../src/share.ts";
import type {Campaign} from "../src/campaign.ts";

const c: Campaign = {id:"fictional", shelterName:"Example Shelter", petName:"Milo",
  storyFacts:"Food and routine care.", category:"Food", currency:"MYR", goalMinorUnits:50000,
  photoIds:["one","two"], chosenPhotoId:"one", factsConfirmed:true};

test("share kit uses confirmed facts, exact goal and fictional handoff",()=>{
  const output=supporterText(c);
  for(const token of [c.shelterName,c.petName,c.storyFacts,"MYR 500.00",demoBeneficiary,
    "DEMONSTRATION ONLY","does not collect, process or verify donations"])
    assert.ok(output.includes(token),token);
  assert.ok(!output.includes("Estimated engagement"));
});
test("share kit refuses unconfirmed facts and invalid photo selection",()=>{
  for(const invalid of [{...c,factsConfirmed:false},{...c,chosenPhotoId:"other"}])
    assert.throws(()=>supporterText(invalid));
});
test("share kit does not include HTML markup or model-based financial predictions",()=>{
  const text=supporterText(c);
  assert.ok(!text.includes("<a"));
  assert.ok(!text.includes("donation probability"));
  assert.ok(!text.includes("simulated success"));
});
