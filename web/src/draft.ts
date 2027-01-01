import type { Campaign, DemoDonation } from "./campaign.ts";
import { categories, currencies } from "./campaign.ts";
import type { Photo } from "./photos.ts";
import { imageDimensions, MAX_FILE_BYTES } from "./photos.ts";
export type Draft = { schemaVersion: 1; campaign: Campaign; goal: string; photos: Photo[]; events: readonly DemoDonation[] };
const DB = "pawfund-local-v1";
const object = (v:unknown):v is Record<string,unknown> => typeof v==="object"&&v!==null&&!Array.isArray(v);
const id=(v:unknown):v is string=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,80}$/.test(v);
const text=(v:unknown,max:number):v is string=>typeof v==="string"&&v.length<=max&&!/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(v);
const range=(v:unknown,min:number,max:number):v is number=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=min&&v<=max;
const has=(values:readonly string[],v:unknown)=>typeof v==="string"&&values.includes(v);
const damaged=()=>new Error("Unsupported or damaged draft. Delete the local draft to start over.");
/** Accept incomplete but structurally valid drafts. Never trust persisted fields or image metadata. */
export async function validateStoredDraft(value:unknown):Promise<Draft>{
  if(!object(value)||value.schemaVersion!==1||!text(value.goal,32)||!object(value.campaign)||
     !Array.isArray(value.photos)||value.photos.length>6||
     !Array.isArray(value.events)||value.events.length>1000)throw damaged();
  const c=value.campaign;
  if(!id(c.id)||!text(c.shelterName,80)||!text(c.petName,60)||!text(c.storyFacts,600)||
     !has(categories,c.category)||!has(currencies,c.currency)||!range(c.goalMinorUnits,0,100_000_000)||
     typeof c.factsConfirmed!=="boolean"||!Array.isArray(c.photoIds)||
     c.photoIds.length!==value.photos.length||!c.photoIds.every(id)||
     new Set(c.photoIds).size!==c.photoIds.length||
     (c.photoIds.length?(!id(c.chosenPhotoId)||!c.photoIds.includes(c.chosenPhotoId)):c.chosenPhotoId!==""))throw damaged();
  const ids=new Set<string>();
  for(const p of value.photos){
    if(!object(p)||!id(p.id)||ids.has(p.id)||!c.photoIds.includes(p.id)||!text(p.name,100)||
       !range(p.width,1,1600)||!range(p.height,1,1600)||!(p.blob instanceof Blob)||
       p.blob.type!=="image/jpeg"||p.blob.size<1||p.blob.size>MAX_FILE_BYTES)throw damaged();
    ids.add(p.id);
    try{
      const size=imageDimensions(new Uint8Array(await p.blob.arrayBuffer()),p.blob.type);
      if(size.width!==p.width||size.height!==p.height)throw damaged();
    }catch{throw damaged();}
  }
  const eventIds=new Set<string>();
  for(const e of value.events){
    if(!object(e)||!id(e.eventId)||eventIds.has(e.eventId)||e.campaignId!==c.id||
       !has(currencies,e.currency)||!range(e.amountMinorUnits,1,100_000_000)||
       typeof e.createdAt!=="string"||!Number.isFinite(Date.parse(e.createdAt))||
       e.mode!=="simulation"||!has(["simulated-success","simulated-failure","simulated-cancelled"],e.status))throw damaged();
    eventIds.add(e.eventId);
  }
  return value as unknown as Draft;
}
async function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve,reject)=>{
    const req=indexedDB.open(DB,1);
    req.onupgradeneeded=()=>req.result.createObjectStore("drafts");
    req.onsuccess=()=>resolve(req.result);
    req.onerror=()=>reject(req.error);
    req.onblocked=()=>reject(new Error("Local storage is blocked."));
  });
}
async function operation<T>(mode: IDBTransactionMode, action: (store:IDBObjectStore)=>IDBRequest<T>): Promise<T> {
  const db=await openDb();
  try {
    return await new Promise<T>((resolve,reject)=>{
      const tx=db.transaction("drafts",mode), req=action(tx.objectStore("drafts"));
      tx.oncomplete=()=>resolve(req.result);
      tx.onabort=()=>reject(tx.error ?? new Error("Local storage aborted."));
      tx.onerror=()=>reject(tx.error);
    });
  } finally {db.close();}
}
export const saveDraft = async (d:Draft)=>{await validateStoredDraft(d);return operation("readwrite",store=>store.put(d,"current"));};
export async function readDraft():Promise<Draft | undefined> {
  const data:unknown=await operation("readonly",store=>store.get("current"));
  if (data===undefined) return undefined;
  return validateStoredDraft(data);
}
export const deleteDraft=()=>operation("readwrite",store=>store.delete("current"));
