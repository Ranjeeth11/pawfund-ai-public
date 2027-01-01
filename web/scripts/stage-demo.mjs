/** Explicit local packaging only. No network upload, deployment, or publication. */
import {readFile,writeFile,mkdir,stat,copyFile,readdir,unlink} from "node:fs/promises";
import {createHash} from "node:crypto";
import {spawnSync} from "node:child_process";
import {resolve,dirname} from "node:path";
import {fileURLToPath} from "node:url";
import {lockedCandidate} from "../src/inference/candidate.ts";

const root=resolve(dirname(fileURLToPath(import.meta.url)),"..");
const args=process.argv.slice(2);
if(args.length!==2||args[0]!=="--model")throw new Error("Usage: npm run stage:demo -- --model /private/path/e08b_private_model.onnx");
const model=resolve(args[1]);
const data=await readFile(model);
const hash=createHash("sha256").update(data).digest("hex");
if(data.length!==lockedCandidate.byteLength||hash!==lockedCandidate.sha256)throw new Error("Locked model size or SHA256 mismatch.");
const out=resolve(root,"demo-dist");
try{await stat(out);throw new Error("demo-dist already exists; move it aside deliberately before staging again.");}catch(e){if(e.code!=="ENOENT")throw e;}
const run=(script,argv)=>{const r=spawnSync(process.execPath,[resolve(root,script),...argv],{
  cwd:root,env:{...process.env,VITE_DEMO_ASSET_MODEL:"1"},stdio:"inherit"
});if(r.status!==0)throw new Error("Local demo build failed.");};
run("node_modules/typescript/bin/tsc",["--noEmit"]);
run("node_modules/vite/bin/vite.js",["build","--outDir","demo-dist","--sourcemap","hidden"]);
// Audit actual generated JS before removing private build maps from the delivery tree.
const assets=resolve(out,"assets");
const assetNames=await readdir(assets);
const jsFiles=assetNames.filter(n=>n.endsWith(".js"));
if(!jsFiles.length)throw new Error("Missing JavaScript build assets.");
const sources=[];
for(const name of jsFiles){
  const map=JSON.parse(await readFile(resolve(assets,name+".map"),"utf8"));
  if(!Array.isArray(map.sources)||!map.sources.length)throw new Error("Missing build source provenance.");
  sources.push(...map.sources);
}
const ortSource="onnxruntime-web/dist/ort.wasm.bundle.min.mjs";
const ortMap=JSON.parse(await readFile(resolve(root,"node_modules/onnxruntime-web/dist/ort.wasm.bundle.min.mjs.map"),"utf8"));
const guidExcluded=sources.some(s=>s.includes(ortSource))
  && Array.isArray(ortMap.sources) && ortMap.sources.length>0
  && ![...sources,...ortMap.sources].some(s=>/guid-typescript/i.test(s))
  && assetNames.filter(n=>n.endsWith(".mjs")).every(n=>/^ort-wasm-simd-threaded-/.test(n));
for(const name of assetNames.filter(n=>n.endsWith(".map")))await unlink(resolve(assets,name));
await mkdir(resolve(out,"models"));
await writeFile(resolve(out,"models/e08b_private_model.onnx"),data,{flag:"wx"});
await mkdir(resolve(out,"licenses"));
// Preserve the project code license and attribution in the delivered build.
for(const name of ["LICENSE","NOTICE"])
  await copyFile(resolve(root,"..",name),resolve(out,name));
await copyFile(resolve(root,"licenses/APACHE-2.0.txt"),resolve(out,"licenses/APACHE-2.0.txt"));
const lock=JSON.parse(await readFile(resolve(root,"package-lock.json"),"utf8"));
const missing=[];
for(const [path,meta] of Object.entries(lock.packages)){
  if(!path||meta.dev)continue;
  const pkg=path.split("node_modules/").at(-1);
  if(pkg==="onnxruntime-web"||pkg==="onnxruntime-common")continue;
  const dir=resolve(root,path);
  const names=(await readdir(dir)).filter(n=>/^(license|notice|thirdpartynotice)/i.test(n));
  if(!names.length&&pkg==="guid-typescript"&&meta.version==="1.0.9"&&guidExcluded)continue;
  if(!names.length){missing.push(pkg+"@"+meta.version+" ("+(meta.license??"unknown license")+")");continue;}
  for(const name of names){const src=resolve(dir,name);if((await stat(src)).isFile())await copyFile(src,resolve(out,"licenses",pkg.replaceAll("/","-")+"-"+name));}
}
for(const name of ["ONNXRUNTIME-1.22.0-LICENSE.txt","ONNXRUNTIME-1.22.0-ThirdPartyNotices.txt"])
  await copyFile(resolve(root,"licenses",name),resolve(out,"licenses",name));
await writeFile(resolve(out,"licenses","BUNDLE_AUDIT.txt"),
  "Browser JS assets audited: "+jsFiles.length+"; Vite source entries: "+sources.length+"; upstream WASM source entries: "+ortMap.sources.length+"\n"+
  "guid-typescript@1.0.9: "+(guidExcluded?"installed transitive package, not found in distributed WASM-only JavaScript provenance":"exclusion not verified; notice review required")+"\n"+
  "Hidden build source maps removed from staging tree. Final distribution review remains required.\n",{flag:"wx"});
await writeFile(resolve(out,"licenses","REVIEW_PENDING.txt"),
  "Missing packaged notice(s) requiring final review: "+(missing.join(", ")||"none detected")+"\nPrivate staging only. Complete all release license and attribution checks before publication.\n",{flag:"wx"});
await copyFile(resolve(root,"licenses/MODEL_NOTICE.txt"),resolve(out,"licenses/MODEL_NOTICE.txt"));
await writeFile(resolve(out,"STAGING_ONLY.txt"),"Private local demo staging. No publication authorized by this build. Review release gates and notices before upload.\n",{flag:"wx"});
console.log("Staged verified model and build locally in demo-dist; publication remains blocked.");
