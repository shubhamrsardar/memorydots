import { GameSession, STANDARD_CONFIG, roundScore } from "@memorydots/session";
import type { ClientMessage, ErrorCode, ServerMessage, Snapshot } from "@memorydots/session";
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

    constructor(code: string, creatorId: string, creator: Connection, config: EngineConfig = STANDARD_CONFIG) {
        this.code = code;
        this.config = config;
        this.score = Array.from({ length: config.playerCount }, () => 0);
        this.seats.push({ playerId: creatorId, conn: creator, left: false });
        creator.send(this.welcome(0));
    }

    /** "waiting" until the opponent has joined, then "playing". */
    get status(): "waiting" | "playing" {
        return this.session ? "playing" : "waiting";
    }

    // ---------- Joining, leaving and coming back ----------

    join(playerId: string, conn: Connection): JoinResult {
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
        this.broadcast();
    }

    // ---------- Messages from a seated screen ----------

    receive(conn: Connection, message: ClientMessage): void {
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
            case "decline":
                // Rematch approval arrives in step 5.2d.
                this.fail(conn, "not_allowed");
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
        const conn = seat.conn;
        seat.conn = null;
        // The session announces the result of this to the other screen (with the seat already marked as left).
        // If the round is live it ends with a loss; if it is over, the engine refuses and nothing is counted.
        this.session?.send({ type: "leave", player: seatIndex });
        conn?.close();
    }

    /** Stop everything: the clocks and the connections. */
    dispose(): void {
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

    private startFirstRound(): void {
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
        // How long the link lasts while waiting is added with the link expiry in step 5.2c.
        return { t: "welcome", hall: this.code, seat, waitingMs: null };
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
                    rematchRequestedBy: null,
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
