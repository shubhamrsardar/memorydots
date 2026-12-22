import { describe, expect, test } from "vitest";
import { createGame } from "@memorydots/engine";
import { STANDARD_CONFIG } from "./config";
import type { Snapshot } from "./types";
import { snapshotFromServer } from "./wire";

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

describe("snapshotFromServer", () => {
    test("moves the stall clock onto the screen's own clock", () => {
        // The server's clock reads 100_000 when it sends; the phone's reads 5_000 when it arrives.
        const out = snapshotFromServer(snapshot(), 100_000, 5_000);
        expect(out.clock).toEqual({ countdownStartsAt: 15_000, stallsOutAt: 25_000 });
    });

    test("moves the end of a handoff the same way, keeping the rest of it", () => {
        const handoff = { fromPlayer: 0, dot: 7, endsAt: 101_300 };
        const out = snapshotFromServer(snapshot({ clock: null, handoff }), 100_000, 250_000);
        expect(out.handoff).toEqual({ fromPlayer: 0, dot: 7, endsAt: 251_300 });
    });

    test("keeps the time left unchanged: the gap between the send and the end stays the same", () => {
        const s = snapshot();
        const out = snapshotFromServer(s, 100_000, 777_000);
        expect(out.clock!.stallsOutAt - 777_000).toBe(s.clock!.stallsOutAt - 100_000);
    });

    test("leaves null times null and everything else as it was, without changing its input", () => {
        const s = snapshot({ clock: null, lastTap: { player: 1, dot: 3 }, roundNumber: 4 });
        const out = snapshotFromServer(s, 1, 2);
        expect(out.clock).toBeNull();
        expect(out.handoff).toBeNull();
        expect(out.lastTap).toEqual({ player: 1, dot: 3 });
        expect(out.roundNumber).toBe(4);
        expect(out.state).toBe(s.state);
        expect(s.clock).toBeNull();
    });

    test("carries the remote info through", () => {
        const remote = { online: [true, false], left: [false, false], score: [2, 1], rematchRequestedBy: null };
        expect(snapshotFromServer(snapshot({ remote }), 1, 2).remote).toEqual(remote);
    });
});
