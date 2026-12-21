import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { EngineConfig, GameEvent } from "@memorydots/engine";
import { HANDOFF_MS } from "./handoff";
import { GameSession } from "./session";

const START = 1_000_000;

const config: EngineConfig = {
    levels: [{ levelNumber: 1, levelType: "grid", dotCount: 4 }],
    playerCount: 2,
    idleMs: 10_000,
    countdownMs: 10_000,
};

const tap = (player: number, dot: number): GameEvent => ({ type: "tap", player, dot });

describe("the length of the handoff", () => {
    beforeEach(() => {
        vi.useFakeTimers();
        vi.setSystemTime(START);
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    test("a plain number sets the length of every handoff", () => {
        const t = new GameSession(config, 0, 750);
        t.send(tap(0, 2));
        expect(t.getSnapshot().handoff).toEqual({ fromPlayer: 0, dot: 2, endsAt: START + 750 });
        vi.advanceTimersByTime(749);
        expect(t.getSnapshot().handoff).not.toBeNull();
        vi.advanceTimersByTime(1);
        expect(t.getSnapshot().handoff).toBeNull();

        t.send(tap(1, 2));
        t.send(tap(1, 0));
        expect(t.getSnapshot().handoff?.endsAt).toBe(START + 750 + 750);
        t.close();
    });

    test("by default it lasts the whole timeline, the same for a short and a long sequence", () => {
        const t = new GameSession(config, 0);
        t.send(tap(0, 2));
        expect(t.getSnapshot().handoff?.endsAt).toBe(START + HANDOFF_MS);
        vi.advanceTimersByTime(HANDOFF_MS - 1);
        expect(t.getSnapshot().handoff).not.toBeNull();
        vi.advanceTimersByTime(1);
        expect(t.getSnapshot().handoff).toBeNull();

        const now = START + HANDOFF_MS;
        t.send(tap(1, 2));
        t.send(tap(1, 0)); // a longer sequence
        expect(t.getSnapshot().handoff?.endsAt).toBe(now + HANDOFF_MS);
        t.close();
    });

    test("the next player's stall clock starts only when the handoff has ended", () => {
        const t = new GameSession(config, 0, 400);
        t.send(tap(0, 2));
        expect(t.getSnapshot().clock).toBeNull();
        vi.advanceTimersByTime(399);
        expect(t.getSnapshot().clock).toBeNull();
        vi.advanceTimersByTime(1);
        expect(t.getSnapshot().clock).toEqual({
            countdownStartsAt: START + 400 + 10_000,
            stallsOutAt: START + 400 + 20_000,
        });
        t.close();
    });
});