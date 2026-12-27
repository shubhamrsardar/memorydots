import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { serverNote, watchServer } from "./serverWake";
import type { ServerHealth } from "./serverWake";

const URL = "https://game.test/health";

beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(1_000_000);
});
afterEach(() => {
    vi.useRealTimers();
});

const answer = (ok: boolean, body = "ok", status = 200) => () =>
    Promise.resolve({ ok, status, text: () => Promise.resolve(body) } as Response);

function watch(fetchFn: typeof fetch, options = {}) {
    const seen: ServerHealth[] = [];
    const stop = watchServer(URL, (h) => seen.push(h), { fetchFn, ...options });
    return { seen, stop };
}

describe("watchServer", () => {
    test("a quick good answer goes from checking to ready, without ever saying it is waking", async () => {
        const fetchFn = vi.fn(answer(true));
        const { seen } = watch(fetchFn as unknown as typeof fetch);
        await vi.advanceTimersByTimeAsync(10_000);
        expect(seen).toEqual(["checking", "ready"]);
        expect(fetchFn.mock.calls.length).toBe(1); // and it stops asking once the server is ready
    });

    test("asks the health address, without using a cached answer", async () => {
        const fetchFn = vi.fn((_url: string, _init?: RequestInit) => answer(true)());
        watch(fetchFn as unknown as typeof fetch);
        await vi.advanceTimersByTimeAsync(0);
        expect(fetchFn.mock.calls[0][0]).toBe(URL);
        expect(fetchFn.mock.calls[0][1]).toMatchObject({ cache: "no-store" });
    });

    test("says waking after 3 seconds without an answer, then ready when it comes", async () => {
        let release: (r: Response) => void = () => {};
        const fetchFn = vi.fn(() => new Promise<Response>((resolve) => (release = resolve)));
        const { seen } = watch(fetchFn as unknown as typeof fetch);
        await vi.advanceTimersByTimeAsync(2_999);
        expect(seen).toEqual(["checking"]);
        await vi.advanceTimersByTimeAsync(1);
        expect(seen).toEqual(["checking", "waking"]);
        release({ ok: true, text: () => Promise.resolve("ok") } as Response);
        await vi.advanceTimersByTimeAsync(0);
        expect(seen).toEqual(["checking", "waking", "ready"]);
    });

    test("a failure, a bad status and a wrong body are all 'not yet', retried every 3 seconds until good", async () => {
        const replies = [
            () => Promise.reject(new TypeError("network")),
            answer(false, "starting up", 503),
            answer(true, "<html>waking up</html>"),
            answer(true),
        ];
        const fetchFn = vi.fn(() => replies.shift()!());
        const { seen } = watch(fetchFn as unknown as typeof fetch);
        await vi.advanceTimersByTimeAsync(0);
        expect(fetchFn.mock.calls.length).toBe(1);
        await vi.advanceTimersByTimeAsync(3_000);
        expect(fetchFn.mock.calls.length).toBe(2);
        await vi.advanceTimersByTimeAsync(3_000);
        expect(fetchFn.mock.calls.length).toBe(3);
        await vi.advanceTimersByTimeAsync(3_000);
        expect(fetchFn.mock.calls.length).toBe(4);
        expect(seen).toEqual(["checking", "waking", "ready"]);
    });

    test("an attempt that hangs is cut off after 10 seconds and tried again", async () => {
        let signals: AbortSignal[] = [];
        const fetchFn = vi.fn((_url: string, init?: RequestInit) => {
            signals.push(init!.signal!);
            return new Promise<Response>((_, reject) => init!.signal!.addEventListener("abort", () => reject(new Error("aborted"))));
        });
        watch(fetchFn as unknown as typeof fetch);
        await vi.advanceTimersByTimeAsync(9_999);
        expect(signals[0].aborted).toBe(false);
        await vi.advanceTimersByTimeAsync(1);
        expect(signals[0].aborted).toBe(true);
        await vi.advanceTimersByTimeAsync(3_000);
        expect(fetchFn.mock.calls.length).toBe(2);
    });

    test("gives up after 90 seconds and says unreachable, then stops asking", async () => {
        const fetchFn = vi.fn(() => Promise.reject(new TypeError("network")));
        const { seen } = watch(fetchFn as unknown as typeof fetch);
        await vi.advanceTimersByTimeAsync(95_000);
        expect(seen).toEqual(["checking", "waking", "unreachable"]);
        const count = fetchFn.mock.calls.length;
        await vi.advanceTimersByTimeAsync(60_000);
        expect(fetchFn.mock.calls.length).toBe(count);
    });

    test("stopping cancels everything: no more questions and no more reports", async () => {
        const fetchFn = vi.fn(() => Promise.reject(new TypeError("network")));
        const { seen, stop } = watch(fetchFn as unknown as typeof fetch);
        await vi.advanceTimersByTimeAsync(4_000);
        stop();
        const count = fetchFn.mock.calls.length;
        const reported = seen.length;
        await vi.advanceTimersByTimeAsync(120_000);
        expect(fetchFn.mock.calls.length).toBe(count);
        expect(seen.length).toBe(reported);
        expect(vi.getTimerCount()).toBe(0);
    });

    test("a good answer that arrives after stopping is ignored", async () => {
        let release: (r: Response) => void = () => {};
        const fetchFn = vi.fn(() => new Promise<Response>((resolve) => (release = resolve)));
        const { seen, stop } = watch(fetchFn as unknown as typeof fetch);
        stop();
        release({ ok: true, text: () => Promise.resolve("ok") } as Response);
        await vi.advanceTimersByTimeAsync(0);
        expect(seen).toEqual(["checking"]);
    });
});

describe("serverNote", () => {
    test("says nothing while checking and when the server is ready", () => {
        expect(serverNote("checking", true)).toBeNull();
        expect(serverNote("ready", true)).toBeNull();
    });

    test("says the server is waking up, or cannot be reached", () => {
        expect(serverNote("waking", true)).toBe("Waking the server for Remote, about a minute");
        expect(serverNote("unreachable", true)).toMatch(/can't reach the server/i);
    });

    test("offline comes first, whatever the server's state", () => {
        for (const health of ["checking", "waking", "ready", "unreachable"] as const) {
            expect(serverNote(health, false)).toMatch(/offline/i);
        }
    });
});
