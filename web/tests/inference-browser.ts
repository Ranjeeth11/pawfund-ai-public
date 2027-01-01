import {PhotoScorer} from "../src/inference/client.ts";
import {fixtureManifest,fixtureBytes} from "./inference-fixture.ts";
const output=document.querySelector("#result")!;
const scorer=new PhotoScorer();
function check(ok:boolean,message:string){if(!ok)throw new Error(message);}
async function run(){
  const rejected=new PhotoScorer();
  let refused=false;
  try{await rejected.initialize(fixtureManifest,fixtureBytes(),"product");}catch{refused=true;}finally{rejected.close();}
  check(refused,"Synthetic fixture must not initialize in product mode");
  const ready=await scorer.initialize({...fixtureManifest,preprocessing:"rgb-bicubic-antialias-center-crop-v1"},fixtureBytes(),"test");
  const samples:number[]=[];
  for(let i=0;i<12;i++){
    const result=await scorer.testTensor(new Float32Array(12).fill(.5));
    check(result.value===50&&result.provenance==="synthetic-test","Unexpected synthetic tensor result");
    samples.push(result.inferenceMs);
  }
  const canvas=document.createElement("canvas");canvas.width=8;canvas.height=4;
  const ctx=canvas.getContext("2d")!;ctx.fillStyle="#fff";ctx.fillRect(0,0,8,4);
  const photo=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error("JPEG encode failed")),"image/jpeg"));
  const score=await scorer.score(photo);
  check(Math.abs(score.value-100)<1e-4,"Expected white JPEG score 100");
  let invalid=false;
  try{await scorer.testTensor(new Float32Array(12).fill(NaN));}catch{invalid=true;}
  check(invalid,"Non-finite tensor must be rejected");
  output.textContent=JSON.stringify({status:"PASS",provenance:"synthetic-test",loadMs:ready.loadMs,
    warmInferenceMs:samples.slice(1),jpegScore:score.value,jpegPreprocessMs:score.preprocessMs,
    jpegInferenceMs:score.inferenceMs,productGate:"rejected",nonFinite:"rejected"});
}
run().catch(e=>{output.textContent=JSON.stringify({status:"FAIL",message:String(e)});}).finally(()=>scorer.close());
