import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { HallRegistry } from "./registry";
import { SlidingWindowLimiter } from "./rateLimit";
import { SocketSession } from "./socketSession";
import type { SocketSessionOptions } from "./socketSession";
import { CREATOR_ID, FakeSocket, JOINER_ID, THIRD_ID } from "./testSupport";

let registry: HallRegistry;
let limiter: SlidingWindowLimiter;

beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(1_000_000);
    registry = new HallRegistry({ maxWaitingHalls: 100, maxHalls: 100 });
    limiter = new SlidingWindowLimiter(5, 600_000);
});
afterEach(() => {
    registry.dispose();
    vi.useRealTimers();
});

const hello = (id: string) => JSON.stringify({ t: "hello", id });
const msg = (m: object) => JSON.stringify(m);

/** A socket with a session on it, already introduced. */
function connect(id: string, over: Partial<SocketSessionOptions> = {}, introduce = true) {
    const socket = new FakeSocket();
    const session = new SocketSession(socket, registry, { ip: "1.1.1.1", createLimiter: limiter, ...over });
    if (introduce) session.onText(hello(id));
    return { socket, session };
}

/** Two players in a started game; returns their connections and the hall code. */
function startedGame() {
    const a = connect(CREATOR_ID);
    a.session.onText(msg({ t: "create" }));
    const code = (a.socket.messages()[0] as { hall: string }).hall;
    const b = connect(JOINER_ID);
    b.session.onText(msg({ t: "join", hall: code }));
    return { a, b, code };
}

describe("introducing itself", () => {
    test("is dropped if it says nothing within 5 seconds", () => {
        const { socket } = connect(CREATOR_ID, {}, false);
        vi.advanceTimersByTime(4_999);
        expect(socket.closed).toBe(false);
        vi.advanceTimersByTime(1);
        expect(socket.closed).toBe(true);
    });

    test("is dropped at once if its first message is anything but a valid hello", () => {
        for (const first of [msg({ t: "create" }), msg({ t: "hello", id: "short" }), "not json", msg({ t: "tap", dot: 1 })]) {
            const { socket, session } = connect(CREATOR_ID, {}, false);
            session.onText(first);
            expect(socket.closed).toBe(true);
        }
        expect(registry.size).toBe(0);
    });

    test("stays open after a valid hello, with nothing to say back", () => {
        const { socket } = connect(CREATOR_ID);
        vi.advanceTimersByTime(60_000);
        expect(socket.closed).toBe(false);
        expect(socket.sent).toEqual([]);
        expect(vi.getTimerCount()).toBe(0);
    });

    test("cannot change who it is with a second hello", () => {
        const { socket, session } = connect(CREATOR_ID);
        session.onText(hello(JOINER_ID));
        expect(socket.last()).toEqual({ t: "error", code: "bad_message" });
        session.onText(msg({ t: "create" }));
        expect(registry.hasHall(CREATOR_ID)).toBe(true);
        expect(registry.hasHall(JOINER_ID)).toBe(false);
    });
});

describe("messages", () => {
    test("an unreadable message is answered with an error, and the connection stays", () => {
        const { socket, session } = connect(CREATOR_ID);
        session.onText("{{ nope");
        session.onText(msg({ t: "dance" }));
        session.onText("x".repeat(600));
        expect(socket.messages()).toEqual([
            { t: "error", code: "bad_message" },
            { t: "error", code: "bad_message" },
            { t: "error", code: "bad_message" },
        ]);
        expect(socket.closed).toBe(false);
    });

    test("ten bad messages end the connection", () => {
        const { socket, session } = connect(CREATOR_ID);
        for (let i = 0; i < 9; i++) session.onText("nope");
        expect(socket.closed).toBe(false);
        session.onText("nope");
        expect(socket.closed).toBe(true);
    });

    test("a flood is cut off: 20 at once is fine, the 21st ends the connection", () => {
        const { socket, session } = connect(CREATOR_ID); // the hello used one of the 20
        for (let i = 0; i < 19; i++) session.onText(msg({ t: "ping", at: i }));
        expect(socket.closed).toBe(false);
        session.onText(msg({ t: "ping", at: 99 }));
        expect(socket.closed).toBe(true);
    });

    test("a steady pace of 20 a second is never cut off", () => {
        const { socket, session } = connect(CREATOR_ID);
        for (let i = 0; i < 200; i++) {
            vi.advanceTimersByTime(50);
            session.onText(msg({ t: "ping", at: i }));
        }
        expect(socket.closed).toBe(false);
    });

    test("nothing is processed after the connection has closed", () => {
        const { socket, session } = connect(CREATOR_ID);
        session.close();
        session.onText(msg({ t: "ping", at: 1 }));
        expect(socket.sent).toEqual([]);
    });
});

describe("playing through it", () => {
    test("create and join are answered as JSON on each socket", () => {
        const { a, b, code } = startedGame();
        expect(a.socket.messages()[0]).toEqual({ t: "welcome", hall: code, seat: 0, waitingMs: 30_000 });
        expect(b.socket.messages()[0]).toEqual({ t: "welcome", hall: code, seat: 1, waitingMs: null });
        expect((b.socket.last() as { t: string }).t).toBe("state");
    });

    test("a tap from one screen reaches the other as a state", () => {
        const { a, b } = startedGame();
        a.session.onText(msg({ t: "tap", dot: 6 }));
        const state = b.socket.last() as { t: string; snapshot: { lastTap: unknown } };
        expect(state.t).toBe("state");
        expect(state.snapshot.lastTap).toEqual({ player: 0, dot: 6 });
    });

    test("the browser ID is never written to any socket", () => {
        const { a, b } = startedGame();
        a.session.onText(msg({ t: "tap", dot: 6 }));
        const everything = [...a.socket.sent, ...b.socket.sent].join("");
        expect(everything.includes(CREATOR_ID)).toBe(false);
        expect(everything.includes(JOINER_ID)).toBe(false);
    });

    test("a socket that closes marks the player offline for the opponent", () => {
        const { a, b } = startedGame();
        b.session.onClose();
        const state = a.socket.last() as { snapshot: { remote: { online: boolean[] } } };
        expect(state.snapshot.remote.online).toEqual([true, false]);
    });

    test("a hall that closes the connection (Leave) closes the socket", () => {
        const { b } = startedGame();
        b.session.onText(msg({ t: "leave" }));
        expect(b.socket.closed).toBe(true);
    });

    test("a second connection for the same player replaces the first, which is told and closed", () => {
        const { a, code } = startedGame();
        const again = connect(CREATOR_ID);
        again.session.onText(msg({ t: "join", hall: code }));
        expect(a.socket.last()).toEqual({ t: "closed", reason: "replaced" });
        expect(a.socket.closed).toBe(true);
        expect(again.socket.messages()[0]).toEqual({ t: "welcome", hall: code, seat: 0, waitingMs: null });
    });

    test("a message from a connection in no hall is refused", () => {
        const { socket, session } = connect(THIRD_ID);
        session.onText(msg({ t: "tap", dot: 1 }));
        expect(socket.last()).toEqual({ t: "error", code: "not_allowed" });
    });
});

describe("opening halls", () => {
    const id = (n: number) => `player-${String(n).padStart(2, "0")}-0123456789abcdef`;

    test("one address may open five halls in ten minutes, then is told the servers are busy", () => {
        for (let n = 1; n <= 5; n++) {
            const { socket, session } = connect(id(n));
            session.onText(msg({ t: "create" }));
            expect((socket.last() as { t: string }).t).toBe("welcome");
        }
        const sixth = connect(id(6));
        sixth.session.onText(msg({ t: "create" }));
        expect(sixth.socket.last()).toEqual({ t: "error", code: "busy" });
        expect(registry.size).toBe(5);
    });

    test("a different address is not affected", () => {
        for (let n = 1; n <= 5; n++) connect(id(n)).session.onText(msg({ t: "create" }));
        const other = connect(id(9), { ip: "2.2.2.2" });
        other.session.onText(msg({ t: "create" }));
        expect((other.socket.last() as { t: string }).t).toBe("welcome");
    });

    test("opens again after the ten minutes", () => {
        for (let n = 1; n <= 5; n++) connect(id(n)).session.onText(msg({ t: "create" }));
        vi.advanceTimersByTime(600_001);
        const next = connect(id(7));
        next.session.onText(msg({ t: "create" }));
        expect((next.socket.last() as { t: string }).t).toBe("welcome");
    });

    test("a request the server turns down because it is full does not use the allowance up", () => {
        registry.dispose();
        registry = new HallRegistry({ maxHalls: 1 });
        const holder = connect(id(1));
        holder.session.onText(msg({ t: "create" })); // takes the only slot
        for (let n = 2; n <= 12; n++) {
            const turnedDown = connect(id(n));
            turnedDown.session.onText(msg({ t: "create" }));
            expect(turnedDown.socket.last()).toEqual({ t: "error", code: "busy" });
        }
        // Room frees up: the address has only used one of its five.
        holder.session.onText(msg({ t: "leave" }));
        const next = connect(id(13));
        next.session.onText(msg({ t: "create" }));
        expect((next.socket.last() as { t: string }).t).toBe("welcome");
    });

    test("asking again for the hall a player already has costs nothing (Strict Mode, a reload)", () => {
        const first = connect(CREATOR_ID);
        for (let i = 0; i < 5; i++) first.session.onText(msg({ t: "create" })); // one hall, asked for five times
        for (let n = 1; n <= 3; n++) connect(id(n)).session.onText(msg({ t: "create" })); // 3 more: 4 allowed so far
        first.session.onText(msg({ t: "create" })); // still free
        const fifth = connect(id(5));
        fifth.session.onText(msg({ t: "create" })); // the fifth new hall: allowed
        expect((fifth.socket.last() as { t: string }).t).toBe("welcome");
        const sixth = connect(id(6));
        sixth.session.onText(msg({ t: "create" })); // the sixth: refused
        expect(sixth.socket.last()).toEqual({ t: "error", code: "busy" });
        expect(registry.size).toBe(5);
    });
});
