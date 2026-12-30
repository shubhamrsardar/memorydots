import { afterEach, describe, expect, test, vi } from "vitest";
import { isPlayerId } from "@memorydots/session";
import { PLAYER_ID_KEY, createPlayerIdSource, randomPlayerId } from "./playerId";
import type { StorageLike } from "./playerId";

class FakeStorage implements StorageLike {
    readonly data = new Map<string, string>();
    getItem(key: string): string | null {
        return this.data.get(key) ?? null;
    }
    setItem(key: string, value: string): void {
        this.data.set(key, value);
    }
}

const VALID = "3f9c2a7e-1b4d-4c8e-9a10-5d6e7f8a9b0c";
let counter = 0;
const generate = () => `generated-id-${String(++counter).padStart(8, "0")}-abcdef`;

afterEach(() => {
    vi.unstubAllGlobals();
});

describe("randomPlayerId", () => {
    test("is 32 hex characters and a valid player ID, different every time", () => {
        const ids = Array.from({ length: 20 }, () => randomPlayerId());
        for (const id of ids) {
            expect(id).toMatch(/^[0-9a-f]{32}$/);
            expect(isPlayerId(id)).toBe(true);
        }
        expect(new Set(ids).size).toBe(20);
    });

    test("works on a page that is not secure, where crypto.randomUUID does not exist", () => {
        vi.stubGlobal("crypto", { getRandomValues: globalThis.crypto.getRandomValues.bind(globalThis.crypto) });
        expect(typeof (globalThis.crypto as { randomUUID?: unknown }).randomUUID).toBe("undefined");
        expect(isPlayerId(randomPlayerId())).toBe(true);
        expect(isPlayerId(createPlayerIdSource(() => null)())).toBe(true);
    });
});

describe("the browser's player ID", () => {
    test("is made once, saved, and the same on every call", () => {
        const storage = new FakeStorage();
        const get = createPlayerIdSource(() => storage, generate);
        const first = get();
        expect(get()).toBe(first);
        expect(storage.data.get(PLAYER_ID_KEY)).toBe(first);
    });

    test("comes back after a reload: a new source reads the saved one", () => {
        const storage = new FakeStorage();
        const first = createPlayerIdSource(() => storage, generate)();
        const afterReload = createPlayerIdSource(() => storage, generate)();
        expect(afterReload).toBe(first);
    });

    test("uses an ID that is already saved, and the real generator makes a valid one", () => {
        const storage = new FakeStorage();
        storage.data.set(PLAYER_ID_KEY, VALID);
        expect(createPlayerIdSource(() => storage, generate)()).toBe(VALID);
        expect(isPlayerId(createPlayerIdSource(() => new FakeStorage())())).toBe(true);
    });

    test("replaces a saved value that is not a valid ID", () => {
        const storage = new FakeStorage();
        storage.data.set(PLAYER_ID_KEY, "tampered value!");
        const id = createPlayerIdSource(() => storage, generate)();
        expect(isPlayerId(id)).toBe(true);
        expect(storage.data.get(PLAYER_ID_KEY)).toBe(id);
    });

    test("lasts for the page when there is no storage", () => {
        const get = createPlayerIdSource(() => null, generate);
        expect(get()).toBe(get());
    });

    test("lasts for the page when storage refuses to be read or written", () => {
        const broken: StorageLike = {
            getItem() {
                throw new Error("denied");
            },
            setItem() {
                throw new Error("denied");
            },
        };
        const get = createPlayerIdSource(() => broken, generate);
        expect(isPlayerId(get())).toBe(true);
        expect(get()).toBe(get());
    });

    test("lasts for the page when even reaching storage throws", () => {
        const get = createPlayerIdSource(() => {
            throw new Error("SecurityError");
        }, generate);
        expect(get()).toBe(get());
    });

    test("a slot gives a separate player in the same browser, for development", () => {
        const storage = new FakeStorage();
        const get = createPlayerIdSource(() => storage, generate);
        const main = get();
        const second = get("b");
        expect(second).not.toBe(main);
        expect(get("b")).toBe(second);
        expect(get()).toBe(main);
        expect(storage.data.get(`${PLAYER_ID_KEY}.b`)).toBe(second);
    });

    test("an odd slot is ignored, so it cannot be used to write to other keys", () => {
        const storage = new FakeStorage();
        const get = createPlayerIdSource(() => storage, generate);
        const main = get();
        expect(get("../x")).toBe(main);
        expect(get("")).toBe(main);
        expect(get("WAYTOOLONGSLOT")).toBe(main);
        expect([...storage.data.keys()]).toEqual([PLAYER_ID_KEY]);
    });
});
