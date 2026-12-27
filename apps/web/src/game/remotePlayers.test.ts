import { describe, expect, test } from "vitest";
import { REMOTE, YOU } from "./config";
import { remotePlayers } from "./remotePlayers";

describe("remotePlayers", () => {
    test("the creator sees themselves on the left and Remote on the right", () => {
        expect(remotePlayers(0)).toEqual([YOU, REMOTE]);
    });

    test("the joiner sees Remote on the left, because the creator is always on the left, and themselves on the right", () => {
        expect(remotePlayers(1)).toEqual([REMOTE, YOU]);
    });

    test("is Remote with logo R, whose turn and win lines name Remote", () => {
        expect(REMOTE).toEqual({ name: "Remote", logo: "R", turnLabel: "Remote's turn", winLabel: "Remote wins" });
    });
});
