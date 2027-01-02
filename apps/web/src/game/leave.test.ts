import { describe, expect, test } from "vitest";
import { leaveMessage } from "./leave";

describe("leaveMessage", () => {
    test("while a round is live, says that leaving counts as a loss", () => {
        expect(leaveMessage(false)).toBe("Leaving counts as a loss.");
    });

    test("once the round is over, does not mention a loss at all", () => {
        expect(leaveMessage(true)).toBe("The game is over. You will go back to the start.");
        expect(leaveMessage(true).toLowerCase()).not.toContain("loss");
        expect(leaveMessage(true).toLowerCase()).not.toContain("lose");
    });
});
