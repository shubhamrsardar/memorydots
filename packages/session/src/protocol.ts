import type { Snapshot } from "./types";

// What the screen and the server say to each other. The server is the authority: a client sends what it
// wants to do, never who it is (the server knows that from the seat) and never a `timeout` (only the
// server keeps the clock). The same file is used by both sides, so they cannot drift apart.

// ---------- Names ----------

/** The secret that identifies a browser and lets it rejoin. Generated on the device; never shown to the opponent. */
export const PLAYER_ID_PATTERN = /^[A-Za-z0-9_-]{16,64}$/;
export function isPlayerId(value: unknown): value is string {
    return typeof value === "string" && PLAYER_ID_PATTERN.test(value);
}

/** The public code in a link. Random, and different from every player ID (decision 54). */
export const HALL_CODE_PATTERN = /^[A-Za-z0-9_-]{4,64}$/;
export function isHallCode(value: unknown): value is string {
    return typeof value === "string" && HALL_CODE_PATTERN.test(value);
}

// ---------- Screen to server ----------

export type ClientMessage =
    | { t: "hello"; id: string }       // the first message on every connection: who this browser is (decision 62)
    | { t: "create" }                  // open a hall and wait for a friend; the creator takes seat 0
    | { t: "join"; hall: string }      // open a link; also how a returning player takes their seat back
    | { t: "tap"; dot: number }
    | { t: "leave" }                   // the Leave button: a loss if the round is live
    | { t: "rematch" }                 // ask for a rematch, or approve the opponent's request
    | { t: "decline" }                 // refuse the opponent's request: the game ends for both
    | { t: "ping"; at: number };       // the client's own clock reading, echoed back in `pong`

/** A message longer than this is dropped without being read. */
export const MAX_MESSAGE_CHARS = 512;
const MAX_DOT_INDEX = 999;

/**
 * Checks one message from a screen, which is untrusted input. Returns a clean message with only the known
 * fields, or null if anything is wrong, so the rest of the server never sees a malformed one.
 */
export function parseClientMessage(value: unknown): ClientMessage | null {
    if (typeof value !== "object" || value === null) return null;
    const m = value as Record<string, unknown>;
    switch (m.t) {
        case "create":
        case "leave":
        case "rematch":
        case "decline":
            return { t: m.t };
        case "hello":
            return isPlayerId(m.id) ? { t: "hello", id: m.id } : null;
        case "join":
            return isHallCode(m.hall) ? { t: "join", hall: m.hall } : null;
        case "tap":
            return typeof m.dot === "number" && Number.isInteger(m.dot) && m.dot >= 0 && m.dot <= MAX_DOT_INDEX
                ? { t: "tap", dot: m.dot }
                : null;
        case "ping":
            return typeof m.at === "number" && Number.isFinite(m.at) ? { t: "ping", at: m.at } : null;
        default:
            return null;
    }
}

/** The same check for the raw text of a message. */
export function parseClientText(text: string): ClientMessage | null {
    if (text.length > MAX_MESSAGE_CHARS) return null;
    try {
        return parseClientMessage(JSON.parse(text));
    } catch {
        return null;
    }
}

// ---------- Server to screen ----------

export type ErrorCode =
    | "hall_full"       // "room is full": two players are already in it
    | "hall_not_found"  // the link has expired or never existed
    | "busy"            // the server is at its cap of halls: "servers are busy, try again soon"
    | "bad_message"     // could not be read, or not allowed from this connection
    | "not_allowed";    // understood, but not possible now (for example a rematch while the round is live)

/** Why the hall is shut and the screen should go back to the landing board. */
export type ClosedReason =
    | "expired"   // the link was not opened in time
    | "declined"  // the opponent refused the rematch
    | "replaced"; // the same player opened the hall somewhere else, which now holds the seat

export type ServerMessage =
    /** You hold a seat. `waitingMs` is how long the link lasts while the opponent has not joined, else null. */
    | { t: "welcome"; hall: string; seat: number; waitingMs: number | null }
    /** One moment of the game. The snapshot's times are on the server's clock: see wire.ts. */
    | { t: "state"; serverNow: number; snapshot: Snapshot }
    | { t: "closed"; reason: ClosedReason }
    | { t: "error"; code: ErrorCode }
    | { t: "pong"; at: number; serverNow: number };
