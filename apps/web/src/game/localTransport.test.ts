import { describe, expect, test } from "vitest";
import { GameSession } from "@memorydots/session";
import { LOCAL_CONFIG } from "./config";
import { LocalTransport } from "./localTransport";
import type { GameTransport } from "./transport";

// The behaviour of the round itself (the engine, the stall clock, the handoff) is tested where it lives,
// in packages/session. This only checks what is left in the web app: that LocalTransport is still that
// session and still fits the contract the UI and BotTransport rely on.
describe("LocalTransport", () => {
    test("fits the GameTransport contract (a compile-time check, as well as a run)", () => {
        const transport: GameTransport = new LocalTransport(LOCAL_CONFIG);
        const seen: number[] = [];
        const unsubscribe = transport.onState((snapshot) => seen.push(snapshot.roundNumber));
        expect(seen).toEqual([1]);
        unsubscribe();
        transport.close();
    });

    test("is the shared session under the name the UI knows", () => {
        const transport = new LocalTransport(LOCAL_CONFIG);
        expect(transport).toBeInstanceOf(GameSession);
        transport.close();
    });

    test("starts a standard round: player 0 to move, a stall clock running, no handoff", () => {
        const transport = new LocalTransport(LOCAL_CONFIG);
        const snapshot = transport.getSnapshot();
        expect(snapshot.state.activePlayer).toBe(0);
        expect(snapshot.clock).not.toBeNull();
        expect(snapshot.handoff).toBeNull();
        expect(snapshot.roundNumber).toBe(1);
        transport.close();
    });
});
