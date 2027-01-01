import type {ModelManifest} from "./contract.ts";
/** E08B version 388345270. Valid for private validation only until browser score parity passes. */
export const lockedCandidate:ModelManifest={
  schemaVersion:1,provenance:"approved-trained",modelVersion:"e08b-efficientnet-b0-ridge-388345270",
  sha256:"8e363b8435825592761d7418dbc5e82bd903310193c8a13d7760fd820a4e53f9",byteLength:16018439,
  approvalReference:"https://www.kaggle.com/competitions/petfinder-ai-fur-good/discussion/772183#3575628",
  inputName:"image",outputName:"score",width:224,height:224,resizeShortEdge:256,
  mean:[.485,.456,.406],std:[.229,.224,.225],range:[1,100],
  preprocessing:"rgb-bicubic-antialias-center-crop-v1",
  // No parityReference until actual exported model prediction parity is measured.
};


/** Private campaign integration after the 32-fixture native/browser parity run.
 * This does not authorize public release or establish real-world donation impact.
 */
export const privateValidatedCandidate:ModelManifest={
  ...lockedCandidate,
  parityReference:"reports/E08B_BROWSER_PARITY.md",
};
