import { loadConfig } from "./env";
import { createGameServer } from "./gameServer";

const log = (line: string): void => console.log(`[memorydots] ${line}`);

const config = loadConfig(process.env);
if (config.usingDefaultOrigins) {
    log(`ALLOWED_ORIGINS is not set: only ${config.allowedOrigins[0]} may connect`);
}

const server = createGameServer({ config, log });

server.listen().then((port) => {
    log(`listening on port ${port}, trusting ${config.trustedProxyHops} proxy hop(s)`);
});

// The host stops a service with SIGTERM when it redeploys: close the sockets cleanly, then leave.
let stopping = false;
function stop(signal: string): void {
    if (stopping) return;
    stopping = true;
    log(`${signal} received, shutting down`);
    const force = setTimeout(() => process.exit(1), 10_000);
    force.unref();
    const started = Date.now();
    server.close().then(() => {
        log(`closed in ${Date.now() - started} ms`);
        process.exit(0);
    });
}
process.on("SIGTERM", () => stop("SIGTERM"));
process.on("SIGINT", () => stop("SIGINT"));
