import type { Result } from "@memorydots/engine";

/**
 * How a finished round counts on the room's running score, one entry per seat. A loss is one win for the
 * player who did not lose (whether they stalled out, tapped wrong or left); the shared ending, where
 * everybody reaches the end of the grid, is one win for each (decision 58).
 */
export function roundScore(result: Result, playerCount: number): number[] {
    const score: number[] = Array.from({ length: playerCount }, () => 0);
    if (result.kind === "perfect_recall") {
        return score.map(() => 1);
    }
    score[result.winner] = 1;
    return score;
}
