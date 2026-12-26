import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { createGame } from "@memorydots/engine";
import { RemoteClient, STANDARD_CONFIG } from "@memorydots/session";
import type { Snapshot, SocketLike } from "@memorydots/session";
import { RemoteTransport } from "./remoteTransport";
import type { GameTransport } from "./transport";

/** A socket that stays silent and records what was sent. */
class SilentSocket implements SocketLike {
    onopen: SocketLike["onopen"] = null;
    onmessage: SocketLike["onmessage"] = null;
    onclose: SocketLike["onclose"] = null;
    onerror: SocketLike["onerror"] = null;
    sent: string[] = [];
    send(text: string): void {
        this.sent.push(text);
    }
    close(): void {}
}

const snapshot: Snapshot = {
    config: STANDARD_CONFIG,
    state: createGame(STANDARD_CONFIG, 0),
    outcome: null,
    clock: null,
    lastTap: null,
    handoff: null,
    roundNumber: 1,
};

let socket: SilentSocket;
let transport: RemoteTransport;

beforeEach(() => {
    vi.useFakeTimers();
    socket = new SilentSocket();
    transport = new RemoteTransport({
        url: "ws://test/ws",
        playerId: "player-id-0123456789abcdef",
        intent: { kind: "create" },
        createSocket: () => socket,
    });
});
afterEach(() => {
    transport.close();
    vi.useRealTimers();
});

describe("RemoteTransport", () => {
    test("is the shared remote client under the name the UI knows, and fits GameTransport", () => {
        const asTransport: GameTransport = transport; // a compile-time check as well
        expect(asTransport).toBeInstanceOf(RemoteClient);
    });

    test("has no snapshot to give until the game starts, and says so plainly", () => {
        expect(() => transport.getSnapshot()).toThrow(/no snapshot yet/);
    });

    test("gives the snapshot once the server has sent it", () => {
        socket.onopen?.(undefined);
        socket.onmessage?.({ data: JSON.stringify({ t: "welcome", hall: "hall-code", seat: 0, waitingMs: null }) });
        socket.onmessage?.({ data: JSON.stringify({ t: "state", serverNow: 1_000, snapshot }) });
        expect(transport.getSnapshot().roundNumber).toBe(1);
        expect(transport.getStatus()).toEqual({ phase: "playing" });
    });

    test("onState follows the GameTransport contract: nothing until a snapshot, then every one", () => {
        const seen: number[] = [];
        transport.onState((s) => seen.push(s.roundNumber));
        expect(seen).toEqual([]);
        socket.onopen?.(undefined);
        socket.onmessage?.({ data: JSON.stringify({ t: "welcome", hall: "hall-code", seat: 0, waitingMs: null }) });
        socket.onmessage?.({ data: JSON.stringify({ t: "state", serverNow: 1_000, snapshot }) });
        expect(seen).toEqual([1]);
    });
});
