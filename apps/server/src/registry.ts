import { isPlayerId } from "@memorydots/session";
import type { ClientMessage, ErrorCode } from "@memorydots/session";
import type { Connection } from "./connection";
import { Hall } from "./hall";
import { randomHallCode } from "./hallCode";
import { ABANDON_MS, LINK_MS, MAX_HALLS, MAX_WAITING_HALLS } from "./limits";

export interface RegistryOptions {
    maxHalls?: number;
    maxWaitingHalls?: number;
    linkMs?: number;
    abandonMs?: number;
    /** Makes a hall code. Replaceable so tests can force a clash. */
    makeCode?: () => string;
}

/**
 * Every hall on this server, and the one place a message from a screen arrives. It decides who may open or
 * enter a hall (the caps, the codes, one hall per player) and hands everything else to the hall itself.
 * Halls live in memory only: a restart ends them (spec section 9).
 */
export class HallRegistry {
    private readonly halls = new Map<string, Hall>();
    private readonly hallOfConnection = new Map<Connection, Hall>();
    private readonly maxHalls: number;
    private readonly maxWaitingHalls: number;
    private readonly linkMs: number;
    private readonly abandonMs: number;
    private readonly makeCode: () => string;

    constructor(options: RegistryOptions = {}) {
        this.maxHalls = options.maxHalls ?? MAX_HALLS;
        this.maxWaitingHalls = options.maxWaitingHalls ?? MAX_WAITING_HALLS;
        this.linkMs = options.linkMs ?? LINK_MS;
        this.abandonMs = options.abandonMs ?? ABANDON_MS;
        this.makeCode = options.makeCode ?? randomHallCode;
    }

    get size(): number {
        return this.halls.size;
    }

    /** Whether this player is in a hall and has not left it. */
    hasHall(playerId: string): boolean {
        return this.hallOf(playerId) !== null;
    }

    get waitingCount(): number {
        let n = 0;
        for (const hall of this.halls.values()) if (hall.status === "waiting") n++;
        return n;
    }

    /**
     * One message from one connection. `playerId` is the browser ID the connection announced when it
     * opened, which only the connection layer knows; the message itself never says who is speaking.
     */
    handle(conn: Connection, playerId: string, message: ClientMessage): void {
        if (!isPlayerId(playerId)) return fail(conn, "bad_message");
        switch (message.t) {
            case "create":
                return this.create(conn, playerId);
            case "join":
                return this.join(conn, playerId, message.hall);
            case "ping":
                conn.send({ t: "pong", at: message.at, serverNow: Date.now() });
                return;
            case "hello":
                return fail(conn, "bad_message"); // identity is settled by the connection layer, once
            default: {
                const hall = this.hallOfConnection.get(conn);
                if (!hall) return fail(conn, "not_allowed");
                hall.receive(conn, message);
            }
        }
    }

    /** The connection closed, whatever the reason. */
    disconnect(conn: Connection): void {
        const hall = this.hallOfConnection.get(conn);
        this.hallOfConnection.delete(conn);
        hall?.disconnect(conn);
    }

    /** Close every hall (shutdown, and the end of a test). */
    dispose(): void {
        for (const hall of [...this.halls.values()]) hall.dispose();
        this.halls.clear();
        this.hallOfConnection.clear();
    }

    // ---------- Opening and entering a hall ----------

    private create(conn: Connection, playerId: string): void {
        const current = this.hallOf(playerId);
        if (current) {
            // A creator whose screen asks twice (React Strict Mode opens two connections in development, and a
            // reload does the same) gets the same hall back, with the same link and the time it has left.
            if (current.status === "waiting") return this.enter(current, conn, playerId);
            return fail(conn, "not_allowed"); // already in a game
        }
        if (this.halls.size >= this.maxHalls || this.waitingCount >= this.maxWaitingHalls) {
            return fail(conn, "busy");
        }
        const code = this.freshCode();
        const hall = new Hall(code, playerId, conn, {
            linkMs: this.linkMs,
            abandonMs: this.abandonMs,
            onOver: () => this.forget(code),
        });
        this.halls.set(code, hall);
        this.hallOfConnection.set(conn, hall);
    }

    private join(conn: Connection, playerId: string, code: string): void {
        const hall = this.halls.get(code);
        if (!hall) return fail(conn, "hall_not_found");
        const current = this.hallOf(playerId);
        if (current && current !== hall) return fail(conn, "not_allowed"); // in another hall already
        this.enter(hall, conn, playerId);
    }

    private enter(hall: Hall, conn: Connection, playerId: string): void {
        const result = hall.join(playerId, conn);
        if (result === "seated" || result === "reattached") this.hallOfConnection.set(conn, hall);
    }

    // ---------- Housekeeping ----------

    /** The hall this player is in and has not left, if any. There are at most ten halls, so a scan is fine. */
    private hallOf(playerId: string): Hall | null {
        for (const hall of this.halls.values()) if (hall.hasPlayer(playerId)) return hall;
        return null;
    }

    private freshCode(): string {
        for (;;) {
            const code = this.makeCode();
            if (!this.halls.has(code)) return code;
        }
    }

    /** A hall is over (expired, left by everyone, ...): free its slot. */
    private forget(code: string): void {
        const hall = this.halls.get(code);
        if (!hall) return;
        this.halls.delete(code);
        for (const [conn, h] of this.hallOfConnection) if (h === hall) this.hallOfConnection.delete(conn);
    }
}

function fail(conn: Connection, code: ErrorCode): void {
    conn.send({ t: "error", code });
}
