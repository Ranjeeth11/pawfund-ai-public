import assert from "node:assert/strict";
import {test} from "node:test";
import {fetchStagedModel} from "../src/inference/staged.ts";
const base="https://example.test/pawfund/";
test("staged model uses same-origin relative asset and no credentials",async()=>{
  const data=await fetchStagedModel(base,3,async(url,init)=>{
    assert.equal(String(url),base+"models/e08b_private_model.onnx");
    assert.equal(init?.credentials,"omit");assert.equal(init?.redirect,"error");
    return new Response(new Uint8Array([1,2,3]));
  });
  assert.deepEqual([...new Uint8Array(data)],[1,2,3]);
});
test("staged loader refuses incomplete, oversized or unavailable response",async()=>{
  for(const response of [new Response(new Uint8Array(2)),new Response(new Uint8Array(4)),new Response("no",{status:404})])
    await assert.rejects(()=>fetchStagedModel(base,3,async()=>response));
});
