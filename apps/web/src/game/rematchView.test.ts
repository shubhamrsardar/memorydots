import { describe, expect, test } from "vitest";
import type { RemoteInfo } from "@memorydots/session";
import { avatarOffline, rematchView } from "./rematchView";

const remote = (over: Partial<RemoteInfo> = {}): RemoteInfo => ({
    online: [true, true],
    left: [false, false],
    score: [0, 0],
    rematchRequestedBy: null,
    ...over,
});

describe("rematchView", () => {
    test("shows nothing until the rematch stage", () => {
        expect(rematchView(null, 0, remote())).toBe("none");
        expect(rematchView("reveal", 0, remote())).toBe("none");
        expect(rematchView("result", 0, remote())).toBe("none");
    });

    test("Local and Bot, which have no remote info, show the plain Rematch link", () => {
        expect(rematchView("rematch", null, undefined)).toBe("link");
        expect(rematchView("rematch", 0, undefined)).toBe("link");
    });

    test("Remote shows the link while nobody has asked", () => {
        expect(rematchView("rematch", 0, remote())).toBe("link");
        expect(rematchView("rematch", 1, remote())).toBe("link");
    });

    test("the player who asked sees the waiting pop-up, and the other sees the question", () => {
        const asked = remote({ rematchRequestedBy: 1 });
        expect(rematchView("rematch", 1, asked)).toBe("waiting");
        expect(rematchView("rematch", 0, asked)).toBe("asked");
        const askedByCreator = remote({ rematchRequestedBy: 0 });
        expect(rematchView("rematch", 0, askedByCreator)).toBe("waiting");
        expect(rematchView("rematch", 1, askedByCreator)).toBe("asked");
    });

    test("offers no rematch once the opponent has left, even over a pending request", () => {
        expect(rematchView("rematch", 0, remote({ left: [false, true] }))).toBe("none");
        expect(rematchView("rematch", 1, remote({ left: [true, false], rematchRequestedBy: 0 }))).toBe("none");
    });

    test("shows nothing while this screen is reconnecting, since it could not send an answer", () => {
        expect(rematchView("rematch", 0, remote(), true)).toBe("none");
        expect(rematchView("rematch", 0, remote({ rematchRequestedBy: 1 }), true)).toBe("none");
    });

    test("an asked pop-up waits for this screen's own result sequence, so it never cuts the reveal short", () => {
        expect(rematchView("reveal", 0, remote({ rematchRequestedBy: 1 }))).toBe("none");
        expect(rematchView("result", 0, remote({ rematchRequestedBy: 1 }))).toBe("none");
    });
});

describe("avatarOffline", () => {
    test("is false everywhere in Local and Bot", () => {
        expect(avatarOffline(0, null, undefined, false)).toBe(false);
        expect(avatarOffline(1, 0, undefined, false)).toBe(false);
    });

    test("marks the opponent when the server says their connection is down", () => {
        const r = remote({ online: [true, false] });
        expect(avatarOffline(1, 0, r, false)).toBe(true);
        expect(avatarOffline(0, 0, r, false)).toBe(false);
    });

    test("marks this player's own avatar while this screen is reconnecting", () => {
        expect(avatarOffline(0, 0, remote(), true)).toBe(true);
        expect(avatarOffline(1, 0, remote(), true)).toBe(false);
    });

    test("does not call a player who has left offline", () => {
        expect(avatarOffline(1, 0, remote({ online: [true, false], left: [false, true] }), false)).toBe(false);
    });
});
