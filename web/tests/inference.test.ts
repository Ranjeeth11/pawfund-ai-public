import {test} from "node:test";
import assert from "node:assert/strict";
import {boundedScore, cropGeometry, rgbaToNchw, validateManifest, verifyBytes} from "../src/inference/contract.ts";
import {fixtureManifest,fixtureBytes} from "./inference-fixture.ts";
test("synthetic manifest allowed for tests, refused for product",()=>{
  assert.doesNotThrow(()=>validateManifest(fixtureManifest,"test"));
  assert.throws(()=>validateManifest(fixtureManifest,"product"),/approvals/);
});
test("invalid preprocessing, dimensions and ranges fail closed",()=>{
  for(const m of [{...fixtureManifest,std:[0,1,1] as [number,number,number]}, {...fixtureManifest,width:0}, {...fixtureManifest,range:[100,0] as [number,number]}])
    assert.throws(()=>validateManifest(m,"test"));
});
test("model size and SHA verified before loading",async()=>{
  await verifyBytes(fixtureManifest,fixtureBytes(),"test");
  const bytes=fixtureBytes();new Uint8Array(bytes)[0]^=1;
  await assert.rejects(()=>verifyBytes(fixtureManifest,bytes,"test"),/checksum/);
  await assert.rejects(()=>verifyBytes(fixtureManifest,new ArrayBuffer(0),"test"),/size/);
});
test("RGB normalized planar tensor and landscape center crop",()=>{
  const pixels=new Uint8ClampedArray([255,0,0,255,0,255,0,255,0,0,255,255,255,255,255,255]);
  assert.deepEqual([...rgbaToNchw(pixels,fixtureManifest)],[1,0,0,1,0,1,0,1,0,0,1,1]);
  assert.deepEqual(cropGeometry(4,2,fixtureManifest),{sx:1,sy:0,sw:2,sh:2});
  assert.throws(()=>cropGeometry(2000,2,fixtureManifest));
  assert.throws(()=>rgbaToNchw(new Uint8ClampedArray(1),fixtureManifest));
});
test("output is finite and clipped to declared range",()=>{
  assert.equal(boundedScore(150,fixtureManifest),100);
  assert.equal(boundedScore(-5,fixtureManifest),0);
  assert.throws(()=>boundedScore(NaN,fixtureManifest));
});

import {lockedCandidate} from "../src/inference/candidate.ts";
test("locked model may enter private validation but cannot enter product before parity",()=>{
  assert.doesNotThrow(()=>validateManifest(lockedCandidate,"candidate-validation"));
  assert.throws(()=>validateManifest(lockedCandidate,"product"),/approvals/);
  assert.throws(()=>validateManifest(lockedCandidate,"test"),/synthetic/);
  assert.throws(()=>validateManifest(fixtureManifest,"candidate-validation"),/permission/);
});

import {privateValidatedCandidate} from "../src/inference/candidate.ts";
test("private validated candidate has exact locked identity and parity evidence",()=>{
  assert.equal(privateValidatedCandidate.sha256,lockedCandidate.sha256);
  assert.equal(privateValidatedCandidate.byteLength,lockedCandidate.byteLength);
  assert.doesNotThrow(()=>validateManifest(privateValidatedCandidate,"product"));
  assert.throws(()=>validateManifest({...privateValidatedCandidate,parityReference:undefined},"product"),/approvals/);
});
