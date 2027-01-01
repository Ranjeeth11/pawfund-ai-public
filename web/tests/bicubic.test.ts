import {test} from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {bicubicCenterCrop} from "../src/inference/bicubic.ts";

// Reference hashes independently generated using Pillow 13.0.0 RGB BICUBIC.
const cases=[
  [320,200,256,224,"b8b1a212d931e712404192f739272fcd7375cf2efdfb8fda2c5da3e935c1fab1"],
  [63,97,256,224,"e13b7fdcfd15c5cd53951af27360c48b757f25772a6e710a6da60c795f1ad3aa"],
  [801,603,256,224,"1972f2c392c6ef102da86a44662cee3a2eaf63ea427c17a91dad63e758069560"],
  [11,17,8,6,"2c5c6056b388132ff2475b4887d443e6929d63ce1fef7b5cc931ba7347ec8160"],
  [7,5,8,6,"8ff48016524479d81059f9a2e2065bb4cf713bf532215bc1023992cf1288d8b6"],
] as const;
for(const [w,h,edge,crop,expected] of cases)test(`Pillow RGB parity: ${w}×${h} to ${crop}×${crop}`,()=>{
  const pixels=Uint8Array.from({length:w*h*3},(_,i)=>(i*13+Math.floor(i/3/w)*7+Math.floor(i/3)%w*5)%256);
  const resized=bicubicCenterCrop(pixels,w,h,edge,crop,crop);
  assert.equal(createHash("sha256").update(resized).digest("hex"),expected);
});
test("invalid shapes refused, extreme valid aspect does not allocate a full resize",()=>{
  assert.throws(()=>bicubicCenterCrop(new Uint8Array(5),1,2,256,224,224));
  assert.throws(()=>bicubicCenterCrop(new Uint8Array(3),1,1,513,224,224));
  const result=bicubicCenterCrop(new Uint8Array(1600*3).fill(100),1600,1,256,224,224);
  assert.equal(result.length,224*224*3);
  assert.ok(result.every(v=>v===100));
});
