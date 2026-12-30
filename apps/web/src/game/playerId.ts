import { isPlayerId } from "@memorydots/session";

/** The part of `localStorage` this uses, so tests can give it a fake one. */
export interface StorageLike {
    getItem(key: string): string | null;
    setItem(key: string, value: string): void;
}

export const PLAYER_ID_KEY = "memorydots.playerId";

/**
 * A new random ID: 128 random bits as 32 hex characters. It uses `getRandomValues`, which every browser offers
 * on any page, and not `crypto.randomUUID`, which browsers hide on pages that are not secure (https or
 * localhost). A phone opening the development server over plain http on the Wi-Fi is such a page.
 */
export function randomPlayerId(): string {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/**
 * The anonymous ID that makes a browser the same player when it comes back (spec section 10). It is a secret:
 * whoever holds it can take this player's seat, so it is only ever sent to the game server in the first message
 * of a connection (decision 62), never put in a link, a URL or a log.
 *
 * It is kept in `localStorage`, so every tab of one browser is the same player. That is deliberate (a reload
 * or a second tab takes the seat back) and it means a person cannot play against themselves in two tabs of
 * one browser: use two browsers, a private window, or a phone. For development a `slot` gives each tab of a
 * browser its own ID.
 *
 * If storage is not available (some private modes), the ID lasts as long as the page, and a reload then
 * cannot take the seat back; the stall rule covers that.
 */
export function createPlayerIdSource(
    getStorage: () => StorageLike | null,
    generate: () => string = randomPlayerId,
): (slot?: string) => string {
    const cache = new Map<string, string>();

    return (slot) => {
        const key = slot !== undefined && /^[a-z0-9]{1,8}$/.test(slot) ? `${PLAYER_ID_KEY}.${slot}` : PLAYER_ID_KEY;
        const known = cache.get(key);
        if (known) return known;

        let storage: StorageLike | null = null;
        try {
            storage = getStorage();
        } catch {
            storage = null; // even looking at storage can be refused
        }

        let id: string | null = null;
        try {
            const stored = storage?.getItem(key) ?? null;
            if (isPlayerId(stored)) id = stored;
        } catch {
            id = null;
        }
        if (id === null) {
            id = generate();
            try {
                storage?.setItem(key, id);
            } catch {
                // not saved: the ID lasts for this page only
            }
        }
        cache.set(key, id);
        return id;
    };
}

/** The browser's ID. Call it from an effect or an event handler, never while rendering on the server. */
export const getPlayerId = createPlayerIdSource(() => (typeof window === "undefined" ? null : window.localStorage));
