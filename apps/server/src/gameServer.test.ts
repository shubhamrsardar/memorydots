import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { createGameServer } from "./gameServer";
import type { GameServer, GameServerOptions } from "./gameServer";
import { loadConfig } from "./env";
import { HallRegistry } from "./registry";
import { TestClient } from "./testClient";
import { CREATOR_ID, JOINER_ID } from "./testSupport";

const ORIGIN = "http://localhost:3000";
let server: GameServer;
let port: number;
const opened: TestClient[] = [];

async function start(over: Partial<GameServerOptions> = {}, env: Record<string, string> = {}): Promise<void> {
    server = createGameServer({ config: loadConfig(env), ...over });
    port = await server.listen(0);
}
const url = (path = "/ws") => `ws://127.0.0.1:${port}${path}`;
async function connect(id: string | null, headers: Record<string, string> = {}): Promise<TestClient> {
    const client = await TestClient.open(url(), { headers });
    opened.push(client);
    if (id) client.send({ t: "hello", id });
    return client;
}
const isState = (m: { t: string }) => m.t === "state";

/** Waits (briefly) for something the server does a moment after the client sees it. */
async function until(condition: () => boolean, timeoutMs = 1_000): Promise<void> {
    const started = Date.now();
    while (!condition()) {
        if (Date.now() - started > timeoutMs) throw new Error("condition not reached");
        await new Promise((r) => setTimeout(r, 5));
    }
}

beforeEach(async () => {
    await start();
});
afterEach(async () => {
    for (const client of opened.splice(0)) client.drop();
    await server.close();
});

describe("the health check", () => {
    test("answers ok, and lets the allowed website read the answer", async () => {
        const res = await fetch(`http://127.0.0.1:${port}/health`, { headers: { Origin: ORIGIN } });
        expect(res.status).toBe(200);
        expect(await res.text()).toBe("ok");
        expect(res.headers.get("access-control-allow-origin")).toBe(ORIGIN);
        expect(res.headers.get("cache-control")).toBe("no-store");
    });

    test("does not give another website that permission", async () => {
        const res = await fetch(`http://127.0.0.1:${port}/health`, { headers: { Origin: "https://evil.example" } });
        expect(res.status).toBe(200);
        expect(res.headers.get("access-control-allow-origin")).toBeNull();
    });

    test("answers a preflight, and knows no other page", async () => {
        const pre = await fetch(`http://127.0.0.1:${port}/health`, { method: "OPTIONS", headers: { Origin: ORIGIN } });
        expect(pre.status).toBe(204);
        expect((await fetch(`http://127.0.0.1:${port}/anything`)).status).toBe(404);
        expect((await fetch(`http://127.0.0.1:${port}/health`, { method: "POST" })).status).toBe(405);
    });
});

describe("who may connect", () => {
    test("a page of the allowed website, and a client with no origin (a script), may", async () => {
        await connect(null, { Origin: ORIGIN });
        await connect(null);
        expect(server.connectionCount()).toBe(2);
    });

    test("a page of any other website is refused", async () => {
        await expect(TestClient.open(url(), { headers: { Origin: "https://evil.example" } })).rejects.toThrow("403");
        expect(server.connectionCount()).toBe(0);
    });

    test("only the game path takes a WebSocket", async () => {
        await expect(TestClient.open(url("/other"))).rejects.toThrow("404");
    });
});

describe("playing over real sockets", () => {
    test("create, join and a tap, with the browser IDs never sent back", async () => {
        const a = await connect(CREATOR_ID);
        a.send({ t: "create" });
        const welcome = await a.waitFor((m) => m.t === "welcome");
        const b = await connect(JOINER_ID);
        b.send({ t: "join", hall: welcome.hall });
        await b.waitFor(isState);
        a.send({ t: "tap", dot: 6 });
        const state = await b.waitFor((m) => isState(m) && (m.snapshot as { lastTap: unknown }).lastTap !== null);
        expect((state.snapshot as { lastTap: unknown }).lastTap).toEqual({ player: 0, dot: 6 });
        const everything = JSON.stringify([a.messages, b.messages]);
        expect(everything.includes(CREATOR_ID)).toBe(false);
        expect(everything.includes(JOINER_ID)).toBe(false);
    });

    test("a closed tab shows the player as offline to the opponent, who can carry on", async () => {
        const a = await connect(CREATOR_ID);
        a.send({ t: "create" });
        const welcome = await a.waitFor((m) => m.t === "welcome");
        const b = await connect(JOINER_ID);
        b.send({ t: "join", hall: welcome.hall });
        await b.waitFor(isState);
        b.drop();
        const state = await a.waitFor(
            (m) => isState(m) && (m.snapshot as { remote: { online: boolean[] } }).remote.online[1] === false,
        );
        expect(state).toBeTruthy();
    });

    test("a player coming back on a new connection takes the same seat", async () => {
        const a = await connect(CREATOR_ID);
        a.send({ t: "create" });
        const welcome = await a.waitFor((m) => m.t === "welcome");
        const b = await connect(JOINER_ID);
        b.send({ t: "join", hall: welcome.hall });
        await b.waitFor(isState);
        b.drop();
        const b2 = await connect(JOINER_ID);
        b2.send({ t: "join", hall: welcome.hall });
        const back = await b2.waitFor((m) => m.t === "welcome");
        expect(back.seat).toBe(1);
        await b2.waitFor(isState);
    });

    test("a creator asking twice on two connections (Strict Mode) still has one hall", async () => {
        const first = await connect(CREATOR_ID);
        first.send({ t: "create" });
        const welcome = await first.waitFor((m) => m.t === "welcome");
        const second = await connect(CREATOR_ID);
        second.send({ t: "create" });
        const again = await second.waitFor((m) => m.t === "welcome");
        expect(again.hall).toBe(welcome.hall);
        await first.waitFor((m) => m.t === "closed" && m.reason === "replaced");
        expect(server.registry.size).toBe(1);
    });

    test("Leave ends the leaver's connection from the server's side", async () => {
        const a = await connect(CREATOR_ID);
        a.send({ t: "create" });
        const welcome = await a.waitFor((m) => m.t === "welcome");
        const b = await connect(JOINER_ID);
        b.send({ t: "join", hall: welcome.hall });
        await b.waitFor(isState);
        b.send({ t: "leave" });
        expect(await b.closed()).toBe(1000);
    });
});

describe("keeping the server safe", () => {
    test("a connection that never says who it is is dropped", async () => {
        await server.close();
        await start({ helloTimeoutMs: 100 });
        const silent = await connect(null);
        expect(await silent.closed()).toBeGreaterThan(0);
    });

    test("a binary message ends the connection", async () => {
        const client = await connect(CREATOR_ID);
        client.sendRaw(Buffer.from([1, 2, 3]), true);
        await client.closed();
    });

    test("a message over 1 KB ends the connection with a 'too big' close", async () => {
        const client = await connect(CREATOR_ID);
        client.sendRaw("x".repeat(2_000));
        expect(await client.closed()).toBe(1009);
    });

    test("a flood ends the connection", async () => {
        const client = await connect(CREATOR_ID);
        for (let i = 0; i < 60; i++) client.send({ t: "ping", at: i });
        await client.closed();
    });

    test("a socket that stops answering pings is cut off", async () => {
        await server.close();
        await start({ heartbeatMs: 40 });
        const dead = await TestClient.open(url(), { autoPong: false });
        opened.push(dead);
        dead.send({ t: "hello", id: CREATOR_ID });
        await dead.closed(2_000);
        await until(() => server.connectionCount() === 0);
    });

    test("a socket that does answer pings stays", async () => {
        await server.close();
        await start({ heartbeatMs: 40 });
        const live = await connect(CREATOR_ID);
        await new Promise((r) => setTimeout(r, 250));
        expect(live.closeCode).toBeNull();
        expect(server.connectionCount()).toBe(1);
    });

    test("limits the connections from one address, and frees the place when one closes", async () => {
        await server.close();
        await start({ maxConnectionsPerIp: 2 });
        const one = await connect(null);
        await connect(null);
        await expect(TestClient.open(url())).rejects.toThrow("503");
        one.drop();
        await until(() => server.connectionCount() === 1);
        await connect(null); // the place is free again
        expect(server.connectionCount()).toBe(2);
    });

    test("limits the connections in all", async () => {
        await server.close();
        await start({ maxConnections: 2, maxConnectionsPerIp: 10 });
        await connect(null);
        await connect(null);
        await expect(TestClient.open(url())).rejects.toThrow("503");
    });

    test("counts addresses by what the trusted proxy wrote, not by what the client wrote", async () => {
        await server.close();
        await start({ maxConnectionsPerIp: 1 }, { TRUSTED_PROXY_HOPS: "1" });
        await connect(null, { "X-Forwarded-For": "6.6.6.6, 203.0.113.1" });
        // Same real address, however the client dresses it up: refused.
        await expect(TestClient.open(url(), { headers: { "X-Forwarded-For": "7.7.7.7, 203.0.113.1" } })).rejects.toThrow("503");
        // A different real address is fine.
        await connect(null, { "X-Forwarded-For": "203.0.113.2" });
        expect(server.connectionCount()).toBe(2);
    });

    test("one address may open only so many halls: past the limit the player is told the servers are busy", async () => {
        await server.close();
        await start(
            { registry: new HallRegistry({ maxHalls: 100, maxWaitingHalls: 100 }) },
            { CREATES_PER_WINDOW: "2" },
        );
        const answers: string[] = [];
        for (let n = 1; n <= 3; n++) {
            const client = await connect(`player-${String(n).padStart(2, "0")}-0123456789abcdef`);
            client.send({ t: "create" });
            const answer = await client.waitFor((m) => m.t === "welcome" || m.t === "error");
            answers.push(answer.t === "error" ? String(answer.code) : "welcome");
        }
        expect(answers).toEqual(["welcome", "welcome", "busy"]);
    });
});

describe("shutting down", () => {
    test("closes every socket and every hall, and finishes", async () => {
        const a = await connect(CREATOR_ID);
        a.send({ t: "create" });
        await a.waitFor((m) => m.t === "welcome");
        await server.close();
        expect(await a.closed()).toBe(1001);
        expect(server.registry.size).toBe(0);
        await start(); // so afterEach has a server to close
    });
});
