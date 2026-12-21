import { describe, expect, test } from "vitest";
import * as shared from "@memorydots/session";
import {
    HANDOFF_HOLD_MS,
    HANDOFF_SETTLE_MS,
    LOCAL_CONFIG,
    RELEASE_FADE_MS,
    RING_FADE_IN_MS,
    RING_FADE_OUT_MS,
} from "./config";
import { HANDOFF_MS, RELEASE_START_MS, RING_FADE_OUT_START_MS } from "./handoff";

// The timeline itself (hold, release, ring fade-out, settle) is tested in packages/session. This file
// checks what is left in the web app: that it uses the shared values, and the purely visual ring fade-in.
describe("the web app's view of the shared timeline", () => {
    test("config.ts and handoff.ts re-export the shared values, not copies that could drift", () => {
        expect(HANDOFF_HOLD_MS).toBe(shared.HANDOFF_HOLD_MS);
        expect(RELEASE_FADE_MS).toBe(shared.RELEASE_FADE_MS);
        expect(RING_FADE_OUT_MS).toBe(shared.RING_FADE_OUT_MS);
        expect(HANDOFF_SETTLE_MS).toBe(shared.HANDOFF_SETTLE_MS);
        expect(HANDOFF_MS).toBe(shared.HANDOFF_MS);
        expect(RELEASE_START_MS).toBe(shared.RELEASE_START_MS);
        expect(RING_FADE_OUT_START_MS).toBe(shared.RING_FADE_OUT_START_MS);
    });

    test("the local match is the shared standard match", () => {
        expect(LOCAL_CONFIG).toBe(shared.STANDARD_CONFIG);
    });

    test("the ring has faded in before the sequence starts to fade", () => {
        expect(RING_FADE_IN_MS).toBeLessThanOrEqual(HANDOFF_HOLD_MS);
    });
});
