import { describe, expect, test } from "vitest";
import type { GameEvent } from "@memorydots/engine";
import { LOCAL_CONFIG } from "./config";
import { snapshotAfter as run } from "./testSupport";
import { viewerDotViews } from "./viewer";
import type { Snapshot } from "./transport";

const tap = (player: number, dot: number): GameEvent => ({ type: "tap", player, dot });
const tappableCount = (s: Snapshot, me: number | null) => viewerDotViews(s, me).filter((v) => v.tappable).length;
const withHandoff = (s: Snapshot, fromPlayer: number, dot: number): Snapshot => ({
    ...s,
    handoff: { fromPlayer, dot, endsAt: 0 },
});

describe("viewerDotViews", () => {
    test("a shared screen (me = null) is the plain board", () => {
        const s = run(LOCAL_CONFIG, [tap(0, 3)]);
        expect(tappableCount(s, null)).toBe(25);
    });

    test("on my turn every dot that can be tapped is tappable", () => {
        const s = run(LOCAL_CONFIG, []); // player 0 adds the first dot
        expect(tappableCount(s, 0)).toBe(25);
    });

    test("on the other player's turn nothing is tappable, but the board is still shown", () => {
        const s = run(LOCAL_CONFIG, []); // player 0's turn, viewed by player 1
        const views = viewerDotViews(s, 1);
        expect(views.some((v) => v.tappable)).toBe(false);
        expect(views.every((v) => v.mark === "none" && v.tone === "idle")).toBe(true);
    });

    test("the waiting player sees the active player's replay taps turn blue live", () => {
        // Player 0 added dot 3; player 1 is replaying it, viewed by player 0.
        const before = viewerDotViews(run(LOCAL_CONFIG, [tap(0, 3)]), 0);
        expect(before[3].tone).toBe("idle"); // nothing replayed yet
        expect(before.every((v) => v.tone === "idle" && !v.tappable)).toBe(true);

        // Player 1 has replayed dot 3 and now adds; player 0 watches.
        const after = viewerDotViews(run(LOCAL_CONFIG, [tap(0, 3), tap(1, 3)]), 0);
        expect(after[3]).toEqual({ dot: 3, tone: "tapped", mark: "none", tappable: false });
        expect(after[5]).toEqual({ dot: 5, tone: "idle", mark: "none", tappable: false, addable: true });
    });

    test("during a handoff nobody can tap, whoever is viewing", () => {
        const s = withHandoff(run(LOCAL_CONFIG, [tap(0, 3)]), 0, 3);
        expect(tappableCount(s, 0)).toBe(0);
        expect(tappableCount(s, 1)).toBe(0);
        expect(tappableCount(s, null)).toBe(0);
    });

    test("once the round has ended nothing is tappable", () => {
        const s = run(LOCAL_CONFIG, [tap(0, 3), tap(1, 9)]); // wrong tap
        expect(tappableCount(s, 0)).toBe(0);
        expect(tappableCount(s, 1)).toBe(0);
    });
});
