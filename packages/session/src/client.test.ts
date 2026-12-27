import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { createGame } from "@memorydots/engine";
import { GIVE_UP_AFTER_MS, RECONNECT_DELAYS_MS, RemoteClient } from "./client";
import type { RemoteClientOptions, RemoteIntent, RemoteStatus } from "./client";
import { STANDARD_CONFIG } from "./config";
import { FakeSocket } from "./fakeSocket";
import type { Snapshot } from "./types";

const URL = "wss://example.test/ws";
const PLAYER_ID = "player-id-0123456789abcdef";
const START = 5_000; // this device's clock at the start of each test

let sockets: FakeSocket[];
let clients: RemoteClient[];

beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(START);
    sockets = [];
    clients = [];
});
afterEach(() => {
    for (const c of clients) c.close();
    vi.useRealTimers();
});

function make(intent: RemoteIntent = { kind: "create" }, over: Partial<RemoteClientOptions> = {}): RemoteClient {
    const client = new RemoteClient({
        url: URL,
        playerId: PLAYER_ID,
        intent,
        createSocket: (url) => {
            const socket = new FakeSocket(url);
            sockets.push(socket);
            return socket;
        },
        ...over,
    });
    clients.push(client);
    return client;
}
const current = () => sockets[sockets.length - 1];

function snapshot(over: Partial<Snapshot> = {}): Snapshot {
    return {
        config: STANDARD_CONFIG,
        state: createGame(STANDARD_CONFIG, 0),
        outcome: null,
        clock: { countdownStartsAt: 110_000, stallsOutAt: 120_000 },
        lastTap: null,
        handoff: null,
        roundNumber: 1,
        ...over,
    };
}
const welcome = (seat: number, waitingMs: number | null = null, hall = "hall-code") => ({ t: "welcome", hall, seat, waitingMs });
const state = (snap: Snapshot = snapshot(), serverNow = 100_000) => ({ t: "state", serverNow, snapshot: snap });

/** A client that has been seated and has a game running. */
function playing(intent: RemoteIntent = { kind: "create" }): RemoteClient {
    const client = make(intent);
    current().open();
    current().receive(welcome(0));
    current().receive(state());
    return client;
}

describe("entering a hall", () => {
    test("introduces itself first, then asks to create", () => {
        make();
        current().open();
        expect(current().url).toBe(URL);
        expect(current().messages()).toEqual([{ t: "hello", id: PLAYER_ID }, { t: "create" }]);
    });

    test("introduces itself first, then joins the hall a link points to", () => {
        make({ kind: "join", hall: "k7qpx9zz" });
        current().open();
        expect(current().messages()).toEqual([{ t: "hello", id: PLAYER_ID }, { t: "join", hall: "k7qpx9zz" }]);
    });

    test("sends nothing until the connection is open", () => {
        make();
        expect(current().sent).toEqual([]);
    });

    test("is connecting at first, with the time it began", () => {
        const client = make();
        expect(client.getStatus()).toEqual({ phase: "connecting", since: START });
        expect(client.getSnapshot()).toBeNull();
        expect(client.seat).toBeNull();
        expect(client.hall).toBeNull();
    });

    test("a creator is told the seat, the hall code and how long the link lasts", () => {
        const client = make();
        current().open();
        vi.advanceTimersByTime(1_000);
        current().receive(welcome(0, 30_000, "hall-xyz"));
        expect(client.seat).toBe(0);
        expect(client.hall).toBe("hall-xyz");
        expect(client.getStatus()).toEqual({ phase: "waiting", waitingUntil: START + 1_000 + 30_000 });
    });

    test("a joiner goes straight to the game when the first state arrives", () => {
        const client = make({ kind: "join", hall: "hall-code" });
        current().open();
        current().receive(welcome(1));
        expect(client.getStatus().phase).toBe("connecting"); // seated, but nothing to show yet
        current().receive(state());
        expect(client.seat).toBe(1);
        expect(client.getStatus()).toEqual({ phase: "playing" });
    });
});

describe("snapshots", () => {
    test("moves the server's times onto this device's clock", () => {
        const client = make();
        current().open();
        current().receive(welcome(0));
        // The server's clock reads 100_000 when this arrives at 5_000 here.
        current().receive(state(snapshot({ clock: { countdownStartsAt: 110_000, stallsOutAt: 120_000 } }), 100_000));
        expect(client.getSnapshot()!.clock).toEqual({ countdownStartsAt: 15_000, stallsOutAt: 25_000 });
    });

    test("says whether there is a snapshot yet, and still has it after the connection drops", () => {
        const client = make();
        expect(client.hasSnapshot()).toBe(false);
        current().open();
        current().receive(welcome(0));
        current().receive(state());
        expect(client.hasSnapshot()).toBe(true);
        current().serverCloses();
        expect(client.hasSnapshot()).toBe(true);
    });

    test("hands every snapshot to the screen, and the latest at once to a late listener", () => {
        const client = make();
        const seen: number[] = [];
        current().open();
        current().receive(welcome(0));
        current().receive(state(snapshot({ roundNumber: 1 })));
        client.onState((s) => seen.push(s.roundNumber));
        current().receive(state(snapshot({ roundNumber: 2 })));
        expect(seen).toEqual([1, 2]);
    });

    test("a listener that has unsubscribed hears nothing more", () => {
        const client = make();
        const seen: number[] = [];
        const stop = client.onState((s) => seen.push(s.roundNumber));
        current().open();
        current().receive(welcome(0));
        current().receive(state(snapshot({ roundNumber: 1 })));
        stop();
        current().receive(state(snapshot({ roundNumber: 2 })));
        expect(seen).toEqual([1]);
    });

    test("keeps the remote info the server sent", () => {
        const remote = { online: [true, false], left: [false, false], score: [1, 0], rematchRequestedBy: 1 };
        const client = make();
        current().open();
        current().receive(welcome(0));
        current().receive(state(snapshot({ remote })));
        expect(client.getSnapshot()!.remote).toEqual(remote);
    });

    test("ignores messages it cannot read", () => {
        const client = make();
        current().open();
        current().receive("not json");
        current().receive(new ArrayBuffer(8));
        current().receive({ t: "mystery" });
        current().receive({ t: "state", snapshot: snapshot() }); // no server clock
        expect(client.getSnapshot()).toBeNull();
        expect(client.getStatus().phase).toBe("connecting");
    });
});

describe("what the player does", () => {
    test("a tap sends only the dot: who is tapping is the server's business", () => {
        const client = playing();
        client.send({ type: "tap", player: 1, dot: 6 });
        expect(current().messages().slice(-1)).toEqual([{ t: "tap", dot: 6 }]);
    });

    test("a timeout is never sent: only the server keeps the clock", () => {
        const client = playing();
        const before = current().sent.length;
        client.send({ type: "timeout", player: 0 });
        expect(current().sent.length).toBe(before);
    });

    test("rematch and decline are sent", () => {
        const client = playing();
        client.rematch();
        client.decline();
        expect(current().messages().slice(-2)).toEqual([{ t: "rematch" }, { t: "decline" }]);
    });

    test("nothing is sent before the server has given a seat", () => {
        const client = make();
        current().open();
        const before = current().sent.length;
        client.send({ type: "tap", player: 0, dot: 1 });
        client.rematch();
        expect(current().sent.length).toBe(before);
    });
});

describe("leaving and closing", () => {
    test("Leave tells the server, ends the game for this screen and does not reconnect", () => {
        const client = playing();
        client.leave();
        expect(current().messages().slice(-1)).toEqual([{ t: "leave" }]);
        expect(client.getStatus()).toEqual({ phase: "closed", reason: "left" });
        expect(current().closeCalls).toBe(1);
        const count = sockets.length;
        vi.advanceTimersByTime(60_000);
        expect(sockets.length).toBe(count);
    });

    test("a leave event from the UI is the same as Leave", () => {
        const client = playing();
        client.send({ type: "leave", player: 0 });
        expect(client.getStatus()).toEqual({ phase: "closed", reason: "left" });
    });

    test("close drops the connection without forfeiting: no leave is sent", () => {
        const client = playing();
        const before = current().messages().length;
        client.close();
        expect(current().messages().length).toBe(before);
        expect(current().messages().some((m) => m.t === "leave")).toBe(false);
        expect(current().closeCalls).toBe(1);
        client.close(); // twice is fine
        expect(current().closeCalls).toBe(1);
    });

    test("after close nothing comes back to life: no listeners, no reconnects", () => {
        const client = playing();
        const seen: string[] = [];
        client.onStatus((s) => seen.push(s.phase));
        client.close();
        const count = sockets.length;
        current().serverCloses();
        vi.advanceTimersByTime(60_000);
        expect(sockets.length).toBe(count);
        expect(seen).toEqual(["playing"]); // only what it was told on subscribing
    });

    test("closing a client straight away, as React Strict Mode does, sends nothing even if the socket opens late", () => {
        const first = make();
        first.close();
        const stale = current();
        stale.open();
        expect(stale.sent).toEqual([]);
        const second = make(); // the second mount
        current().open();
        expect(current().messages()).toEqual([{ t: "hello", id: PLAYER_ID }, { t: "create" }]);
        expect(second.getStatus().phase).toBe("connecting");
    });

    test("Leave while the connection is down cannot be delivered, and just ends this screen's side", () => {
        const client = playing();
        current().serverCloses(); // drops
        const dropped = sockets[0];
        client.leave();
        expect(dropped.messages().some((m) => m.t === "leave")).toBe(false);
        expect(client.getStatus()).toEqual({ phase: "closed", reason: "left" });
    });
});

describe("the server ending it", () => {
    test.each(["expired", "declined", "replaced"] as const)("a %s message closes the game for good", (reason) => {
        const client = playing();
        const socket = current();
        socket.receive({ t: "closed", reason });
        expect(client.getStatus()).toEqual({ phase: "closed", reason });
        expect(socket.closeCalls).toBe(1);
        const count = sockets.length;
        socket.serverCloses();
        vi.advanceTimersByTime(60_000);
        expect(sockets.length).toBe(count);
    });

    test("keeps the last snapshot for reading the result", () => {
        const client = playing();
        current().receive({ t: "closed", reason: "declined" });
        expect(client.getSnapshot()).not.toBeNull();
    });
});

describe("being refused", () => {
    test.each(["hall_full", "hall_not_found", "busy", "not_allowed"] as const)(
        "a %s before getting a seat ends the attempt, without retrying",
        (code) => {
            const client = make({ kind: "join", hall: "hall-code" });
            current().open();
            current().receive({ t: "error", code });
            expect(client.getStatus()).toEqual({ phase: "error", code });
            const count = sockets.length;
            current().serverCloses();
            vi.advanceTimersByTime(60_000);
            expect(sockets.length).toBe(count);
        },
    );

    test("an error after getting a seat is only a correction and changes nothing", () => {
        const client = playing();
        current().receive({ t: "error", code: "not_allowed" });
        current().receive({ t: "error", code: "bad_message" });
        expect(client.getStatus()).toEqual({ phase: "playing" });
        expect(current().closeCalls).toBe(0);
    });

    test("if the hall is gone when reconnecting, that is the end", () => {
        const client = playing();
        current().serverCloses();
        vi.advanceTimersByTime(RECONNECT_DELAYS_MS[0]);
        current().open();
        current().receive({ t: "error", code: "hall_not_found" });
        expect(client.getStatus()).toEqual({ phase: "error", code: "hall_not_found" });
    });
});

describe("reconnecting", () => {
    test("a dropped connection is retried after a short wait, and joins the hall it was in", () => {
        const client = playing(); // a creator
        current().serverCloses();
        expect(client.getStatus()).toEqual({ phase: "reconnecting", since: START });
        expect(sockets.length).toBe(1);
        vi.advanceTimersByTime(RECONNECT_DELAYS_MS[0] - 1);
        expect(sockets.length).toBe(1);
        vi.advanceTimersByTime(1);
        expect(sockets.length).toBe(2);
        current().open();
        expect(current().messages()).toEqual([{ t: "hello", id: PLAYER_ID }, { t: "join", hall: "hall-code" }]);
    });

    test("is playing again as soon as the game state comes back, and the snapshot is current", () => {
        const client = playing();
        current().serverCloses();
        vi.advanceTimersByTime(RECONNECT_DELAYS_MS[0]);
        current().open();
        current().receive(welcome(0));
        expect(client.getStatus().phase).toBe("reconnecting");
        current().receive(state(snapshot({ roundNumber: 3 })));
        expect(client.getStatus()).toEqual({ phase: "playing" });
        expect(client.getSnapshot()!.roundNumber).toBe(3);
    });

    test("waits longer after each failure, up to the last delay, and starts again after a success", () => {
        playing();
        const waits: number[] = [];
        for (let i = 0; i < RECONNECT_DELAYS_MS.length + 2; i++) {
            current().serverCloses();
            const before = sockets.length;
            let waited = 0;
            while (sockets.length === before) {
                vi.advanceTimersByTime(100);
                waited += 100;
            }
            waits.push(waited);
        }
        expect(waits).toEqual([500, 1_000, 2_000, 4_000, 5_000, 5_000, 5_000]);
        // One good connection (a welcome) resets the pattern.
        current().open();
        current().receive(welcome(0));
        const before = sockets.length;
        current().serverCloses();
        vi.advanceTimersByTime(RECONNECT_DELAYS_MS[0]); // the shortest wait again, not 5 seconds
        expect(sockets.length).toBe(before + 1);
    });

    test("before any welcome, a dropped connection asks to create again (the server gives back the same hall)", () => {
        const client = make();
        current().open();
        current().serverCloses();
        expect(client.getStatus()).toEqual({ phase: "connecting", since: START });
        vi.advanceTimersByTime(RECONNECT_DELAYS_MS[0]);
        current().open();
        expect(current().messages()).toEqual([{ t: "hello", id: PLAYER_ID }, { t: "create" }]);
    });

    test("keeps the time it first lost the connection, for a 'waking the server up' message", () => {
        const client = playing();
        current().serverCloses();
        vi.advanceTimersByTime(RECONNECT_DELAYS_MS[0]);
        current().serverCloses(); // the second attempt fails too
        expect(client.getStatus()).toEqual({ phase: "reconnecting", since: START });
    });

    test("gives up after three minutes without a connection", () => {
        const client = make();
        const statuses: RemoteStatus[] = [];
        client.onStatus((s) => statuses.push(s));
        // Every attempt fails at once, for three minutes.
        for (let elapsed = 0; elapsed <= GIVE_UP_AFTER_MS + 10_000 && client.getStatus().phase !== "error"; elapsed += 100) {
            current().serverCloses();
            vi.advanceTimersByTime(100);
        }
        expect(client.getStatus()).toEqual({ phase: "error", code: "unreachable" });
        const count = sockets.length;
        vi.advanceTimersByTime(60_000);
        expect(sockets.length).toBe(count);
    });

    test("a late event from an old connection cannot cause a second retry", () => {
        const client = playing();
        const old = current();
        old.serverCloses();
        old.serverCloses(); // a duplicate close event
        vi.advanceTimersByTime(60_000);
        expect(sockets.length).toBe(2); // one retry, not two
        old.receive(state(snapshot({ roundNumber: 9 }))); // and a message from the old one
        expect(client.getSnapshot()!.roundNumber).toBe(1);
    });
});

describe("status notifications", () => {
    test("tell a new listener the current status, then every change, until it stops", () => {
        const client = make();
        const seen: string[] = [];
        const stop = client.onStatus((s) => seen.push(s.phase));
        current().open();
        current().receive(welcome(0, 30_000));
        current().receive(state());
        stop();
        current().serverCloses();
        expect(seen).toEqual(["connecting", "waiting", "playing"]);
    });
});
