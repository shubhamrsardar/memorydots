import type { EngineConfig, GameState } from "@memorydots/engine";
import { BORDER_FADE_MS, RING_STEP_MS, TURN_FADE_MS, TURN_PROGRESS_RINGS } from "./config";
import { HANDOFF_MS } from "./handoff";
import type { Snapshot } from "./transport";
import { displayedActivePlayer } from "./turn";

/**
 * How far through its turn the player whose turn it is has got, from 0 (not tapped yet) to 1 (every tap done).
 *
 * A turn is the replay of the whole sequence and then one new dot, so with N dots in the sequence it has N + 1
 * taps. The exception is the very last turn, when the sequence already uses every dot: nothing is left to add,
 * the turn is just the N replay taps and the round ends when they are done.
 */
export function turnProgress(state: GameState, config: EngineConfig): number {
    const dotCount = config.levels[state.levelIndex].dotCount;
    const length = state.sequence.length;
    const taps = length >= dotCount ? length : length + 1;
    // In the add phase the replay is done: `length` taps so far. Otherwise `replayIndex` taps so far.
    const done = state.phase === "add" ? length : state.replayIndex;
    return taps === 0 ? 0 : Math.min(1, done / taps);
}

/**
 * How blue each player's avatar ring is, from 0 to 1 (see TURN_PROGRESS_RINGS).
 *
 * With progress on, the player whose turn it is has 1 - progress and the other has progress, so each tap moves
 * one step from the first to the second, and when the new dot is added the turn has fully passed. The pause after
 * that tap keeps the adder at 0 and the other at 1, so nothing moves when the turn then switches. With it off
 * the rings are two-state: 1 for the displayed active player and 0 for the other. After the round, both are 0.
 */
export function ringLevels(snapshot: Snapshot, progressive: boolean = TURN_PROGRESS_RINGS): number[] {
    const { state, config, handoff } = snapshot;
    const count = config.playerCount;
    const levels = Array.from({ length: count }, () => 0);
    if (state.phase === "ended") return levels;

    if (!progressive) {
        levels[displayedActivePlayer(snapshot)] = 1;
        return levels;
    }

    const others = Math.max(1, count - 1);
    if (handoff !== null) {
        // The adder has done every tap of the turn.
        for (let i = 0; i < count; i++) levels[i] = i === handoff.fromPlayer ? 0 : 1 / others;
        return levels;
    }
    const progress = turnProgress(state, config);
    for (let i = 0; i < count; i++) levels[i] = i === state.activePlayer ? 1 - progress : progress / others;
    return levels;
}

/**
 * The border around the dots, as a level from 0 (grey) to 1 (blue), or null when no round is on. A screen that
 * belongs to one player shows that player's own ring level, so the border and the ring agree. A shared screen
 * (Local) has no "you" and stays blue while a round is live.
 */
export function borderLevel(snapshot: Snapshot, me: number | null, levels: number[]): number | null {
    if (snapshot.state.phase === "ended") return null;
    return me === null ? 1 : levels[me];
}

/**
 * How long the rings and the border take to move to their new level. A step glides over a quarter of a second;
 * the step made by adding the new dot glides over the whole handoff pause, so the turn arrives with the end of
 * the fade, exactly when the other player may tap. Without progress rings these are the old fade times.
 */
export function turnTransitions(snapshot: Snapshot, progressive: boolean = TURN_PROGRESS_RINGS): { ringMs: number; borderMs: number } {
    if (!progressive) return { ringMs: TURN_FADE_MS, borderMs: BORDER_FADE_MS };
    const ms = snapshot.handoff !== null ? HANDOFF_MS : RING_STEP_MS;
    return { ringMs: ms, borderMs: ms };
}
