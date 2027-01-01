// Original 2x2 tensor mean × 100 graph, no learned parameters or competition material.
import type {ModelManifest} from '../src/inference/contract.ts';
export const fixtureManifest:ModelManifest={
  "schemaVersion": 1,
  "provenance": "synthetic-test",
  "modelVersion": "synthetic-mean-v1",
  "sha256": "1d38c05606d23c4257779a0a4113cc6647df654ac4e65c0c116969ed529c5f5d",
  "byteLength": 195,
  "inputName": "pixels",
  "outputName": "score",
  "width": 2,
  "height": 2,
  "resizeShortEdge": 2,
  "mean": [
    0,
    0,
    0
  ],
  "std": [
    1,
    1,
    1
  ],
  "range": [
    0,
    100
  ],
  "preprocessing": "rgb-bilinear-center-crop-v1"
};
const base64="CAg6uAEKPQoGcGl4ZWxzEgNhdmciClJlZHVjZU1lYW4qEQoEYXhlc0AAQAFAAkADoAEHKg8KCGtlZXBkaW1zGACgAQIKGQoDYXZnCgZmYWN0b3ISBXNjb3JlIgNNdWwSF29yaWdpbmFsLXN5bnRoZXRpYy1tZWFuKhAQASIEAADIQkIGZmFjdG9yWiAKBnBpeGVscxIWChQIARIQCgIIAQoCCAMKAggCCgIIAmIPCgVzY29yZRIGCgQIARIAQgQKABAN";
export function fixtureBytes():ArrayBuffer{return Uint8Array.from(atob(base64),c=>c.charCodeAt(0)).buffer;}
