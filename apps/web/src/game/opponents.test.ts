import { describe, expect, test } from "vitest";
import { opponentOptions } from "./opponents";

describe("opponentOptions", () => {
    test("offers Local and Bot always", () => {
        expect(opponentOptions(false).map((o) => o.kind)).toEqual(["local", "bot"]);
    });

    test("adds Remote only when a game server is configured, so no option leads nowhere", () => {
        expect(opponentOptions(true).map((o) => o.kind)).toEqual(["local", "bot", "remote"]);
    });

    test("every option has a title and a description", () => {
        for (const option of opponentOptions(true)) {
            expect(option.title.length).toBeGreaterThan(0);
            expect(option.description.length).toBeGreaterThan(0);
        }
    });
});
