import { describe, expect, test } from "vitest";
import type { RemoteStatus } from "@memorydots/session";
import { WAKING_AFTER_MS, connectingMessage, isTerminal, lobbyMessage, noticeForStatus, secondsUntil } from "./remoteNotices";

describe("connectingMessage", () => {
    test("says connecting at first and that the server is waking up after a while", () => {
        expect(connectingMessage(1_000, 1_000)).toBe("Connecting…");
        expect(connectingMessage(1_000, 1_000 + WAKING_AFTER_MS - 1)).toBe("Connecting…");
        expect(connectingMessage(1_000, 1_000 + WAKING_AFTER_MS)).toBe("Waking the server, about a minute");
    });
});

describe("lobbyMessage", () => {
    test("says connecting, or that the server is waking, while connecting", () => {
        expect(lobbyMessage("connecting", 0, 1_000, true)).toBe("Connecting…");
        expect(lobbyMessage("connecting", 0, WAKING_AFTER_MS, true)).toBe("Waking the server, about a minute");
    });

    test("says reconnecting after a drop, however long it takes", () => {
        expect(lobbyMessage("reconnecting", 0, 1_000, true)).toBe("Reconnecting…");
        expect(lobbyMessage("reconnecting", 0, WAKING_AFTER_MS * 5, true)).toBe("Reconnecting…");
    });

    test("says the player is offline first, in either case", () => {
        expect(lobbyMessage("connecting", 0, WAKING_AFTER_MS * 5, false)).toBe("You're offline");
        expect(lobbyMessage("reconnecting", 0, 0, false)).toBe("You're offline");
    });
});

describe("isTerminal", () => {
    test("is true only once the connection is finished for good", () => {
        const statuses: RemoteStatus[] = [
            { phase: "connecting", since: 0 },
            { phase: "waiting", waitingUntil: 1 },
            { phase: "playing" },
            { phase: "reconnecting", since: 0 },
        ];
        expect(statuses.map(isTerminal)).toEqual([false, false, false, false]);
        expect(isTerminal({ phase: "closed", reason: "left" })).toBe(true);
        expect(isTerminal({ phase: "error", code: "busy" })).toBe(true);
    });
});

describe("noticeForStatus", () => {
    test("says nothing when the player ended the game themselves", () => {
        expect(noticeForStatus({ phase: "closed", reason: "left" })).toBeNull();
        expect(noticeForStatus({ phase: "closed", reason: "dismissed" })).toBeNull();
    });

    test("says nothing while the game is still going", () => {
        expect(noticeForStatus({ phase: "playing" })).toBeNull();
        expect(noticeForStatus({ phase: "reconnecting", since: 0 })).toBeNull();
    });

    test("tells the player why the game ended when the server ended it", () => {
        expect(noticeForStatus({ phase: "closed", reason: "expired" })).toMatch(/link expired/i);
        expect(noticeForStatus({ phase: "closed", reason: "declined" })).toMatch(/declined/i);
        expect(noticeForStatus({ phase: "closed", reason: "replaced" })).toMatch(/another tab/i);
    });

    test("tells the player why they could not get in", () => {
        expect(noticeForStatus({ phase: "error", code: "hall_full" })).toBe("This room is full.");
        expect(noticeForStatus({ phase: "error", code: "hall_not_found" })).toBe("This link has expired.");
        expect(noticeForStatus({ phase: "error", code: "busy" })).toBe("Servers are busy, try again soon.");
        expect(noticeForStatus({ phase: "error", code: "not_allowed" })).toMatch(/already in another game/i);
        expect(noticeForStatus({ phase: "error", code: "unreachable" })).toMatch(/can't reach the server/i);
        expect(noticeForStatus({ phase: "error", code: "bad_message" })).toMatch(/went wrong/i);
    });
});

describe("secondsUntil", () => {
    test("counts whole seconds up, so the last second shows 1 and never a negative number", () => {
        expect(secondsUntil(31_000, 1_000)).toBe(30);
        expect(secondsUntil(31_000, 1_001)).toBe(30);
        expect(secondsUntil(31_000, 30_999)).toBe(1);
        expect(secondsUntil(31_000, 31_000)).toBe(0);
        expect(secondsUntil(31_000, 99_000)).toBe(0);
    });
});
