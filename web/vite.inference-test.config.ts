import {defineConfig} from "vite";
export default defineConfig({
  base:"./",
  build:{outDir:"inference-test-dist",rollupOptions:{input:["tests/inference.html","tests/candidate.html"]}},
});
