import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { isHallCode } from "@memorydots/session";
import { HallRegistry } from "./registry";
import { CREATOR_ID, FakeConnection, JOINER_ID, THIRD_ID } from "./testSupport";

const LINK_MS = 30_000;

let registry: HallRegistry;
beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(1_000_000);
    registry = new HallRegistry();
});
afterEach(() => {
    registry.dispose();
    vi.useRealTimers();
});

const id = (n: number) => `player-${String(n).padStart(2, "0")}-0123456789abcdef`;

/** Opens a hall for the creator and returns its code. */
function open(conn: FakeConnection, playerId = CREATOR_ID): string {
    registry.handle(conn, playerId, { t: "create" });
    const welcome = conn.sent[0];
    if (welcome.t !== "welcome") throw new Error("no welcome");
    return welcome.hall;
}

describe("creating a hall", () => {
    test("seats the creator and answers with a code and the time the link lasts", () => {
        const creator = new FakeConnection();
        const code = open(creator);
        expect(isHallCode(code)).toBe(true);
        expect(creator.sent[0]).toEqual({ t: "welcome", hall: code, seat: 0, waitingMs: LINK_MS });
        expect(registry.size).toBe(1);
        expect(registry.waitingCount).toBe(1);
    });

    test("the code is not the player's ID, and no ID is ever sent", () => {
        const creator = new FakeConnection();
        const code = open(creator);
        expect(code.includes(CREATOR_ID)).toBe(false);
        expect(JSON.stringify(creator.sent).includes(CREATOR_ID)).toBe(false);
    });

    test("retries when the code is already taken", () => {
        const codes = ["aaaa2222", "aaaa2222", "bbbb3333"];
        registry = new HallRegistry({ makeCode: () => codes.shift()! });
        const first = new FakeConnection();
        const second = new FakeConnection();
        expect(open(first, id(1))).toBe("aaaa2222");
        expect(open(second, id(2))).toBe("bbbb3333");
        expect(registry.size).toBe(2);
    });

    test("a creator asking twice (Strict Mode, a reload) gets the same hall, not a second one", () => {
        const first = new FakeConnection();
        const code = open(first);
        vi.advanceTimersByTime(5_000);
        const second = new FakeConnection();
        registry.handle(second, CREATOR_ID, { t: "create" });
        expect(registry.size).toBe(1);
        expect(second.sent[0]).toEqual({ t: "welcome", hall: code, seat: 0, waitingMs: LINK_MS - 5_000 });
        expect(first.sent[first.sent.length - 1]).toEqual({ t: "closed", reason: "replaced" });
    });

    test("asking again does not give the link more time", () => {
        const first = new FakeConnection();
        open(first);
        vi.advanceTimersByTime(20_000);
        registry.handle(new FakeConnection(), CREATOR_ID, { t: "create" });
        vi.advanceTimersByTime(10_000);
        expect(registry.size).toBe(0);
    });

    test("a player who is in a game cannot open another hall", () => {
        const creator = new FakeConnection();
        const code = open(creator);
        registry.handle(new FakeConnection(), JOINER_ID, { t: "join", hall: code });
        const again = new FakeConnection();
        registry.handle(again, CREATOR_ID, { t: "create" });
        expect(again.lastError()).toBe("not_allowed");
        expect(registry.size).toBe(1);
    });

    test("an invalid player ID is refused", () => {
        const conn = new FakeConnection();
        registry.handle(conn, "short", { t: "create" });
        expect(conn.lastError()).toBe("bad_message");
        expect(registry.size).toBe(0);
    });
});

describe("joining a hall", () => {
    test("seats the joiner and starts the game for both", () => {
        const creator = new FakeConnection();
        const joiner = new FakeConnection();
        const code = open(creator);
        registry.handle(joiner, JOINER_ID, { t: "join", hall: code });
        expect(joiner.sent[0]).toEqual({ t: "welcome", hall: code, seat: 1, waitingMs: null });
        expect(creator.lastState()!.state.activePlayer).toBe(0);
        expect(joiner.lastState()!.roundNumber).toBe(1);
        expect(registry.waitingCount).toBe(0);
        expect(registry.size).toBe(1);
    });

    test("an unknown code is not found", () => {
        const joiner = new FakeConnection();
        registry.handle(joiner, JOINER_ID, { t: "join", hall: "nothere1" });
        expect(joiner.lastError()).toBe("hall_not_found");
    });

    test("an expired link is not found, and frees the slot", () => {
        const creator = new FakeConnection();
        const code = open(creator);
        vi.advanceTimersByTime(LINK_MS);
        expect(registry.size).toBe(0);
        const joiner = new FakeConnection();
        registry.handle(joiner, JOINER_ID, { t: "join", hall: code });
        expect(joiner.lastError()).toBe("hall_not_found");
    });

    test("a third visitor is told the room is full", () => {
        const creator = new FakeConnection();
        const code = open(creator);
        registry.handle(new FakeConnection(), JOINER_ID, { t: "join", hall: code });
        const third = new FakeConnection();
        registry.handle(third, THIRD_ID, { t: "join", hall: code });
        expect(third.lastError()).toBe("hall_full");
    });

    test("the creator opening their own link takes their seat back, and does not start a game with themselves", () => {
        const creator = new FakeConnection();
        const code = open(creator);
        const secondTab = new FakeConnection();
        registry.handle(secondTab, CREATOR_ID, { t: "join", hall: code });
        expect(secondTab.sent[0]).toEqual({ t: "welcome", hall: code, seat: 0, waitingMs: LINK_MS });
        expect(registry.waitingCount).toBe(1);
        expect(secondTab.lastState()).toBeNull();
    });

    test("a player in one hall cannot join another", () => {
        const a = open(new FakeConnection(), id(1));
        const b = open(new FakeConnection(), id(2));
        const conn = new FakeConnection();
        registry.handle(conn, id(1), { t: "join", hall: b });
        expect(conn.lastError()).toBe("not_allowed");
        expect(a === b).toBe(false);
    });
});

describe("the caps", () => {
    test("allows only three halls to wait at once, then says the servers are busy", () => {
        for (let n = 1; n <= 3; n++) open(new FakeConnection(), id(n));
        const fourth = new FakeConnection();
        registry.handle(fourth, id(4), { t: "create" });
        expect(fourth.lastError()).toBe("busy");
        expect(registry.size).toBe(3);
    });

    test("a hall that has started playing stops counting as waiting", () => {
        const codes: string[] = [];
        for (let n = 1; n <= 3; n++) codes.push(open(new FakeConnection(), id(n)));
        registry.handle(new FakeConnection(), id(10), { t: "join", hall: codes[0] });
        const fourth = new FakeConnection();
        registry.handle(fourth, id(4), { t: "create" });
        expect(fourth.sent[0].t).toBe("welcome");
        expect(registry.size).toBe(4);
        expect(registry.waitingCount).toBe(3);
    });

    test("allows ten halls in all, then says the servers are busy", () => {
        // Seat each creator with a joiner so no hall is waiting, to reach the total cap.
        for (let n = 1; n <= 10; n++) {
            const code = open(new FakeConnection(), id(n));
            registry.handle(new FakeConnection(), id(n + 50), { t: "join", hall: code });
        }
        expect(registry.size).toBe(10);
        const eleventh = new FakeConnection();
        registry.handle(eleventh, id(11), { t: "create" });
        expect(eleventh.lastError()).toBe("busy");
    });

    test("the caps can be set", () => {
        registry = new HallRegistry({ maxHalls: 1 });
        open(new FakeConnection(), id(1));
        const second = new FakeConnection();
        registry.handle(second, id(2), { t: "create" });
        expect(second.lastError()).toBe("busy");
    });

    test("an expired link gives its slot back", () => {
        for (let n = 1; n <= 3; n++) open(new FakeConnection(), id(n));
        vi.advanceTimersByTime(LINK_MS);
        const next = new FakeConnection();
        registry.handle(next, id(4), { t: "create" });
        expect(next.sent[0].t).toBe("welcome");
    });

    test("a creator leaving before anyone joins gives the slot back", () => {
        const creator = new FakeConnection();
        open(creator, id(1));
        registry.handle(creator, id(1), { t: "leave" });
        expect(registry.size).toBe(0);
        expect(vi.getTimerCount()).toBe(0);
    });

    test("a hall everyone has left gives its slot back", () => {
        const creator = new FakeConnection();
        const joiner = new FakeConnection();
        const code = open(creator);
        registry.handle(joiner, JOINER_ID, { t: "join", hall: code });
        registry.handle(joiner, JOINER_ID, { t: "leave" });
        expect(registry.size).toBe(1);
        registry.handle(creator, CREATOR_ID, { t: "leave" });
        expect(registry.size).toBe(0);
    });

    test("a player who has left can open a new hall", () => {
        const creator = new FakeConnection();
        const joiner = new FakeConnection();
        const code = open(creator);
        registry.handle(joiner, JOINER_ID, { t: "join", hall: code });
        registry.handle(creator, CREATOR_ID, { t: "leave" });
        const fresh = new FakeConnection();
        registry.handle(fresh, CREATOR_ID, { t: "create" });
        expect(fresh.sent[0].t).toBe("welcome");
        expect(registry.size).toBe(2);
    });
});

describe("routing", () => {
    test("a tap goes to the hall the connection sits in, as that seat", () => {
        const creator = new FakeConnection();
        const joiner = new FakeConnection();
        const code = open(creator);
        registry.handle(joiner, JOINER_ID, { t: "join", hall: code });
        registry.handle(creator, CREATOR_ID, { t: "tap", dot: 6 });
        expect(joiner.lastState()!.lastTap).toEqual({ player: 0, dot: 6 });
    });

    test("a message from a connection that is in no hall is refused", () => {
        const stray = new FakeConnection();
        registry.handle(stray, CREATOR_ID, { t: "tap", dot: 1 });
        expect(stray.lastError()).toBe("not_allowed");
    });

    test("ping is answered with the server's clock", () => {
        const conn = new FakeConnection();
        registry.handle(conn, CREATOR_ID, { t: "ping", at: 42 });
        expect(conn.sent).toEqual([{ t: "pong", at: 42, serverNow: 1_000_000 }]);
    });

    test("a closed connection marks the player offline for the opponent", () => {
        const creator = new FakeConnection();
        const joiner = new FakeConnection();
        const code = open(creator);
        registry.handle(joiner, JOINER_ID, { t: "join", hall: code });
        registry.disconnect(joiner);
        expect(creator.lastState()!.remote!.online).toEqual([true, false]);
    });

    test("a returning player, through the same link, gets the game back", () => {
        const creator = new FakeConnection();
        const joiner = new FakeConnection();
        const code = open(creator);
        registry.handle(joiner, JOINER_ID, { t: "join", hall: code });
        registry.disconnect(joiner);
        const back = new FakeConnection();
        registry.handle(back, JOINER_ID, { t: "join", hall: code });
        expect(back.sent[0]).toEqual({ t: "welcome", hall: code, seat: 1, waitingMs: null });
        expect(back.lastState()!.remote!.online).toEqual([true, true]);
    });

    test("dispose stops every clock", () => {
        open(new FakeConnection());
        registry.dispose();
        expect(vi.getTimerCount()).toBe(0);
    });
});

describe("rematch and closing, through the registry", () => {
    /** Both seated, then round 1 left to run out so there is a result. */
    function endedGame() {
        const creator = new FakeConnection();
        const joiner = new FakeConnection();
        const code = open(creator);
        registry.handle(joiner, JOINER_ID, { t: "join", hall: code });
        vi.advanceTimersByTime(20_000);
        return { creator, joiner, code };
    }

    test("a request and its approval start round 2", () => {
        const { creator, joiner } = endedGame();
        registry.handle(joiner, JOINER_ID, { t: "rematch" });
        registry.handle(creator, CREATOR_ID, { t: "rematch" });
        expect(creator.lastState()!.roundNumber).toBe(2);
        expect(joiner.lastState()!.state.activePlayer).toBe(1);
    });

    test("a decline closes the hall and frees its slot, and the link is gone", () => {
        const { creator, joiner, code } = endedGame();
        registry.handle(joiner, JOINER_ID, { t: "rematch" });
        registry.handle(creator, CREATOR_ID, { t: "decline" });
        expect(registry.size).toBe(0);
        const late = new FakeConnection();
        registry.handle(late, JOINER_ID, { t: "join", hall: code });
        expect(late.lastError()).toBe("hall_not_found");
    });

    test("players can open a new hall right after a decline", () => {
        const { creator, joiner } = endedGame();
        registry.handle(joiner, JOINER_ID, { t: "rematch" });
        registry.handle(creator, CREATOR_ID, { t: "decline" });
        const fresh = new FakeConnection();
        registry.handle(fresh, CREATOR_ID, { t: "create" });
        expect(fresh.sent[0].t).toBe("welcome");
    });

    test("a hall nobody is connected to is dropped after two minutes, and not before", () => {
        const { creator, joiner } = endedGame();
        registry.disconnect(creator);
        registry.disconnect(joiner);
        vi.advanceTimersByTime(119_999);
        expect(registry.size).toBe(1);
        vi.advanceTimersByTime(1);
        expect(registry.size).toBe(0);
    });
});

describe("things the connection layer relies on", () => {
    test("hasHall is true for a player in a hall, and false once they have left or never joined", () => {
        const creator = new FakeConnection();
        const code = open(creator);
        expect(registry.hasHall(CREATOR_ID)).toBe(true);
        expect(registry.hasHall(JOINER_ID)).toBe(false);
        registry.handle(new FakeConnection(), JOINER_ID, { t: "join", hall: code });
        registry.handle(creator, CREATOR_ID, { t: "leave" });
        expect(registry.hasHall(CREATOR_ID)).toBe(false);
        expect(registry.hasHall(JOINER_ID)).toBe(true);
    });

    test("a hello that reaches the registry is refused: identity is settled earlier, once", () => {
        const conn = new FakeConnection();
        registry.handle(conn, CREATOR_ID, { t: "hello", id: JOINER_ID });
        expect(conn.lastError()).toBe("bad_message");
    });
});
