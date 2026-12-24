import { createServer } from "node:http";
import type { IncomingMessage, Server, ServerResponse } from "node:http";
import type { Duplex } from "node:stream";
import { WebSocketServer } from "ws";
import type { WebSocket } from "ws";
import { clientIp } from "./clientIp";
import type { ServerConfig } from "./env";
import {
    CLOSE_GRACE_MS,
    CREATE_WINDOW_MS,
    HEARTBEAT_MS,
    MAX_CONNECTIONS,
    MAX_CONNECTIONS_PER_IP,
    MAX_PAYLOAD_BYTES,
} from "./limits";
import { SlidingWindowLimiter } from "./rateLimit";
import { HallRegistry } from "./registry";
import { SocketSession } from "./socketSession";

export interface GameServerOptions {
    config: ServerConfig;
    registry?: HallRegistry;
    log?: (line: string) => void;
    // Overridable so tests need not wait for the real values.
    heartbeatMs?: number;
    helloTimeoutMs?: number;
    closeGraceMs?: number;
    maxConnections?: number;
    maxConnectionsPerIp?: number;
}

export interface GameServer {
    registry: HallRegistry;
    /** Starts listening (port 0 picks a free one) and returns the port. */
    listen(port?: number): Promise<number>;
    /** Stops accepting connections, closes every socket and every hall, and waits for it. */
    close(): Promise<void>;
    connectionCount(): number;
}

const WS_PATH = "/ws";
const HEALTH_PATH = "/health";

/**
 * The real server: HTTP for a health check and a WebSocket for the game. It checks who may connect (the
 * website's origin, how many connections), keeps dead sockets from piling up (a heartbeat), and hands each
 * live socket to a `SocketSession`. All the game rules are in the layers below it.
 */
export function createGameServer(options: GameServerOptions): GameServer {
    const { config } = options;
    const log = options.log ?? (() => {});
    const registry = options.registry ?? new HallRegistry();
    const createLimiter = new SlidingWindowLimiter(config.createsPerWindow, CREATE_WINDOW_MS);
    const maxConnections = options.maxConnections ?? MAX_CONNECTIONS;
    const maxPerIp = options.maxConnectionsPerIp ?? MAX_CONNECTIONS_PER_IP;
    const closeGraceMs = options.closeGraceMs ?? CLOSE_GRACE_MS;

    const connectionsByIp = new Map<string, number>();
    let connectionTotal = 0;
    let proxyLogsLeft = config.logProxyHeaders ? 5 : 0;

    const originAllowed = (origin: string | undefined): boolean =>
        origin === undefined || config.allowedOrigins.includes(origin);

    // ---------- HTTP ----------

    const http: Server = createServer((req: IncomingMessage, res: ServerResponse) => {
        const path = new URL(req.url ?? "/", "http://localhost").pathname;
        const origin = req.headers.origin;
        if (path !== HEALTH_PATH) {
            res.writeHead(404, { "Content-Type": "text/plain" }).end("not found");
            return;
        }
        const headers: Record<string, string> = { "Content-Type": "text/plain", "Cache-Control": "no-store" };
        if (origin !== undefined && config.allowedOrigins.includes(origin)) {
            // So the landing page can read the answer when it wakes the server up.
            headers["Access-Control-Allow-Origin"] = origin;
            headers["Vary"] = "Origin";
        }
        if (req.method === "OPTIONS") {
            res.writeHead(204, { ...headers, "Access-Control-Allow-Methods": "GET" }).end();
        } else if (req.method === "GET" || req.method === "HEAD") {
            res.writeHead(200, headers).end(req.method === "HEAD" ? undefined : "ok");
        } else {
            res.writeHead(405, headers).end();
        }
    });

    // ---------- WebSocket ----------

    const wss = new WebSocketServer({ noServer: true, maxPayload: MAX_PAYLOAD_BYTES });
    const alive = new Map<WebSocket, boolean>();

    const refuse = (socket: Duplex, status: string): void => {
        socket.write(`HTTP/1.1 ${status}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
        socket.destroy();
    };

    http.on("upgrade", (req: IncomingMessage, socket: Duplex, head: Buffer) => {
        const path = new URL(req.url ?? "/", "http://localhost").pathname;
        if (path !== WS_PATH) return refuse(socket, "404 Not Found");
        if (!originAllowed(req.headers.origin)) return refuse(socket, "403 Forbidden");

        const ip = clientIp(req.headers, req.socket.remoteAddress, config.trustedProxyHops);
        if (proxyLogsLeft > 0) {
            proxyLogsLeft--;
            log(`proxy check: remote=${req.socket.remoteAddress} x-forwarded-for=${String(req.headers["x-forwarded-for"])} used=${ip}`);
        }
        if (connectionTotal >= maxConnections || (connectionsByIp.get(ip) ?? 0) >= maxPerIp) {
            return refuse(socket, "503 Service Unavailable");
        }

        wss.handleUpgrade(req, socket, head, (ws) => accept(ws, ip));
    });

    function accept(ws: WebSocket, ip: string): void {
        connectionTotal++;
        connectionsByIp.set(ip, (connectionsByIp.get(ip) ?? 0) + 1);
        alive.set(ws, true);
        let graceTimer: ReturnType<typeof setTimeout> | null = null;

        const session = new SocketSession(
            {
                send: (text) => {
                    if (ws.readyState === ws.OPEN) ws.send(text);
                },
                close: () => {
                    if (ws.readyState === ws.CLOSED) return;
                    ws.close(1000);
                    // If the other end never finishes the handshake, cut it: the hall must learn the player is gone.
                    graceTimer ??= setTimeout(() => ws.terminate(), closeGraceMs);
                    graceTimer.unref();
                },
            },
            registry,
            { ip, createLimiter, helloTimeoutMs: options.helloTimeoutMs },
        );

        ws.on("message", (data, isBinary) => {
            if (isBinary) return session.close(); // the game speaks text only
            session.onText(data.toString());
        });
        ws.on("pong", () => alive.set(ws, true));
        ws.on("error", () => ws.terminate());
        ws.on("close", () => {
            if (graceTimer) clearTimeout(graceTimer);
            alive.delete(ws);
            connectionTotal--;
            const left = (connectionsByIp.get(ip) ?? 1) - 1;
            if (left <= 0) connectionsByIp.delete(ip);
            else connectionsByIp.set(ip, left);
            session.onClose();
        });
    }

    // A socket that has not answered the last ping is dead (a phone that left the network): cut it, so its
    // hall sees the player as offline and the stall rule takes over.
    const heartbeat = setInterval(() => {
        for (const ws of wss.clients) {
            if (alive.get(ws) === false) {
                ws.terminate();
                continue;
            }
            alive.set(ws, false);
            ws.ping();
        }
    }, options.heartbeatMs ?? HEARTBEAT_MS);
    heartbeat.unref();

    // ---------- Lifecycle ----------

    return {
        registry,
        connectionCount: () => connectionTotal,
        listen(port = config.port) {
            return new Promise((resolve, reject) => {
                http.once("error", reject);
                http.listen(port, () => {
                    http.off("error", reject);
                    const address = http.address();
                    resolve(typeof address === "object" && address ? address.port : port);
                });
            });
        },
        close() {
            clearInterval(heartbeat);
            for (const ws of wss.clients) ws.close(1001); // going away
            const cut = setTimeout(() => {
                for (const ws of wss.clients) ws.terminate();
            }, closeGraceMs);
            cut.unref();
            return new Promise((resolve) => {
                wss.close(() => {
                    http.close(() => {
                        clearTimeout(cut);
                        registry.dispose();
                        resolve();
                    });
                    http.closeAllConnections();
                });
            });
        },
    };
}
