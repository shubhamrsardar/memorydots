import { describe, expect, test } from "vitest";
import { roundScore } from "./score";

describe("roundScore", () => {
    test("a loss is one win for the other player, whoever lost and whatever the reason", () => {
        expect(roundScore({ kind: "loss", loser: 1, winner: 0, reason: "wrong_tap" }, 2)).toEqual([1, 0]);
        expect(roundScore({ kind: "loss", loser: 0, winner: 1, reason: "timeout" }, 2)).toEqual([0, 1]);
        expect(roundScore({ kind: "loss", loser: 0, winner: 1, reason: "left" }, 2)).toEqual([0, 1]);
    });

    test("the shared ending is one win for each player (decision 58)", () => {
        expect(roundScore({ kind: "perfect_recall" }, 2)).toEqual([1, 1]);
    });
});
