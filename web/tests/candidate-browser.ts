import {PhotoScorer} from "../src/inference/client.ts";
import {lockedCandidate} from "../src/inference/candidate.ts";
const model = document.querySelector<HTMLInputElement>("#model")!;
const photos = document.querySelector<HTMLInputElement>("#photos")!;
const tensors = document.querySelector<HTMLInputElement>("#tensors")!;
const button = document.querySelector<HTMLButtonElement>("#run")!;
const result = document.querySelector<HTMLPreElement>("#result")!;
button.addEventListener("click", async () => {
  button.disabled = true;
  result.textContent = "Running";
  const scorer = new PhotoScorer(90_000);
  try {
    const weight = model.files?.[0];
    if (!weight || weight.size !== lockedCandidate.byteLength) throw new Error("Choose the exact locked candidate.");
    const images = Array.from(photos.files ?? []).sort((a,b)=>a.name.localeCompare(b.name));
    const raw = Array.from(tensors.files ?? []).sort((a,b)=>a.name.localeCompare(b.name));
    if(images.length!==32 || raw.length!==32) throw new Error("Exactly 32 generated JPEG/tensor pairs required.");
    const {loadMs} = await scorer.initialize(lockedCandidate, await weight.arrayBuffer(), "candidate-validation");
    const samples = [];
    for (let i=0; i<images.length; i++) {
      const id = images[i].name.replace(/\.jpg$/, "");
      if (raw[i].name !== id+".f32") throw new Error("Fixture names do not match.");
      const tensor = await scorer.testTensor(new Float32Array(await raw[i].arrayBuffer()));
      const image = await scorer.score(images[i]);
      if(tensor.mode!=="candidate-validation" || image.mode!=="candidate-validation") throw new Error("Wrong inference mode.");
      samples.push({id, tensorScore:tensor.value, imageScore:image.value,
        tensorMs:tensor.inferenceMs, imageMs:image.inferenceMs, preprocessMs:image.preprocessMs});
    }
    result.textContent = JSON.stringify({status:"MEASURED",loadMs,samples});
  } catch(e) {
    result.textContent=JSON.stringify({status:"FAIL",message:String(e)});
  } finally {
    scorer.close();button.disabled=false;
  }
});
