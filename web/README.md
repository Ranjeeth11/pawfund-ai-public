# Browser application

Node.js 24+, npm. Install with `npm ci`; use `npm test` for unit checks and `npm run build` for a source-only static build. `npm run preview` serves that build on loopback. In the source-only build, the user chooses the exact approved model file when enabling AI; manual selection remains available if the model is unavailable.

To prepare a separate static demo using a permitted local model file, run `npm run stage:demo -- --model /path/to/model.onnx`. The script verifies the locked byte size/SHA-256, audits bundle notices, and stages assets in `demo-dist/`. This does not publish anything. Serve it locally using a static HTTP server and open the URL. The model is lazily fetched on explicit Compare; image inference and campaign generation occur in the browser. No photo upload or actual payment. See `licenses/MODEL_NOTICE.txt` and the root license and attribution.
