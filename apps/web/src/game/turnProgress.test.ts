import { describe, expect, test } from "vitest";
import type { EngineConfig, GameEvent } from "@memorydots/engine";
import { BORDER_FADE_MS, LOCAL_CONFIG, RING_STEP_MS, TURN_FADE_MS } from "./config";
import { HANDOFF_MS } from "./handoff";
import { snapshotAfter as run } from "./testSupport";
import type { Snapshot } from "./transport";
import { borderLevel, ringLevels, turnProgress, turnTransitions } from "./turnProgress";

const tap = (player: number, dot: number): GameEvent => ({ type: "tap", player, dot });
const withHandoff = (s: Snapshot, fromPlayer: number, dot: number): Snapshot => ({ ...s, handoff: { fromPlayer, dot, endsAt: 0 } });
const near = (values: number[], expected: number[]) => {
    expect(values.length).toBe(expected.length);
    values.forEach((v, i) => expect(v).toBeCloseTo(expected[i], 10));
};

/** The events of a game in which nobody errs, until `length` dots have been added (dots 0, 1, 2, ...). */
function perfectGame(length: number): GameEvent[] {
    const events: GameEvent[] = [];
    for (let round = 1; round <= length; round++) {
        const player = (round - 1) % 2;
        for (let d = 0; d < round - 1; d++) events.push(tap(player, d)); // replay
        events.push(tap(player, round - 1)); // add
    }
    return events;
}

describe("turnProgress", () => {
    test("the very first turn is one tap, the added dot", () => {
        expect(turnProgress(run(LOCAL_CONFIG, []).state, LOCAL_CONFIG)).toBe(0);
    });

    test("a turn over a sequence of N dots has N + 1 taps: here 3 dots, so 4 taps of a quarter each", () => {
        const events = perfectGame(3); // player 1 is next, with 3 dots to replay and one to add
        const steps = [0, 0.25, 0.5, 0.75].map((_, i) => turnProgress(run(LOCAL_CONFIG, [...events, ...[0, 1, 2].slice(0, i).map((d) => tap(1, d))]).state, LOCAL_CONFIG));
        expect(steps).toEqual([0, 0.25, 0.5, 0.75]);
    });

    test("with 4 dots it is five taps of a fifth each", () => {
        const events = perfectGame(4); // player 0 is next
        const at = (taps: number) => turnProgress(run(LOCAL_CONFIG, [...events, ...[0, 1, 2, 3].slice(0, taps).map((d) => tap(0, d))]).state, LOCAL_CONFIG);
        near([at(0), at(1), at(2), at(3), at(4)], [0, 0.2, 0.4, 0.6, 0.8]);
    });

    test("in the very last turn, when the sequence uses every dot, there is nothing to add: N taps in all", () => {
        const three: EngineConfig = { ...LOCAL_CONFIG, levels: [{ levelNumber: 1, levelType: "grid", dotCount: 3 }] };
        const events = perfectGame(3); // all 3 dots are now in the sequence; player 1 must replay them
        const at = (taps: number) => turnProgress(run(three, [...events, ...[0, 1, 2].slice(0, taps).map((d) => tap(1, d))]).state, three);
        near([at(0), at(1), at(2)], [0, 1 / 3, 2 / 3]);
    });
});

describe("ringLevels with progress rings", () => {
    test("at the start of a round the first player's ring is full and the other's is empty", () => {
        near(ringLevels(run(LOCAL_CONFIG, []), true), [1, 0]);
    });

    test("the first turn is a single tap, so adding the dot completes it at once", () => {
        near(ringLevels(withHandoff(run(LOCAL_CONFIG, [tap(0, 4)]), 0, 4), true), [0, 1]);
    });

    test("one step per tap, as in the 4-dot example: 75/25, 50/50, 25/75, then 0/100 when the new dot is added", () => {
        const events = perfectGame(3); // player 1's turn: 3 replays and an add
        const levels = (extra: GameEvent[]) => ringLevels(run(LOCAL_CONFIG, [...events, ...extra]), true);
        near(levels([]), [0, 1]);
        near(levels([tap(1, 0)]), [0.25, 0.75]);
        near(levels([tap(1, 0), tap(1, 1)]), [0.5, 0.5]);
        near(levels([tap(1, 0), tap(1, 1), tap(1, 2)]), [0.75, 0.25]); // the replay is done, the add is next
        const added = withHandoff(run(LOCAL_CONFIG, [...events, tap(1, 0), tap(1, 1), tap(1, 2), tap(1, 20)]), 1, 20);
        near(ringLevels(added, true), [1, 0]);
    });

    test("the next player starts at a full ring, continuing exactly from where the handoff left it", () => {
        const events = perfectGame(3);
        const added = [...events, tap(1, 0), tap(1, 1), tap(1, 2), tap(1, 20)];
        const during = ringLevels(withHandoff(run(LOCAL_CONFIG, added), 1, 20), true);
        const after = ringLevels(run(LOCAL_CONFIG, added), true); // the handoff is over: player 0's turn begins
        near(after, during);
        near(after, [1, 0]);
    });

    test("the rings always add up to one while a round is on, and the active ring never rises within a turn", () => {
        for (let length = 0; length <= 8; length++) {
            const events = perfectGame(length);
            const turnTaps = [...Array.from({ length }, (_, d) => d), 20]; // replay everything, then add dot 20
            const player = length % 2;
            let previousActive = Infinity;
            for (let taps = 0; taps < turnTaps.length; taps++) {
                const levels = ringLevels(run(LOCAL_CONFIG, [...events, ...turnTaps.slice(0, taps).map((d) => tap(player, d))]), true);
                expect(levels[0] + levels[1]).toBeCloseTo(1, 10);
                expect(levels[player]).toBeLessThanOrEqual(previousActive);
                previousActive = levels[player];
            }
        }
    });

    test("after the round both rings are empty (the result display takes over)", () => {
        near(ringLevels(run(LOCAL_CONFIG, [tap(0, 3), tap(1, 9)]), true), [0, 0]);
    });
});

describe("ringLevels without progress rings (the old two-state rings)", () => {
    test("the displayed active player has a full ring and the other none, all through the turn", () => {
        const events = perfectGame(3);
        near(ringLevels(run(LOCAL_CONFIG, events), false), [0, 1]);
        near(ringLevels(run(LOCAL_CONFIG, [...events, tap(1, 0), tap(1, 1)]), false), [0, 1]);
    });

    test("the handoff keeps the adder's ring full until the turn switches, and the round's end clears both", () => {
        near(ringLevels(withHandoff(run(LOCAL_CONFIG, [tap(0, 4)]), 0, 4), false), [1, 0]);
        near(ringLevels(run(LOCAL_CONFIG, [tap(0, 3), tap(1, 9)]), false), [0, 0]);
    });
});

describe("borderLevel", () => {
    test("a shared screen stays blue while a round is on, whoever's turn it is, and has none after", () => {
        const levels = (s: Snapshot) => ringLevels(s, true);
        const early = run(LOCAL_CONFIG, []);
        const second = run(LOCAL_CONFIG, [tap(0, 3), tap(1, 3)]);
        expect(borderLevel(early, null, levels(early))).toBe(1);
        expect(borderLevel(second, null, levels(second))).toBe(1);
        const over = run(LOCAL_CONFIG, [tap(0, 3), tap(1, 9)]);
        expect(borderLevel(over, null, levels(over))).toBeNull();
    });

    test("a player's own screen shows their own ring level: full at the start of their turn, empty when it is over", () => {
        const start = run(LOCAL_CONFIG, []); // player 0's first turn
        expect(borderLevel(start, 0, ringLevels(start, true))).toBe(1);
        expect(borderLevel(start, 1, ringLevels(start, true))).toBe(0);
        const added = withHandoff(run(LOCAL_CONFIG, [tap(0, 3)]), 0, 3);
        expect(borderLevel(added, 0, ringLevels(added, true))).toBe(0);
        expect(borderLevel(added, 1, ringLevels(added, true))).toBe(1);
    });

    test("halfway through the opponent's replay my border is halfway", () => {
        const s = run(LOCAL_CONFIG, [tap(0, 3), tap(1, 3)]); // player 1 has added nothing yet but replayed one of two taps
        expect(borderLevel(s, 0, ringLevels(s, true))).toBeCloseTo(0.5, 10);
    });

    test("the old two-state border: blue on my turn, grey on theirs, none after", () => {
        const mine = run(LOCAL_CONFIG, []);
        expect(borderLevel(mine, 0, ringLevels(mine, false))).toBe(1);
        expect(borderLevel(mine, 1, ringLevels(mine, false))).toBe(0);
        const over = run(LOCAL_CONFIG, [tap(0, 3), tap(1, 9)]);
        expect(borderLevel(over, 0, ringLevels(over, false))).toBeNull();
    });
});

describe("turnTransitions", () => {
    test("a step glides quickly, and the step that adds the dot glides over the whole handoff pause", () => {
        expect(turnTransitions(run(LOCAL_CONFIG, []), true)).toEqual({ ringMs: RING_STEP_MS, borderMs: RING_STEP_MS });
        const added = withHandoff(run(LOCAL_CONFIG, [tap(0, 3)]), 0, 3);
        expect(turnTransitions(added, true)).toEqual({ ringMs: HANDOFF_MS, borderMs: HANDOFF_MS });
    });

    test("without progress rings the old fade times are kept", () => {
        expect(turnTransitions(run(LOCAL_CONFIG, []), false)).toEqual({ ringMs: TURN_FADE_MS, borderMs: BORDER_FADE_MS });
    });
});
