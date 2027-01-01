/** The released manifest is required; no default weights or guessed preprocessing. */
export type ModelManifest = {
  schemaVersion: 1;
  provenance: "approved-trained" | "synthetic-test";
  modelVersion: string;
  sha256: string;
  byteLength: number;
  approvalReference?: string;
  parityReference?: string;
  inputName: string;
  outputName: string;
  width: number;
  height: number;
  resizeShortEdge: number;
  mean: [number,number,number];
  std: [number,number,number];
  range: [number,number];
  preprocessing: "rgb-bilinear-center-crop-v1" | "rgb-bicubic-antialias-center-crop-v1";
};
const finite=(a: unknown): a is number=>typeof a==="number"&&Number.isFinite(a);
const tuple=(v:unknown,n:number):v is number[]=>Array.isArray(v)&&v.length===n&&v.every(finite);
const positiveInteger=(n:number,max:number)=>Number.isSafeInteger(n)&&n>0&&n<=max;
export type InferenceMode="product"|"test"|"candidate-validation";
export function validateManifest(m:ModelManifest,mode:InferenceMode):void{
  if(!m||m.schemaVersion!==1||!["approved-trained","synthetic-test"].includes(m.provenance))
    throw new Error("Invalid manifest schema.");
  if(mode==="product"&&(m.provenance!=="approved-trained"||!m.approvalReference?.trim()||!m.parityReference?.trim()))
    throw new Error("Model release and browser parity approvals are required.");
  if(mode==="candidate-validation"&&(m.provenance!=="approved-trained"||!m.approvalReference?.trim()))
    throw new Error("Candidate weight release permission is required.");
  if(mode==="test"&&m.provenance!=="synthetic-test")throw new Error("Only original synthetic fixtures are allowed in tests.");
  if(!/^[a-f0-9]{64}$/.test(m.sha256)||!positiveInteger(m.byteLength,32_000_000)||
     !m.modelVersion?.trim()||!m.inputName?.trim()||!m.outputName?.trim())throw new Error("Invalid model identity.");
  if(!["rgb-bilinear-center-crop-v1","rgb-bicubic-antialias-center-crop-v1"].includes(m.preprocessing)||!positiveInteger(m.width,512)||!positiveInteger(m.height,512)||
     !positiveInteger(m.resizeShortEdge,1024)||m.resizeShortEdge<Math.max(m.width,m.height)||
     !tuple(m.mean,3)||m.mean.some(v=>v<0||v>1)||!tuple(m.std,3)||m.std.some(v=>v<=0||v>1)||
     !tuple(m.range,2)||m.range[0]>=m.range[1]||m.range[0]<0||m.range[1]>100)
    throw new Error("Unsupported preprocessing or output range.");
}
export async function verifyBytes(m:ModelManifest,bytes:ArrayBuffer,mode:InferenceMode):Promise<void>{
  validateManifest(m,mode);
  if(bytes.byteLength!==m.byteLength)throw new Error("Model size mismatch.");
  const digest=await crypto.subtle.digest("SHA-256",bytes);
  const hash=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,"0")).join("");
  if(hash!==m.sha256)throw new Error("Model checksum mismatch.");
}
export function cropGeometry(sourceWidth:number,sourceHeight:number,m:ModelManifest){
  if(!positiveInteger(sourceWidth,1600)||!positiveInteger(sourceHeight,1600))
    throw new Error("Invalid normalized photo dimensions.");
  const scale=m.resizeShortEdge/Math.min(sourceWidth,sourceHeight);
  // Canvas sampling may differ from Python/Pillow. Actual model parity is an explicit release gate.
  const w=m.width/scale,h=m.height/scale;
  return {sx:(sourceWidth-w)/2,sy:(sourceHeight-h)/2,sw:w,sh:h};
}
export function rgbaToNchw(rgba:Uint8ClampedArray,m:ModelManifest):Float32Array{
  const n=m.width*m.height;
  if(rgba.length!==n*4)throw new Error("Unexpected pixel buffer size.");
  const out=new Float32Array(n*3);
  for(let channel=0;channel<3;channel++){
    for(let i=0;i<n;i++)out[channel*n+i]=(rgba[i*4+channel]/255-m.mean[channel])/m.std[channel];
  }
  return out;
}
export function boundedScore(raw:number,m:ModelManifest):number{
  if(!finite(raw))throw new Error("Model returned a non-finite score.");
  return Math.max(m.range[0],Math.min(m.range[1],raw));
}
