/** RGB separable Keys bicubic (a = -0.5), antialiasing on shrink, 8-bit intermediate rounding.
 * Candidate parity implementation for the exported timm/Pillow preprocessing.
 * JPEG decoding and actual model-score parity remain separate validation gates.
 */
const clipByte=(v:number)=>Math.max(0,Math.min(255,Math.floor(v+.5)));
const cubic=(x:number)=>{
  x=Math.abs(x);
  if(x<1)return ((1.5*x-2.5)*x)*x+1;
  if(x<2)return ((-.5*x+2.5)*x-4)*x+2;
  return 0;
};
type Weight={start:number;values:number[]};
function weights(input:number,output:number,offset:number,count:number):Weight[]{
  const scale=input/output,stretch=Math.max(1,scale),support=2*stretch;
  return Array.from({length:count},(_,index)=>{
    const i=offset+index;
    const center=(i+.5)*scale;
    const start=Math.max(0,Math.floor(center-support+.5));
    const end=Math.min(input,Math.floor(center+support+.5));
    const values=Array.from({length:end-start},(_,k)=>cubic((start+k-center+.5)/stretch));
    const total=values.reduce((a,b)=>a+b,0);
    // Pillow's 8-bit resampler quantizes normalized coefficients to 22 fractional bits.
    const precision=2**22;
    return {start,values:values.map(w=>{const q=w/total*precision;return (q<0?Math.ceil(q-.5):Math.floor(q+.5))/precision;})};
  });
}
function roundEven(x:number):number{
  const floor=Math.floor(x);
  return x-floor===.5?(floor%2===0?floor:floor+1):Math.round(x);
}
export function bicubicCenterCrop(
  rgb:Uint8Array,width:number,height:number,shortEdge:number,cropWidth:number,cropHeight:number,
):Uint8Array{
  if(![width,height,shortEdge,cropWidth,cropHeight].every(n=>Number.isSafeInteger(n)&&n>0)||
     width>1600||height>1600||shortEdge>512||cropWidth>shortEdge||cropHeight>shortEdge||
     rgb.length!==width*height*3) throw new Error("Invalid RGB resize geometry.");
  const targetWidth=width<=height?shortEdge:Math.floor(width*shortEdge/height);
  const targetHeight=height<=width?shortEdge:Math.floor(height*shortEdge/width);
  // Compute only center crop coordinates; avoid allocating extreme aspect-ratio intermediates.
  const left=roundEven((targetWidth-cropWidth)/2),top=roundEven((targetHeight-cropHeight)/2);
  const wx=weights(width,targetWidth,left,cropWidth);
  const wy=weights(height,targetHeight,top,cropHeight);
  const tmp=new Uint8Array(height*cropWidth*3);
  for(let y=0;y<height;y++)for(let x=0;x<cropWidth;x++)for(let c=0;c<3;c++){
    const {start,values}=wx[x];
    let sum=0;
    for(let k=0;k<values.length;k++)sum+=rgb[(y*width+start+k)*3+c]*values[k];
    tmp[(y*cropWidth+x)*3+c]=clipByte(sum);
  }
  const result=new Uint8Array(cropWidth*cropHeight*3);
  for(let y=0;y<cropHeight;y++)for(let x=0;x<cropWidth;x++)for(let c=0;c<3;c++){
    const {start,values}=wy[y];
    let sum=0;
    for(let k=0;k<values.length;k++)sum+=tmp[((start+k)*cropWidth+x)*3+c]*values[k];
    result[(y*cropWidth+x)*3+c]=clipByte(sum);
  }
  return result;
}
