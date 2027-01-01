import {test} from "node:test";
import assert from "node:assert/strict";
import {imageDimensions} from "../src/photos.ts";
import {wrapText} from "../src/poster.ts";
function png(w:number,h:number){
  const b=new Uint8Array(24);b.set([137,80,78,71,13,10,26,10]);const d=new DataView(b.buffer);
  d.setUint32(8,13);d.setUint32(12,0x49484452);d.setUint32(16,w);d.setUint32(20,h);return b;
}
test("PNG dimensions checked before decode",()=>assert.deepEqual(imageDimensions(png(100,90),"image/png"),{width:100,height:90}));
test("oversized or forged images rejected",()=>{
  assert.throws(()=>imageDimensions(png(5000,5000),"image/png"));
  assert.throws(()=>imageDimensions(png(100,100),"image/jpeg"));
  assert.throws(()=>imageDimensions(new Uint8Array(3),"image/png"));
});
test("JPEG dimensions checked using SOF marker",()=>{
  const b=new Uint8Array([255,216,255,192,0,8,8,0,50,0,100,1]);
  assert.deepEqual(imageDimensions(b,"image/jpeg"),{width:100,height:50});
});
test("poster wraps long words and preserves paragraphs",()=>{
  assert.deepEqual(wrapText("abcdefghi\nx y",4,s=>s.length),["abcd","efgh","i","x y"]);
  assert.deepEqual(wrapText("a bc def",4,s=>s.length),["a bc","def"]);
});
