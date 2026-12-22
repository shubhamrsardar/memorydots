import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { Hall } from "./hall";
import { CREATOR_ID, FakeConnection, JOINER_ID, THIRD_ID } from "./testSupport";

const START = 1_000_000; // fake "now" in epoch ms
const STALL_MS = 20_000; // 10 s idle plus a 10 s countdown

beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(START);
});
afterEach(() => {
    vi.useRealTimers();
});

/** A hall with both players seated and round 1 running. */
function playingHall() {
    const creator = new FakeConnection();
    const joiner = new FakeConnection();
    const hall = new Hall("hall-code", CREATOR_ID, creator);
    hall.join(JOINER_ID, joiner);
    return { hall, creator, joiner };
}

describe("a hall waiting for its opponent", () => {
    test("seats the creator at seat 0, with no game yet", () => {
        const creator = new FakeConnection();
        const hall = new Hall("hall-code", CREATOR_ID, creator);
        expect(creator.sent).toEqual([{ t: "welcome", hall: "hall-code", seat: 0, waitingMs: null }]);
        expect(hall.status).toBe("waiting");
        hall.dispose();
    });

    test("refuses a tap before the opponent has joined", () => {
        const creator = new FakeConnection();
        const hall = new Hall("hall-code", CREATOR_ID, creator);
        hall.receive(creator, { t: "tap", dot: 3 });
        expect(creator.lastError()).toBe("not_allowed");
        hall.dispose();
    });

    test("cannot be joined once the creator has pressed Leave", () => {
        const creator = new FakeConnection();
        const joiner = new FakeConnection();
        const hall = new Hall("hall-code", CREATOR_ID, creator);
        hall.receive(creator, { t: "leave" });
        expect(creator.closed).toBe(true);
        expect(hall.join(JOINER_ID, joiner)).toBe("closed");
        expect(joiner.lastError()).toBe("hall_not_found");
        hall.dispose();
    });
});

describe("joining", () => {
    test("seats the joiner at seat 1 and starts round 1 with the creator to move", () => {
        const { hall, creator, joiner } = playingHall();
        expect(joiner.sent[0]).toEqual({ t: "welcome", hall: "hall-code", seat: 1, waitingMs: null });
        expect(hall.status).toBe("playing");
        for (const conn of [creator, joiner]) {
            const snapshot = conn.lastState()!;
            expect(snapshot.roundNumber).toBe(1);
            expect(snapshot.state.activePlayer).toBe(0);
            expect(snapshot.clock).not.toBeNull();
        }
        hall.dispose();
    });

    test("tells both screens who is online, who has left and the score", () => {
        const { hall, creator, joiner } = playingHall();
        const remote = { online: [true, true], left: [false, false], score: [0, 0], rematchRequestedBy: null };
        expect(creator.lastState()!.remote).toEqual(remote);
        expect(joiner.lastState()!.remote).toEqual(remote);
        hall.dispose();
    });

    test("stamps each state with the server's clock", () => {
        const { hall, creator } = playingHall();
        const message = creator.sent.filter((m) => m.t === "state")[0];
        expect(message.t === "state" && message.serverNow).toBe(START);
        hall.dispose();
    });

    test("tells a third visitor the room is full and does not seat them", () => {
        const { hall, creator, joiner } = playingHall();
        const third = new FakeConnection();
        const creatorStates = creator.stateCount();
        expect(hall.join(THIRD_ID, third)).toBe("full");
        expect(third.sent).toEqual([{ t: "error", code: "hall_full" }]);
        hall.receive(third, { t: "tap", dot: 1 });
        expect(creator.stateCount()).toBe(creatorStates);
        expect(joiner.lastState()!.remote!.online).toEqual([true, true]);
        hall.dispose();
    });
});

describe("taps", () => {
    test("a tap is the sender's own: the server takes the player from the seat", () => {
        const { hall, creator, joiner } = playingHall();
        hall.receive(creator, { t: "tap", dot: 5 });
        const snapshot = joiner.lastState()!;
        expect(snapshot.outcome).toEqual({ kind: "dot_added", dot: 5, nextPlayer: 1 });
        expect(snapshot.lastTap).toEqual({ player: 0, dot: 5 });
        hall.dispose();
    });

    test("a tap out of turn is refused by the engine and shown to both screens", () => {
        const { hall, creator, joiner } = playingHall();
        hall.receive(joiner, { t: "tap", dot: 2 });
        expect(creator.lastState()!.outcome).toEqual({ kind: "rejected", reason: "not_your_turn" });
        expect(joiner.lastState()!.outcome).toEqual({ kind: "rejected", reason: "not_your_turn" });
        hall.dispose();
    });

    test("create, join and ping are not the hall's to handle", () => {
        const { hall, creator } = playingHall();
        hall.receive(creator, { t: "create" });
        expect(creator.lastError()).toBe("bad_message");
        hall.receive(creator, { t: "join", hall: "somewhere" });
        expect(creator.lastError()).toBe("bad_message");
        hall.dispose();
    });

    test("rematch and decline wait for step 5.2d", () => {
        const { hall, creator } = playingHall();
        hall.receive(creator, { t: "rematch" });
        expect(creator.lastError()).toBe("not_allowed");
        hall.dispose();
    });
});

describe("the stall clock", () => {
    test("is kept by the server: a stalled player loses after 20 s and the opponent scores", () => {
        const { hall, creator, joiner } = playingHall();
        vi.advanceTimersByTime(STALL_MS);
        for (const conn of [creator, joiner]) {
            const snapshot = conn.lastState()!;
            expect(snapshot.state.result).toEqual({ kind: "loss", loser: 0, winner: 1, reason: "timeout" });
            expect(snapshot.remote!.score).toEqual([0, 1]);
        }
        hall.dispose();
    });

    test("counts a round once, however many refused events follow", () => {
        const { hall, creator, joiner } = playingHall();
        vi.advanceTimersByTime(STALL_MS);
        hall.receive(creator, { t: "tap", dot: 1 });
        hall.receive(joiner, { t: "tap", dot: 1 });
        expect(joiner.lastState()!.remote!.score).toEqual([0, 1]);
        hall.dispose();
    });
});

describe("leaving", () => {
    test("Leave in a live round is a loss: the other player wins and scores", () => {
        const { hall, creator, joiner } = playingHall();
        hall.receive(joiner, { t: "leave" });
        const snapshot = creator.lastState()!;
        expect(snapshot.state.result).toEqual({ kind: "loss", loser: 1, winner: 0, reason: "left" });
        expect(snapshot.remote!.score).toEqual([1, 0]);
        expect(snapshot.remote!.left).toEqual([false, true]);
        expect(joiner.closed).toBe(true);
        hall.dispose();
    });

    test("the other player is told once, and the hall stays open for them", () => {
        const { hall, creator, joiner } = playingHall();
        const before = creator.stateCount();
        hall.receive(joiner, { t: "leave" });
        expect(creator.stateCount()).toBe(before + 1);
        expect(hall.status).toBe("playing");
        hall.dispose();
    });

    test("Leave after the round has ended counts nothing more", () => {
        const { hall, creator, joiner } = playingHall();
        vi.advanceTimersByTime(STALL_MS);
        hall.receive(joiner, { t: "leave" });
        const snapshot = creator.lastState()!;
        expect(snapshot.remote!.score).toEqual([0, 1]);
        expect(snapshot.remote!.left).toEqual([false, true]);
        hall.dispose();
    });

    test("a player who has left cannot take the seat back", () => {
        const { hall, joiner } = playingHall();
        hall.receive(joiner, { t: "leave" });
        const again = new FakeConnection();
        expect(hall.join(JOINER_ID, again)).toBe("left");
        expect(again.lastError()).toBe("not_allowed");
        hall.dispose();
    });
});

describe("disconnecting and coming back", () => {
    test("a dropped connection shows the low-network flag but does not stop the clock", () => {
        const { hall, creator, joiner } = playingHall();
        hall.disconnect(creator);
        expect(joiner.lastState()!.remote!.online).toEqual([false, true]);
        vi.advanceTimersByTime(STALL_MS);
        // The disconnected player was the one to move, so it is exactly a stall.
        expect(joiner.lastState()!.state.result).toEqual({ kind: "loss", loser: 0, winner: 1, reason: "timeout" });
        hall.dispose();
    });

    test("the same player coming back takes the same seat and sees the current game", () => {
        const { hall, joiner } = playingHall();
        const first = new FakeConnection();
        const hall2 = hall;
        hall2.disconnect(joiner);
        expect(hall2.join(JOINER_ID, first)).toBe("reattached");
        expect(first.sent[0]).toEqual({ t: "welcome", hall: "hall-code", seat: 1, waitingMs: null });
        expect(first.lastState()!.remote!.online).toEqual([true, true]);
        hall.dispose();
    });

    test("the opponent's screen drops the low-network flag when they return", () => {
        const { hall, creator, joiner } = playingHall();
        hall.disconnect(joiner);
        expect(creator.lastState()!.remote!.online).toEqual([true, false]);
        hall.join(JOINER_ID, new FakeConnection());
        expect(creator.lastState()!.remote!.online).toEqual([true, true]);
        hall.dispose();
    });

    test("a second tab replaces the first, which is told and closed and then ignored", () => {
        const { hall, creator, joiner } = playingHall();
        const secondTab = new FakeConnection();
        expect(hall.join(JOINER_ID, secondTab)).toBe("reattached");
        expect(joiner.sent[joiner.sent.length - 1]).toEqual({ t: "closed", reason: "replaced" });
        expect(joiner.closed).toBe(true);
        const before = creator.stateCount();
        hall.receive(joiner, { t: "tap", dot: 1 }); // the old tab
        expect(creator.stateCount()).toBe(before);
        hall.disconnect(joiner); // the old tab's socket closing must not mark the player offline
        expect(creator.lastState()!.remote!.online).toEqual([true, true]);
        hall.dispose();
    });

    test("a creator who reloads before anyone joins keeps their seat", () => {
        const creator = new FakeConnection();
        const hall = new Hall("hall-code", CREATOR_ID, creator);
        hall.disconnect(creator);
        const again = new FakeConnection();
        expect(hall.join(CREATOR_ID, again)).toBe("reattached");
        expect(again.sent[0]).toEqual({ t: "welcome", hall: "hall-code", seat: 0, waitingMs: null });
        const joiner = new FakeConnection();
        expect(hall.join(JOINER_ID, joiner)).toBe("seated");
        expect(again.lastState()!.state.activePlayer).toBe(0);
        hall.dispose();
    });
});

describe("privacy and cleanup", () => {
    test("no player ID appears in anything sent to any screen", () => {
        const { hall, creator, joiner } = playingHall();
        hall.receive(creator, { t: "tap", dot: 4 });
        hall.disconnect(joiner);
        hall.join(JOINER_ID, new FakeConnection());
        const everything = JSON.stringify([...creator.sent, ...joiner.sent]);
        expect(everything.includes(CREATOR_ID)).toBe(false);
        expect(everything.includes(JOINER_ID)).toBe(false);
        hall.dispose();
    });

    test("dispose stops the clocks and closes the screens", () => {
        const { hall, creator, joiner } = playingHall();
        hall.dispose();
        expect(creator.closed).toBe(true);
        expect(joiner.closed).toBe(true);
        expect(vi.getTimerCount()).toBe(0);
    });
});
