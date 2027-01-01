export type Photo = { id: string; blob: Blob; width: number; height: number; name: string };
export const MAX_FILE_BYTES = 8 * 1024 * 1024;
export const MAX_PIXELS = 16_000_000;
const MAX_EDGE = 1600;

export function imageDimensions(bytes: Uint8Array, mime: string): { width: number; height: number } {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let width = 0, height = 0;
  if (mime === "image/png" && bytes.length >= 24 &&
      [137,80,78,71,13,10,26,10].every((n,i)=>bytes[i]===n) &&
      v.getUint32(8) === 13 && v.getUint32(12) === 0x49484452) {
    width = v.getUint32(16); height = v.getUint32(20);
  } else if (mime === "image/jpeg" && bytes[0] === 255 && bytes[1] === 216) {
    let p = 2;
    while (p < bytes.length) {
      if (bytes[p++] !== 255) break;
      while (bytes[p] === 255) p++;
      const marker = bytes[p++];
      if (marker === 0xda || marker === 0xd9 || p + 2 > bytes.length) break;
      const len = v.getUint16(p);
      if (len < 2 || p + len > bytes.length) break;
      if ([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf].includes(marker) && len >= 8) {
        height = v.getUint16(p+3); width = v.getUint16(p+5); break;
      }
      p += len;
    }
  }
  if (!width || !height || width * height > MAX_PIXELS) throw new Error("Invalid or oversized image (maximum 16 megapixels).");
  return {width,height};
}
export async function normalizePhoto(file: File): Promise<Photo> {
  if (!["image/jpeg","image/png"].includes(file.type)) throw new Error("Choose a JPEG or PNG image.");
  if (!file.size || file.size > MAX_FILE_BYTES) throw new Error("Each image must be under 8 MiB.");
  imageDimensions(new Uint8Array(await file.arrayBuffer()), file.type);
  const image = await createImageBitmap(file, {imageOrientation:"from-image"});
  try {
    if (!image.width || !image.height || image.width * image.height > MAX_PIXELS) throw new Error("Image exceeds the pixel limit.");
    const scale = Math.min(1, MAX_EDGE / Math.max(image.width, image.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1,Math.round(image.width * scale)); canvas.height = Math.max(1,Math.round(image.height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Image processing is unavailable.");
    ctx.fillStyle="#fff"; ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.drawImage(image,0,0,canvas.width,canvas.height);
    const blob = await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error("Image conversion failed.")),"image/jpeg",0.88));
    return {id:crypto.randomUUID(),blob,width:canvas.width,height:canvas.height,name:file.name.slice(0,100)};
  } finally {image.close();}
}
