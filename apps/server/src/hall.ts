import { GameSession, STANDARD_CONFIG, roundScore } from "@memorydots/session";
import type { ClientMessage, ClosedReason, ErrorCode, ServerMessage, Snapshot } from "@memorydots/session";
import type { EngineConfig } from "@memorydots/engine";
import type { Connection } from "./connection";

interface Seat {
    /** The secret that identifies this browser. Kept here only: it is never sent to anyone (decision 54). */
    readonly playerId: string;
    /** The connection that holds the seat now, or null while the player is disconnected or has left. */
    conn: Connection | null;
    left: boolean;
}

/** What happened to a `join`. A refusal has already been told to the screen. */
export type JoinResult = "seated" | "reattached" | "full" | "left" | "closed";

export interface HallOptions {
    config?: EngineConfig;
    /** How long the link lasts while nobody has joined; null means it never expires. */
    linkMs?: number | null;
    /** How long a started hall may sit with nobody connected before it is dropped; null means never. */
    abandonMs?: number | null;
    /** Called once when the hall is over (see `finish`), so whoever keeps the hall can forget it. */
    onOver?: () => void;
}

/**
 * One hall: two seats and, once both are taken, the game running between them. The creator holds seat 0
 * and goes first. The server is the authority: a screen sends only what it wants to do, the seat decides
 * who it is, and the clocks and the rules run here (in a shared `GameSession`).
 *
 * This class knows nothing of sockets, codes or how many halls exist; those belong to the layers around it.
 */
export class Hall {
    readonly code: string;
    private readonly config: EngineConfig;
    private readonly seats: Seat[] = [];
    private session: GameSession | null = null;
    private stopListening: (() => void) | null = null;
    private readonly score: number[];
    private scoredRound = 0;
    private readonly linkMs: number | null;
    private linkEndsAt: number | null = null;
    private linkTimer: ReturnType<typeof setTimeout> | null = null;
    private readonly onOver: (() => void) | undefined;
    private readonly abandonMs: number | null;
    private abandonTimer: ReturnType<typeof setTimeout> | null = null;
    private rematchBy: number | null = null;
    private finished = false;

    constructor(code: string, creatorId: string, creator: Connection, options: HallOptions = {}) {
        this.code = code;
        this.config = options.config ?? STANDARD_CONFIG;
        this.linkMs = options.linkMs ?? null;
        this.onOver = options.onOver;
        this.abandonMs = options.abandonMs ?? null;
        this.score = Array.from({ length: this.config.playerCount }, () => 0);
        this.seats.push({ playerId: creatorId, conn: creator, left: false });
        if (this.linkMs !== null) {
            this.linkEndsAt = Date.now() + this.linkMs;
            this.linkTimer = setTimeout(() => this.close("expired"), this.linkMs);
        }
        creator.send(this.welcome(0));
    }

    /** "waiting" until the opponent has joined, then "playing". */
    get status(): "waiting" | "playing" {
        return this.session ? "playing" : "waiting";
    }

    /** Whether this player holds a seat in the hall and has not left it. */
    hasPlayer(playerId: string): boolean {
        return this.seats.some((seat) => seat.playerId === playerId && !seat.left);
    }

    // ---------- Joining, leaving and coming back ----------

    join(playerId: string, conn: Connection): JoinResult {
        if (this.finished) {
            this.fail(conn, "hall_not_found");
            return "closed";
        }
        const seatIndex = this.seats.findIndex((seat) => seat.playerId === playerId);
        if (seatIndex >= 0) return this.reattach(seatIndex, conn);

        if (this.seats.length >= this.config.playerCount) {
            this.fail(conn, "hall_full");
            return "full";
        }
        if (this.seats.some((seat) => seat.left)) {
            // The creator pressed Leave before anyone joined, so there is nothing to join.
            this.fail(conn, "hall_not_found");
            return "closed";
        }
        this.seats.push({ playerId, conn, left: false });
        conn.send(this.welcome(this.seats.length - 1));
        if (this.seats.length === this.config.playerCount) this.startFirstRound();
        return "seated";
    }

    /** A player who is already seated comes back, for instance after a reload or in a second tab. */
    private reattach(seatIndex: number, conn: Connection): JoinResult {
        const seat = this.seats[seatIndex];
        if (seat.left) {
            this.fail(conn, "not_allowed");
            return "left";
        }
        const old = seat.conn;
        if (old && old !== conn) {
            old.send({ t: "closed", reason: "replaced" });
            old.close();
        }
        seat.conn = conn;
        this.watchAbandon();
        conn.send(this.welcome(seatIndex));
        if (this.session) {
            conn.send(this.stateMessage(this.session.getSnapshot()));
            this.broadcast(); // the other player's screen drops the low-network icon
        }
        return "reattached";
    }

    /** The connection dropped. This is a stall, not a forfeit: the clock keeps running (spec section 7). */
    disconnect(conn: Connection): void {
        const seat = this.seats.find((s) => s.conn === conn);
        if (!seat) return; // already replaced or left, so nothing to update
        seat.conn = null;
        this.watchAbandon();
        this.broadcast();
    }

    // ---------- Messages from a seated screen ----------

    receive(conn: Connection, message: ClientMessage): void {
        if (this.finished) return;
        const seatIndex = this.seats.findIndex((s) => s.conn === conn);
        if (seatIndex < 0) return; // a connection that does not hold a seat, for instance a replaced one

        switch (message.t) {
            case "tap":
                if (!this.session) return this.fail(conn, "not_allowed");
                this.session.send({ type: "tap", player: seatIndex, dot: message.dot });
                return;
            case "leave":
                this.leave(seatIndex);
                return;
            case "rematch":
                this.rematch(conn, seatIndex);
                return;
            case "decline":
                this.decline(conn, seatIndex);
                return;
            default:
                // create, join and ping belong to the layers around the hall.
                this.fail(conn, "bad_message");
        }
    }

    /** Pressing Leave: a loss if the round is live, and the seat is given up either way. */
    private leave(seatIndex: number): void {
        const seat = this.seats[seatIndex];
        if (seat.left) return;
        seat.left = true;
        this.rematchBy = null; // a pending request means nothing once either player has left
        const conn = seat.conn;
        seat.conn = null;
        // The session announces the result of this to the other screen (with the seat already marked as left).
        // If the round is live it ends with a loss; if it is over, the engine refuses and nothing is counted.
        this.session?.send({ type: "leave", player: seatIndex });
        conn?.close();
        if (this.seats.every((s) => s.left)) this.finish();
        else this.watchAbandon();
    }

    /**
     * After a round ends, either player may ask for another. The other sees the request and approves (by
     * sending `rematch` too) or declines. Approving starts a new round in the same room with the other
     * player to move first, because the starter alternates (spec section 6).
     */
    private rematch(conn: Connection, seatIndex: number): void {
        const other = seatIndex === 0 ? 1 : 0;
        if (!this.session || !this.roundIsOver() || this.seats[other].left) return this.fail(conn, "not_allowed");
        if (this.rematchBy === seatIndex) return; // already asked; nothing to add
        if (this.rematchBy === null) {
            this.rematchBy = seatIndex;
            this.broadcast();
            return;
        }
        this.rematchBy = null;
        this.session.rematch(); // starts the next round and announces it, with the request cleared
    }

    /** Refusing a rematch ends the game for both players: they go back to the landing board. */
    private decline(conn: Connection, seatIndex: number): void {
        const other = seatIndex === 0 ? 1 : 0;
        if (this.rematchBy !== other) return this.fail(conn, "not_allowed"); // nothing to refuse
        this.close("declined");
    }

    private roundIsOver(): boolean {
        return this.session?.getSnapshot().state.phase === "ended";
    }

    // ---------- A hall nobody is in ----------

    /**
     * A started hall with nobody connected is dropped after a while, so players who simply closed their
     * tabs do not hold one of the few slots for good. Anyone who comes back in time finds the game as it
     * was (their stall clock has already run, as the spec says).
     */
    private watchAbandon(): void {
        if (this.abandonMs === null || this.finished || !this.session) return;
        if (this.seats.some((s) => s.conn !== null)) {
            this.clearAbandonTimer();
        } else if (this.abandonTimer === null) {
            this.abandonTimer = setTimeout(() => this.finish(), this.abandonMs);
        }
    }

    private clearAbandonTimer(): void {
        if (this.abandonTimer !== null) clearTimeout(this.abandonTimer);
        this.abandonTimer = null;
    }

    /**
     * Shut the hall: tell whoever is connected why, close their connections and end it. Used when the link
     * expires and when a rematch is declined.
     */
    close(reason: ClosedReason): void {
        if (this.finished) return;
        for (const seat of this.seats) seat.conn?.send({ t: "closed", reason });
        this.finish();
    }

    /** The hall is over: stop everything and tell the owner of the hall, once. */
    private finish(): void {
        if (this.finished) return;
        this.finished = true;
        this.dispose();
        this.onOver?.();
    }

    /** Stop everything: the clocks and the connections. Safe to call more than once. */
    dispose(): void {
        this.clearLinkTimer();
        this.clearAbandonTimer();
        this.stopListening?.();
        this.stopListening = null;
        this.session?.close();
        for (const seat of this.seats) {
            const conn = seat.conn;
            seat.conn = null;
            conn?.close();
        }
    }

    // ---------- The game ----------

    private clearLinkTimer(): void {
        if (this.linkTimer !== null) clearTimeout(this.linkTimer);
        this.linkTimer = null;
        this.linkEndsAt = null;
    }

    private startFirstRound(): void {
        this.clearLinkTimer(); // the link has done its job
        // The creator is seat 0 and always goes first in round 1 (decision, spec section 6).
        this.session = new GameSession(this.config, 0);
        this.stopListening = this.session.onState((snapshot) => this.onSnapshot(snapshot));
    }

    private onSnapshot(snapshot: Snapshot): void {
        // A round ends exactly once, with one `game_over`; later events are only refused. Count it once.
        if (snapshot.outcome?.kind === "game_over" && snapshot.roundNumber !== this.scoredRound) {
            this.scoredRound = snapshot.roundNumber;
            const points = roundScore(snapshot.outcome.result, this.config.playerCount);
            points.forEach((p, i) => (this.score[i] += p));
        }
        this.broadcast(snapshot);
    }

    // ---------- Messages to the screens ----------

    private welcome(seat: number): ServerMessage {
        // While nobody has joined, the creator (and only the creator) is told how much of the link is left.
        const waitingMs =
            seat === 0 && this.linkEndsAt !== null && !this.session ? Math.max(0, this.linkEndsAt - Date.now()) : null;
        return { t: "welcome", hall: this.code, seat, waitingMs };
    }

    private stateMessage(snapshot: Snapshot): ServerMessage {
        return {
            t: "state",
            serverNow: Date.now(),
            snapshot: {
                ...snapshot,
                remote: {
                    online: this.seats.map((s) => s.conn !== null),
                    left: this.seats.map((s) => s.left),
                    score: [...this.score],
                    rematchRequestedBy: this.rematchBy,
                },
            },
        };
    }

    private broadcast(snapshot: Snapshot | undefined = this.session?.getSnapshot()): void {
        if (!snapshot) return;
        const message = this.stateMessage(snapshot);
        for (const seat of this.seats) seat.conn?.send(message);
    }

    private fail(conn: Connection, code: ErrorCode): void {
        conn.send({ t: "error", code });
    }
}
