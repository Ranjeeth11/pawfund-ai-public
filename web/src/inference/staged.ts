/** On-demand fetch for a staged, explicitly built static demonstration only. */
export async function fetchStagedModel(base:string,expectedBytes:number,fetcher:typeof fetch=fetch):Promise<ArrayBuffer>{
  const origin=new URL(base).origin;
  const url=new URL("models/e08b_private_model.onnx",base);
  if(url.origin!==origin||!["http:","https:"].includes(url.protocol))throw new Error("Invalid local model URL.");
  const response=await fetcher(url,{credentials:"omit",redirect:"error",cache:"force-cache",referrerPolicy:"no-referrer",signal:AbortSignal.timeout(90_000)});
  if(!response.ok||!response.body)throw new Error("Model download unavailable. Select a photo manually or load the verified file.");
  const length=response.headers.get("content-length");
  // Content-Length may describe compressed bytes; enforce actual decoded byte length below.
  if(length!==null&&Number(length)>expectedBytes)throw new Error("Model response exceeds the expected size.");
  const bytes=new Uint8Array(expectedBytes);
  const reader=response.body.getReader();
  let offset=0;
  try{
    while(true){
      const {done,value}=await reader.read();
      if(done)break;
      if(offset+value.byteLength>expectedBytes)throw new Error("Model response exceeds the expected size.");
      bytes.set(value,offset);offset+=value.byteLength;
    }
  }catch(e){await reader.cancel().catch(()=>{});throw e;}
  finally{reader.releaseLock();}
  if(offset!==expectedBytes)throw new Error("Incomplete model response. Select a photo manually or retry.");
  return bytes.buffer;
}
