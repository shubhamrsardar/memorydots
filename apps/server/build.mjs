// Bundles the server into one file for the host. The engine and the session are TypeScript source that
// Node cannot run directly, so they are bundled in; `ws` stays a normal dependency, installed on the host.
import { build } from "esbuild";

await build({
    entryPoints: ["src/main.ts"],
    outfile: "dist/server.js",
    bundle: true,
    platform: "node",
    format: "esm",
    target: "node20",
    external: ["ws"],
    sourcemap: true,
    logLevel: "info",
});
