import assert from "node:assert/strict";
import {test} from "node:test";
import {validateStoredDraft} from "../src/draft.ts";
const draft=()=>({schemaVersion:1,goal:"",campaign:{id:"draft-1",shelterName:"",petName:"",storyFacts:"",category:"Food",currency:"MYR",goalMinorUnits:0,photoIds:[] as string[],chosenPhotoId:"",factsConfirmed:false},photos:[] as unknown[],events:[] as unknown[]});
test("incomplete valid draft restores",async()=>{const d=draft();assert.deepEqual(await validateStoredDraft(d),d);});
test("invalid persisted campaign fields rejected before render",async()=>{
  for(const patch of [{storyFacts:null},{currency:"INVALID"},{goalMinorUnits:NaN},{factsConfirmed:"true"},{chosenPhotoId:"missing"},{id:"<script>"}]){
    const d=draft();Object.assign(d.campaign,patch);await assert.rejects(()=>validateStoredDraft(d),/damaged/);
  }
});
test("malformed saved photo and duplicate IDs rejected",async()=>{
  const d=draft();d.campaign.photoIds=["photo"];d.campaign.chosenPhotoId="photo";
  d.photos=[{id:"photo",name:"x",width:10,height:10,blob:new Blob(["bad"],{type:"image/jpeg"})}];
  await assert.rejects(()=>validateStoredDraft(d),/damaged/);
  d.campaign.photoIds=["photo","photo"];d.photos.push(d.photos[0]);
  await assert.rejects(()=>validateStoredDraft(d),/damaged/);
});
test("malformed or duplicate simulated receipts rejected",async()=>{
  const d=draft();const e={eventId:"e",campaignId:"draft-1",currency:"MYR",amountMinorUnits:500,createdAt:"2026-12-27T00:00:00Z",mode:"simulation",status:"simulated-success"};
  d.events=[e];await validateStoredDraft(d);
  d.events=[e,e];await assert.rejects(()=>validateStoredDraft(d),/damaged/);
  d.events=[{...e,amountMinorUnits:-1}];await assert.rejects(()=>validateStoredDraft(d),/damaged/);
});
test("stored JPEG metadata must agree with actual header",async()=>{
  // Minimal original SOF header sufficient for the bounded header parser (not a decodable photograph).
  const bytes=new Uint8Array([255,216,255,192,0,11,8,0,10,0,20,1,1,0,0]);
  const d=draft();d.campaign.photoIds=["photo"];d.campaign.chosenPhotoId="photo";
  d.photos=[{id:"photo",name:"x.jpg",width:20,height:10,blob:new Blob([bytes],{type:"image/jpeg"})}];
  await validateStoredDraft(d);
  (d.photos[0] as {width:number}).width=21;
  await assert.rejects(()=>validateStoredDraft(d),/damaged/);
});
