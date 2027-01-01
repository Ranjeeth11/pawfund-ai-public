import type {ModelManifest,InferenceMode} from "./contract.ts";
import type {Request,Response} from "./protocol.ts";
/** Product caller exclusively uses approved assets; synthetic fixtures cannot score product photos. */
export class PhotoScorer{
  private worker:Worker|null=null;
  private active=false;
  constructor(private readonly timeoutMs=30_000){}
  private async request(r:Request,transfer:Transferable[]=[]):Promise<Response>{
    if(!this.worker)throw new Error("Inference worker is unavailable.");
    if(this.active)throw new Error("Inference request already active.");
    this.active=true;
    const worker=this.worker;
    try{
      return await new Promise<Response>((resolve,reject)=>{
        const cleanup=()=>{clearTimeout(timer);worker.removeEventListener("message",onMessage);worker.removeEventListener("error",onError);};
        const onMessage=(event:MessageEvent<Response>)=>{
          if(event.data.id!==r.id)return;
          cleanup();event.data.kind==="error"?reject(new Error(event.data.message)):resolve(event.data);
        };
        const onError=()=>{cleanup();this.close();reject(new Error("Inference worker failed."));};
        const timer=setTimeout(()=>{cleanup();this.close();reject(new Error("Inference timed out."));},this.timeoutMs);
        worker.addEventListener("message",onMessage);worker.addEventListener("error",onError);
        try{worker.postMessage(r,transfer);}catch(e){cleanup();reject(e);}
      });
    }finally{this.active=false;}
  }
  async initialize(manifest:ModelManifest,bytes:ArrayBuffer,mode:InferenceMode="product"){
    if(this.worker)throw new Error("Scorer already initialized.");
    this.worker=new Worker(new URL("./worker.ts",import.meta.url),{type:"module"});
    try{
      const response=await this.request({id:crypto.randomUUID(),kind:"init",manifest,bytes,mode},[bytes]);
      if(response.kind!=="ready")throw new Error("Unexpected initialization response.");
      return response;
    }catch(e){this.close();throw e;}
  }
  async score(photo:Blob){
    const response=await this.request({id:crypto.randomUUID(),kind:"score",photo});
    if(response.kind!=="score")throw new Error("Unexpected scoring response.");
    return response;
  }
  async testTensor(tensor:Float32Array){
    const response=await this.request({id:crypto.randomUUID(),kind:"score-tensor",tensor});
    if(response.kind!=="score")throw new Error("Unexpected scoring response.");
    return response;
  }
  close(){this.worker?.terminate();this.worker=null;}
}
