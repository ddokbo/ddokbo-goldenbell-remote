import { defineConfig, exports } from "cf/config"
import * as entrypoint from "./worker.js" with { type: "cf-worker" }
export default defineConfig({
  worker: {
    name: "ddokbo-goldenbell-remote",
    compatibilityDate: "2026-12-01",
    entrypoint,
    assets: { runWorkerFirst: ["/control"] },
    exports: { Room: exports.durableObject({storage: "sqlite"}) }
  }
})
