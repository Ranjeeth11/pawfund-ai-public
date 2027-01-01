import {useState,useEffect,useRef} from "react";
import type {ChangeEvent, ReactNode} from "react";
import {categories,currencies,validateCampaign,parseAmount,campaignCopy,recordSimulation,simulatedTotal} from "./campaign.ts";
import type {Campaign,DemoDonation,DonationStatus} from "./campaign.ts";
import {normalizePhoto} from "./photos.ts";
import type {Photo} from "./photos.ts";
import {readDraft,saveDraft,deleteDraft} from "./draft.ts";
import {makePoster} from "./poster.ts";
import {supporterText,demoBeneficiary} from "./share.ts";

function blank():Campaign{return {id:crypto.randomUUID(),shelterName:"",petName:"",storyFacts:"",category:"Food",currency:"MYR",goalMinorUnits:0,photoIds:[],chosenPhotoId:"",factsConfirmed:false};}
function PhotoView({photo,alt}:{photo:Photo;alt:string}){
  const [url,setUrl]=useState("");
  useEffect(()=>{const u=URL.createObjectURL(photo.blob);setUrl(u);return ()=>URL.revokeObjectURL(u);},[photo.blob]);
  return url?<img src={url} alt={alt}/>:null;
}
function Section({title,children}:{title:string;children:ReactNode}){
  return <section className="panel"><h2>{title}</h2>{children}</section>;
}
const stagedModel=import.meta.env.VITE_DEMO_ASSET_MODEL==="1";
const msg=(e:unknown)=>e instanceof Error?e.message:"Something went wrong. Please try again.";
const money=(c:Campaign,n:number)=>c.currency+" "+(n/100).toFixed(2);
export function App(){
  const [campaign,setCampaign]=useState(blank),[goal,setGoal]=useState(""),[photos,setPhotos]=useState<Photo[]>([]);
  const [events,setEvents]=useState<readonly DemoDonation[]>([]),[amount,setAmount]=useState("20");
  const [scores,setScores]=useState<Record<string,number>>({}),[scoreProgress,setScoreProgress]=useState("");
  const [consent,setConsent]=useState(false),[busy,setBusy]=useState(false),[ready,setReady]=useState(false);
  const [notice,setNotice]=useState(""),[error,setError]=useState(""),[showErrors,setShowErrors]=useState(false);
  const [resetRequested,setResetRequested]=useState(false);
  const [pending,setPending]=useState<{id:string;amount:number;when:string}|null>(null);
  const [last,setLast]=useState<DemoDonation|null>(null);
  const inputRef=useRef<HTMLInputElement>(null);
  const modelRef=useRef<HTMLInputElement>(null);
  const locked=useRef(false);
  useEffect(()=>{let alive=true;readDraft().then(d=>{
    if(!alive||!d)return;
    setCampaign(d.campaign);setGoal(d.goal);setPhotos(d.photos);setEvents(d.events);setConsent(d.campaign.factsConfirmed);
    setNotice("Saved local draft restored.");
  }).catch(()=>{if(alive)setError("Local draft could not be loaded. You can still work without saving.");}).finally(()=>{if(alive)setReady(true);});
  return ()=>{alive=false;};},[]);
  const errors=validateCampaign(campaign), valid=errors.length===0;
  const selected=photos.find(p=>p.id===campaign.chosenPhotoId);
  const ranked=photos.length>=2&&photos.every(p=>Number.isFinite(scores[p.id])) ? [...photos].sort((a,b)=>scores[b.id]-scores[a.id]) : [];
  const suggested=ranked[0];
  const copy=valid?campaignCopy(campaign):null;
  const total=simulatedTotal(campaign,events);
  const edit=<K extends keyof Campaign>(key:K,value:Campaign[K])=>{
    if(locked.current)return; setCampaign(c=>({...c,[key]:value,factsConfirmed:false}));setPending(null);setLast(null);
  };
  const changeGoal=(value:string)=>{if(locked.current)return;setGoal(value);let n=0;try{n=parseAmount(value);}catch{/* show validation on save/export */}edit("goalMinorUnits",n);};
  async function run(job:()=>Promise<void>){
    if(locked.current)return;
    locked.current=true;setBusy(true);setError("");setNotice("");
    try{await job();}catch(e){setError(msg(e));}finally{locked.current=false;setBusy(false);}
  }
  async function addPhotos(e:ChangeEvent<HTMLInputElement>){
    const files=Array.from(e.target.files??[]);e.target.value="";
    if(!files.length)return;
    await run(async()=>{
      if(!consent)throw new Error("Confirm photo permission before adding images.");
      if(photos.length+files.length>6)throw new Error("Add at most six photos.");
      const next=[...photos];
      for(const file of files){
        const p=await normalizePhoto(file);
        // Local normalized byte equality detects identical imports.
        const bytes=new Uint8Array(await p.blob.arrayBuffer());
        for(const old of next){
          if(old.blob.size!==p.blob.size)continue;
          const other=new Uint8Array(await old.blob.arrayBuffer());
          if(bytes.every((v,i)=>v===other[i]))throw new Error("Duplicate photo. Choose a different image.");
        }
        next.push(p);
      }
      setPhotos(next);setScores({});setCampaign(c=>({...c,photoIds:next.map(p=>p.id),chosenPhotoId:c.chosenPhotoId||next[0].id,factsConfirmed:false}));
      setNotice("Photos added. Choose the campaign photo.");
    });
  }
  function removePhoto(id:string){
    if(locked.current)return;
    const next=photos.filter(p=>p.id!==id);setPhotos(next);setScores({});
    setCampaign(c=>({...c,photoIds:next.map(p=>p.id),chosenPhotoId:c.chosenPhotoId===id?(next[0]?.id??""):c.chosenPhotoId,factsConfirmed:false}));
    setPending(null);
  }
  async function comparePhotos(e:ChangeEvent<HTMLInputElement>){
    const file=e.target.files?.[0];e.target.value="";
    if(!file)return;
    await compareWithBytes(async size=>{
      if(file.size!==size)throw new Error("Choose the verified E08B ONNX model file.");
      return file.arrayBuffer();
    });
  }
  async function compareStaged(){
    await compareWithBytes(async size=>{
      const {fetchStagedModel}=await import("./inference/staged.ts");
      return fetchStagedModel(document.baseURI,size);
    });
  }
  async function compareWithBytes(load:(size:number)=>Promise<ArrayBuffer>){
    await run(async()=>{
      setScores({});
      if(!consent||photos.length<2)throw new Error("Confirm photo permission and add at least two photos.");
      const {privateValidatedCandidate}=await import("./inference/candidate.ts");
      setScoreProgress("Loading model locally…");
      const {PhotoScorer}=await import("./inference/client.ts");
      const scorer=new PhotoScorer(90000);
      try{
        await scorer.initialize(privateValidatedCandidate,await load(privateValidatedCandidate.byteLength),"product");
        const next:Record<string,number>={};
        for(let i=0;i<photos.length;i++){
          setScoreProgress(`Comparing photo ${i+1} of ${photos.length}…`);
          const value=await scorer.score(photos[i].blob);
          if(value.provenance!=="approved-trained"||value.mode!=="product"||!Number.isFinite(value.value))
            throw new Error("Unexpected model prediction.");
          next[photos[i].id]=value.value;
        }
        setScores(next);
        setNotice("Photo comparison complete. Review the suggestion or choose any photo.");
      }finally{scorer.close();setScoreProgress("");}
    });
    setScoreProgress("");
  }
  async function save(){
    if(photos.length&&!consent){setError("Confirm photo permission before saving.");return;}
    await run(async()=>{await saveDraft({schemaVersion:1,campaign,goal,photos,events});setNotice("Draft saved on this browser only.");});
  }
  async function reset(){
    setResetRequested(false);
    await run(async()=>{await deleteDraft();setCampaign(blank());setPhotos([]);setScores({});setScoreProgress("");setGoal("");setConsent(false);setEvents([]);setPending(null);setLast(null);setShowErrors(false);setNotice("Local draft deleted and workspace reset.");});
  }
  async function exportPoster(){
    setShowErrors(true);if(!valid||!selected)return;
    await run(async()=>{const blob=await makePoster(campaign,selected);const url=URL.createObjectURL(blob);
      const a=document.createElement("a");a.href=url;a.download="pawfund-campaign.png";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);setNotice("Campaign poster downloaded.");});
  }
  function exportSupporterText(){
    setShowErrors(true);if(!valid||!consent)return;
    void run(async()=>{
      const blob=new Blob([supporterText(campaign)],{type:"text/plain;charset=utf-8"});
      const url=URL.createObjectURL(blob);
      const a=document.createElement("a");a.href=url;a.download="pawfund-supporter-text.txt";
      a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
      setNotice("Demo supporter text downloaded.");
    });
  }
  function startDonation(){
    setShowErrors(true);setError("");if(!valid)return;
    try{setPending({id:crypto.randomUUID(),amount:parseAmount(amount),when:new Date().toISOString()});setLast(null);}
    catch(e){setError(msg(e));}
  }
  function finishDonation(status:DonationStatus){
    if(!pending||!valid)return;
    try{const next=recordSimulation(campaign,events,pending.id,pending.amount,status,pending.when);
      setEvents(next);setLast(next.find(e=>e.eventId===pending.id)??null);setPending(null);}
    catch(e){setError(msg(e));}
  }
  return <><header className="top"><div className="brand"><span className="brandmark" aria-hidden="true">PF</span><span>PawFund AI<small>Campaign workspace</small></span></div><span className="private">Local-only prototype</span></header>
    <main>
      <div className="intro"><div><h1>Give every pet a chance.</h1><p>Create an honest fundraising appeal using verified facts and your own photos.</p></div><div className="actions"><button disabled={!ready||busy} className="secondary" onClick={()=>setResetRequested(true)}>Delete draft &amp; reset</button><button disabled={!ready||busy} onClick={save}>Save draft</button></div></div>
      {resetRequested&&<div className="confirm" role="group" aria-label="Confirm draft deletion"><p><strong>Delete the saved draft and clear this workspace?</strong> This cannot be undone.</p><div className="actions"><button className="secondary" onClick={()=>setResetRequested(false)}>Cancel reset</button><button disabled={busy} onClick={reset}>Confirm delete &amp; reset</button></div></div>}
      {!ready&&<p role="status">Loading local workspace…</p>}
      {notice&&<p className="notice" role="status">{notice}</p>}{error&&<p className="error" role="alert">{error}</p>}
      <div className="workspace">
        <div className="editor">
          {ready && <fieldset aria-busy={busy}><legend className="sr-only">Campaign editor</legend>
            <Section title="Campaign details">
              <div className="two"><label>Shelter name<input maxLength={80} value={campaign.shelterName} onChange={e=>edit("shelterName",e.target.value)} placeholder="Shelter or rescue group"/></label>
              <label>Pet name<input maxLength={60} value={campaign.petName} onChange={e=>edit("petName",e.target.value)} placeholder="Pet’s name"/></label></div>
              <label>Care category<select value={campaign.category} onChange={e=>edit("category",e.target.value as Campaign["category"])}>{categories.map(x=><option key={x}>{x}</option>)}</select></label>
              <div className="two money-fields"><label>Currency<select value={campaign.currency} onChange={e=>edit("currency",e.target.value as Campaign["currency"])}>{currencies.map(x=><option key={x}>{x}</option>)}</select></label>
              <label>Fundraising goal<input inputMode="decimal" maxLength={32} value={goal} onChange={e=>changeGoal(e.target.value)} placeholder="500.00"/></label></div>
              <label>Verified care facts<textarea rows={5} maxLength={600} value={campaign.storyFacts} onChange={e=>edit("storyFacts",e.target.value)} placeholder="Describe the pet's needs, verified care cost or what the requested funds will support."/><small>{campaign.storyFacts.length}/600 characters</small></label>
            </Section>
            <Section title="Campaign photos">
              <label className="check"><input type="checkbox" checked={consent} onChange={e=>{if(locked.current)return;setConsent(e.target.checked);if(!e.target.checked)setScores({});edit("factsConfirmed",false);}}/>I have permission to use these photos.</label>
              <p className="muted">Add 2–6 JPEG or PNG images, up to 8 MiB and 16 megapixels each. Photos stay on this device.</p>
              <input ref={inputRef} className="sr-only" aria-label="Add campaign photos" tabIndex={-1} type="file" accept="image/jpeg,image/png" multiple disabled={busy||!consent||photos.length>=6} onChange={addPhotos}/>
              <button className="upload" disabled={busy||!consent||photos.length>=6} onClick={()=>inputRef.current?.click()}>+ Add photos <span>{photos.length}/6</span></button>
              <div className="model-note">
                <strong>AI photo comparison {stagedModel?"(demonstration)":"(private preview)"}</strong>
                <p className="muted">Uses the verified, locally loaded EfficientNet engagement model trained on historical PetFinder.my photo scores. These estimates are not donation probabilities, animal welfare ratings, or measures of deservingness. You can always select any photo manually.</p>
                <input className="sr-only" ref={modelRef} aria-label="Load verified ONNX model" tabIndex={-1} type="file" accept=".onnx" disabled={busy||!consent||photos.length<2} onChange={comparePhotos}/>
                <button className="secondary full" disabled={busy||!consent||photos.length<2} onClick={()=>stagedModel?void compareStaged():modelRef.current?.click()}>Compare photos with AI</button>
                {stagedModel?<><p className="muted">Downloads the verified 16 MB model on demand. Photos and scores remain on your device.</p><button className="text-button" disabled={busy||!consent||photos.length<2} onClick={()=>modelRef.current?.click()}>Choose local model instead</button></>:<p className="muted">Choose the verified 16 MB ONNX file. Weights and photos stay on this device.</p>}
                {scoreProgress&&<p role="status">{scoreProgress}</p>}
                {suggested&&<div className="suggestion"><strong>Suggested photo {photos.findIndex(p=>p.id===suggested.id)+1}</strong><button className="secondary" disabled={busy} onClick={()=>edit("chosenPhotoId",suggested.id)}>Use suggested photo</button></div>}
              </div>
              <div className="photos">{photos.map((p,i)=><div className={p.id===campaign.chosenPhotoId?"photo chosen":"photo"} key={p.id}>
                <PhotoView photo={p} alt={"Candidate photo "+(i+1)}/>{Number.isFinite(scores[p.id])&&<p className="score-label">Estimated engagement: <strong>{scores[p.id].toFixed(1)} / 100</strong></p>}<div className="photo-actions"><label className="check"><input type="radio" name="photo" checked={p.id===campaign.chosenPhotoId} onChange={()=>edit("chosenPhotoId",p.id)}/>Photo {i+1}</label><button className="text-button" aria-label={"Remove photo "+(i+1)} onClick={()=>removePhoto(p.id)}>Remove</button></div></div>)}</div>
            </Section>
            <Section title="Review &amp; confirm"><label className="check"><input type="checkbox" checked={campaign.factsConfirmed} disabled={busy||!consent} onChange={e=>{setCampaign(c=>({...c,factsConfirmed:e.target.checked}));setPending(null);}}/>I confirm these facts are accurate and the selected photos are consented.</label>
              {showErrors&&errors.length>0&&<ul className="error-list" role="alert">{errors.map(x=><li key={x}>{x}</li>)}</ul>}
              <button className="full" disabled={busy} onClick={exportPoster}>Download campaign poster (PNG)</button>
            </Section>
          </fieldset>}
        </div>
        <aside className="preview">
          <div className="preview-heading"><h2>Campaign preview</h2><span>Demo only</span></div>
          <div className="campaign-card">
            <div className="hero">{selected?<PhotoView photo={selected} alt={"Selected campaign photo of "+(campaign.petName||"pet")}/>:<div className="placeholder"><span aria-hidden="true">+</span><p>Your selected photo appears here</p></div>}</div>
            <div className="card-body"><span className="category">{campaign.category}</span><h2>{copy?.title??(campaign.petName?"Support "+campaign.petName:"Your pet's campaign")}</h2><p className="shelter">{campaign.shelterName||"Shelter name"}</p>
              <p className="story">{campaign.storyFacts||"Your verified care facts will appear here."}</p>
              <div className="goal"><span>Fundraising goal</span><strong>{campaign.goalMinorUnits?money(campaign,campaign.goalMinorUnits):"Not set"}</strong></div>
              <div className="goal"><span>Simulated total</span><strong>{money(campaign,total)}</strong></div>
              <p className="muted">Preview only. No actual money has been raised.</p>
            </div>
          </div>
          <Section title="Share the campaign">
            <p className="muted">Pair the poster with downloadable, accessible plain text. A shelter would share both through its own channels and direct supporters to its approved donation page. PawFund never handles funds.</p>
            <p className="muted">Fictional demo destination: <code>{demoBeneficiary}</code>. This is plain text, not a payment link. Verify the real recipient separately before posting.</p>
            <button className="secondary full" disabled={!valid||!consent||busy||!ready} onClick={exportSupporterText}>Download demo supporter text (TXT)</button>
          </Section>
          <Section title="Try the donation simulation"><p className="muted">Test the supporter journey without payment credentials or real money.</p>
            <label>Demo amount ({campaign.currency})<input inputMode="decimal" maxLength={32} value={amount} disabled={!!pending||busy} onChange={e=>setAmount(e.target.value)}/></label>
            {!pending?<button className="full" disabled={!valid||busy||!ready} onClick={startDonation}>Simulate donation</button>:<div className="confirm" role="group" aria-label="Confirm simulated donation"><strong>Simulate {money(campaign,pending.amount)}?</strong><p>No funds will be transferred.</p>
              <button className="full" onClick={()=>finishDonation("simulated-success")}>Confirm simulation</button><div className="actions"><button className="secondary" onClick={()=>finishDonation("simulated-cancelled")}>Cancel</button><button className="secondary" onClick={()=>finishDonation("simulated-failure")}>Test failure</button></div></div>}
            {last&&<div className="receipt" role="status"><strong>{last.status.replaceAll("-"," ")}</strong><p>{money(campaign,last.amountMinorUnits)} · No real payment</p><small>Local demo receipt {last.eventId.slice(0,8)}</small></div>}
          </Section>
        </aside>
      </div>
    </main><footer>PawFund AI · Browser-only prototype · No accounts, photo uploads to a server, or real transactions. Historical model training data credited to PetFinder.my.</footer>
  </>;
}

