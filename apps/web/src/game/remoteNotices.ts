import type { RemoteStatus } from "@memorydots/session";

/** How long "Connecting" is shown before saying that the server is waking up (a free host sleeps when idle). */
export const WAKING_AFTER_MS = 8_000;

export function connectingMessage(since: number, now: number): string {
    return now - since >= WAKING_AFTER_MS ? "Waking the server, about a minute" : "Connecting…";
}

/**
 * The guide message while there is no game to show yet and the connection is being made or re-made.
 * Being offline is said first, because then waiting is not about the server at all.
 */
export function lobbyMessage(kind: "connecting" | "reconnecting", since: number, now: number, online: boolean): string {
    if (!online) return "You're offline";
    return kind === "reconnecting" ? "Reconnecting…" : connectingMessage(since, now);
}

/** Whether the connection is finished for good, so the screen should leave the game. */
export function isTerminal(status: RemoteStatus): boolean {
    return status.phase === "closed" || status.phase === "error";
}

/**
 * What to tell the player on the landing board when a Remote game ends without them choosing to: null when
 * they ended it themselves (Leave, or the screen going away) and there is nothing to say.
 */
export function noticeForStatus(status: RemoteStatus): string | null {
    if (status.phase === "closed") {
        switch (status.reason) {
            case "expired":
                return "The link expired. Add an opponent to make a new one.";
            case "declined":
                return "Rematch declined. The game has ended.";
            case "replaced":
                return "This game was opened in another tab.";
            default:
                return null; // "left" and "dismissed" were the player's own doing
        }
    }
    if (status.phase === "error") {
        switch (status.code) {
            case "hall_full":
                return "This room is full.";
            case "hall_not_found":
                return "This link has expired.";
            case "busy":
                return "Servers are busy, try again soon.";
            case "not_allowed":
                return "You are already in another game.";
            case "unreachable":
                return "Can't reach the server. Check your connection and try again.";
            default:
                return "Something went wrong. Try again.";
        }
    }
    return null;
}

/** Whole seconds until `deadline` (never below 0), for the countdown on a waiting link. */
export function secondsUntil(deadline: number, now: number): number {
    return Math.max(0, Math.ceil((deadline - now) / 1000));
}
