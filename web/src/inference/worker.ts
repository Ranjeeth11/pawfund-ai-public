import * as ort from "onnxruntime-web/wasm";
import wasmUrl from "../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm?url";
import mjsUrl from "../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.mjs?url";
import {bicubicCenterCrop} from "./bicubic.ts";
import {verifyBytes,cropGeometry,rgbaToNchw,boundedScore} from "./contract.ts";
import type {ModelManifest,InferenceMode} from "./contract.ts";
import type {Request,Response} from "./protocol.ts";

let session:ort.InferenceSession|undefined;
let manifest:ModelManifest|undefined;
let mode:InferenceMode|undefined;
let busy=false;
const send=(r:Response)=>self.postMessage(r);
ort.env.wasm.numThreads=1;
ort.env.wasm.proxy=false;
ort.env.wasm.wasmPaths={wasm:wasmUrl,mjs:mjsUrl};

async function preprocess(photo:Blob,m:ModelManifest){
  if(photo.type!=="image/jpeg"||photo.size>8*1024*1024)throw new Error("Use a normalized local JPEG.");
  const bitmap=await createImageBitmap(photo);
  try{
    const g=cropGeometry(bitmap.width,bitmap.height,m);
    if(m.preprocessing==="rgb-bicubic-antialias-center-crop-v1"){
      const source=new OffscreenCanvas(bitmap.width,bitmap.height);
      const context=source.getContext("2d");
      if(!context)throw new Error("Worker RGB decode unavailable.");
      context.drawImage(bitmap,0,0);
      const rgba=context.getImageData(0,0,bitmap.width,bitmap.height).data;
      const rgb=new Uint8Array(bitmap.width*bitmap.height*3);
      for(let i=0,j=0;i<rgba.length;i+=4){rgb[j++]=rgba[i];rgb[j++]=rgba[i+1];rgb[j++]=rgba[i+2];}
      const cropped=bicubicCenterCrop(rgb,bitmap.width,bitmap.height,m.resizeShortEdge,m.width,m.height);
      const pixels=new Uint8ClampedArray(m.width*m.height*4);
      for(let i=0,j=0;i<pixels.length;i+=4){pixels[i]=cropped[j++];pixels[i+1]=cropped[j++];pixels[i+2]=cropped[j++];pixels[i+3]=255;}
      return rgbaToNchw(pixels,m);
    }
    const canvas=new OffscreenCanvas(m.width,m.height);
    const ctx=canvas.getContext("2d");
    if(!ctx)throw new Error("Worker image processing is unavailable.");
    ctx.imageSmoothingEnabled=true;
    ctx.imageSmoothingQuality="low";
    ctx.drawImage(bitmap,g.sx,g.sy,g.sw,g.sh,0,0,m.width,m.height);
    return rgbaToNchw(ctx.getImageData(0,0,m.width,m.height).data,m);
  }finally{bitmap.close();}
}
self.addEventListener("message",async(event:MessageEvent<Request>)=>{
  const r=event.data;
  if(busy){send({id:r.id,kind:"error",message:"Inference worker is busy."});return;}
  busy=true;
  try{
    if(r.kind==="init"){
      if(session)throw new Error("Worker already initialized.");
      const t=performance.now();
      await verifyBytes(r.manifest,r.bytes,r.mode);
      const candidate=await ort.InferenceSession.create(r.bytes,{executionProviders:["wasm"]});
      if(candidate.inputNames.length!==1||candidate.inputNames[0]!==r.manifest.inputName||
         candidate.outputNames.length!==1||candidate.outputNames[0]!==r.manifest.outputName){
        await candidate.release();throw new Error("Model tensor names do not match manifest.");
      }
      session=candidate;manifest=r.manifest;mode=r.mode;
      send({id:r.id,kind:"ready",loadMs:performance.now()-t});
      return;
    }
    if(!session||!manifest||!mode)throw new Error("Worker is not initialized.");
    const t=performance.now();
    let values:Float32Array;
    if(r.kind==="score-tensor"){
      if(mode==="product")throw new Error("Raw tensor scoring is for validation only.");
      values=r.tensor;
    }else values=await preprocess(r.photo,manifest);
    if(values.length!==3*manifest.width*manifest.height||!values.every(Number.isFinite))
      throw new Error("Invalid input tensor.");
    const pre=performance.now()-t;
    const start=performance.now();
    const out=await session.run({[manifest.inputName]:new ort.Tensor("float32",values,[1,3,manifest.height,manifest.width])});
    const value=out[manifest.outputName];
    if(value.type!=="float32"||value.data.length!==1)throw new Error("Unexpected model output.");
    send({id:r.id,kind:"score",value:boundedScore(Number(value.data[0]),manifest),preprocessMs:pre,
      inferenceMs:performance.now()-start,provenance:manifest.provenance,mode});
  }catch(e){send({id:r.id,kind:"error",message:e instanceof Error?e.message:"Inference failed."});}
  finally{busy=false;}
});
