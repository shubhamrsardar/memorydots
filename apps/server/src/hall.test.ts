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

    test("a rematch cannot be asked for while the round is still live", () => {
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

describe("the link", () => {
    const LINK_MS = 30_000;

    function waitingHall(onOver = vi.fn()) {
        const creator = new FakeConnection();
        const hall = new Hall("hall-code", CREATOR_ID, creator, { linkMs: LINK_MS, onOver });
        return { hall, creator, onOver };
    }

    test("tells the creator how long the link lasts", () => {
        const { hall, creator } = waitingHall();
        expect(creator.sent[0]).toEqual({ t: "welcome", hall: "hall-code", seat: 0, waitingMs: LINK_MS });
        hall.dispose();
    });

    test("expires after 30 s with nobody joined: the creator is told, and the hall is over once", () => {
        const { hall, creator, onOver } = waitingHall();
        vi.advanceTimersByTime(LINK_MS);
        expect(creator.sent[creator.sent.length - 1]).toEqual({ t: "closed", reason: "expired" });
        expect(creator.closed).toBe(true);
        expect(onOver).toHaveBeenCalledTimes(1);
        hall.dispose();
        expect(onOver).toHaveBeenCalledTimes(1);
    });

    test("cannot be joined after it has expired", () => {
        const { hall } = waitingHall();
        vi.advanceTimersByTime(LINK_MS);
        const joiner = new FakeConnection();
        expect(hall.join(JOINER_ID, joiner)).toBe("closed");
        expect(joiner.lastError()).toBe("hall_not_found");
    });

    test("joining before the end keeps the hall: the link no longer expires it", () => {
        const { hall, onOver } = waitingHall();
        vi.advanceTimersByTime(10_000);
        hall.join(JOINER_ID, new FakeConnection());
        vi.advanceTimersByTime(LINK_MS * 3);
        expect(onOver).not.toHaveBeenCalled();
        expect(hall.status).toBe("playing");
        hall.dispose();
    });

    test("the creator pressing Leave before anyone joins ends it at once and stops the timer", () => {
        const { hall, creator, onOver } = waitingHall();
        hall.receive(creator, { t: "leave" });
        expect(onOver).toHaveBeenCalledTimes(1);
        expect(vi.getTimerCount()).toBe(0);
    });

    test("a dropped connection alone does not end it early (decision 57)", () => {
        const { hall, creator, onOver } = waitingHall();
        hall.disconnect(creator);
        vi.advanceTimersByTime(LINK_MS - 1);
        expect(onOver).not.toHaveBeenCalled();
        vi.advanceTimersByTime(1);
        expect(onOver).toHaveBeenCalledTimes(1);
    });

    test("a creator who comes back is told how much of the link is left", () => {
        const { hall, creator } = waitingHall();
        vi.advanceTimersByTime(10_000);
        hall.disconnect(creator);
        const again = new FakeConnection();
        hall.join(CREATOR_ID, again);
        expect(again.sent[0]).toEqual({ t: "welcome", hall: "hall-code", seat: 0, waitingMs: 20_000 });
        hall.dispose();
    });

    test("the joiner is told no link time, since the game starts", () => {
        const { hall } = waitingHall();
        const joiner = new FakeConnection();
        hall.join(JOINER_ID, joiner);
        expect(joiner.sent[0]).toEqual({ t: "welcome", hall: "hall-code", seat: 1, waitingMs: null });
        hall.dispose();
    });
});

describe("the end of a hall", () => {
    test("is reached when both players have left, and not before", () => {
        const onOver = vi.fn();
        const creator = new FakeConnection();
        const joiner = new FakeConnection();
        const hall = new Hall("hall-code", CREATOR_ID, creator, { onOver });
        hall.join(JOINER_ID, joiner);
        hall.receive(joiner, { t: "leave" });
        expect(onOver).not.toHaveBeenCalled();
        hall.receive(creator, { t: "leave" });
        expect(onOver).toHaveBeenCalledTimes(1);
        expect(vi.getTimerCount()).toBe(0);
    });
});

describe("rematch", () => {
    /** Round 1 is over: the creator stalled out, so the joiner (seat 1) has won it. */
    function endedHall(onOver = vi.fn()) {
        const creator = new FakeConnection();
        const joiner = new FakeConnection();
        const hall = new Hall("hall-code", CREATOR_ID, creator, { onOver });
        hall.join(JOINER_ID, joiner);
        vi.advanceTimersByTime(STALL_MS);
        return { hall, creator, joiner, onOver };
    }

    test("a request is shown to both screens, with the round still over", () => {
        const { hall, creator, joiner } = endedHall();
        hall.receive(joiner, { t: "rematch" });
        for (const conn of [creator, joiner]) {
            const snapshot = conn.lastState()!;
            expect(snapshot.remote!.rematchRequestedBy).toBe(1);
            expect(snapshot.state.phase).toBe("ended");
            expect(snapshot.roundNumber).toBe(1);
        }
        hall.dispose();
    });

    test("asking twice says nothing new", () => {
        const { hall, creator, joiner } = endedHall();
        hall.receive(joiner, { t: "rematch" });
        const before = creator.stateCount();
        hall.receive(joiner, { t: "rematch" });
        expect(creator.stateCount()).toBe(before);
        hall.dispose();
    });

    test("approving starts round 2 with the other player to move, keeping the score", () => {
        const { hall, creator, joiner } = endedHall();
        hall.receive(joiner, { t: "rematch" });
        hall.receive(creator, { t: "rematch" });
        for (const conn of [creator, joiner]) {
            const snapshot = conn.lastState()!;
            expect(snapshot.roundNumber).toBe(2);
            expect(snapshot.state.phase).toBe("add"); // a fresh round: nothing to replay yet, the first player adds a dot
            expect(snapshot.state.activePlayer).toBe(1); // the starter alternates
            expect(snapshot.clock).not.toBeNull();
            expect(snapshot.remote!.rematchRequestedBy).toBeNull();
            expect(snapshot.remote!.score).toEqual([0, 1]);
        }
        hall.dispose();
    });

    test("the starter alternates again in round 3, and each round is scored once", () => {
        const { hall, creator, joiner } = endedHall();
        hall.receive(joiner, { t: "rematch" });
        hall.receive(creator, { t: "rematch" });
        vi.advanceTimersByTime(STALL_MS); // seat 1 was to move and stalls out: seat 0 wins round 2
        expect(creator.lastState()!.remote!.score).toEqual([1, 1]);
        hall.receive(creator, { t: "rematch" });
        hall.receive(joiner, { t: "rematch" });
        const snapshot = joiner.lastState()!;
        expect(snapshot.roundNumber).toBe(3);
        expect(snapshot.state.activePlayer).toBe(0);
        expect(snapshot.remote!.score).toEqual([1, 1]);
        hall.dispose();
    });

    test("declining ends the game for both: they are told and disconnected, and the hall is over", () => {
        const { hall, creator, joiner, onOver } = endedHall();
        hall.receive(joiner, { t: "rematch" });
        hall.receive(creator, { t: "decline" });
        for (const conn of [creator, joiner]) {
            expect(conn.sent[conn.sent.length - 1]).toEqual({ t: "closed", reason: "declined" });
            expect(conn.closed).toBe(true);
        }
        expect(onOver).toHaveBeenCalledTimes(1);
        expect(vi.getTimerCount()).toBe(0);
    });

    test("there is nothing to decline unless the other player has asked", () => {
        const { hall, creator, joiner } = endedHall();
        hall.receive(creator, { t: "decline" });
        expect(creator.lastError()).toBe("not_allowed");
        hall.receive(joiner, { t: "rematch" });
        hall.receive(joiner, { t: "decline" }); // their own request
        expect(joiner.lastError()).toBe("not_allowed");
        expect(hall.status).toBe("playing");
        hall.dispose();
    });

    test("cannot be asked for once the other player has left", () => {
        const { hall, creator, joiner } = endedHall();
        hall.receive(joiner, { t: "leave" });
        hall.receive(creator, { t: "rematch" });
        expect(creator.lastError()).toBe("not_allowed");
        hall.dispose();
    });

    test("a pending request is dropped when either player leaves", () => {
        const { hall, creator, joiner } = endedHall();
        hall.receive(joiner, { t: "rematch" });
        hall.receive(joiner, { t: "leave" });
        expect(creator.lastState()!.remote!.rematchRequestedBy).toBeNull();
        expect(creator.lastState()!.remote!.left).toEqual([false, true]);
        hall.dispose();
    });

    test("a player who was offline sees the request when they come back", () => {
        const { hall, creator, joiner } = endedHall();
        hall.disconnect(creator);
        hall.receive(joiner, { t: "rematch" });
        const back = new FakeConnection();
        hall.join(CREATOR_ID, back);
        expect(back.lastState()!.remote!.rematchRequestedBy).toBe(1);
        hall.receive(back, { t: "rematch" });
        expect(back.lastState()!.roundNumber).toBe(2);
        hall.dispose();
    });
});

describe("a hall nobody is in", () => {
    const ABANDON_MS = 120_000;

    function abandonable(onOver = vi.fn()) {
        const creator = new FakeConnection();
        const joiner = new FakeConnection();
        const hall = new Hall("hall-code", CREATOR_ID, creator, { abandonMs: ABANDON_MS, onOver });
        hall.join(JOINER_ID, joiner);
        return { hall, creator, joiner, onOver };
    }

    test("is dropped once nobody has been connected for the set time", () => {
        const { hall, creator, joiner, onOver } = abandonable();
        hall.disconnect(creator);
        hall.disconnect(joiner);
        vi.advanceTimersByTime(ABANDON_MS - 1);
        expect(onOver).not.toHaveBeenCalled();
        vi.advanceTimersByTime(1);
        expect(onOver).toHaveBeenCalledTimes(1);
        expect(vi.getTimerCount()).toBe(0);
    });

    test("is kept while even one player is connected", () => {
        const { hall, creator, onOver } = abandonable();
        hall.disconnect(creator);
        vi.advanceTimersByTime(ABANDON_MS * 5);
        expect(onOver).not.toHaveBeenCalled();
        hall.dispose();
    });

    test("is kept if someone comes back in time, and the clock starts afresh the next time", () => {
        const { hall, creator, joiner, onOver } = abandonable();
        hall.disconnect(creator);
        hall.disconnect(joiner);
        vi.advanceTimersByTime(ABANDON_MS - 1_000);
        hall.join(CREATOR_ID, new FakeConnection());
        vi.advanceTimersByTime(ABANDON_MS * 2);
        expect(onOver).not.toHaveBeenCalled();
        hall.dispose();
    });

    test("counts a player who has left as gone: the other one dropping is enough", () => {
        const { hall, creator, joiner, onOver } = abandonable();
        hall.receive(joiner, { t: "leave" });
        hall.disconnect(creator);
        vi.advanceTimersByTime(ABANDON_MS);
        expect(onOver).toHaveBeenCalledTimes(1);
    });

    test("never happens when no time is set", () => {
        const creator = new FakeConnection();
        const joiner = new FakeConnection();
        const onOver = vi.fn();
        const hall = new Hall("hall-code", CREATOR_ID, creator, { onOver });
        hall.join(JOINER_ID, joiner);
        hall.disconnect(creator);
        hall.disconnect(joiner);
        vi.advanceTimersByTime(ABANDON_MS * 10);
        expect(onOver).not.toHaveBeenCalled();
        hall.dispose();
    });
});
