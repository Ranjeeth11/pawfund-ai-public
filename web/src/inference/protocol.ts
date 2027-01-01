import type {ModelManifest,InferenceMode} from "./contract.ts";
export type Request =
  | {id:string;kind:"init";manifest:ModelManifest;bytes:ArrayBuffer;mode:InferenceMode}
  | {id:string;kind:"score";photo:Blob}
  | {id:string;kind:"score-tensor";tensor:Float32Array};
export type Response =
  | {id:string;kind:"ready";loadMs:number}
  | {id:string;kind:"score";value:number;preprocessMs:number;inferenceMs:number;provenance:ModelManifest["provenance"];mode:InferenceMode}
  | {id:string;kind:"error";message:string};
