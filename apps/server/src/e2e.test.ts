import { afterEach, beforeEach, describe, expect, test } from "vitest";
import WebSocket from "ws";
import { HANDOFF_MS, RemoteClient } from "@memorydots/session";
import type { RemoteIntent, RemoteStatus, Snapshot } from "@memorydots/session";
import { loadConfig } from "./env";
import { createGameServer } from "./gameServer";
import type { GameServer } from "./gameServer";
import { HallRegistry } from "./registry";

// The real server and real clients over real sockets, on this machine: the whole of Remote without a screen.

const id = (n: number) => `e2e-player-${String(n).padStart(2, "0")}-0123456789abcdef`;
const [A, B, C, D] = [id(1), id(2), id(3), id(4)];

let server: GameServer;
let port: number;
let clients: RemoteClient[];
let sockets: Map<string, WebSocket>; // each player's current socket, so a test can cut it

const url = () => `ws://127.0.0.1:${port}/ws`;

async function startServer(registry?: HallRegistry, listenPort = 0): Promise<void> {
    server = createGameServer({ config: loadConfig({}), registry });
    port = await server.listen(listenPort);
}

function player(playerId: string, intent: RemoteIntent, clockSkewMs = 0): RemoteClient {
    const client = new RemoteClient({
        url: url(),
        playerId,
        intent,
        now: () => Date.now() + clockSkewMs,
        createSocket: (u) => {
            const ws = new WebSocket(u);
            sockets.set(playerId, ws);
            return ws;
        },
    });
    clients.push(client);
    return client;
}
const create = (playerId: string, skew = 0) => player(playerId, { kind: "create" }, skew);
const join = (playerId: string, hall: string, skew = 0) => player(playerId, { kind: "join", hall }, skew);

function waitStatus(client: RemoteClient, test: (s: RemoteStatus) => boolean, ms = 3_000): Promise<RemoteStatus> {
    return new Promise((resolve, reject) => {
        let done = false;
        let stop = () => {};
        const timer = setTimeout(() => {
            stop();
            reject(new Error(`timed out; the status was ${JSON.stringify(client.getStatus())}`));
        }, ms);
        stop = client.onStatus((s) => {
            if (done || !test(s)) return;
            done = true;
            clearTimeout(timer);
            resolve(s);
        });
        if (done) stop();
    });
}
const phase = (name: RemoteStatus["phase"]) => (s: RemoteStatus) => s.phase === name;

function waitState(client: RemoteClient, test: (s: Snapshot) => boolean, ms = 3_000): Promise<Snapshot> {
    return new Promise((resolve, reject) => {
        let done = false;
        let stop = () => {};
        const timer = setTimeout(() => {
            stop();
            reject(new Error("timed out waiting for a game state"));
        }, ms);
        stop = client.onState((s) => {
            if (done || !test(s)) return;
            done = true;
            clearTimeout(timer);
            resolve(s);
        });
        if (done) stop();
    });
}

async function until(condition: () => boolean, ms = 2_000): Promise<void> {
    const started = Date.now();
    while (!condition()) {
        if (Date.now() - started > ms) throw new Error("condition not reached");
        await new Promise((r) => setTimeout(r, 5));
    }
}

/** Two players in a started game; returns them. */
async function startedGame(skewB = 0) {
    const a = create(A);
    await waitStatus(a, phase("waiting"));
    const b = join(B, a.hall!, skewB);
    await Promise.all([waitStatus(a, phase("playing")), waitStatus(b, phase("playing"))]);
    return { a, b };
}

/** A starts, B then taps the wrong dot: round 1 ends with B losing. */
async function endRound(a: RemoteClient, b: RemoteClient): Promise<void> {
    a.send({ type: "tap", player: 0, dot: 4 });
    await waitState(b, (s) => s.state.activePlayer === 1 && s.handoff === null && s.clock !== null); // after the pause
    b.send({ type: "tap", player: 1, dot: 9 }); // the right dot was 4
    await waitState(a, (s) => s.state.result !== null);
}

beforeEach(async () => {
    clients = [];
    sockets = new Map();
    await startServer();
});
afterEach(async () => {
    for (const client of clients) client.close();
    await server.close();
});

describe("meeting through a link", () => {
    test("the creator waits with a link that lasts about 30 s, and the joiner starts the game", async () => {
        const a = create(A);
        const waiting = await waitStatus(a, phase("waiting"));
        const left = (waiting as { waitingUntil: number }).waitingUntil - Date.now();
        expect(left).toBeGreaterThan(25_000);
        expect(left).toBeLessThanOrEqual(30_000);
        expect(a.seat).toBe(0);
        expect(a.hall).toMatch(/^[a-z0-9]{8}$/);

        const b = join(B, a.hall!);
        await Promise.all([waitStatus(a, phase("playing")), waitStatus(b, phase("playing"))]);
        expect(b.seat).toBe(1);
        expect(a.getSnapshot()!.state.activePlayer).toBe(0);
        expect(a.getSnapshot()!.remote).toEqual({ online: [true, true], left: [false, false], score: [0, 0], rematchRequestedBy: null });
    });

    test("a tap reaches the other player, and the times are right even when this device's clock is far off", async () => {
        const skew = 1_000_000; // B's clock is almost 17 minutes ahead
        const { a, b } = await startedGame(skew);
        a.send({ type: "tap", player: 0, dot: 4 });
        const seen = await waitState(b, (s) => s.lastTap !== null);
        expect(seen.lastTap).toEqual({ player: 0, dot: 4 });
        expect(seen.handoff).not.toBeNull();
        const untilHandoffEnds = seen.handoff!.endsAt - (Date.now() + skew); // on B's own clock
        expect(untilHandoffEnds).toBeGreaterThan(0);
        expect(untilHandoffEnds).toBeLessThanOrEqual(HANDOFF_MS);

        // After the pause the turn passes and B's stall clock starts, again on B's own clock.
        const next = await waitState(b, (s) => s.state.activePlayer === 1 && s.clock !== null);
        const untilStall = next.clock!.stallsOutAt - (Date.now() + skew);
        expect(untilStall).toBeGreaterThan(15_000);
        expect(untilStall).toBeLessThanOrEqual(20_000);
    });

    test("a link that does not exist, and a hall that is full, are refused", async () => {
        const lost = join(C, "nothere1");
        expect(await waitStatus(lost, phase("error"))).toEqual({ phase: "error", code: "hall_not_found" });
        const { a } = await startedGame();
        const third = join(C, a.hall!);
        expect(await waitStatus(third, phase("error"))).toEqual({ phase: "error", code: "hall_full" });
    });

    test("a link nobody opens expires", async () => {
        await server.close();
        await startServer(new HallRegistry({ linkMs: 150 }));
        const a = create(A);
        await waitStatus(a, phase("waiting"));
        expect(await waitStatus(a, phase("closed"))).toEqual({ phase: "closed", reason: "expired" });
        expect(server.registry.size).toBe(0);
    });
});

describe("a round, a rematch and the end", () => {
    test("a wrong tap loses, a rematch needs the other's approval, and the other player starts round 2", async () => {
        const { a, b } = await startedGame();
        await endRound(a, b);
        const over = a.getSnapshot()!;
        expect(over.state.result).toMatchObject({ kind: "loss", loser: 1, winner: 0, reason: "wrong_tap" });
        expect(over.remote!.score).toEqual([1, 0]);

        b.rematch();
        const asked = await waitState(a, (s) => s.remote!.rematchRequestedBy === 1);
        expect(asked.roundNumber).toBe(1);
        a.rematch(); // approves
        const [seenByA, seenByB] = await Promise.all([
            waitState(a, (s) => s.roundNumber === 2),
            waitState(b, (s) => s.roundNumber === 2),
        ]);
        expect(seenByA.state.activePlayer).toBe(1);
        expect(seenByB.state.activePlayer).toBe(1);
        expect(seenByB.remote!.score).toEqual([1, 0]);
        expect(seenByB.remote!.rematchRequestedBy).toBeNull();
    });

    test("declining a rematch ends the game for both", async () => {
        const { a, b } = await startedGame();
        await endRound(a, b);
        b.rematch();
        await waitState(a, (s) => s.remote!.rematchRequestedBy === 1);
        a.decline();
        expect(await waitStatus(a, phase("closed"))).toEqual({ phase: "closed", reason: "declined" });
        expect(await waitStatus(b, phase("closed"))).toEqual({ phase: "closed", reason: "declined" });
        await until(() => server.registry.size === 0);
    });

    test("Leave is a loss for the leaver, the other player stays to read it, and the hall ends when both are gone", async () => {
        const { a, b } = await startedGame();
        a.leave();
        expect(a.getStatus()).toEqual({ phase: "closed", reason: "left" });
        const over = await waitState(b, (s) => s.state.result !== null);
        expect(over.state.result).toMatchObject({ kind: "loss", loser: 0, winner: 1, reason: "left" });
        expect(over.remote!.left).toEqual([true, false]);
        expect(over.remote!.score).toEqual([0, 1]);
        expect(server.registry.size).toBe(1);
        b.leave();
        await until(() => server.registry.size === 0);
    });
});

describe("the connection", () => {
    test("a cut connection is re-opened, takes the same seat, and the opponent sees it go and return", async () => {
        const { a, b } = await startedGame();
        sockets.get(B)!.terminate();
        await waitStatus(b, phase("reconnecting"));
        await waitState(a, (s) => s.remote!.online[1] === false);
        await waitStatus(b, phase("playing"));
        await waitState(a, (s) => s.remote!.online[1] === true);
        expect(b.seat).toBe(1);
        expect(b.getSnapshot()!.state.result).toBeNull();
    });

    test("closing a screen without leaving is not a forfeit: a new one for the same player carries on", async () => {
        const { a, b } = await startedGame();
        b.close(); // the screen unmounted
        await waitState(a, (s) => s.remote!.online[1] === false);
        expect(a.getSnapshot()!.state.result).toBeNull();
        const b2 = join(B, a.hall!);
        await waitStatus(b2, phase("playing"));
        expect(b2.seat).toBe(1);
        expect(b2.getSnapshot()!.state.result).toBeNull();
        await waitState(a, (s) => s.remote!.online[1] === true);
    });

    test("a creator whose screen mounts twice, closing the first at once, still has one hall that a friend can join", async () => {
        const first = create(A);
        first.close();
        const second = create(A);
        await waitStatus(second, phase("waiting"));
        expect(server.registry.size).toBe(1);
        const friend = join(B, second.hall!);
        await Promise.all([waitStatus(second, phase("playing")), waitStatus(friend, phase("playing"))]);
    });

    test("two live connections of one creator: the first is told it was replaced, and both name the same hall", async () => {
        const first = create(A);
        await waitStatus(first, phase("waiting"));
        const second = create(A);
        await waitStatus(second, phase("waiting"));
        expect(await waitStatus(first, phase("closed"))).toEqual({ phase: "closed", reason: "replaced" });
        expect(second.hall).toBe(first.hall);
        expect(server.registry.size).toBe(1);
    });

    test("when the server restarts, the clients reconnect and learn the hall is gone", async () => {
        const a = create(A);
        await waitStatus(a, phase("waiting"));
        const before = port;
        await server.close();
        await waitStatus(a, phase("reconnecting")); // the connection dropped; trying again
        await startServer(undefined, before); // a new process on the same address, with no halls
        expect(await waitStatus(a, phase("error"), 5_000)).toEqual({ phase: "error", code: "hall_not_found" });
    });
});

describe("two games at once", () => {
    test("do not see each other", async () => {
        const one = await startedGame();
        const c = create(C);
        await waitStatus(c, phase("waiting"));
        const d = join(D, c.hall!);
        await waitStatus(d, phase("playing"));
        one.a.send({ type: "tap", player: 0, dot: 4 });
        await waitState(one.b, (s) => s.lastTap !== null);
        expect(d.getSnapshot()!.lastTap).toBeNull();
        expect(c.getSnapshot()!.lastTap).toBeNull();
    });
});
