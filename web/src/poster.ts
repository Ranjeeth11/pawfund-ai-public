import {campaignCopy} from "./campaign.ts";
import type {Campaign} from "./campaign.ts";
import type {Photo} from "./photos.ts";
export function wrapText(text:string, max:number, measure:(s:string)=>number):string[] {
  const lines:string[]=[];
  for (const paragraph of text.split("\n")) {
    let line="";
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const candidate=line?line+" "+word:word;
      if (measure(candidate)<=max) {line=candidate;continue;}
      if (line) {lines.push(line);line="";}
      for (const char of word) {
        if (line && measure(line+char)>max) {lines.push(line);line="";}
        line+=char;
      }
    }
    lines.push(line);
  }
  return lines;
}
export async function makePoster(campaign:Campaign, photo:Photo):Promise<Blob> {
  const copy=campaignCopy(campaign);
  if (photo.id!==campaign.chosenPhotoId) throw new Error("Select a photo first.");
  const canvas=document.createElement("canvas");canvas.width=1080;canvas.height=1350;
  const ctx=canvas.getContext("2d");if(!ctx)throw new Error("Poster export unavailable.");
  ctx.fillStyle="#f8f4e9";ctx.fillRect(0,0,1080,1350);
  // Fit the accepted text before drawing. Long names and facts get more space,
  // not clipping or silently truncated content.
  let titleSize=52;
  ctx.font="bold "+titleSize+"px sans-serif";
  let title=wrapText(copy.title,984,s=>ctx.measureText(s).width);
  while(title.length>2&&titleSize>30){
    titleSize-=2;ctx.font="bold "+titleSize+"px sans-serif";
    title=wrapText(copy.title,984,s=>ctx.measureText(s).width);
  }
  const titleStep=titleSize+5;
  let photoHeight=610, size=32, lines:string[]=[], top=0, titleY=0;
  // Reduce image height only when necessary; preserve full photo and facts.
  function fit(body:string):boolean{
    for(photoHeight=610;photoHeight>=370;photoHeight-=40){
      titleY=48+photoHeight+69;
      top=titleY+(title.length-1)*titleStep+62;
      for(size=32;size>=20;size-=2){
        ctx!.font=size+"px sans-serif";
        lines=wrapText(body,984,s=>ctx!.measureText(s).width);
        if(top+(lines.length-1)*(size+8)<=1125)return true;
      }
    }
    return false;
  }
  if(!fit(copy.body)&&!fit(copy.body.replace(/\s+/g," ")))
    throw new Error("Shorten the facts to fit the poster while keeping the text readable.");
  const image=await createImageBitmap(photo.blob);
  try {
    ctx.fillStyle="#dbe8df";ctx.fillRect(48,48,984,photoHeight);
    const ratio=Math.min(984/image.width,photoHeight/image.height),w=image.width*ratio,h=image.height*ratio;
    ctx.drawImage(image,48+(984-w)/2,48+(photoHeight-h)/2,w,h);
  } finally {image.close();}
  ctx.fillStyle="#17483d";ctx.font="bold "+titleSize+"px sans-serif";
  title.forEach((l,i)=>ctx.fillText(l,48,titleY+i*titleStep));
  ctx.font=size+"px sans-serif";
  lines.forEach((l,i)=>ctx.fillText(l,48,top+i*(size+8)));
  ctx.fillStyle="#17483d";ctx.fillRect(48,1160,984,142);
  ctx.fillStyle="#fff";ctx.font="bold 37px sans-serif";ctx.fillText(copy.goal,72,1219);
  ctx.font="26px sans-serif";ctx.fillText("Demo campaign • no real payments",72,1269);
  return new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error("Poster export failed.")),"image/png"));
}
